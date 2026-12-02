"""News event impact table: logs tagged headlines with prices at the time, then measures
forward ~24h move of BTC/SPX/GOLD/BRENT. Self-accumulating (no history is invented)."""
import time

TRACK = ["BTC", "SPX", "GOLD", "BRENT"]
HORIZON = 24 * 3600
KEEP = 600


def update(state, news, prices, now_ts=None):
    now_ts = now_ts or time.time()
    log = state.setdefault("impact_log", [])
    seen = {e["key"] for e in log}
    snap = {s: (prices.get(s) or {}).get("price") for s in TRACK}
    for n in news or []:
        for tg in n.get("tags") or []:
            key = tg + "|" + (n.get("link") or n.get("title", ""))[:120]
            if key in seen:
                continue
            seen.add(key)
            log.append({"key": key, "tag": tg, "ts": now_ts, "p0": snap, "ret": None})
    for e in log:
        if e["ret"] is None and now_ts - e["ts"] >= HORIZON:
            r = {}
            for s in TRACK:
                a, b = e["p0"].get(s), (prices.get(s) or {}).get("price")
                if a and b:
                    r[s] = (b / a - 1) * 100
            e["ret"] = r
    del log[:-KEEP]


def table(state):
    agg = {}
    for e in state.get("impact_log", []):
        a = agg.setdefault(e["tag"], {"tag": e["tag"], "n": 0, "done": 0, "sum": {}, "cnt": {}})
        a["n"] += 1
        if e["ret"]:
            a["done"] += 1
            for s, v in e["ret"].items():
                a["sum"][s] = a["sum"].get(s, 0) + v
                a["cnt"][s] = a["cnt"].get(s, 0) + 1
    out = []
    for a in agg.values():
        row = {"tag": a["tag"], "n": a["n"], "done": a["done"]}
        for s in TRACK:
            row[s] = round(a["sum"][s] / a["cnt"][s], 2) if a["cnt"].get(s) else None
        out.append(row)
    return sorted(out, key=lambda r: -r["n"])
