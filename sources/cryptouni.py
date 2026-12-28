"""C3: top ~1000 crypto coins by market cap via CoinGecko free API (4 pages x 250, rate-limit friendly).
Writes docs/universe/crypto.json: {updated,count,cols,rows:[[sym,name,price,chg24,chg7d,mcap,vol,rank,id]]}."""
import json, os, time, datetime, requests
URL = "https://api.coingecko.com/api/v3/coins/markets"

def _r(x, n=6):
    return None if x is None else round(x, n)

def fetch(pages=4):
    rows = []
    for p in range(1, pages + 1):
        d = None
        for att in range(4):
            try:
                r = requests.get(URL, params={"vs_currency": "usd", "order": "market_cap_desc", "per_page": 250, "page": p,
                                              "price_change_percentage": "24h,7d"}, timeout=40)
                if r.status_code == 429:
                    time.sleep(20 * (att + 1)); continue
                r.raise_for_status(); d = r.json(); break
            except Exception:
                time.sleep(5)
        if not d:
            break
        for c in d:
            rows.append([(c.get("symbol") or "").upper(), (c.get("name") or "")[:40], _r(c.get("current_price")),
                         _r(c.get("price_change_percentage_24h_in_currency"), 2), _r(c.get("price_change_percentage_7d_in_currency"), 2),
                         c.get("market_cap"), c.get("total_volume"), c.get("market_cap_rank"), c.get("id")])
        time.sleep(3)
    return rows

def build(outdir="docs/universe"):
    rows = fetch()
    if len(rows) < 400:
        raise RuntimeError(f"crypto universe too small: {len(rows)}")
    os.makedirs(outdir, exist_ok=True)
    out = {"updated": datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"), "count": len(rows),
           "cols": ["sym", "name", "price", "chg", "chg7d", "mcap", "vol", "rank", "id"], "rows": rows}
    with open(os.path.join(outdir, "crypto.json"), "w") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    return {"count": len(rows)}

if __name__ == "__main__":
    print(build())
