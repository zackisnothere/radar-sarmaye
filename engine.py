"""موتور تحلیل رادار سرمایه: تاریخچه، امتیاز رادار (Hub Score)، بک‌تست، پلن ریسک، فاز بازار، ایران، تقویم."""
import math, re, html, statistics as st
from datetime import datetime, timedelta, timezone
import requests
from analytics.models.risk import lens_risk
from analytics.models.structure import lens_structure
from analytics.models.classes import lens_class

UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36"}
TEHRAN = timezone(timedelta(hours=3, minutes=30))

# وزن لنزها برای هر بازار
WEIGHTS = {
    "crypto": {"trend": .25, "momentum": .2, "valuation": .15, "flow": .15, "sentiment": .15, "macro": .1, "risk": .1, "structure": .1, "classm": .1},
    "gold":   {"trend": .25, "momentum": .15, "valuation": .1, "flow": .15, "sentiment": .1, "macro": .25, "risk": .08, "structure": .08, "classm": .1},
    "oil":    {"trend": .3, "momentum": .2, "valuation": .1, "flow": .15, "sentiment": .05, "macro": .2, "risk": .08, "structure": .08, "classm": .1},
    "index":  {"trend": .25, "momentum": .15, "valuation": .15, "flow": .15, "sentiment": .15, "macro": .15, "risk": .1, "structure": .08, "classm": .1},
    "fx":     {"trend": .4, "momentum": .3, "valuation": .1, "flow": 0, "sentiment": 0, "macro": .2},
    "iran":   {"trend": .4, "momentum": .3, "valuation": .3, "flow": 0, "sentiment": 0, "macro": 0},
}
# ضریب لنزها بر اساس فاز بازار (A2: regime-aware weighting)
REGIME_MULT = {
    "trend_up":   {"trend": 1.3, "momentum": 1.2, "valuation": .7},
    "trend_down": {"trend": 1.3, "momentum": 1.1, "valuation": .7},
    "range":      {"trend": .8, "momentum": .9, "valuation": 1.4},
    "volatile":   {"trend": .9, "momentum": .8, "sentiment": 1.2, "macro": 1.2},
}
# نیمه‌عمر سیگنال هر لنز به روز (A2: signal decay)
HALF_LIFE = {"structure": 25, "risk": 30, "trend": 20, "momentum": 7, "valuation": 60, "flow": 5, "sentiment": 3, "macro": 15, "classm": 20}
LABELS = [(50, "خرید قوی"), (15, "خرید"), (-15, "نگه‌دار"), (-50, "فروش")]


def clip(x, a=-1, b=1):
    return max(a, min(b, x))


def sma(xs, n):
    return sum(xs[-n:]) / n if len(xs) >= n else None


def rsi(xs, n=14):
    if len(xs) <= n:
        return None
    g = l = 0
    for a, b in zip(xs[-n - 1:-1], xs[-n:]):
        d = b - a
        g += max(d, 0); l += max(-d, 0)
    if l == 0:
        return 100.0
    return 100 - 100 / (1 + g / l)


def vol(xs, n=20):
    if len(xs) <= n:
        return None
    r = [math.log(b / a) for a, b in zip(xs[-n - 1:-1], xs[-n:]) if a and b]
    return st.pstdev(r) * math.sqrt(365) if len(r) > 2 else None


# ---------- تاریخچه ----------
OHLC = {}  # نماد → کندل‌های روزانه [t,o,h,l,c,v] برای نمودار


def hist_yahoo(sym, rng="2y"):
    try:
        r = requests.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}",
                         params={"range": rng, "interval": "1d"}, headers=UA, timeout=25).json()
        res = r["chart"]["result"][0]
        try:
            q = res["indicators"]["quote"][0]
            rows = []
            for t, o, h, l, c, v in zip(res["timestamp"], q["open"], q["high"], q["low"], q["close"], q.get("volume") or [0] * len(res["timestamp"])):
                if None in (o, h, l, c):
                    continue
                rows.append([int(t), round(o, 4), round(h, 4), round(l, 4), round(c, 4), int(v or 0)])
            OHLC[sym] = rows
        except Exception:
            pass
        return [c for c in res["indicators"]["quote"][0]["close"] if c]
    except Exception as e:
        print("hist yahoo", sym, e)
        return []


