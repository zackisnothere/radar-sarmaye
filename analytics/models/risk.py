"""لنز ریسک: عمق افت از قله و صدک نوسان. بالاتر = ریسک کمتر/شرایط سالم‌تر."""
import statistics as st


def _vol(xs, n=20):
    r = [xs[i] / xs[i - 1] - 1 for i in range(len(xs) - n, len(xs))]
    return st.pstdev(r)


def lens_risk(xs, market):
    if len(xs) < 120:
        return None, "تاریخچه کافی نیست"
    peak = max(xs[-250:])
    dd = xs[-1] / peak - 1
    vols = [_vol(xs[:i]) for i in range(60, len(xs) + 1, 5)]
    cur = _vol(xs)
    pct = sum(1 for v in vols if v <= cur) / len(vols)
    # افت عمیق در بازار ارز دیجیتال عادی‌تر است
    scale = .5 if market == "crypto" else .25
    v = max(-1, min(1, 0.5 - abs(dd) / scale + (0.5 - pct) * .6))
    return v, f"افت از قله {dd*100:.0f}٪، نوسان در صدک {pct*100:.0f}"
