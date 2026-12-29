"""منابع پول هوشمند رایگان (بدون کلید API):
کنگره (Capitol Trades / Quiver)، صندوق‌ها (Dataroma)، ETF کریپتو (Farside)،
نهنگ‌ها (کانال عمومی Whale Alert در تلگرام)، آزادسازی توکن (DefiLlama).
هر تابع در صورت خطا None برمی‌گرداند تا فرانت «ناموجود» نشان دهد.
"""
import re, json, html, time
from datetime import datetime, timezone, timedelta
import requests

UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      "Accept-Language": "en-US,en;q=0.9"}
TEHRAN = timezone(timedelta(hours=3, minutes=30))
T = 20


def _get(url, **kw):
    r = requests.get(url, headers=UA, timeout=T, **kw)
    r.raise_for_status()
    return r


def _txt(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s.replace("<br/>", "\n").replace("<br>", "\n"))).strip()


def _iso(dt):
    return dt.astimezone(TEHRAN).isoformat(timespec="minutes")


def _parse_time(s):
    """ISO یا قالب‌هایی مثل 'Sat 2026-11-28 3:30 PM (UTC+03:30)'"""
    s = (s or "").strip()
    try:
        d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except Exception:
        pass
    m = re.search(r"(\d{4}-\d{2}-\d{2}) (\d{1,2}:\d{2} [AP]M) \(UTC([+-]\d{2}):(\d{2})\)", s)
    if m:
        sign = -1 if m.group(3).startswith("-") else 1
        tz = timezone(sign * timedelta(hours=abs(int(m.group(3))), minutes=int(m.group(4))))
        return datetime.strptime(m.group(1) + " " + m.group(2), "%Y-%m-%d %I:%M %p").replace(tzinfo=tz)
    return None


def _usd(v):
    v = float(v)
    for d, u in ((1e9, "B"), (1e6, "M"), (1e3, "K")):
        if abs(v) >= d:
            x = v / d
            return f"${x:.1f}{u}" if x < 10 else f"${x:.0f}{u}"
    return f"${v:.0f}"


# ---------------- کنگره ----------------
BUCKETS = [(1e3, 15e3), (15e3, 50e3), (50e3, 100e3), (100e3, 250e3), (250e3, 500e3), (500e3, 1e6),
           (1e6, 5e6), (5e6, 25e6), (25e6, 50e6)]


def _bucket(v):
    k = lambda x: f"{x/1e6:g}M" if x >= 1e6 else f"{x/1e3:g}K"
    for lo, hi in BUCKETS:
        if v <= hi:
            return f"${k(lo)}–${k(hi)}"
    return "$50M+"


def congress_capitol(limit=12):
    d = _get("https://bff.capitoltrades.com/trades?pageSize=100&page=1").json()
    out, seen = [], set()
    for t in d.get("data", []):
        typ = {"buy": "خرید", "sell": "فروش"}.get(t.get("txType"))
        tick = ((t.get("asset") or {}).get("assetTicker") or "").split(":")[0]
        if not typ or not tick:
            continue
        p = t.get("politician") or {}
        key = (p.get("lastName"), tick, typ)
        mem = p.get("lastName")
        if key in seen or sum(1 for o in out if o["_m"] == mem) >= 3:
            continue
        seen.add(key)
        pub = _parse_time(t.get("pubDate"))
        out.append({"date": t.get("txDate"), "member": f"{p.get('nickname') or p.get('firstName','')} {p.get('lastName','')}".strip(),
                    "party": {"democrat": "D", "republican": "R"}.get(p.get("party"), "I"), "ticker": tick, "type": typ,
                    "amount": _bucket(t.get("value") or 0), "chamber": "سنا" if t.get("chamber") == "senate" else "مجلس نمایندگان",
                    "filed": t.get("filingDate"), "time": _iso(pub) if pub else t.get("filingDate"),
                    "link": f"https://www.capitoltrades.com/trades/{t.get('_txId')}", "_m": mem})
        if len(out) >= limit:
            break
    for o in out:
        o.pop("_m", None)
    return out


def congress_quiver(limit=12):
    h = _get("https://www.quiverquant.com/congresstrading/").text
    m = re.search(r"recentTradesData\s*=\s*(\[.*?\]);", h, re.S)
    rows = json.loads(m.group(1).replace("'", '"')) if m else []
    out = []
    for r in rows:
        typ = "خرید" if r[3].startswith("Purchase") else "فروش" if r[3].startswith("Sale") else None
        if not typ:
            continue
        out.append({"date": r[9][:10], "member": r[5], "party": r[7], "ticker": r[0], "type": typ,
                    "amount": r[4].replace(" - ", "–").replace(",001", "K").replace(",000", "K"), "filed": r[8][:10],
                    "time": r[8][:10], "link": "https://www.quiverquant.com/congresstrading/"})
        if len(out) >= limit:
            break
    return out


def congress():
    for f in (congress_capitol, congress_quiver):
        try:
            r = f()
            if r:
                return r
        except Exception as e:
            print("congress", f.__name__, e)
    return None


# ---------------- صندوق‌ها (13F) ----------------
FAMOUS = ["Warren Buffett", "Bill Ackman", "Michael Burry", "Seth Klarman", "Li Lu", "Mohnish Pabrai", "David Tepper",
          "Carl Icahn", "Stanley Druckenmiller", "Howard Marks", "Chuck Akre", "Terry Smith", "Bill Nygren", "Prem Watsa",
          "Guy Spier", "Chris Hohn", "David Einhorn", "Dan Loeb", "Tom Russo", "Glenn Greenberg", "Polen", "Francis Chou"]
MOVE = {"Buy": "خرید جدید", "Add": "افزایش", "Reduce": "کاهش", "Sell": "فروش کامل"}


def funds(limit=12):
    try:
        h = _get("https://www.dataroma.com/m/allact.php?typ=a").text
        body = h[h.find('<table id="grid"'):]
        body = body[:body.find("</table>")]
        res = []
        for row in re.findall(r"<tr>(.*?)</tr>", body, re.S):
            fm = re.search(r'class="firm"><a[^>]*>(.*?)</a>', row, re.S)
            pm = re.search(r'class="period">(.*?)</td>', row, re.S)
            if not fm:
                continue
            firm = _txt(fm.group(1))
            mgr, _, fund = firm.partition(" - ")
            best = None
            for tick, info in re.findall(r'<a class="(?:buy|sell)"[^>]*>(.*?)</a>\s*<div>(.*?)</div>', row, re.S):
                parts = [x.strip() for x in _txt(info).split("\n")]
                if len(parts) < 3:
                    continue
                act = parts[1].split()[0]
                pct = re.search(r"([-\d.]+)%", parts[1])
                cp = re.search(r"([\d.]+)%", parts[2])
                cpv = float(cp.group(1)) if cp else 0
                if best is None or cpv > best[0]:
                    best = (cpv, _txt(tick), act, pct.group(1) if pct else None)
            if not best or best[2] not in MOVE:
                continue
            cpv, tick, act, pct = best
            note = _fa(f"{cpv:.1f}".replace(".", "٫")) + "٪ سبد"
            if act in ("Add", "Reduce") and pct:
                note = _fa(f"{abs(float(pct)):.0f}") + f"٪ {'افزایش' if act == 'Add' else 'کاهش'} سهم · " + note
            fam = next((i for i, n in enumerate(FAMOUS) if n.lower() in firm.lower()), 999)
            res.append((fam, -cpv, {"manager": mgr.strip(), "fund": (fund or mgr).strip(), "quarter": _txt(pm.group(1)) if pm else "",
                                    "move": MOVE[act], "ticker": tick, "note": note,
                                    "link": "https://www.dataroma.com/m/allact.php?typ=a"}))
        res.sort(key=lambda x: (x[0], x[1]))
        return [r[2] for r in res[:limit]] or None
    except Exception as e:
        print("dataroma", e)
        return None