def hist_coingecko(cid):
    try:
        r = requests.get(f"https://api.coingecko.com/api/v3/coins/{cid}/market_chart",
                         params={"vs_currency": "usd", "days": 365, "interval": "daily"}, timeout=25).json()
        return [p[1] for p in r.get("prices", [])]
    except Exception as e:
        print("hist cg", cid, e)
        return []


# ---------- لنزها ----------
def lens_trend(xs):
    p, s50, s200 = xs[-1], sma(xs, 50), sma(xs, 200)
    if s50 is None:
        return None, "تاریخچه کافی نیست"
    v = (0.5 if p > s50 else -0.5) + ((0.5 if p > s200 else -0.5) if s200 else 0)
    note = f"{'بالای' if p > s50 else 'زیر'} میانگین ۵۰ روزه" + (f"، {'بالای' if p > s200 else 'زیر'} ۲۰۰ روزه" if s200 else "")
    return clip(v), note


def lens_momentum(xs):
    r = rsi(xs)
    if r is None or len(xs) < 21:
        return None, "داده ناکافی"
    ret20 = xs[-1] / xs[-21] - 1
    v = clip((r - 50) / 25) * .6 + clip(ret20 / .1) * .4
    note = f"RSI {r:.0f}، بازده ۲۰ روزه {ret20*100:+.1f}%"
    if r > 75:
        v -= .3; note += " (اشباع خرید)"
    if r < 25:
        v += .3; note += " (اشباع فروش)"
    return clip(v), note


def lens_valuation(xs, market):
    s200 = sma(xs, 200)
    if market == "crypto" and s200:
        m = xs[-1] / s200  # Mayer multiple
        return clip((1.2 - m) / 0.8), f"ضریب مایر {m:.2f}"
    if len(xs) >= 250:
        lo, hi = min(xs[-250:]), max(xs[-250:])
        pct = (xs[-1] - lo) / (hi - lo) if hi > lo else .5
        return clip((0.5 - pct) * 1.2), f"در {pct*100:.0f}٪ دامنه یک‌ساله"
    return None, "داده ندارد"


def regime_weights(market, reg_code=None):
    """وزن پایه بازار × ضریب فاز بازار، نرمال‌شده."""
    w = dict(WEIGHTS.get(market, WEIGHTS["index"]))
    for k, m in REGIME_MULT.get(reg_code or "", {}).items():
        if k in w:
            w[k] *= m
    t = sum(w.values()) or 1
    return {k: round(v / t, 3) for k, v in w.items()}


def decay(v, age_days, lens):
    if v is None or not age_days:
        return v
    return v * 0.5 ** (age_days / HALF_LIFE.get(lens, 10))


