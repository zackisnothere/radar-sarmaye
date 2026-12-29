"""C2: full US stock/ETF universe snapshot via TradingView public scanner (free, no key).
Writes docs/universe/index.json + docs/universe/p0..pN.json (compact row arrays, sorted by mcap)."""
import json, os, time, requests
URL = "https://scanner.tradingview.com/america/scan"
COLS = ["name", "description", "close", "change", "volume", "market_cap_basic", "sector", "exchange", "type", "RSI", "SMA50", "SMA200", "price_52_week_high", "price_52_week_low", "dividend_yield_recent", "price_earnings_ttm", "Perf.3M", "Perf.6M", "Perf.Y"]
PAGE = 2500
EXCH = ["NASDAQ", "NYSE", "AMEX", "NYSE ARCA", "CBOE"]

def _r(x, n=4):
    return None if x is None else round(x, n)

def _rs(rows):
    """IBD-style relative strength 0-99: percentile of 0.4*3M+0.3*6M+0.3*12M return among stocks/ETFs with mcap>=300M (method after tradermonty/claude-trading-skills RS ranker, MIT; reimplemented)."""
    sc = []
    for r in rows:
        p = r.pop()
        if r[5] and r[5] >= 3e8 and None not in p:
            sc.append((0.4 * p[0] + 0.3 * p[1] + 0.3 * p[2], r))
    sc.sort(key=lambda x: x[0])
    n = len(sc)
    for r in rows:
        r.append(None)
    for i, (_, r) in enumerate(sc):
        r[-1] = int(i * 99 / max(n - 1, 1))

def fetch(max_rows=30000):
    rows, start, step = [], 0, 1000
    while start < max_rows:
        body = {"filter": [{"left": "type", "operation": "in_range", "right": ["stock", "fund", "dr"]},
                           {"left": "exchange", "operation": "in_range", "right": EXCH}],
                "columns": COLS, "sort": {"sortBy": "market_cap_basic", "sortOrder": "desc"},
                "range": [start, start + step]}
        for att in range(3):
            try:
                r = requests.post(URL, json=body, timeout=40)
                r.raise_for_status(); d = r.json(); break
            except Exception:
                d = None; time.sleep(2)
        if not d or not d.get("data"):
            break
        for it in d["data"]:
            v = it["d"]
            rows.append([v[0], (v[1] or "")[:60], _r(v[2]), _r(v[3], 2), v[4], v[5], v[6], v[7], v[8], _r(v[9], 1), _r(v[10], 3), _r(v[11], 3), _r(v[12], 3), _r(v[13], 3), _r(v[14], 2), _r(v[15], 1), [v[16], v[17], v[18]]])
        if len(d["data"]) < step:
            break
        start += step
    return rows

def build(outdir="docs/universe"):
    rows = fetch()
    if len(rows) < 3000:
        raise RuntimeError(f"universe too small: {len(rows)}")
    os.makedirs(outdir, exist_ok=True)
    for f in os.listdir(outdir):
        if f.startswith("p") and f.endswith(".json"):
            os.remove(os.path.join(outdir, f))
    _rs(rows)
    pages = [rows[i:i + PAGE] for i in range(0, len(rows), PAGE)]
    for i, p in enumerate(pages):
        with open(os.path.join(outdir, f"p{i}.json"), "w") as fh:
            json.dump(p, fh, ensure_ascii=False, separators=(",", ":"))
    sectors = {}
    for r in rows:
        if r[6]:
            sectors[r[6]] = sectors.get(r[6], 0) + 1
    idx = {"updated": __import__("datetime").datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"), "count": len(rows), "pages": len(pages),
           "cols": ["sym", "name", "price", "chg", "vol", "mcap", "sector", "exch", "type", "rsi", "sma50", "sma200", "hi52", "lo52", "dy", "pe", "rs"], "sectors": sectors}
    with open(os.path.join(outdir, "index.json"), "w") as fh:
        json.dump(idx, fh, ensure_ascii=False, separators=(",", ":"))
    return idx

if __name__ == "__main__":
    print(build())