# ---------------- جریان ETF ----------------
def _farside(asset, n=6):
    h = _get(f"https://farside.co.uk/{asset.lower()}/").text
    t = max(re.findall(r"<table[^>]*>(.*?)</table>", h, re.S), key=len)
    out = []
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", t, re.S):
        c = [_txt(x) for x in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, re.S)]
        if len(c) < 3:
            continue
        try:
            d = datetime.strptime(c[0], "%d %b %Y").date().isoformat()
        except ValueError:
            continue
        v = c[-1].replace(",", "")
        if not re.fullmatch(r"\(?-?[\d.]+\)?", v):
            continue
        out.append({"date": d, "asset": asset, "net_musd": round(-float(v.strip("()")) if v.startswith("(") else float(v), 1)})
    return out[-n:][::-1]


def crypto_etf():
    res = []
    for a in ("BTC", "ETH"):
        try:
            res += _farside(a)
        except Exception as e:
            print("farside", a, e)
    return res or None


# ---------------- نهنگ‌ها ----------------
EXCH = ["binance", "coinbase", "kraken", "okx", "okex", "bitfinex", "bybit", "htx", "huobi", "kucoin", "gemini", "bitstamp",
        "upbit", "bithumb", "gate", "mexc", "bitget", "crypto.com", "robinhood", "deribit", "bitmex", "poloniex"]
STABLE = {"USDT", "USDC", "DAI", "FDUSD", "PYUSD", "TUSD", "USD1", "USDE"}


def _who(s):
    s = s.strip().lstrip("#").strip()
    if s.lower().startswith("unknown"):
        return "کیف ناشناس"
    return s.replace("#", "")


def whales(limit=10):
    try:
        h = _get("https://t.me/s/whale_alert_io").text
        out = []
        for blk in h.split('class="tgme_widget_message_wrap')[1:]:
            tm = re.search(r'<time[^>]*datetime="([^"]+)"', blk)
            tx = re.search(r'<div class="tgme_widget_message_text[^"]*"[^>]*>(.*?)</div>', blk, re.S)
            if not (tm and tx):
                continue
            text = _txt(tx.group(1))
            m = re.search(r"([\d,.]+)\s+\$?#?([A-Za-z0-9]+)\s+\(([\d,.]+)\s+USD\)\s+transferred from (.+?) to (.+?)(?:\n|$)", text)
            if not m:
                continue
            amt, sym, usd, src, dst = m.groups()
            sym = sym.upper()
            dt = _parse_time(tm.group(1))
            s_ex = any(x in src.lower() for x in EXCH)
            d_ex = any(x in dst.lower() for x in EXCH)
            if sym in STABLE:
                dirn = "up" if d_ex and not s_ex else "down" if s_ex and not d_ex else "neu"
            else:
                dirn = "down" if d_ex and not s_ex else "up" if s_ex and not d_ex else "neu"
            lk = re.search(r'href="(https://whale-alert\.io/[^"]+)"', blk)
            out.append({"time": _iso(dt) if dt else tm.group(1), "asset": sym, "amount": f"{amt} {sym}",
                        "usd": _usd(float(usd.replace(",", ""))), "from": _who(src), "to": _who(dst), "dir": dirn,
                        "link": lk.group(1) if lk else "https://t.me/whale_alert_io"})
        return out[::-1][:limit] or None
    except Exception as e:
        print("whales", e)
        return None


# ---------------- آزادسازی توکن ----------------
def unlocks(limit=8, days=30, min_usd=5e6):
    try:
        h = _get("https://defillama.com/unlocks").text
        m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', h, re.S)
        data = json.loads(m.group(1))["props"]["pageProps"]["data"]
        now = time.time()
        res = []
        for p in data:
            ev = p.get("nextEvent") or {}
            ts, n = ev.get("date"), ev.get("toUnlock")
            price = p.get("tPrice") or ((p.get("tokenPrice") or [{}])[0].get("price"))
            if not ts or not n or not price or not (now <= ts <= now + days * 86400):
                continue
            usd = n * price
            if usd < min_usd:
                continue
            sym = ((p.get("tokenPrice") or [{}])[0].get("symbol") or p.get("name", "")).upper()
            amt = f"{n/1e9:.2f}B" if n >= 1e9 else f"{n/1e6:.1f}M" if n >= 1e6 else f"{n/1e3:.0f}K"
            pct = ev.get("proportion")
            if pct is None and p.get("circSupply"):
                pct = n / p["circSupply"]
            res.append({"date": datetime.fromtimestamp(ts, TEHRAN).date().isoformat(), "token": sym, "name": p.get("name"),
                        "amount": f"{amt} {sym}", "pct_supply": round((pct or 0) * 100, 1), "usd": _usd(usd),
                        "link": f"https://defillama.com/unlocks/{p['protocolSlug']}" if p.get("protocolSlug") else "https://defillama.com/unlocks"})
        res.sort(key=lambda x: x["date"])
        return res[:limit] or None
    except Exception as e:
        print("unlocks", e)
        return None


# ---------------- فید یکپارچه ----------------
def _fa(x):
    return str(x).translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹"))


def _date_iso(d, hour=12):
    try:
        return datetime.fromisoformat(d[:10]).replace(hour=hour, tzinfo=TEHRAN).isoformat(timespec="minutes")
    except Exception:
        return d


def signals(insiders, cong, wh, etf, fnd, limit=20):
    s = []
    for i in (insiders or [])[:6]:
        s.append({"time": _date_iso(i.get("date", "")), "source": "SEC", "sym": i.get("ticker"),
                  "title": f"خرید خوشه‌ای {_fa(i.get('insiders',''))} مدیر {i.get('company','')} ({i.get('value','')})", "dir": "up",
                  "link": f"http://openinsider.com/{i.get('ticker','')}"})
    for c in (cong or [])[:7]:
        s.append({"time": c.get("time") or _date_iso(c.get("filed") or c["date"]), "source": "کنگره", "sym": c["ticker"],
                  "title": f"{c['type']} {c['amount']} توسط {c['member']} ({c['party']})", "dir": "up" if c["type"] == "خرید" else "down",
                  "link": c.get("link")})
    for w in [w for w in (wh or []) if w["dir"] != "neu"][:3] + [w for w in (wh or []) if w["dir"] == "neu"][:1]:
        s.append({"time": w["time"], "source": "آن‌چین", "sym": w["asset"],
                  "title": f"انتقال {w['amount']} ({w['usd']}) از {w['from']} به {w['to']}",
                  "dir": w["dir"] if w["dir"] in ("up", "down") else None, "link": w.get("link")})
    for a in ("BTC", "ETH"):
        e = next((x for x in (etf or []) if x["asset"] == a), None)
        if e:
            v = e["net_musd"]
            s.append({"time": _date_iso(e["date"], 23), "source": "ETF", "sym": a,
                      "title": f"{'ورود' if v >= 0 else 'خروج'} خالص {abs(v):,.1f} میلیون دلار {'به' if v >= 0 else 'از'} ETFهای {'بیت‌کوین' if a == 'BTC' else 'اتریوم'}",
                      "dir": "up" if v >= 0 else "down", "link": f"https://farside.co.uk/{a.lower()}/"})
    s = [x for x in s if x.get("time")]
    s.sort(key=lambda x: _parse_time(x["time"]) or datetime(1970, 1, 1, tzinfo=timezone.utc), reverse=True)
    return s[:limit]