def score_asset(xs, market, ext, reg_code=None):
    """ext: لنزهای بیرونی {flow:(v,note) یا (v,note,age_days), sentiment:..., macro:...}"""
    lenses = {}
    if len(xs) >= 30:
        lenses["trend"] = lens_trend(xs)
        lenses["momentum"] = lens_momentum(xs)
        lenses["valuation"] = lens_valuation(xs, market)
        if WEIGHTS.get(market, {}).get("risk"):
            lenses["risk"] = lens_risk(xs, market)
            lenses["structure"] = lens_structure(xs, market)
            lenses["classm"] = lens_class(xs, market)
    else:
        for k in ("trend", "momentum", "valuation"):
            lenses[k] = (None, "تاریخچه کافی نیست")
    for k in ("flow", "sentiment", "macro"):
        e = ext.get(k, (None, "داده ندارد"))
        v, n = e[0], e[1]
        if len(e) > 2 and v is not None:
            v = decay(v, e[2], k)
            n = f"{n} ({e[2]} روز پیش)"
        lenses[k] = (v, n)
    w = regime_weights(market, reg_code)
    num = den = 0
    avail = [(k, v) for k, (v, _) in lenses.items() if v is not None and w.get(k, 0) > 0]
    for k, v in avail:
        num += w[k] * v; den += w[k]
    out_l = {k: {"v": None if v is None else round(v, 2), "note": n, "w": w.get(k, 0)} for k, (v, n) in lenses.items()}
    coverage = round(den, 2)  # سهم وزن لنزهایی که داده دارن
    model = {"regime": reg_code or "unknown", "weights": w, "coverage": coverage}
    if len(avail) < 3 or den == 0:
        return {"value": None, "label": "داده ناکافی", "state": "insufficient", "confidence": "پایین",
                "conf_score": 0, "aligned": f"{len(avail)} لنز", "lenses": out_l, "model": model}
    val = round(num / den * 100)
    label = next((lab for lim, lab in LABELS if val >= lim), "فروش قوی")
    sign = 1 if val > 0 else -1
    agree = sum(1 for _, v in avail if v * sign > 0.1)
    if abs(val) < 15:
        state = "neutral"
    elif agree == len(avail):
        state = "aligned_up" if sign > 0 else "aligned_down"
    else:
        state = "mixed"
    # اطمینان = همسویی لنزها × پوشش داده × قدرت امتیاز؛ در بازار پرتلاطم ۲۰٪ کمتر
    ratio = agree / len(avail)
    cs = ratio * 0.5 + coverage * 0.3 + min(abs(val) / 60, 1) * 0.2
    if reg_code == "volatile":
        cs *= 0.8
    cs = round(cs * 100)
    conf = "بالا" if cs >= 75 else "متوسط" if cs >= 50 else "پایین"
    return {"value": val, "label": label, "state": state, "confidence": conf, "conf_score": cs,
            "aligned": f"{agree} از {len(avail)}", "lenses": out_l, "model": model}


def risk_plan(xs, score):
    if len(xs) < 15 or not score or score.get("value") is None:
        return None
    p = xs[-1]
    atr = sum(abs(b - a) for a, b in zip(xs[-15:-1], xs[-14:])) / 14
    stop = p - 2 * atr
    risk_pct = (p - stop) / p
    size = min(10, round(1 / (risk_pct * 100) * 100, 1)) if risk_pct > 0 else None  # ریسک ۱٪ کل سبد
    return {"stop": round(stop, 4), "target": round(p + 3 * atr, 4), "size_pct": size,
            "note": "حد ضرر = ۲ برابر نوسان روزانه؛ اندازه طوری که ضرر به ۱٪ کل سبد محدود بشه"}


def backtest(xs, market):
    """بک‌تست ساده روی لنزهای قیمتی (روند+مومنتوم): خرید وقتی امتیاز > ۱۵، بقیه نقد."""
    if len(xs) < 260:
        return None
    eq, peak, mdd, hits, sigs = 1.0, 1.0, 0.0, 0, 0
    start = 210
    for i in range(start, len(xs) - 1):
        seg = xs[: i + 1]
        t, _ = lens_trend(seg); m, _ = lens_momentum(seg)
        s = (t * .55 + m * .45) * 100 if t is not None and m is not None else 0
        r = xs[i + 1] / xs[i] - 1
        if s > 15:
            eq *= 1 + r
            if i + 5 < len(xs):
                sigs += 1; hits += xs[i + 5] > xs[i]
        peak = max(peak, eq); mdd = min(mdd, eq / peak - 1)
    bh = xs[-1] / xs[start] - 1
    bh_dd, pk = 0, xs[start]
    for x in xs[start:]:
        pk = max(pk, x); bh_dd = min(bh_dd, x / pk - 1)
    strat = eq - 1
    passed = (strat >= bh * 0.8 and mdd > bh_dd) or strat > bh
    return {"years": round((len(xs) - start) / (365 if market == "crypto" else 252), 1),
            "hit_rate": round(hits / sigs, 2) if sigs else None, "strategy_ret": round(strat, 3),
            "bh_ret": round(bh, 3), "max_dd": round(mdd, 3), "bh_max_dd": round(bh_dd, 3), "passed": bool(passed)}


