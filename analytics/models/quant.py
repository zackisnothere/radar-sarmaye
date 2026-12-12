"""Quant grades for large caps: each factor ranked as a percentile within the universe
(value, growth, profitability, momentum, revisions). Grades A+..F. Missing factor -> None."""


def _pct(vals, v):
    xs = [x for x in vals if x is not None]
    if v is None or len(xs) < 5:
        return None
    return round(100.0 * sum(1 for x in xs if x < v) / (len(xs) - 1 or 1)) if len(xs) > 1 else None


def grade(p):
    if p is None:
        return None
    for lim, g in ((90, "A+"), (80, "A"), (70, "A-"), (60, "B+"), (50, "B"), (40, "B-"), (30, "C"), (15, "D")):
        if p >= lim:
            return g
    return "F"


def _mean(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None


def compute(universe, fundamentals, analysts, screener=None):
    sec = {x.get("symbol"): x.get("sector") for x in screener or [] if x.get("sector")}
    uni = {u["symbol"]: u for u in universe or []}
    fun = {f["symbol"]: f for f in fundamentals or []}
    an = {a["symbol"]: a for a in analysts or []}
    raw = {}
    for s, u in uni.items():
        f = fun.get(s) or {}
        a = an.get(s) or {}
        mc = u["price"] * f["shares_b"] if f.get("shares_b") and u.get("price") else None
        ey = f["ni_b"] / mc * 100 if mc and f.get("ni_b") is not None else None
        fy = f["fcf_b"] / mc * 100 if mc and f.get("fcf_b") is not None else None
        sy = f["rev_b"] / mc * 100 if mc and f.get("rev_b") else None
        up = (a["target"] / u["price"] - 1) * 100 if a.get("target") and u.get("price") else None
        rev = None
        if a.get("eps_up") is not None:
            rev = (a.get("eps_up") or 0) - (a.get("eps_down") or 0)
        mom = _mean([u.get("m3"), (u.get("pos52") - 50) / 5 if u.get("pos52") is not None else None])
        raw[s] = {"value": _mean([ey, fy, sy / 3 if sy is not None else None]),
                  "growth": f.get("rev_g"), "profit": f.get("margin"), "momentum": mom,
                  "revisions": _mean([up, rev])}
    out = []
    sec_vals = {}
    for s_, r_ in raw.items():
        sec_vals.setdefault(sec.get(s_), []).append(r_["value"])
    keys = ("value", "growth", "profit", "momentum", "revisions")
    for s, r in raw.items():
        ps = {k: _pct([x[k] for x in raw.values()], r[k]) for k in keys}
        tot = _mean(list(ps.values()))
        sv = _pct(sec_vals.get(sec.get(s), []), r["value"]) if sec.get(s) else None
        out.append({"symbol": s, "sector": sec.get(s), "sector_value_pct": sv, "total": round(tot) if tot is not None else None,
                    "grade": grade(tot), "factors": {k: {"pct": ps[k], "grade": grade(ps[k])} for k in keys}})
    out.sort(key=lambda x: -(x["total"] if x["total"] is not None else -1))
    return out