MACRO_SERIES = [
    ("T10Y2Y", "شیب منحنی بازده (۱۰س−۲س)", "٪", "هشدار رکود اگر منفی"),
    ("DGS10", "بازده اوراق ۱۰ساله آمریکا", "٪", "هزینه‌ی پول؛ بالا = فشار روی سهام و طلا"),
    ("DFII10", "بازده واقعی ۱۰ساله", "٪", "دشمن طلا؛ بالا = فشار روی طلا"),
    ("T10YIE", "تورم مورد انتظار ۱۰ساله", "٪", "بالا = بازار تورم بیشتر می‌بیند؛ به نفع طلا"),
    ("DTWEXBGS", "شاخص گسترده‌ی دلار", "امتیاز", "دلار قوی = فشار روی طلا و کریپتو"),
    ("DCOILBRENTEU", "نفت برنت (FRED)", "$", "روزانه؛ با تاخیر چند روزه"),
    ("ICSA", "درخواست‌های بیمه‌ی بیکاری (هفتگی)", "نفر", "افزایش پایدار = ضعف بازار کار"),
    ("BAMLH0A0HYM2", "اسپرد اوراق پرریسک", "٪", "بالا = ترس اعتباری"),
    ("UNRATE", "نرخ بیکاری", "٪", "ماهانه"),
    ("WALCL", "ترازنامه‌ی فدرال رزرو", "میلیون$", "رشد = نقدینگی بیشتر"),
    ("M2SL", "حجم پول M2", "میلیارد$", "ماهانه"),
]


def macro():
    """داشبورد کلان از FRED (CSV رایگان بدون کلید)؛ هر سری مستقل است."""
    out = []
    for sid, name, unit, note in MACRO_SERIES:
        try:
            r = requests.get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}&cosd=2025-01-01", headers={"User-Agent": "curl/8.5.0"}, timeout=15)
            r.raise_for_status()
            rows = [l.split(",") for l in r.text.strip().splitlines()[1:]]
            rows = [(d, float(v)) for d, v in rows if v not in ("", ".")]
            if len(rows) < 3:
                continue
            last, prev = rows[-1], rows[-2]
            ago = rows[-22] if len(rows) > 22 else rows[0]
            out.append({"id": sid, "name": name, "unit": unit, "note": note, "date": last[0], "value": last[1],
                        "chg": round(last[1] - prev[1], 3), "chg_period": round(last[1] - ago[1], 3),
                        "spark": [v for _, v in rows[-40:]]})
        except Exception:
            continue
    try:  # عرضه‌ی کل استیبل‌کوین‌ها (DefiLlama، رایگان)
        r = requests.get("https://stablecoins.llama.fi/stablecoins?includePrices=false", headers={"User-Agent": "curl/8.5.0"}, timeout=20)
        r.raise_for_status()
        pa = [a for a in r.json()["peggedAssets"] if a.get("pegType") == "peggedUSD"]
        g = lambda k: sum((a.get(k) or {}).get("peggedUSD") or 0 for a in pa) / 1e9
        now, d1, w1, m1 = g("circulating"), g("circulatingPrevDay"), g("circulatingPrevWeek"), g("circulatingPrevMonth")
        if now > 0 and m1 > 0:
            out.append({"id": "STABLES", "nopct": True, "name": "عرضه‌ی استیبل‌کوین‌ها", "unit": "میلیارد$", "note": "افزایش = نقدینگی تازه آماده‌ی ورود به کریپتو",
                        "date": datetime.now(timezone.utc).strftime("%Y-%m-%d"), "value": round(now, 1),
                        "chg": round(now - d1, 2), "chg_period": round(now - m1, 2),
                        "spark": [round(m1, 1), round(w1, 1), round(d1, 1), round(now, 1)]})
    except Exception:
        pass
    try:  # TVL کل دیفای (DefiLlama، رایگان)
        r = requests.get("https://api.llama.fi/v2/historicalChainTvl", headers={"User-Agent": "curl/8.5.0"}, timeout=20)
        r.raise_for_status()
        h = [(datetime.fromtimestamp(x["date"], timezone.utc).strftime("%Y-%m-%d"), x["tvl"] / 1e9) for x in r.json() if x.get("tvl")]
        if len(h) > 35:
            out.append({"id": "DEFITVL", "nopct": True, "name": "ارزش قفل‌شده در دیفای (TVL)", "unit": "میلیارد$", "note": "رشد = ورود سرمایه به پروتکل‌های دیفای",
                        "date": h[-1][0], "value": round(h[-1][1], 1), "chg": round(h[-1][1] - h[-2][1], 2),
                        "chg_period": round(h[-1][1] - h[-31][1], 2), "spark": [round(v, 1) for _, v in h[-40:]]})
    except Exception:
        pass
    for ch, fa in (("Ethereum", "اتریوم"), ("Solana", "سولانا"), ("Base", "بیس"), ("Tron", "ترون")):  # TVL هر چین (DefiLlama)
        try:
            r = requests.get(f"https://api.llama.fi/v2/historicalChainTvl/{ch}", headers={"User-Agent": "curl/8.5.0"}, timeout=20)
            r.raise_for_status()
            h = [(datetime.fromtimestamp(x["date"], timezone.utc).strftime("%Y-%m-%d"), x["tvl"] / 1e9) for x in r.json() if x.get("tvl")]
            if len(h) > 35:
                out.append({"id": "TVL_" + ch.upper(), "nopct": True, "name": f"TVL شبکه {fa}", "unit": "میلیارد$", "note": "رشد = ورود سرمایه به دیفای این شبکه",
                            "date": h[-1][0], "value": round(h[-1][1], 2), "chg": round(h[-1][1] - h[-2][1], 3),
                            "chg_period": round(h[-1][1] - h[-31][1], 2), "spark": [round(v, 2) for _, v in h[-40:]]})
        except Exception:
            pass
    try:  # دامیننس بیت‌کوین (CoinGecko، رایگان)
        g = requests.get("https://api.coingecko.com/api/v3/global", headers=UA, timeout=20).json()["data"]
        dom = g["market_cap_percentage"]["btc"]
        out.append({"id": "BTCDOM", "name": "دامیننس بیت‌کوین", "unit": "٪", "note": "افزایش = پول از آلت‌کوین‌ها به بیت‌کوین می‌رود",
                    "date": datetime.now(timezone.utc).strftime("%Y-%m-%d"), "value": round(dom, 2),
                    "chg": 0, "chg_period": None, "spark": [round(dom, 2)] * 2})
    except Exception:
        pass
    try:  # ساختار زمانی VIX (CBOE، رایگان): VIX/VIX3M بالای ۱ = ترس کوتاه‌مدت بیشتر از میان‌مدت
        def _cb(n):
            t = requests.get(f"https://cdn.cboe.com/api/global/us_indices/daily_prices/{n}_History.csv", headers=UA, timeout=20).text.strip().splitlines()[1:]
            rows = [l.split(",") for l in t if l.count(",") >= 4]
            return [(datetime.strptime(r[0], "%m/%d/%Y").strftime("%Y-%m-%d"), float(r[4])) for r in rows][-45:]
        v, v3 = _cb("VIX"), _cb("VIX3M")
        d3 = dict(v3)
        pairs = [(d, a, d3[d]) for d, a in v if d in d3 and d3[d] > 0]
        if len(pairs) > 22:
            d, a, b = pairs[-1]
            sp = [round(x / y, 3) for _, x, y in pairs[-40:]]
            out.append({"id": "VIX", "name": "شاخص ترس VIX", "unit": "نقطه", "nopct": True, "note": "بالای ۲۵ = ترس بالا؛ زیر ۱۵ = آرام", "date": d, "value": a,
                        "chg": round(a - pairs[-2][1], 2), "chg_period": round(a - pairs[-22][1], 2), "spark": [x for _, x, _ in pairs[-40:]]})
            out.append({"id": "VIXTS", "name": "ساختار زمانی VIX (VIX÷VIX3M)", "unit": "نسبت", "nopct": True, "note": "بالای ۱ = ترس حاد (اغلب نزدیک کف بازار)؛ زیر ۰٫۸ = آرامش زیاد", "date": d,
                        "value": round(a / b, 3), "chg": round(sp[-1] - sp[-2], 3), "chg_period": round(sp[-1] - sp[-22], 3), "spark": sp})
    except Exception:
        pass
    return out or None