def regime(xs):
    if len(xs) < 120:
        return {"code": "unknown", "label": "نامشخص", "note": "داده ناکافی"}
    v20 = vol(xs, 20); vols = [vol(xs[: i], 20) for i in range(len(xs) - 250, len(xs), 10) if i > 25]
    vols = [v for v in vols if v]
    ret60 = xs[-1] / xs[-61] - 1
    if v20 and vols and v20 > 1.5 * st.median(vols):
        return {"code": "volatile", "label": "پرتلاطم", "note": "نوسان ۲۰ روزه خیلی بالاتر از معمول؛ اندازه موقعیت‌ها رو کوچک کن"}
    if ret60 > .08:
        return {"code": "trend_up", "label": "رونددار صعودی", "note": "سیگنال‌های روند وزن بیشتری دارن"}
    if ret60 < -.08:
        return {"code": "trend_down", "label": "رونددار نزولی", "note": "احتیاط در خرید؛ روند غالب نزولیه"}
    return {"code": "range", "label": "رنج", "note": "خرید نزدیک کف و فروش نزدیک سقف دامنه بهتر جواب می‌ده"}


# ---------- ایران ----------
def iran_market():
    try:
        d = requests.get("https://call1.tgju.org/ajax.json", headers=UA, timeout=20).json()["current"]
        g = lambda k: float(d[k]["p"].replace(",", "")) if k in d else None
        dp = lambda k: float(d[k]["dp"]) if k in d and d[k].get("dp") not in (None, "") else None
        usd = g("price_dollar_rl"); coin = g("sekee"); ons = g("ons"); g18 = g("geram18"); usdt = g("crypto-tether-irr")
        bubble = None
        if usd and coin and ons:
            intrinsic = ons * usd * 7.3224 / 31.1035 * 0.9  # عیار ۹۰۰
            bubble = round((coin / intrinsic - 1) * 100, 1)
        toman = lambda x: round(x / 10) if x else None
        return {"usd": toman(usd), "usd_chg": dp("price_dollar_rl"), "coin_emami": toman(coin), "coin_chg": dp("sekee"),
                "gold18": toman(g18), "gold18_chg": dp("geram18"), "usdt": toman(usdt), "usdt_chg": dp("crypto-tether-irr"),
                "eur": toman(g("price_eur")), "coin_bubble_pct": bubble, "source": "tgju", "unit": "تومان"}
    except Exception as e:
        print("tgju", e)
        return None


# ---------- منابع جانبی ----------
def vix():
    xs = hist_yahoo("^VIX", "3mo")
    return xs[-1] if xs else None


def stock_fng_from_vix(v):
    if v is None:
        return None
    return int(clip((35 - v) / 25, 0, 1) * 100)  # تخمینی: VIX پایین = طمع


# تاریخ تصمیم‌گیری نشست‌های FOMC سال ۲۰۲۶ (روز دوم نشست؛ برنامه رسمی فدرال رزرو)
FOMC_DECISIONS = ["2026-01-28", "2026-03-18", "2026-04-29", "2026-06-17", "2026-07-29", "2026-09-16", "2026-10-28", "2026-12-09",
                  # ۲۰۲۷ (برنامه رسمی فدرال رزرو، موقت تا تأیید در نشست قبلی)
                  "2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09", "2027-07-28", "2027-09-15", "2027-10-27"]


# برنامه رسمی BLS (bls.gov/schedule؛ ساعت ۰۸:۳۰ شرق آمریکا) — تأیید ۲۰۲۶-۱۲-۰۲
BLS_CPI = ["2026-12-10", "2027-01-13", "2027-02-11", "2027-03-10", "2027-04-13", "2027-05-12", "2027-06-10",
           "2027-07-14", "2027-08-11", "2027-09-14", "2027-10-14", "2027-11-10", "2027-12-10"]
