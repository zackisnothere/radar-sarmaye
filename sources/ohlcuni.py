"""C5 slice2: daily candles (1y) for the top-N US stocks/ETFs by market cap, from the universe snapshot.
Writes docs/ohlc/u/SYM.json (rows [t,o,h,l,c,v]) + docs/ohlc/u/index.json. Free Yahoo chart endpoint."""
import json, os, sys, time, datetime
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import engine

N = 80

def top_symbols(n=N):
    idx = json.load(open("docs/universe/index.json"))
    out, seen = [], set()
    for i in range(idx["pages"]):
        for r in json.load(open(f"docs/universe/p{i}.json")):
            s = r[0]
            if s in seen or not r[5] or not s.replace("-", "").isalpha():
                continue
            seen.add(s); out.append((r[5], s))
        if len(out) >= n * 3:
            break
    out.sort(reverse=True)
    return [s for _, s in out[:n]]

def build(outdir="docs/ohlc/u"):
    os.makedirs(outdir, exist_ok=True)
    ok = []
    for s in top_symbols():
        ys = s.replace(".", "-")
        engine.hist_yahoo(ys, rng="1y")
        rows = engine.OHLC.get(ys)
        if rows and len(rows) > 30:
            json.dump(rows[-260:], open(os.path.join(outdir, s + ".json"), "w"), separators=(",", ":"))
            ok.append(s)
        time.sleep(0.3)
    if len(ok) < 20:
        raise RuntimeError(f"too few ohlc: {len(ok)}")
    json.dump({"updated": datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"), "syms": ok}, open(os.path.join(outdir, "index.json"), "w"), separators=(",", ":"))
    return {"count": len(ok)}

if __name__ == "__main__":
    print(build())