def earnings(days=10, top=12):
    """گزارش سود ۱۰ روز آینده‌ی بزرگ‌ترین شرکت‌ها (Nasdaq، رایگان)."""
    out, ok = [], False
    for i in range(days):
        d = (datetime.now(timezone.utc) + timedelta(days=i)).date()
        if d.weekday() >= 5:
            continue
        try:
            r = requests.get(f"https://api.nasdaq.com/api/calendar/earnings?date={d.isoformat()}", headers={"User-Agent": "Mozilla/5.0"}, timeout=15)
            rows = (r.json().get("data") or {}).get("rows") or []
            ok = True
        except Exception:
            continue
        day = []
        for x in rows:
            try:
                cap = float(re.sub(r"[^0-9.]", "", x.get("marketCap") or "") or 0)
            except Exception:
                cap = 0
            if cap >= 5e10:
                day.append({"date": d.isoformat(), "symbol": x.get("symbol"), "name": x.get("name"), "cap_b": round(cap / 1e9),
                            "eps": x.get("epsForecast") or None, "time": {"time-pre-market": "قبل از بازار", "time-after-hours": "بعد از بازار"}.get(x.get("time"))})
        out += sorted(day, key=lambda e: -e["cap_b"])[:top]
    return out if ok else None


DIV_SYMS = ["KO", "PEP", "JNJ", "PG", "MCD", "WMT", "XOM", "CVX", "ABBV", "MMM", "O", "T", "VZ", "IBM", "CAT", "HD", "JPM", "MSFT", "AAPL", "AVGO", "SCHD", "VYM", "JEPI", "SPYD"]


def dividends():
    """سود نقدی سهم‌های سودده: بازده، رشد ۵ ساله، سال‌های متوالی افزایش، آخرین پرداخت (Yahoo chart events)."""
    out = []
    for sym in DIV_SYMS:
        try:
            r = requests.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}?range=10y&interval=1mo&events=div", headers={"User-Agent": "Mozilla/5.0"}, timeout=15)
            res = r.json()["chart"]["result"][0]
            divs = sorted((res.get("events") or {}).get("dividends", {}).values(), key=lambda d: d["date"])
            price = res["meta"].get("regularMarketPrice")
            if len(divs) < 4 or not price:
                continue
            by_year = {}
            for d in divs:
                y = datetime.fromtimestamp(d["date"], timezone.utc).year
                by_year[y] = by_year.get(y, 0) + d["amount"]
            cur = datetime.now(timezone.utc).year
            years = sorted(y for y in by_year if y < cur)
            streak = 0
            for a, b in zip(years[-2::-1], years[:0:-1]):
                if by_year[b] > by_year[a] * 1.0001:
                    streak += 1
                else:
                    break
            ttm = sum(d["amount"] for d in divs[-4:]) if len(divs) >= 4 else None
            n = len(divs[-12:])
            freq = 4 if len(divs) >= 8 and (divs[-1]["date"] - divs[-5]["date"]) < 400 * 86400 else 12 if len(divs) >= 20 and (divs[-1]["date"] - divs[-13]["date"]) < 400 * 86400 else 1
            ttm = sum(d["amount"] for d in divs[-freq:])
            g5 = None
            if len(years) >= 6 and by_year[years[-6]] > 0:
                g5 = round(((by_year[years[-1]] / by_year[years[-6]]) ** 0.2 - 1) * 100, 1)
            last = divs[-1]
            out.append({"symbol": sym, "price": round(price, 2), "yield": round(100 * ttm / price, 2), "annual": round(ttm, 3), "g5": g5, "streak": streak,
                        "last_amount": round(last["amount"], 4), "last_date": datetime.fromtimestamp(last["date"], timezone.utc).date().isoformat(), "freq": freq})
        except Exception:
            continue
    return sorted(out, key=lambda x: -x["yield"]) or None


SI_SYMS = ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "AMD", "PLTR", "COIN", "MSTR", "GME", "AMC", "SMCI", "RIVN"]


def short_interest():
    """شورت‌اینترست سهم‌های پرمعامله (Nasdaq، دو بار در ماه)؛ روز تا پوشش و تغییر نسبت به دوره‌ی قبل."""
    out = []
    for sym in SI_SYMS:
        try:
            r = requests.get(f"https://api.nasdaq.com/api/quote/{sym}/short-interest?assetclass=stocks", headers={"User-Agent": "Mozilla/5.0"}, timeout=15)
            rows = (((r.json().get("data") or {}).get("shortInterestTable") or {}).get("rows")) or []
            if len(rows) < 2:
                continue
            a, b = (float(re.sub(r"[^0-9.]", "", x["interest"]) or 0) for x in rows[:2])
            out.append({"symbol": sym, "date": rows[0]["settlementDate"], "shares_m": round(a / 1e6, 1), "dtc": round(float(rows[0].get("daysToCover") or 0), 1),
                        "chg": round((a / b - 1) * 100, 1) if b else None})
        except Exception:
            continue
    return sorted(out, key=lambda x: -x["dtc"]) if len(out) >= 5 else None


ANALYST_SYMS = ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "AMD", "AVGO", "NFLX", "JPM", "COIN", "PLTR", "MSTR"]


def analysts():
    """اجماع تحلیلگران (Nasdaq): هدف قیمتی، توزیع خرید/نگه‌دار/فروش، و EPS فصل بعد با تعداد بازبینی‌ها."""
    out = []
    for sym in ANALYST_SYMS:
        try:
            r = requests.get(f"https://api.nasdaq.com/api/analyst/{sym}/targetprice", headers={"User-Agent": "Mozilla/5.0"}, timeout=15)
            c = (r.json().get("data") or {}).get("consensusOverview") or {}
            if not c.get("priceTarget"):
                continue
            item = {"symbol": sym, "target": c["priceTarget"], "low": c.get("lowPriceTarget"), "high": c.get("highPriceTarget"),
                    "buy": c.get("buy"), "hold": c.get("hold"), "sell": c.get("sell"), "eps_up": None, "eps_down": None}
            try:
                e = requests.get(f"https://api.nasdaq.com/api/analyst/{sym}/earnings-forecast", headers={"User-Agent": "Mozilla/5.0"}, timeout=15)
                row = (((e.json().get("data") or {}).get("quarterlyForecast") or {}).get("rows") or [None])[0]
                if row:
                    item.update({"eps_up": row.get("up"), "eps_down": row.get("down"), "eps_next": row.get("consensusEPSForecast")})
            except Exception:
                pass
            out.append(item)
        except Exception:
            continue
    return out if len(out) >= 5 else None


DERIV = [("BTC", "بیت‌کوین"), ("ETH", "اتریوم"), ("SOL", "سولانا"), ("XRP", "ریپل"), ("DOGE", "دوج"), ("BNB", "بایننس‌کوین")]