BLS_NFP = ["2026-12-04", "2027-01-08", "2027-02-05", "2027-03-05", "2027-04-02", "2027-05-07", "2027-06-04",
           "2027-07-02", "2027-08-06", "2027-09-03", "2027-10-08", "2027-11-05", "2027-12-03"]

# برنامه رسمی BEA (bea.gov/news/schedule؛ ساعت ۰۸:۳۰ شرق آمریکا) — PCE و GDP در یک روز منتشر می‌شن؛ تأیید ۲۰۲۶-۱۲-۰۲
BEA_PCE_GDP = ["2026-12-23", "2027-01-28", "2027-02-25", "2027-03-31", "2027-04-29", "2027-05-27", "2027-06-25",
               "2027-07-29", "2027-08-25", "2027-09-30", "2027-10-28", "2027-11-24", "2027-12-22"]


def _bls_tehran(day):
    """ساعت ۰۸:۳۰ نیویورک به وقت تهران (با احتساب ساعت تابستانی آمریکا)."""
    from zoneinfo import ZoneInfo
    d = datetime.fromisoformat(day).replace(hour=8, minute=30, tzinfo=ZoneInfo("America/New_York"))
    return d.astimezone(ZoneInfo("Asia/Tehran")).strftime("%H:%M") + " تهران"


def calendar(now):
    """رویدادهای دوره‌ای (تاریخ دقیق رسمی رو چک کن)."""
    ev = []
    for lst, title in ((BLS_CPI, "گزارش تورم CPI آمریکا (BLS)"), (BLS_NFP, "گزارش اشتغال NFP آمریکا (BLS)")):
        for bd in lst:
            if 0 <= (datetime.fromisoformat(bd).date() - now.date()).days <= 45:
                ev.append({"date": bd, "title": title, "market": "macro", "time": _bls_tehran(bd)})
    for bd in BEA_PCE_GDP:
        if 0 <= (datetime.fromisoformat(bd).date() - now.date()).days <= 45:
            ev.append({"date": bd, "title": "تورم PCE و رشد GDP آمریکا (BEA)", "market": "macro", "time": _bls_tehran(bd)})
    for fd in FOMC_DECISIONS:
        if 0 <= (datetime.fromisoformat(fd).date() - now.date()).days <= 45:
            ev.append({"date": fd, "title": "تصمیم نرخ بهره فدرال رزرو (FOMC)", "market": "macro", "time": "۲۲:۳۰ تهران"})
    for d in range(0, 21):
        day = (now + timedelta(days=d)).date()
        wd = day.weekday()  # Mon=0
        if wd == 2:
            ev.append({"date": day.isoformat(), "title": "گزارش هفتگی ذخایر نفت آمریکا (EIA)", "market": "oil", "time": "۱۹:۰۰ تهران"})
        if wd == 4:
            ev.append({"date": day.isoformat(), "title": "تعداد دکل‌های حفاری Baker Hughes", "market": "oil", "time": "۲۱:۳۰ تهران"})
            ev.append({"date": day.isoformat(), "title": "گزارش COT (موقعیت بزرگ‌ها در آتی)", "market": "gold", "time": "۰۰:۰۰ تهران"})
        if day.day == 1:
            ev.append({"date": day.isoformat(), "title": "بکاپ ماهانه رادار", "market": "app"})
    return ev


