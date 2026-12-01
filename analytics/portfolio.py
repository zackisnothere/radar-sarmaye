"""Portfolio intelligence: correlation, volatility, risk-parity weights, max drawdown.
Pure python. Input: {sym: [closes]}. Series aligned by tail (approximation: calendars differ)."""
import math

def _rets(xs):
    return [xs[i] / xs[i - 1] - 1 for i in range(1, len(xs)) if xs[i - 1]]

def _corr(a, b):
    n = min(len(a), len(b))
    if n < 20:
        return None
    a, b = a[-n:], b[-n:]
    ma, mb = sum(a) / n, sum(b) / n
    va = sum((x - ma) ** 2 for x in a); vb = sum((y - mb) ** 2 for y in b)
    if va <= 0 or vb <= 0:
        return None
    return sum((x - ma) * (y - mb) for x, y in zip(a, b)) / math.sqrt(va * vb)

def max_drawdown(xs):
    peak, mdd = None, 0.0
    for x in xs:
        peak = x if peak is None or x > peak else peak
        if peak:
            mdd = min(mdd, x / peak - 1)
    return mdd

def build(hist, tail=120):
    syms, R = [], {}
    for s, xs in hist.items():
        xs = [x for x in (xs or []) if x]
        r = _rets(xs[-tail:])
        if len(r) >= 20:
            syms.append(s); R[s] = r
    vol = {}
    for s in syms:
        r = R[s]; m = sum(r) / len(r)
        vol[s] = round(math.sqrt(sum((x - m) ** 2 for x in r) / (len(r) - 1)) * math.sqrt(252) * 100, 1)
    matrix = [[(1.0 if i == j else (None if (c := _corr(R[a], R[b])) is None else round(c, 2)))
               for j, b in enumerate(syms)] for i, a in enumerate(syms)]
    inv = {s: 1 / vol[s] for s in syms if vol[s] > 0}
    t = sum(inv.values()) or 1
    rp = {s: round(v / t, 4) for s, v in inv.items()}  # inverse-vol approx of risk parity
    dd = {s: round(max_drawdown([x for x in hist[s] if x][-tail:]) * 100, 1) for s in syms}
    beta, ret = {}, {}
    if "SPX" in R:
        m = R["SPX"]
        for s in syms:
            n = min(len(m), len(R[s]))
            if n < 20:
                continue
            a, b = R[s][-n:], m[-n:]
            mb = sum(b) / n; ma = sum(a) / n
            vb = sum((y - mb) ** 2 for y in b)
            if vb > 0:
                beta[s] = round(sum((x - ma) * (y - mb) for x, y in zip(a, b)) / vb, 2)
    for s in syms:
        xs = [x for x in hist[s] if x][-tail:]
        if len(xs) > 1 and xs[0]:
            ret[s] = round((xs[-1] / xs[0] - 1) * 100, 1)
    return {"syms": syms, "matrix": matrix, "vol": vol, "rp": rp, "mdd": dd, "days": tail, "beta": beta, "ret": ret}