def derivatives():
    """مشتقات کریپتو (OKX عمومی): نرخ فاندینگ سالانه، اوپن‌اینترست دلاری و نسبت لانگ/شورت."""
    out = []
    for sym, fa_name in DERIV:
        try:
            inst = f"{sym}-USDT-SWAP"
            fr = requests.get("https://www.okx.com/api/v5/public/funding-rate", params={"instId": inst}, headers=UA, timeout=15).json()["data"][0]
            oi = requests.get("https://www.okx.com/api/v5/public/open-interest", params={"instType": "SWAP", "instId": inst}, headers=UA, timeout=15).json()["data"][0]
            ls = None
            try:
                ccy = requests.get("https://www.okx.com/api/v5/rubik/stat/contracts/long-short-account-ratio", params={"ccy": sym, "period": "1H"}, headers=UA, timeout=15).json()["data"]
                ls = round(float(ccy[0][1]), 2)
            except Exception:
                pass
            liq_l = liq_s = None
            try:
                ct = float(requests.get("https://www.okx.com/api/v5/public/instruments", params={"instType": "SWAP", "instId": inst}, headers=UA, timeout=15).json()["data"][0]["ctVal"])
                ld = requests.get("https://www.okx.com/api/v5/public/liquidation-orders", params={"instType": "SWAP", "uly": f"{sym}-USDT", "state": "filled"}, headers=UA, timeout=15).json()["data"]
                liq_l = liq_s = 0.0
                for blk in ld:
                    for d in blk.get("details", []):
                        usd = float(d["sz"]) * ct * float(d["bkPx"])
                        if d.get("posSide") == "long":
                            liq_l += usd
                        else:
                            liq_s += usd
                liq_l, liq_s = round(liq_l / 1e6, 2), round(liq_s / 1e6, 2)
            except Exception:
                liq_l = liq_s = None
            rate = float(fr["fundingRate"])
            out.append({"symbol": sym, "name": fa_name, "liq_long_m": liq_l, "liq_short_m": liq_s, "funding_pct": round(rate * 100, 4), "funding_apr": round(rate * 3 * 365 * 100, 1),
                        "oi_usd_m": round(float(oi["oiUsd"]) / 1e6, 0), "ls": ls})
        except Exception:
            continue
    return out if len(out) >= 3 else None


def dvol():
    """شاخص نوسان ضمنی کریپتو (Deribit DVOL، عمومی): مقدار فعلی، تغییر ۷ روزه و صدک ۹۰ روزه."""
    out = []
    now_ms = int(time.time() * 1000)
    for cur, nm in (("BTC", "بیت‌کوین"), ("ETH", "اتریوم")):
        try:
            r = requests.get("https://www.deribit.com/api/v2/public/get_volatility_index_data",
                             params={"currency": cur, "resolution": 86400, "start_timestamp": now_ms - 100 * 86400 * 1000, "end_timestamp": now_ms}, headers=UA, timeout=20).json()["result"]["data"]
            cl = [float(x[4]) for x in r if x and x[4]]
            if len(cl) < 30:
                continue
            c = cl[-1]
            out.append({"symbol": cur, "name": nm, "dvol": round(c, 1), "chg_7d": round(c - cl[-8], 1) if len(cl) > 8 else None,
                        "pctile": round(100 * sum(1 for v in cl if v <= c) / len(cl)), "spark": [round(v, 1) for v in cl[-30:]]})
        except Exception:
            continue
    return out or None


def onchain():
    """آنچین رایگان (CoinMetrics community): MVRV بیت‌کوین و اتریوم با صدک ۴ ساله."""
    out = []
    for a, nm in (("btc", "بیت‌کوین"), ("eth", "اتریوم")):
        try:
            r = requests.get("https://community-api.coinmetrics.io/v4/timeseries/asset-metrics",
                             params={"assets": a, "metrics": "CapMVRVCur", "frequency": "1d", "page_size": 1500, "paging_from": "end"}, headers=UA, timeout=25).json()["data"]
            vals = [float(x["CapMVRVCur"]) for x in r if x.get("CapMVRVCur")]
            if len(vals) < 200:
                continue
            cur = vals[-1]
            pct = round(100 * sum(1 for v in vals if v <= cur) / len(vals))
            zone = "ارزان (زیر قیمت تحقق‌یافته)" if cur < 1 else "منطقه‌ی داغ" if cur > 3 else "میانه"
            nf7 = nf30 = None
            try:
                fr = requests.get("https://community-api.coinmetrics.io/v4/timeseries/asset-metrics",
                                  params={"assets": a, "metrics": "FlowInExNtv,FlowOutExNtv", "frequency": "1d", "page_size": 31, "paging_from": "end"}, headers=UA, timeout=25).json()["data"]
                nets = [float(x["FlowInExNtv"]) - float(x["FlowOutExNtv"]) for x in fr if x.get("FlowInExNtv") and x.get("FlowOutExNtv")]
                if len(nets) >= 8:
                    nf7, nf30 = round(sum(nets[-7:])), round(sum(nets[-30:]))
            except Exception:
                pass
            out.append({"symbol": a.upper(), "name": nm, "netflow_7d": nf7, "netflow_30d": nf30, "mvrv": round(cur, 2), "chg_30d": round((cur / vals[-31] - 1) * 100, 1) if len(vals) > 31 else None,
                        "pctile": pct, "zone": zone, "spark": [round(v, 3) for v in vals[-120::4]]})
        except Exception:
            continue
    return out or None


COT = [("088691", "طلا"), ("084691", "نقره"), ("067651", "نفت WTI"), ("085692", "مس"), ("023651", "گاز طبیعی")]


def cot():
    """موقعیت‌های هفتگی COT (CFTC، سازمان‌های عمومی): خالص مدیران پول (Managed Money) و صدک ۳ ساله."""
    out = []
    for code, name in COT:
        try:
            rows = requests.get("https://publicreporting.cftc.gov/resource/72hh-3qpy.json", params={
                "$limit": 160, "$where": f"cftc_contract_market_code='{code}'", "$order": "report_date_as_yyyy_mm_dd DESC",
                "$select": "report_date_as_yyyy_mm_dd,open_interest_all,m_money_positions_long_all,m_money_positions_short_all"}, headers=UA, timeout=25).json()
            nets = [(r["report_date_as_yyyy_mm_dd"][:10], float(r["m_money_positions_long_all"]) - float(r["m_money_positions_short_all"]), float(r["open_interest_all"])) for r in rows]
            if len(nets) < 20:
                continue
            cur = nets[0][1]
            vals = [n[1] for n in nets]
            pct = round(100 * sum(1 for v in vals if v <= cur) / len(vals))
            out.append({"name": name, "date": nets[0][0], "net": int(cur), "net_pct_oi": round(100 * cur / nets[0][2], 1),
                        "chg_w": int(cur - nets[1][1]), "pctile": pct, "weeks": len(vals), "spark": [int(v) for v in vals[:26][::-1]]})
        except Exception:
            continue
    return out if len(out) >= 2 else None


EIA = [("WCESTUS1", "نفت خام تجاری آمریکا"), ("W_EPC0_SAX_YCUOK_MBBL", "نفت خام کاشینگ"), ("WGTSTUS1", "بنزین آمریکا")]


def eia_stocks():
    """موجودی هفتگی نفت و بنزین آمریکا (EIA): تغییر هفتگی و صدک ۵ ساله."""
    out = []
    for sid, name in EIA:
        try:
            h = requests.get(f"https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s={sid}&f=W", headers=UA, timeout=25).text
            pts = []
            for r in re.findall(r"<tr[^>]*>(.*?)</tr>", h, re.S | re.I):
                c = [re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", x).replace("&nbsp;", " ")).strip() for x in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", r, re.S | re.I)]
                m = re.match(r"(\d{4})-", c[0]) if c else None
                if not m:
                    continue
                for i in range(1, len(c) - 1, 2):
                    d, v = c[i], c[i + 1].replace(",", "")
                    if re.match(r"\d\d/\d\d$", d) and re.match(r"-?\d+(\.\d+)?$", v):
                        pts.append((f"{m.group(1)}-{d[:2]}-{d[3:]}", float(v)))
            pts.sort()
            if len(pts) < 60:
                continue
            vals = [p[1] for p in pts[-260:]]
            cur = vals[-1]
            out.append({"name": name, "date": pts[-1][0], "level": round(cur / 1000, 1), "chg_w": round((cur - vals[-2]) / 1000, 1),
                        "pctile": round(100 * sum(1 for v in vals if v <= cur) / len(vals)), "spark": [round(v / 1000, 1) for v in vals[-26:]]})
        except Exception:
            continue
    return out if len(out) >= 2 else None


