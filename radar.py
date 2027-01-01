#!/usr/bin/env python3
"""رادار سرمایه - نسخه ۱
اجرا:  python radar.py check   (قیمت‌ها، آلارم‌ها، دستورات ربات)
       python radar.py digest  (خلاصه صبح)
متغیرهای محیطی: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
"""
import json, os, re, sys, time, html
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
import requests, yaml
import engine
import feeds

ROOT = os.path.dirname(os.path.abspath(__file__))
CFG = yaml.safe_load(open(os.path.join(ROOT, "config.yml"), encoding="utf-8"))
STATE_PATH = os.path.join(ROOT, "state.json")
TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "")
CHAT_ID = str(os.environ.get("TELEGRAM_CHAT_ID", ""))
API = f"https://api.telegram.org/bot{TOKEN}"
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36"}
TEHRAN = timezone(timedelta(hours=3, minutes=30))
FA_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")


# ---------------- ابزارها ----------------
def fa(x):
    return str(x).translate(FA_DIGITS)


def fmt_price(p):
    if p is None:
        return "ناموجود"
    if p >= 1000:
        s = f"{p:,.0f}"
    elif p >= 1:
        s = f"{p:,.2f}"
    else:
        s = f"{p:.4f}"
    return fa(s).replace(",", "٬")


def fmt_pct(c):
    if c is None:
        return "ناموجود"
    arrow = "🟢 ▲" if c >= 0 else "🔴 ▼"
    return f"{arrow} {fa(f'{abs(c):.2f}')}٪"


def load_state():
    try:
        return json.load(open(STATE_PATH, encoding="utf-8"))
    except Exception:
        return {}