def econ_calendar(now, state=None):
    """رویدادهای مهم اقتصادی USD/نفت با تاریخ واقعی (ForexFactory JSON رایگان)؛ در خطا لیست خالی."""
    import re, requests
    from datetime import datetime, timezone, timedelta as td
    import time as _t
    out = []
    c = (state or {}).get("econ_cal") or {}
    if c.get("data") and _t.time() - c.get("ts", 0) < 3 * 3600:
        return c["data"]
    try:
        r = requests.get("https://nfs.faireconomy.media/ff_calendar_thisweek.json", timeout=20, headers={"User-Agent": "Mozilla/5.0"})
        data = r.json()
    except Exception:
        return c.get("data") or out
    teh = timezone(td(hours=3, minutes=30))
    for x in data if isinstance(data, list) else []:
        try:
            if x.get("impact") != "High" and "OPEC" not in str(x.get("title", "")):
                continue
            if x.get("country") not in ("USD", "All"):
                continue
            ds = str(x.get("date", ""))
            try:
                dt = datetime.fromisoformat(ds)
            except Exception:
                m = re.search(r"(\d{4}-\d{2}-\d{2}) (\d{1,2}):(\d{2}) (AM|PM)", ds)
                if not m:
                    continue
                h = int(m.group(2)) % 12 + (12 if m.group(4) == "PM" else 0)
                dt = datetime.fromisoformat(m.group(1)).replace(hour=h, minute=int(m.group(3)), tzinfo=teh)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            t = dt.astimezone(teh)
            out.append({"date": t.date().isoformat(), "title": str(x["title"]) + " (آمریکا)", "market": "macro",
                        "time": t.strftime("%H:%M") + " تهران",
                        "forecast": x.get("forecast") or None, "previous": x.get("previous") or None})
        except Exception:
            continue
    if state is not None and out:
        state["econ_cal"] = {"ts": _t.time(), "data": out}
    return out


NEWS_TAGS = [
    ("فد/نرخ بهره", ("fed ", "federal reserve", "fomc", "powell", "rate cut", "rate hike", "interest rate")),
    ("تورم/اقتصاد", ("inflation", "cpi", "pce", "jobs report", "payroll", "gdp", "recession", "unemployment")),
    ("هک/امنیت", ("hack", "exploit", "stolen", "breach", "drained")),
    ("تحریم/جنگ", ("sanction", "war ", "missile", "iran", "israel", "ukraine", "russia", "tariff")),
    ("ETF", ("etf",)),
    ("قانون‌گذاری", ("sec ", "lawsuit", "regulat", "ban ", "congress", "senate", "bill ")),
    ("سود شرکت‌ها", ("earnings", "revenue", "guidance", "quarterly")),
    ("نفت/انرژی", ("oil", "opec", "crude", "brent")),
    ("طلا", ("gold",)),
]


def news_tags(title):
    t = " " + (title or "").lower() + " "
    return [name for name, kws in NEWS_TAGS if any(k in t for k in kws)][:3]


def _news_key(title):
    import re
    w = [x for x in re.findall(r"[a-z0-9\u0600-\u06ff]+", (title or "").lower()) if len(x) > 3]
    return set(w)


SOURCE_TIER = {"reuters": 3, "bloomberg": 3, "wsj": 3, "cnbc": 3, "fed": 3, "sec": 3, "coindesk": 2, "cointelegraph": 2,
               "decrypt": 2, "marketwatch": 2, "yahoo": 2}


def source_tier(name):
    n = (name or "").lower()
    for k, v in SOURCE_TIER.items():
        if k in n:
            return v
    return 1


def news_items(feeds, get_feed_items, kind):
    out = []
    keys = []
    for f in feeds:
        if f.get("kind", "news") != kind:
            continue
        items = get_feed_items(f["url"]) or []
        for t, l in items[:4]:
            k = _news_key(t)
            dup = False
            for o in keys:
                if k and o and len(k & o) / max(1, min(len(k), len(o))) >= 0.7:
                    dup = True
                    break
            if dup:
                o_item = out[keys.index(o)]
                if f["name"] != o_item["source"] and f["name"] not in o_item.setdefault("also", []):
                    o_item["also"].append(f["name"])
                continue
            keys.append(k)
            item = {"title": t, "link": l, "source": f["name"], "tier": source_tier(f["name"])}
            if kind == "news":
                tg = news_tags(t)
                if tg:
                    item["tags"] = tg
            out.append(item)
    return out[:20]