def gld_holdings():
    """ذخیره‌ی طلای صندوق SPDR GLD (تن) با تغییر ۱ و ۴ هفته و صدک ۵ ساله."""
    try:
        import io, openpyxl
        from datetime import datetime
        r = requests.get("https://api.spdrgoldshares.com/api/v1/historical-archive?exchange=NYSE&lang=en&product=gld", headers=UA, timeout=60)
        wb = openpyxl.load_workbook(io.BytesIO(r.content), data_only=True, read_only=True)
        ws = wb["US GLD Historical Archive"]
        pts = []
        for row in ws.iter_rows(min_row=2, values_only=True):
            try:
                pts.append((datetime.strptime(str(row[0]), "%d-%b-%Y").date().isoformat(), float(row[9]), float(row[1])))
            except Exception:
                continue
        pts.sort()
        if len(pts) < 300:
            return None
        t = [p[1] for p in pts]
        cur = t[-1]
        yr = t[-1260:]
        return {"date": pts[-1][0], "tonnes": round(cur, 1), "price": pts[-1][2], "chg_1w": round(cur - t[-6], 1), "chg_4w": round(cur - t[-21], 1),
                "pctile": round(100 * sum(1 for v in yr if v <= cur) / len(yr)), "spark": [round(v, 1) for v in t[-130::5]]}
    except Exception:
        return None


ST_SYMS = ["NVDA", "TSLA", "AAPL", "MSFT", "AMD", "PLTR", "COIN", "MSTR", "GME", "BTC.X", "ETH.X", "SOL.X"]


def stocktwits():
    """احساسات معامله‌گران خرد (StockTwits، عمومی): نسبت صعودی به نزولی در ۳۰ پیام آخر هر نماد."""
    out = []
    for sym in ST_SYMS:
        try:
            r = requests.get(f"https://api.stocktwits.com/api/2/streams/symbol/{sym}.json", headers=UA, timeout=15).json()
            bull = bear = 0
            for m in r.get("messages") or []:
                b = ((m.get("entities") or {}).get("sentiment") or {}).get("basic")
                bull += b == "Bullish"
                bear += b == "Bearish"
            n = bull + bear
            if n < 5:
                continue
            out.append({"symbol": sym.replace(".X", ""), "bull_pct": round(bull / n * 100), "n": n, "title": (r.get("symbol") or {}).get("title") or sym})
        except Exception:
            continue
    return sorted(out, key=lambda x: -x["bull_pct"]) if len(out) >= 4 else None


TG_CH = [("tradingview_persian", "تریدینگ‌ویو فارسی"), ("arzdigital", "ارز دیجیتال")]
TG_COINS = {"BTC": ["بیت کوین", "بیت‌کوین", "bitcoin", "#btc", "btc"], "ETH": ["اتریوم", "ethereum", "#eth", "eth"],
            "SOL": ["سولانا", "solana", "#sol"], "XRP": ["ریپل", "xrp"], "DOGE": ["دوج", "dogecoin", "doge"],
            "TON": ["تون کوین", "toncoin", "#ton"], "GOLD": ["طلا", "gold", "انس"], "USDT": ["تتر", "usdt"]}
TG_BULL = ["صعود", "رشد", "سبز", "پامپ", "جهش", "رکورد", "bullish", "pump", "اوج", "خرید", "بهبود"]
TG_BEAR = ["نزول", "ریزش", "سقوط", "قرمز", "افت", "کاهش", "bearish", "dump", "هک", "فروش", "اصلاح"]
TG_PUMP = ["پامپ", "pump", "۱۰۰٪", "100%", "x10", "جهش", "ترکید", "moon", "گم نشو"]


def tg_sentiment(limit=40):
    """احساسات کانال‌های عمومی تلگرام فارسی (صفحه‌ی عمومی t.me/s): شمارش کلمات صعودی/نزولی، ذکر ارزها و هشدار پامپ."""
    chans, coins, pump = [], {k: {"coin": k, "n": 0, "bull": 0, "bear": 0} for k in TG_COINS}, []
    for ch, name in TG_CH:
        try:
            h = _get(f"https://t.me/s/{ch}").text
            posts = []
            for blk in h.split('class="tgme_widget_message_wrap')[1:]:
                tx = re.search(r'<div class="tgme_widget_message_text[^"]*"[^>]*>(.*?)</div>', blk, re.S)
                if tx:
                    posts.append(_txt(tx.group(1)).lower())
            posts = posts[-limit:]
            if len(posts) < 5:
                continue
            bu = be = 0
            for p in posts:
                b = sum(w in p for w in TG_BULL)
                r = sum(w in p for w in TG_BEAR)
                bu += b > r
                be += r > b
                for k, ws in TG_COINS.items():
                    if any(w in p for w in ws):
                        c = coins[k]
                        c["n"] += 1
                        c["bull"] += b > r
                        c["bear"] += r > b
                if sum(w in p for w in TG_PUMP) >= 2:
                    pump.append({"channel": name, "text": p[:90]})
            chans.append({"name": name, "n": len(posts), "bull": bu, "bear": be})
        except Exception as e:
            print("tg_sentiment", ch, e)
    if not chans:
        return None
    cl = sorted([c for c in coins.values() if c["n"] >= 2], key=lambda c: -c["n"])
    return {"channels": chans, "coins": cl, "pump": pump[:5]}


def fed_press(limit=6):
    """بیانیه‌های سیاست پولی فدرال رزرو (RSS رسمی)؛ عنوان انگلیسی با تاریخ."""
    try:
        import xml.etree.ElementTree as ET
        from email.utils import parsedate_to_datetime
        out = []
        for feed in ("press_monetary", "press_all"):
            r = requests.get(f"https://www.federalreserve.gov/feeds/{feed}.xml", headers=UA, timeout=15)
            for it in ET.fromstring(r.content).iter("item"):
                t = (it.findtext("title") or "").strip()
                try:
                    d = parsedate_to_datetime(it.findtext("pubDate")).date().isoformat()
                except Exception:
                    continue
                if t and not any(o["title"] == t for o in out):
                    out.append({"title": t, "date": d, "url": (it.findtext("link") or "").strip(), "monetary": feed == "press_monetary"})
        out.sort(key=lambda x: (not x["monetary"], x["date"]), reverse=False)
        mon = sorted([o for o in out if o["monetary"]], key=lambda x: x["date"], reverse=True)[:3]
        oth = sorted([o for o in out if not o["monetary"]], key=lambda x: x["date"], reverse=True)[:limit - len(mon)]
        res = mon + oth
        return res or None
    except Exception:
        return None


SECTORS = [("XLK", "فناوری"), ("XLF", "مالی"), ("XLE", "انرژی"), ("XLV", "سلامت"), ("XLY", "مصرفی غیرضروری"), ("XLP", "کالای اساسی"),
           ("XLI", "صنعتی"), ("XLB", "مواد"), ("XLU", "خدمات شهری"), ("XLRE", "املاک"), ("XLC", "ارتباطات")]