def save_state(s):
    json.dump(s, open(STATE_PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


def tg(method, **params):
    if not TOKEN:
        print("[no token]", method, params.get("text", "")[:200])
        return {}
    try:
        r = requests.post(f"{API}/{method}", json=params, timeout=20)
        return r.json()
    except Exception as e:
        print("telegram error", e)
        return {}


def send(text, buttons=None):
    p = dict(chat_id=CHAT_ID, text=text, parse_mode="HTML", disable_web_page_preview=True)
    if buttons:
        p["reply_markup"] = {"inline_keyboard": buttons}
    return tg("sendMessage", **p)


STATE_REF = {}


def notify(text, buttons=None, big=False):
    """پیام‌ها در «اعلان‌ها»ی اپ ثبت می‌شن؛ هر تغییر شدید (حرکت شدید، سیگنال جدید، تغییر ترس و طمع، آلارم) به تلگرام هم می‌ره (خواسته مسیح، ۷ دی ۱۴۰۵)."""
    st = STATE_REF.get("s")
    if st is not None:
        import re as _re
        inbox = st.setdefault("inbox", [])
        inbox.insert(0, {"time": datetime.now(TEHRAN).isoformat(timespec="minutes"),
                         "text": _re.sub(r"<[^>]+>", "", text), "big": big})
        st["inbox"] = inbox[:60]
    if big:
        send(text, buttons)


def chart_btn(sym):
    a = CFG["assets"].get(sym, {})
    tv = a.get("chart")
    if not tv:
        return None
    return [[{"text": "📈 نمودار", "url": f"https://www.tradingview.com/chart/?symbol={tv}"}]]


# ---------------- منابع داده ----------------
def get_prices():
    """{sym: {price, chg24}}  - داده ناموجود = None (هیچ‌وقت صفر نمی‌شه)"""
    out, health = {}, {}
    assets = CFG["assets"]
    ids = {a["id"]: s for s, a in assets.items() if a["type"] == "crypto"}
    try:
        r = requests.get("https://api.coingecko.com/api/v3/simple/price",
                         params={"ids": ",".join(ids), "vs_currencies": "usd", "include_24hr_change": "true"},
                         timeout=20).json()
        for cid, sym in ids.items():
            if cid in r:
                out[sym] = {"price": r[cid]["usd"], "chg": r[cid].get("usd_24h_change")}
        health["CoinGecko"] = True
    except Exception as e:
        health["CoinGecko"] = False
        print("coingecko", e)
    yok = True
    for sym, a in assets.items():
        if a["type"] != "yahoo":
            continue
        try:
            r = requests.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{a['id']}",
                             params={"range": "1mo", "interval": "1d"}, headers=UA, timeout=20).json()
            m = r["chart"]["result"][0]["meta"]
            p, prev = m.get("regularMarketPrice"), m.get("chartPreviousClose")
            closes = [c for c in r["chart"]["result"][0]["indicators"]["quote"][0]["close"] if c]
            if len(closes) >= 2:
                prev = closes[-2]
            out[sym] = {"price": p, "chg": (p / prev - 1) * 100 if p and prev else None}
        except Exception as e:
            yok = False
            print("yahoo", sym, e)
    health["Yahoo"] = yok
    return out, health


def get_fng():
    try:
        d = requests.get("https://api.alternative.me/fng/?limit=2", timeout=15).json()["data"]
        return int(d[0]["value"]), int(d[1]["value"])
    except Exception:
        return None, None


FNG_FA = [(25, "ترس شدید"), (45, "ترس"), (55, "خنثی"), (75, "طمع"), (101, "طمع شدید")]


def fng_label(v):
    if v is None:
        return "ناموجود"
    for lim, lab in FNG_FA:
        if v < lim:
            return lab


def get_cluster_buys(limit=5):
    """خریدهای خوشه‌ای مدیران از openinsider"""
    try:
        h = requests.get("http://openinsider.com/latest-cluster-buys", headers=UA, timeout=25).text
        tbl = h[h.find('class="tinytable"'):]
        tbl = tbl[:tbl.find("</table>")]
        rows = re.findall(r"<tr[^>]*>(.*?)</tr>", tbl, re.S)[1:]
        res = []
        for row in rows:
            cells = [html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
            if len(cells) < 13:
                continue
            res.append({"date": cells[2][:10], "ticker": cells[3].split(">")[-1].strip(), "company": cells[4], "insiders": cells[6],
                        "price": cells[8], "value": cells[12]})
            if len(res) >= limit:
                break
        return res
    except Exception as e:
        print("openinsider", e)
        return None


def get_feed_items(url):
    try:
        x = requests.get(url, headers=UA, timeout=20).content
        root = ET.fromstring(x)
        items = []
        for it in root.iter():
            tag = it.tag.split("}")[-1]
            if tag in ("item", "entry"):
                title = link = None
                for ch in it:
                    t = ch.tag.split("}")[-1]
                    if t == "title":
                        title = (ch.text or "").strip()
                    elif t == "link":
                        link = ch.get("href") or (ch.text or "").strip()
                        if ch.get("rel") not in (None, "alternate"):
                            link = link if t == "link" and ch.get("rel") == "alternate" else link
                    elif t == "guid" and not link:
                        link = (ch.text or "").strip()
                if title and link:
                    items.append((title, link))
        return items[:5]
    except Exception as e:
        print("feed", url, e)
        return None


# ---------------- دستورات ربات ----------------
HELP = (
    "<b>رادار سرمایه</b> 📡\n\n"
    "/prices — قیمت همه دارایی‌ها\n"
    "/p BTC — قیمت یک دارایی\n"
    "/add BTC above 70000 — آلارم بالای قیمت\n"
    "/add GOLD below 3000 — آلارم زیر قیمت\n"
    "/alert NVDA rsi above 70 — آلارم سفارشی (price/rsi/ma/pct) روی هر سهام یا ارز\n"
    "/alerts — لیست آلارم‌ها\n"
    "/del 2 — حذف آلارم شماره ۲\n"
    "/watch NET — افزودن یک سهام/ETF آمریکایی به لیست پایش (تکنیکال در تب تقویم)\n"
    "/unwatch NET — حذف از لیست پایش\n"
    "/watchlist — لیست پایش\n"
    "/digest — خلاصه همین الان\n"
    "/insiders — آخرین خرید خوشه‌ای مدیران\n\n"
    "نمادها: " + "، ".join(CFG["assets"].keys()) +
    "\n\n⚠️ این‌ها سیگنال‌اند، نه توصیه خرید و فروش."
)


def handle_commands(state, prices):
    off = state.get("tg_offset", 0)
    r = tg("getUpdates", offset=off, timeout=0)
    for u in r.get("result", []):
        state["tg_offset"] = u["update_id"] + 1
        m = u.get("message") or {}
        if str(m.get("chat", {}).get("id")) != CHAT_ID:
            continue  # فقط صاحب ربات
        t = (m.get("text") or "").strip()
        parts = t.split()
        cmd = parts[0].split("@")[0].lower() if parts else ""
        alerts = state.setdefault("alerts", [])
        if cmd in ("/start", "/help"):
            send(HELP)
        elif cmd == "/prices":
            send(prices_text(prices))
        elif cmd == "/p" and len(parts) > 1:
            s = parts[1].upper()
            if s in prices:
                a = CFG["assets"][s]
                send(f"<b>{a['name']}</b> ({s})\n{fmt_price(prices[s]['price'])} دلار  {fmt_pct(prices[s]['chg'])}",
                     chart_btn(s))
            else:
                send("این نماد رو نمی‌شناسم. /help رو ببین.")
        elif cmd == "/add" and len(parts) == 4:
            s, d = parts[1].upper(), parts[2].lower()
            try:
                lvl = float(parts[3].replace(",", ""))
            except ValueError:
                lvl = None
            if s in CFG["assets"] and d in ("above", "below") and lvl:
                alerts.append({"sym": s, "dir": d, "level": lvl})
                send(f"✅ آلارم ثبت شد: {CFG['assets'][s]['name']} {'بالای' if d == 'above' else 'زیر'} {fmt_price(lvl)}")
            else:
                send("فرمت: /add BTC above 70000")
        elif cmd == "/alert":
            from analytics import custom_alerts as ca
            a = ca.parse(parts, CFG["assets"])
            if not a:
                send("فرمت‌ها:\n/alert NVDA price above 250\n/alert NVDA rsi above 70\n/alert AAPL ma below 50 (۲۰/۵۰/۲۰۰)\n/alert BTC pct 8")
            elif len(alerts) >= 40:
                send("سقف ۴۰ آلارم پر است؛ با /del یکی را حذف کن.")
            else:
                a["id"] = int(datetime.now().timestamp())
                alerts.append(a)
                send(f"✅ آلارم ثبت شد: {a['sym']} — {ca.describe(a)}")
        elif cmd == "/alerts":
            if not alerts:
                send("هیچ آلارمی نداری. با /add بساز.")
            else:
                from analytics import custom_alerts as ca
                send("\n".join(f"{fa(i+1)}. {CFG['assets'].get(a['sym'], {}).get('name', a['sym'])} — "
                               + (f"{'بالای' if a['dir']=='above' else 'زیر'} {fmt_price(a['level'])}" if a.get('kind', 'price') == 'price' and a['sym'] in CFG['assets'] else ca.describe(a))
                               for i, a in enumerate(alerts)))
        elif cmd == "/del" and len(parts) == 2 and parts[1].isdigit():
            i = int(parts[1]) - 1
            if 0 <= i < len(alerts):
                alerts.pop(i)
                send("🗑 حذف شد.")
        elif cmd == "/watch" and len(parts) >= 2:
            w = state.setdefault("watch", [])
            added, skipped = [], []
            for raw in parts[1:21]:
                s = raw.upper().strip(",")
                if not re.fullmatch(r"[A-Z]{1,5}([.-][A-Z])?", s):
                    skipped.append(s)
                    continue
                s = s.replace(".", "-")
                if s in w:
                    continue
                if len(w) >= 20:
                    skipped.append(s)
                    continue
                w.append(s)
                added.append(s)
            if added:
                send("✅ به لیست پایش اضافه شد: " + "، ".join(added) + "؛ تکنیکالشان در به‌روزرسانی بعدی تو تب تقویم میاد."
                     + (("\n⚠️ نشد (نامعتبر/سقف ۲۰): " + "، ".join(skipped)) if skipped else ""))
            elif skipped:
                send("نماد نامعتبر یا سقف ۲۰ نماد پر است: " + "، ".join(skipped) + "\nمثال: /watch NET")
            else:
                send("همه از قبل در لیست پایش هستند.")
        elif cmd == "/unwatch" and len(parts) == 2:
            w = state.setdefault("watch", [])
            s = parts[1].upper().replace(".", "-")
            if s in w:
                w.remove(s)
                send("🗑 از لیست پایش حذف شد.")
            else:
                send("توی لیست پایش نبود.")
        elif cmd == "/watchlist":
            send("لیست پایش: " + ("، ".join(state.get("watch", [])) or "خالی — با /watch NET اضافه کن."))
        elif cmd == "/digest":
            send_digest(state, prices)
        elif cmd == "/insiders":
            send(insiders_text())
        elif t:
            send("دستور رو نشناختم. /help")


# ---------------- آلارم‌ها ----------------
def check_alerts(state, prices):
    from analytics import custom_alerts as ca
    alerts = state.setdefault("alerts", [])
    keep = []
    cache = {}
    for a in alerts:
        kind = a.get("kind", "price")
        known = a["sym"] in CFG["assets"]
        p = prices.get(a["sym"], {}).get("price") if known else None
        chg = prices.get(a["sym"], {}).get("chg") if known else None
        closes = None
        if kind in ("rsi", "ma") or not known:
            if a["sym"] not in cache:
                cache[a["sym"]] = ca.fetch(a["sym"]) if len(cache) < 15 else None
            f = cache[a["sym"]]
            if f:
                closes = f["closes"]
                if p is None:
                    p, chg = f["price"], f["chg"]
        if p is None:
            keep.append(a)
            continue
        if ca.evaluate(a, closes, p, chg):
            name = CFG["assets"][a["sym"]]["name"] if known else a["sym"]
            if kind == "price":
                body = (f"قیمت {fmt_price(p)} دلار شد و از سطح {fmt_price(a['level'])} "
                        f"{'بالا رفت' if a['dir']=='above' else 'پایین اومد'}.")
            else:
                body = f"شرط «{ca.describe(a)}» برقرار شد (قیمت {fmt_price(p)} دلار)."
            notify(f"🔔 <b>آلارم — {name}</b>\n{body}", chart_btn(a["sym"]) if known else None, big=True)
        else:
            keep.append(a)
    state["alerts"] = keep

    # حرکت شدید ۲۴ ساعته (هر نماد روزی حداکثر یک بار برای هر جهت - جلوگیری از اسپم)
    today = datetime.now(TEHRAN).strftime("%Y-%m-%d")
    sent = state.setdefault("move_sent", {})
    for s, v in prices.items():
        c = v.get("chg")
        if c is None:
            continue
        lim = CFG["move_alert_pct"][CFG["assets"][s]["type"]]
        if abs(c) >= lim:
            key = f"{s}:{'up' if c > 0 else 'down'}"
            if sent.get(key) != today:
                sent[key] = today
                notify(f"⚡️ <b>حرکت شدید — {CFG['assets'][s]['name']}</b>\n{fmt_price(v['price'])} دلار  {fmt_pct(c)} در ۲۴ ساعت",
                     chart_btn(s), big=abs(c) >= lim)

    # ترس و طمع
    v, _ = get_fng()
    if v is not None:
        zone = "fear" if v <= CFG["fear_greed"]["extreme_fear"] else "greed" if v >= CFG["fear_greed"]["extreme_greed"] else "mid"
        if zone != state.get("fng_zone") and zone != "mid":
            notify(f"🧭 <b>ترس و طمع کریپتو: {fa(v)} ({fng_label(v)})</b>\n"
                 + ("بازار در ترس شدیده؛ تاریخاً گاهی محدوده جمع‌آوری بوده." if zone == "fear"
                    else "بازار در طمع شدیده؛ ریسک اصلاح بالاتره."), big=True)
        state["fng_zone"] = zone


# ---------------- خلاصه‌ها ----------------
def prices_text(prices):
    lines = ["<b>📊 بازارها</b>"]
    for s, a in CFG["assets"].items():
        v = prices.get(s, {})
        lines.append(f"{a['name']}: {fmt_price(v.get('price'))}  {fmt_pct(v.get('chg'))}")
    return "\n".join(lines)


def insiders_text():
    rows = get_cluster_buys()
    if rows is None:
        return "👔 خرید مدیران: ناموجود (منبع در دسترس نبود)"
    if not rows:
        return "👔 خرید خوشه‌ای جدیدی ثبت نشده."
    out = ["<b>👔 آخرین خریدهای خوشه‌ای مدیران (فرم ۴)</b>"]
    for r in rows:
        out.append(f"• <b>{r['ticker']}</b> — {fa(r['insiders'])} مدیر، {r['value']} ({r['date']})")
    out.append('<a href="http://openinsider.com/latest-cluster-buys">منبع: OpenInsider</a>')
    return "\n".join(out)


def send_digest(state, prices):
    now = datetime.now(TEHRAN)
    v, prev = get_fng()
    parts = [f"☀️ <b>خلاصه صبح</b> — {fa(now.strftime('%Y/%m/%d'))}", "", prices_text(prices), "",
             f"🧭 ترس و طمع کریپتو: {fa(v) if v is not None else 'ناموجود'} ({fng_label(v)})"
             + (f" — دیروز {fa(prev)}" if prev is not None else ""), "", insiders_text()]
    # مطالب جدید
    seen = set(state.get("feed_seen", []))
    new = []
    for f in CFG.get("feeds", []):
        items = get_feed_items(f["url"])
        if not items:
            continue
        for title, link in items:
            if link not in seen:
                seen.add(link)
                new.append(f'• <a href="{link}">{html.escape(title)}</a> — {f["name"]}')
    state["feed_seen"] = list(seen)[-500:]
    if new:
        parts += ["", "<b>📚 مطالب تازه</b>"] + new[:8]
    alerts = state.get("alerts", [])
    parts += ["", f"🔔 آلارم‌های فعال: {fa(len(alerts))}", "⚠️ سیگنال‌اند، نه توصیه خرید و فروش."]
    notify("\n".join(parts))


def health_track(state, health):
    """per-source last-ok time + consecutive-fail count (for the source-health card)"""
    ht = state.setdefault("health_track", {})
    now = datetime.now(TEHRAN).isoformat(timespec="minutes")
    for k, ok in health.items():
        r = ht.setdefault(k, {"last_ok": None, "fails": 0})
        if ok:
            r["last_ok"], r["fails"] = now, 0
        else:
            r["fails"] = r.get("fails", 0) + 1
    return {k: ht[k] for k in health if k in ht}


def health_check(state, health=None):
    """هشدار خطا: فقط وقتی منبعی ۳ بار پشت‌سرهم خراب بود (اعلان در اپ)، و اعلان بازیابی وقتی برگشت."""
    ht = state.get("health_track", {})
    bad = sorted(k for k, r in ht.items() if r.get("fails", 0) >= 3)
    prev = set(state.get("bad_sources", []))
    newly = [b for b in bad if b not in prev]
    back = [p for p in prev if p not in bad]
    if newly:
        notify("⚠️ این منابع چند بار پشت‌سرهم جواب ندادن: " + "، ".join(newly) + "\nداده‌شون «ناموجود» نشون داده می‌شه.")
    if back:
        notify("✅ منابع برگشتن: " + "، ".join(back))
    state["bad_sources"] = bad


MARKET_OF = {"crypto": "crypto"}


def market_of(sym, a):
    if a["type"] == "crypto":
        return "crypto"
    return {"GOLD": "gold", "SILVER": "gold", "COPPER": "gold", "PLATINUM": "gold", "PALLADIUM": "gold", "ALUMINUM": "gold", "ZINC": "gold", "BASEMET": "gold", "BRENT": "oil", "WTI": "oil", "DXY": "fx", "US10Y": "fx"}.get(sym, "index")


def jalali(d):
    gy, gm, gd = d.year, d.month, d.day
    g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy + 1 if gm > 2 else gy
    days = 355666 + 365 * gy + (gy2 + 3) // 4 - (gy2 + 99) // 100 + (gy2 + 399) // 400 + gd + g_d_m[gm - 1]
    jy = -1595 + 33 * (days // 12053); days %= 12053
    jy += 4 * (days // 1461); days %= 1461
    if days > 365:
        jy += (days - 1) // 365; days = (days - 1) % 365
    jm = 1 + days // 31 if days < 186 else 7 + (days - 186) // 30
    jd = 1 + (days % 31 if days < 186 else (days - 186) % 30)
    return f"{jy}/{jm:02d}/{jd:02d}"


def markets_open(now):
    ny = now.astimezone(timezone(timedelta(hours=-5)))
    nyse = ny.weekday() < 5 and (9 * 60 + 30) <= ny.hour * 60 + ny.minute < 16 * 60
    tse = now.weekday() in (5, 6, 0, 1, 2) and 9 * 60 <= now.hour * 60 + now.minute < 12 * 60 + 30
    gold = not (ny.weekday() == 5 or (ny.weekday() == 6 and ny.hour < 18) or (ny.weekday() == 4 and ny.hour >= 17))
    return {"tse": tse, "nyse": nyse, "gold": gold, "crypto": True}


def analysis(state, prices):
    """هر ساعت: تاریخچه، امتیاز، بک‌تست، پلن، فاز بازار."""
    hour = datetime.now(TEHRAN).strftime("%Y-%m-%dT%H")
    if state.get("analysis_hour") == hour and state.get("analysis"):
        return state["analysis"]
    hist = {}
    for s, a in CFG["assets"].items():
        hist[s] = engine.hist_yahoo(a.get("hist", a["id"]))
        time.sleep(0.2)
    try:
        od = os.path.join("docs", "ohlc"); os.makedirs(od, exist_ok=True)
        for s_, a_ in CFG["assets"].items():
            rows = engine.OHLC.get(a_.get("hist", a_["id"]))
            if rows and len(rows) > 30:
                json.dump(rows[-500:], open(os.path.join(od, s_ + ".json"), "w"), separators=(",", ":"))
    except Exception as e:
        print("ohlc write", e)
    fng, _ = get_fng()
    v = engine.vix()
    dxy, tnx = hist.get("DXY", []), hist.get("US10Y", [])
    dxy_tr = engine.clip(-(dxy[-1] / dxy[-21] - 1) / .03) if len(dxy) > 21 else None
    tnx_tr = engine.clip(-(tnx[-1] - tnx[-21]) / .4) if len(tnx) > 21 else None
    out = {"assets": {}, "vix": v, "fng_stocks": engine.stock_fng_from_vix(v)}
    reg_c, reg_s = engine.regime(hist.get("BTC", [])), engine.regime(hist.get("SPX", []))
    for s, a in CFG["assets"].items():
        m = market_of(s, a); xs = hist[s]
        ext = {}
        if m == "crypto" and fng is not None:
            ext["sentiment"] = (engine.clip((50 - fng) / 50), f"ترس و طمع {fng} (معکوس)")
        if m == "index" and v is not None:
            ext["sentiment"] = (engine.clip((v - 18) / 12), f"VIX {v:.1f} (معکوس)")
        if m in ("crypto", "gold", "oil") and dxy_tr is not None:
            ext["macro"] = (dxy_tr, "دلار " + ("ضعیف‌تر شده" if dxy_tr > 0 else "قوی‌تر شده") + " (۲۰ روز)")
        if m == "index" and tnx_tr is not None:
            ext["macro"] = (tnx_tr, "بازده اوراق " + ("پایین اومده" if tnx_tr > 0 else "بالا رفته"))
        if m == "gold" and tnx_tr is not None:
            ext["macro"] = (round(((dxy_tr or 0) + tnx_tr) / 2, 2), "دلار و بازده واقعی")
        own = engine.regime(xs) if m in ("gold", "oil", "fx", "iran") else (reg_c if m == "crypto" else reg_s)
        sc = engine.score_asset(xs, m, ext, own.get("code"))
        sc["plan"] = engine.risk_plan(xs, sc)
        try:
            from analytics.models.decision import decision as _dec
            sc["decision"] = _dec(xs, sc)
        except Exception:
            sc["decision"] = None
        try:
            from analytics.models.explain import explain as _ex
            sc["explain"] = _ex(sc)
        except Exception:
            sc["explain"] = None
        bt = engine.backtest(xs, m)
        if bt and not bt["passed"] and sc.get("value") is not None:
            sc["note"] = "بک‌تست برای این دارایی قبول نشده؛ با احتیاط نگاه کن"
        out["assets"][s] = {"market": m, "spark": [round(x, 4) for x in xs[-30:]], "score": sc, "backtest": bt}
    try:
        from analytics.portfolio import build as _pf
        out["portfolio"] = _pf(hist)
    except Exception:
        out["portfolio"] = None
    try:
        from analytics.models.evaluation import scorecard as _scd
        out["model_card"] = _scd({k: v for k, v in hist.items() if v}, {k: v["market"] for k, v in out["assets"].items()})
    except Exception:
        out["model_card"] = None
    try:
        out["self_review"] = self_review(state, out.get("model_card"))
    except Exception:
        out["self_review"] = None
    out["regime"] = {"crypto": reg_c, "stocks": reg_s}
    state["analysis_hour"] = hour
    state["analysis"] = out
    track_signals(state, out, prices)
    try:
        tech_alerts(state, hist)
    except Exception as e:
        print("tech alerts", e)
    return out


def self_review(state, mc):
    """مرور ماهانه: وضعیت هر مدل نسبت به ماه قبل؛ در «اعلان‌ها» ثبت می‌شه."""
    if not mc or not mc.get("models"):
        return None
    hist = state.setdefault("model_history", {})
    ym = datetime.now(TEHRAN).strftime("%Y-%m")
    snap = {m["model"]: {"hit20": m.get("hit20"), "avg20": m.get("avg20"), "grade": m.get("grade")} for m in mc["models"]}
    new_month = ym not in hist
    hist[ym] = snap
    for k in sorted(hist)[:-12]:
        hist.pop(k)
    prev = [k for k in sorted(hist) if k < ym]
    lines = []
    for m in mc["models"]:
        old = hist[prev[-1]].get(m["model"]) if prev else None
        tag = ""
        if old and old.get("hit20") is not None and m.get("hit20") is not None:
            d = round((m["hit20"] - old["hit20"]) * 100, 1)
            tag = f" ({'+' if d >= 0 else ''}{fa(d)}٪ نسبت به ماه قبل)"
        lines.append({"label": m["label"], "grade": m["grade"], "hit20": m.get("hit20"), "delta": tag.strip()})
    if new_month and prev:
        notify("🧪 مرور ماهانه مدل‌ها: " + "؛ ".join(f"{l['label']}: {l['grade']}{(' ' + l['delta']) if l['delta'] else ''}" for l in lines))
    return {"month": ym, "rows": lines, "compared_with": prev[-1] if prev else None}


def tech_alerts(state, hist):
    """هشدار تکنیکال: هر رویداد در هر روز یک بار؛ فقط در صندوق اعلان‌ها."""
    from analytics.models.techalerts import events
    today = datetime.now(TEHRAN).strftime("%Y-%m-%d")
    sent = state.setdefault("tech_sent", {})
    for k in [k for k, v in sent.items() if v != today]:
        sent.pop(k)
    for s, xs in hist.items():
        if CFG["assets"][s].get("type") in ("fx",) or s in ("DXY", "US10Y"):
            continue
        for code, txt in events(xs):
            key = f"{s}:{code}"
            if sent.get(key) != today:
                sent[key] = today
                notify(f"📐 <b>{CFG['assets'][s]['name']}</b> — {txt}", chart_btn(s))

def track_signals(state, an, prices):
    """کارنامه: هر تغییر برچسب به خرید/فروش ثبت و ۵ روز بعد ارزیابی می‌شه (حتی اشتباه‌ها)."""
    log = state.setdefault("signals_log", [])
    first = "last_label" not in state
    last = state.setdefault("last_label", {})
    today = datetime.now(TEHRAN).date()
    for s, d in an["assets"].items():
        lab = d["score"].get("label")
        p = prices.get(s, {}).get("price")
        if lab and lab != last.get(s) and lab in ("خرید", "خرید قوی", "فروش", "فروش قوی") and p and not first:
            log.append({"date": today.isoformat(), "sym": s, "label": lab, "price": p})
            name = CFG["assets"][s]["name"]
            notify(f"🎯 <b>سیگنال جدید — {name}</b>\nامتیاز رادار: {fa(d['score']['value'])} ({lab})، "
                 f"{fa(d['score']['aligned'])} لنز همسو، اطمینان {d['score']['confidence']}\n⚠️ سیگنال‌ه، نه توصیه.", chart_btn(s),
                   big=True)
        if lab:
            last[s] = lab
    for e in log:
        if "ret_5d" not in e and (today - datetime.fromisoformat(e["date"]).date()).days >= 5:
            p = prices.get(e["sym"], {}).get("price")
            if p:
                r = (p / e["price"] - 1) * 100
                e["ret_5d"] = round(r if "خرید" in e["label"] else -r, 2)
    state["signals_log"] = log[-300:]


def scorecard(state):
    done = [e for e in state.get("signals_log", []) if "ret_5d" in e]
    hits = sum(1 for e in done if e["ret_5d"] > 0)
    return {"signals": len(done), "hits": hits, "pending": len(state.get("signals_log", [])) - len(done),
            "avg_ret": round(sum(e["ret_5d"] for e in done) / len(done), 2) if done else None,
            "recent": state.get("signals_log", [])[-15:][::-1]}


def combine_regime(r):
    c, s_ = r.get("crypto") or {}, r.get("stocks") or {}
    main = s_ if s_.get("code") not in (None, "unknown") else c
    if not main:
        return {"label": "نامشخص", "code": "unknown"}
    note = f"سهام: {s_.get('label','نامشخص')} · کریپتو: {c.get('label','نامشخص')}. {main.get('note','')}"
    return {"label": main.get("label"), "code": main.get("code"), "note": note}


def model_line(mc):
    ms = (mc or {}).get("models") or []
    if not ms:
        return []
    best, worst = ms[0], ms[-1]
    f = lambda m: f"{m['label'].split(' (')[0]} {fa(round(m.get('hit20', 0) * 100))}٪ برد در ۲۰ روز"
    return [f"اعتبار مدل‌ها: بهترین {f(best)}" + (f"؛ ضعیف‌ترین {f(worst)}" if worst is not best else "")]


def digest_line(assets, fng, iran):
    movers = sorted([(abs(v["chg"]), k) for k, v in assets.items() if v.get("chg") is not None], reverse=True)[:3]
    parts = ["بیشترین حرکت‌ها: " + "، ".join(f"{assets[k]['name']} {fmt_pct(assets[k]['chg']).split(' ',1)[1]}" for _, k in movers)]
    if fng is not None:
        parts.append(f"ترس و طمع کریپتو {fa(fng)} ({fng_label(fng)})")
    if iran and iran.get("coin_bubble_pct") is not None:
        parts.append(f"حباب سکه امامی {fa(iran['coin_bubble_pct'])}٪")
    return " · ".join(parts)


def build_data(state, prices, health):
    now = datetime.now(TEHRAN)
    an = analysis(state, prices)
    fng, prev = get_fng()
    assets = {}
    for s, a in CFG["assets"].items():
        p = prices.get(s, {})
        ad = an["assets"].get(s, {})
        sc = ad.get("score") or {}
        lz = sc.get("lenses") or {}
        LN = {"trend": "روند", "momentum": "مومنتوم", "valuation": "ارزش‌گذاری", "flow": "جریان پول", "sentiment": "احساسات", "macro": "کلان", "risk": "ریسک", "structure": "ساختار قیمت", "classm": "مدل ویژه بازار"}
        bull = [{"text": f"{LN.get(k, k)}: {v.get('note', '')}", "source": "رادار"} for k, v in lz.items() if v.get("v") is not None and v["v"] > 0.2]
        bear = [{"text": f"{LN.get(k, k)}: {v.get('note', '')}", "source": "رادار"} for k, v in lz.items() if v.get("v") is not None and v["v"] < -0.2]
        c = p.get("chg")
        explain = None
        if c is not None and abs(c) >= 2:
            drv = sorted([(abs(v["v"]), k, v) for k, v in lz.items() if v.get("v") is not None], reverse=True)[:2]
            explain = f"{'رشد' if c > 0 else 'افت'} {abs(c):.1f}٪ در ۲۴ ساعت. " + "؛ ".join(f"{LN.get(k, k)}: {v.get('note', '')}" for _, k, v in drv)
        elif c is not None and sc.get("explain"):
            explain = f"حرکت ۲۴ ساعته آرام ({c:+.1f}٪). " + sc["explain"]
        assets[s] = {"bull": bull, "bear": bear, "explain": explain, "name": a["name"], "market": ad.get("market", market_of(s, a)), "chart": a.get("chart"),
                     "price": p.get("price"), "chg": p.get("chg"), "spark": ad.get("spark", []),
                     "asof": now.isoformat(timespec="minutes"), "score": ad.get("score"), "backtest": ad.get("backtest"),
                     "links": {"tradingview": f"https://www.tradingview.com/chart/?symbol={a.get('chart','')}"}}
    iran = engine.iran_market()
    health["tgju"] = iran is not None
    ins = get_cluster_buys(10)
    health["OpenInsider"] = ins is not None
    feeds.WATCH = list(state.get("watch", []))
    try:
        fd = feeds.collect(state, ins, health)
    except Exception as e:
        print("feeds", e)
        fd = {"congress": [], "funds": [], "crypto_flows": None, "unlocks": [], "macro": [], "earnings": [], "sectors": None, "cryptomap": None, "short_interest": [], "dividends": [], "derivs": [], "social": [], "tgsent": None, "fed": [], "universe": [], "screener": [], "fundamentals": [], "analysts": [], "cot": [], "eia": [], "gld": None, "onchain": [], "dvol": [], "signals": []}
    try:
        # COT contrarian: صدک ≥۹۰ = ازدحام لانگ (احتیاط)، ≤۱۰ = ازدحام شورت (احتمال برگشت)
        zones = state.setdefault("cot_zone", {})
        for x in fd.get("cot") or []:
            pc = x.get("pctile")
            z = "crowded_long" if pc is not None and pc >= 90 else "crowded_short" if pc is not None and pc <= 10 else "mid"
            x["signal"] = {"crowded_long": "ازدحام لانگ — احتیاط", "crowded_short": "ازدحام شورت — احتمال برگشت", "mid": "خنثی"}[z]
            if z != "mid" and zones.get(x["name"]) != z:
                notify(f"🧭 <b>COT — {x['name']}: {x['signal']}</b>\nخالص مدیران پول در صدک {fa(pc)} از ۳ سال اخیر (تا {x['date']}). شاخص contrarian: وقتی بازار یک‌طرفه شلوغ می‌شود، ریسک برگشت بیشتر است.\nسیگنال‌اند، نه توصیه خرید و فروش", big=True)
            zones[x["name"]] = z
    except Exception as e:
        print("cot signal", e)
    try:
        from analytics.models import quant
        fd["quant"] = quant.compute(fd.get("universe"), fd.get("fundamentals"), fd.get("analysts"), fd.get("screener"))
    except Exception as e:
        print("quant", e)
        fd["quant"] = []
    if now.minute < 10 or "news" not in state:
        state["news"] = engine.news_items(CFG.get("feeds", []), get_feed_items, "news")
        state["library"] = engine.news_items(CFG.get("feeds", []), get_feed_items, "library")
    try:
        from analytics.models import impact
        impact.update(state, state.get("news"), prices)
        fd["impact"] = impact.table(state)
    except Exception as e:
        print("impact", e)
        fd["impact"] = []
    data = {
        "updated": now.isoformat(timespec="minutes"), "jalali": fa(jalali(now)),
        "markets_open": markets_open(now),
        "regime": combine_regime(an.get("regime") or {}),
        "regimes": an.get("regime"),
        "portfolio": an.get("portfolio"), "model_card": an.get("model_card"),
        "fng": {"crypto": fng, "crypto_label": fng_label(fng), "crypto_prev": prev,
                "stocks": an.get("fng_stocks"), "stocks_label": fng_label(an.get("fng_stocks")),
                "stocks_note": "تخمینی از شاخص VIX", "vix": an.get("vix")},
        "assets": assets, "iran": iran, "insiders": ins or [],
        "news": state.get("news", []), "library": state.get("library", []),
        "calendar": engine.calendar(now) + engine.econ_calendar(now, state), "scorecard": scorecard(state), "health": health, "health_detail": health_track(state, health),
        "alerts": state.get("alerts", []),
        "inbox": state.get("inbox", []),
        **fd,
        "disclaimer": "سیگنال‌اند، نه توصیه خرید و فروش.",
        "digest": {"title": "خلاصه‌ی بازار", "time": now.isoformat(timespec="minutes"),
                   "bias": "محتاط" if (fng or 50) < 30 else "خوش‌بین" if (fng or 50) > 70 else "خنثی",
                   "lines": digest_line(assets, fng, iran).split(" · ") + model_line(an.get("model_card"))},
    }
    os.makedirs(os.path.join(ROOT, "docs"), exist_ok=True)
    json.dump(data, open(os.path.join(ROOT, "docs", "data.json"), "w", encoding="utf-8"), ensure_ascii=False)


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "check"
    state = load_state()
    STATE_REF["s"] = state
    prices, health = get_prices()
    handle_commands(state, prices)
    if mode == "digest":
        send_digest(state, prices)
    else:
        check_alerts(state, prices)
    state["last_run"] = datetime.now(TEHRAN).isoformat(timespec="minutes")
    state["last_prices"] = prices
    save_state(state)
    build_data(state, prices, health)
    if mode != "digest":
        health_check(state)
    save_state(state)

if __name__ == "__main__":
    main()
