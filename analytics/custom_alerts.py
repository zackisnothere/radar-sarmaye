"""C8: آلارم‌های سفارشی روی هر نماد (سهام/ETF آمریکا، ارز دیجیتال و دارایی‌های رادار).
انواع: price (بالا/زیر قیمت)، pct (حرکت ۲۴ساعته)، rsi (عبور RSI از سطح)، ma (عبور قیمت از میانگین ۲۰/۵۰/۲۰۰)."""
import re
SYM_RE = re.compile(r"^[A-Z0-9.\-^=]{1,15}$")
KINDS = ("price", "pct", "rsi", "ma")


def parse(parts, known):
    """/alert SYM KIND ARGS... → dict یا None.
    /alert NVDA rsi above 70 | /alert NVDA ma below 50 | /alert BTC pct 8 | /alert AAPL price above 250"""
    if len(parts) < 3:
        return None
    sym = parts[1].upper().replace(".", "-")
    kind = parts[2].lower()
    if kind not in KINDS or not SYM_RE.match(sym):
        return None
    try:
        if kind == "pct":
            lvl = float(parts[3]); d = "abs"
            if not 0 < lvl <= 100:
                return None
        else:
            d = parts[3].lower()
            lvl = float(parts[4].replace(",", ""))
            if d not in ("above", "below"):
                return None
            if kind == "rsi" and not 0 < lvl < 100:
                return None
            if kind == "ma" and int(lvl) not in (20, 50, 200):
                return None
            if kind == "price" and lvl <= 0:
                return None
    except (IndexError, ValueError):
        return None
    return {"sym": sym, "kind": kind, "dir": d, "level": lvl}


def describe(a):
    k = a.get("kind", "price")
    dr = {"above": "بالای", "below": "زیر", "abs": ""}.get(a["dir"], "")
    if k == "price":
        return f"قیمت {dr} {a['level']:g}"
    if k == "pct":
        return f"حرکت ۲۴ساعته ≥ {a['level']:g}٪"
    if k == "rsi":
        return f"RSI {dr} {a['level']:g}"
    return f"قیمت {dr} میانگین {int(a['level'])} روزه"


def _ma(xs, n):
    return sum(xs[-n:]) / n if len(xs) >= n else None


def evaluate(a, closes, price, chg):
    """True اگر شرط برقرار باشد. closes: بسته‌های روزانه (قدیم→جدید) یا None."""
    k = a.get("kind", "price")
    if k == "price":
        return price is not None and ((a["dir"] == "above" and price >= a["level"]) or (a["dir"] == "below" and price <= a["level"]))
    if k == "pct":
        return chg is not None and abs(chg) >= a["level"]
    if not closes or len(closes) < 30:
        return False
    if k == "rsi":
        from engine import rsi
        r = rsi(closes)
        return r is not None and ((a["dir"] == "above" and r >= a["level"]) or (a["dir"] == "below" and r <= a["level"]))
    m = _ma(closes, int(a["level"]))
    p = price if price is not None else closes[-1]
    return m is not None and ((a["dir"] == "above" and p > m) or (a["dir"] == "below" and p < m))


def fetch(sym):
    """بسته‌ی روزانه و قیمت/تغییر برای هر نماد: Yahoo (سهام/ETF) رایگان."""
    import requests
    try:
        r = requests.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}", params={"range": "1y", "interval": "1d"},
                         headers={"User-Agent": "Mozilla/5.0"}, timeout=15)
        res = r.json()["chart"]["result"][0]
        cl = [c for c in res["indicators"]["quote"][0]["close"] if c is not None]
        if len(cl) < 2:
            return None
        return {"closes": cl, "price": cl[-1], "chg": (cl[-1] / cl[-2] - 1) * 100}
    except Exception as e:
        print("custom alert fetch", sym, e)
        return None