def sectors():
    """نقشه‌ی بخش‌های S&P (ETFهای SPDR): بازده ۱ روز/۵ روز/۱ ماه و موقعیت نسبت به MA50؛ پهنای بازار = سهم بخش‌های بالای MA50."""
    out = []
    for sym, fa_name in SECTORS:
        try:
            r = requests.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}", params={"range": "6mo", "interval": "1d"}, headers=UA, timeout=15)
            c = [x for x in r.json()["chart"]["result"][0]["indicators"]["quote"][0]["close"] if x]
            if len(c) < 50:
                continue
            ma50 = sum(c[-50:]) / 50
            out.append({"symbol": sym, "name": fa_name, "price": round(c[-1], 2),
                        "d1": round((c[-1] / c[-2] - 1) * 100, 2), "d5": round((c[-1] / c[-6] - 1) * 100, 2),
                        "m1": round((c[-1] / c[-22] - 1) * 100, 2), "above_ma50": c[-1] > ma50})
        except Exception:
            continue
    if len(out) < 6:
        return None
    return {"items": out, "breadth": round(100 * sum(1 for x in out if x["above_ma50"]) / len(out))}


UNIVERSE = ["AAPL","MSFT","NVDA","GOOGL","AMZN","META","TSLA","AVGO","BRK-B","JPM","V","MA","UNH","XOM","LLY","COST","WMT","NFLX","AMD","ORCL","CRM","ADBE","BAC","KO","PEP","DIS","INTC","PLTR","COIN","MSTR","MU","UBER","QCOM","CVX","PFE","T","NKE","BA","SHOP","SOFI"]


WATCH = []  # نمادهای اضافه‌ی کاربر (از /watch در ربات؛ radar.py پر می‌کند)


def universe():
    """اسنپ‌شات تکنیکال سهام بزرگ (Yahoo chart v8): قیمت، بازده، RSI، موقعیت در دامنه ۵۲ هفته، نسبت به MA200."""
    from engine import rsi
    out = []
    for sym in UNIVERSE + [w for w in WATCH if w not in UNIVERSE]:
        try:
            r = requests.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}", params={"range": "1y", "interval": "1d"}, headers=UA, timeout=15)
            c = [x for x in r.json()["chart"]["result"][0]["indicators"]["quote"][0]["close"] if x]
            if len(c) < 200:
                continue
            hi, lo = max(c), min(c)
            out.append({"symbol": sym, "price": round(c[-1], 2), "d1": round((c[-1] / c[-2] - 1) * 100, 2),
                        "m1": round((c[-1] / c[-22] - 1) * 100, 1), "m3": round((c[-1] / c[-64] - 1) * 100, 1),
                        "rsi": round(rsi(c) or 0), "pos52": round(100 * (c[-1] - lo) / (hi - lo)) if hi > lo else None,
                        "above_ma200": c[-1] > sum(c[-200:]) / 200})
        except Exception:
            continue
    return out if len(out) >= 15 else None


def screener():
    """اسکرینر سهام آمریکا: ۳۰۰ شرکت بزرگ از TradingView scanner (غیررسمی، رایگان)."""
    body = {"filter": [{"left": "market_cap_basic", "operation": "greater", "right": 5e9}, {"left": "type", "operation": "equal", "right": "stock"}],
            "columns": ["name", "close", "change", "market_cap_basic", "price_earnings_ttm", "RSI", "sector", "Perf.1M", "Perf.Y", "price_52_week_high", "price_52_week_low", "dividend_yield_recent", "SMA50", "SMA200"],
            "sort": {"sortBy": "market_cap_basic", "sortOrder": "desc"}, "range": [0, 500]}
    try:
        r = requests.post("https://scanner.tradingview.com/america/scan", json=body, headers=UA, timeout=25).json()
    except Exception:
        return None
    out = []
    for row in r.get("data") or []:
        d = row.get("d") or []
        if len(d) < 12 or not d[0] or d[1] is None:
            continue
        def n(i, k=1):
            return round(d[i], k) if isinstance(d[i], (int, float)) else None
        hi, lo = d[9], d[10]
        pos = round(100 * (d[1] - lo) / (hi - lo)) if isinstance(hi, (int, float)) and isinstance(lo, (int, float)) and hi > lo else None
        out.append({"symbol": d[0], "price": n(1, 2), "d1": n(2, 2), "mcap_b": n(3, 0) and round(d[3] / 1e9), "pe": n(4), "rsi": n(5, 0),
                    "sector": d[6], "m1": n(7), "y1": n(8), "pos52": pos, "div": n(11, 2),
                    "a50": (d[1] > d[12]) if len(d) > 12 and isinstance(d[12], (int, float)) else None,
                    "a200": (d[1] > d[13]) if len(d) > 13 and isinstance(d[13], (int, float)) else None})
    return out if len(out) >= 100 else None


SEC_UA = {"User-Agent": "RadarSarmaye personal zackisnothere@gmail.com"}


def fundamentals():
    """بنیادی سهام بزرگ از SEC XBRL (سالانه 10-K): درآمد، رشد، حاشیه‌ی سود، جریان نقد آزاد."""
    try:
        tk = requests.get("https://www.sec.gov/files/company_tickers.json", headers=SEC_UA, timeout=20).json()
    except Exception:
        return None
    cik = {v["ticker"].upper(): v["cik_str"] for v in tk.values()}
    def annual(g, names):
        best = None
        for n in names:
            rows = [x for x in g.get(n, {}).get("units", {}).get("USD", []) if x.get("fp") == "FY" and x.get("form") == "10-K" and x.get("start") and x.get("end") and 330 <= (datetime.fromisoformat(x["end"]) - datetime.fromisoformat(x["start"])).days <= 380]
            d = {}
            for x in rows:
                d[x["end"]] = x["val"]
            if len(d) >= 2 and (best is None or max(d) > best[-1][0]):
                best = sorted(d.items())
        return best
    def latest(g, names):
        best = None
        for n in names:
            rows = [x for x in g.get(n, {}).get("units", {}).get("USD", []) if not x.get("start") and x.get("end")]
            if rows:
                r = max(rows, key=lambda x: x["end"])
                if best is None or r["end"] > best[0]:
                    best = (r["end"], r["val"])
        return best if best and best[0] >= (datetime.now() - timedelta(days=500)).strftime("%Y-%m-%d") else None
    out = []
    for sym in UNIVERSE + [w for w in WATCH if w not in UNIVERSE]:
        c = cik.get(sym.replace("-B", "").upper() if sym != "BRK-B" else "BRK-B") or cik.get(sym.replace("-", "."))
        if not c:
            continue
        try:
            allf = requests.get(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{int(c):010d}.json", headers=SEC_UA, timeout=25).json()["facts"]
            g = allf["us-gaap"]
            sh = None
            try:
                shr = sorted((x["end"], x["val"]) for x in allf["dei"]["EntityCommonStockSharesOutstanding"]["units"]["shares"])
                sh = shr[-1][1]
            except Exception:
                pass
            rev = annual(g, ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet"])
            ni = annual(g, ["NetIncomeLoss"])
            cfo = annual(g, ["NetCashProvidedByUsedInOperatingActivities"])
            cap = annual(g, ["PaymentsToAcquirePropertyPlantAndEquipment"])
            opi = annual(g, ["OperatingIncomeLoss"])
            da = annual(g, ["DepreciationDepletionAndAmortization", "DepreciationAndAmortization", "DepreciationAmortizationAndAccretionNet"])
            debt = latest(g, ["LongTermDebt", "LongTermDebtNoncurrent"])
            cash = latest(g, ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsAndShortTermInvestments"])
            if not rev or rev[-1][0] < (datetime.now() - timedelta(days=600)).strftime("%Y-%m-%d"):
                continue
            r1, r0 = rev[-1][1], rev[-2][1]
            row = {"symbol": sym, "fy": rev[-1][0][:4], "rev_b": round(r1 / 1e9, 1), "rev_g": round((r1 / r0 - 1) * 100, 1) if r0 > 0 else None,
                   "margin": round(ni[-1][1] / r1 * 100, 1) if ni and ni[-1][0] == rev[-1][0] and r1 > 0 else None,
                   "ni_b": round(ni[-1][1] / 1e9, 1) if ni and ni[-1][0] == rev[-1][0] else None,
                   "shares_b": round(sh / 1e9, 3) if sh else None,
                   "ebitda_b": round((opi[-1][1] + da[-1][1]) / 1e9, 1) if opi and da and opi[-1][0] == rev[-1][0] and da[-1][0] == rev[-1][0] else None,
                   "net_debt_b": round((debt[1] - (cash[1] if cash else 0)) / 1e9, 1) if debt else None,
                   "rev_hist": [round(v / 1e9, 1) for _, v in rev[-10:]],
                   "ni_hist": [round(v / 1e9, 1) for _, v in ni[-10:]] if ni and ni[-1][0] == rev[-1][0] else None,
                   "fcf_b": round((cfo[-1][1] - (cap[-1][1] if cap and cap[-1][0] == cfo[-1][0] else 0)) / 1e9, 1) if cfo else None}
            out.append(row)
        except Exception:
            continue
        time.sleep(0.15)
    return out if len(out) >= 15 else None


def cryptomap():
    """نقشه‌ی ۳۰ کریپتوی برتر (CoinGecko): بازده ۲۴ساعته و ۷روزه، ارزش بازار."""
    try:
        r = requests.get("https://api.coingecko.com/api/v3/coins/markets", params={"vs_currency": "usd", "order": "market_cap_desc", "per_page": 30, "page": 1, "price_change_percentage": "24h,7d"}, headers=UA, timeout=20)
        out = []
        for x in r.json():
            if x.get("current_price") is None:
                continue
            out.append({"symbol": (x.get("symbol") or "").upper(), "price": x["current_price"], "mcap_b": round((x.get("market_cap") or 0) / 1e9, 1),
                        "d1": None if x.get("price_change_percentage_24h") is None else round(x["price_change_percentage_24h"], 2),
                        "d7": None if x.get("price_change_percentage_7d_in_currency") is None else round(x["price_change_percentage_7d_in_currency"], 2)})
        if len(out) < 15:
            return None
        return {"items": out, "up_pct": round(100 * sum(1 for i in out if (i["d1"] or 0) > 0) / len(out))}
    except Exception:
        return None


_T0 = [None]


def _timed(fn, limit=25):
    """اجرای یک منبع با سقف زمان؛ اگر آویزان شد None برمی‌گردد تا کل اجرا قفل نشود."""
    import threading, time as _t
    if _T0[0] is None:
        _T0[0] = _t.time()
    if _t.time() - _T0[0] > 240:  # بودجه‌ی کل منابع کند
        return None
    box = {}
    def run():
        try:
            box["v"] = fn()
        except Exception:
            box["v"] = None
    t = threading.Thread(target=run, daemon=True)
    t.start()
    t.join(limit)
    return box.get("v") if not t.is_alive() else None


def collect(state, insiders, health):
    """هر ساعت یک‌بار منابع کند؛ نهنگ‌ها هر اجرا. اگر منبعی شکست بخورد، داده‌ی ساعت قبل حفظ می‌شود."""
    now = datetime.now(TEHRAN)
    hour = now.strftime("%Y-%m-%dT%H")
    cache = state.get("feeds") or {}
    if state.get("feeds_hour") != hour or not cache:
        for key, fn, hname in (("congress", congress, "Capitol Trades"), ("funds", funds, "Dataroma"),
                               ("etf", crypto_etf, "Farside"), ("unlocks", unlocks, "DefiLlama"), ("macro", macro, "FRED"), ("earnings", earnings, "Nasdaq"), ("sectors", sectors, "Yahoo Sectors"), ("cryptomap", cryptomap, "CoinGecko Map"), ("short_interest", short_interest, "Nasdaq SI"), ("dividends", dividends, "Yahoo Dividends"), ("derivs", derivatives, "OKX"), ("social", stocktwits, "StockTwits"), ("tgsent", tg_sentiment, "Telegram FA"), ("fed", fed_press, "Fed"), ("universe", universe, "Yahoo Universe"), ("screener", screener, "TV Screener"), ("fundamentals", fundamentals, "SEC XBRL"), ("analysts", analysts, "Nasdaq Analysts"), ("cot", cot, "CFTC COT"), ("eia", eia_stocks, "EIA"), ("gld", gld_holdings, "GLD"), ("onchain", onchain, "CoinMetrics"), ("dvol", dvol, "Deribit")):
            v = _timed(fn)
            health[hname] = v is not None
            if v is not None:
                cache[key] = v
            elif key in cache and (now.timestamp() - cache.setdefault(key + "_ts", now.timestamp())) > 30 * 3600:
                cache[key] = None  # داده‌ی کهنه‌تر از ۳۰ ساعت را نشان نده؛ قبلاً مقایسه‌ی متنی تاریخ باعث پاک شدن کش با هر خطای لحظه‌ای می‌شد
            if v is not None:
                cache[key + "_at"] = now.isoformat(timespec="minutes")
                cache[key + "_ts"] = now.timestamp()
        state["feeds_hour"] = hour
    else:
        for hname in ("Capitol Trades", "Dataroma", "Farside", "DefiLlama", "FRED", "Nasdaq", "Yahoo Sectors", "CoinGecko Map", "Nasdaq SI", "OKX", "StockTwits", "Fed", "Yahoo Universe", "SEC XBRL", "Nasdaq Analysts", "CFTC COT", "EIA", "CoinMetrics", "Deribit"):
            k = {"Capitol Trades": "congress", "Dataroma": "funds", "Farside": "etf", "DefiLlama": "unlocks", "FRED": "macro", "Nasdaq": "earnings", "Yahoo Sectors": "sectors", "CoinGecko Map": "cryptomap", "Nasdaq SI": "short_interest", "Yahoo Dividends": "dividends", "OKX": "derivs", "StockTwits": "social", "Fed": "fed", "Yahoo Universe": "universe", "TV Screener": "screener", "SEC XBRL": "fundamentals", "Nasdaq Analysts": "analysts", "CFTC COT": "cot", "EIA": "eia", "GLD": "gld"}[hname]
            health[hname] = cache.get(k) is not None
    wh = _timed(whales)
    health["Whale Alert"] = wh is not None
    if wh is not None:
        cache["whales"] = wh
    state["feeds"] = cache
    etf = cache.get("etf")
    cf = None
    if etf or cache.get("whales"):
        cf = {"asof": max((e["date"] for e in etf), default=None) if etf else None, "etf": etf or [], "whales": cache.get("whales") or []}
    return {
        "congress": cache.get("congress") or [],
        "funds": cache.get("funds") or [],
        "crypto_flows": cf,
        "unlocks": cache.get("unlocks") or [],
        "macro": cache.get("macro") or [],
        "fed": cache.get("fed") or [],
        "universe": cache.get("universe") or [],
        "screener": cache.get("screener") or [],
        "fundamentals": cache.get("fundamentals") or [],
        "analysts": cache.get("analysts") or [],
        "cot": cache.get("cot") or [],
        "eia": cache.get("eia") or [],
        "gld": cache.get("gld"),
        "onchain": cache.get("onchain") or [],
        "dvol": cache.get("dvol") or [],
        "earnings": cache.get("earnings") or [],
        "sectors": cache.get("sectors"),
        "cryptomap": cache.get("cryptomap"),
        "short_interest": cache.get("short_interest") or [],
        "dividends": cache.get("dividends") or [],
        "derivs": cache.get("derivs") or [],
        "social": cache.get("social") or [],
        "tgsent": cache.get("tgsent"),
        "signals": signals(insiders, cache.get("congress"), cache.get("whales"), etf, cache.get("funds")),
    }
