"""Scorecard: هر لنز/مدل چقدر در گذشته درست گفته؟ (بک‌تست walk-forward روی همه دارایی‌ها)"""
import statistics as st
import engine
from analytics.models.structure import lens_structure

START = 210
HZ = (5, 20)


def _signals(xs):
    """برای هر روز: امتیاز لنز روند، مومنتوم و ترکیبی (بدون نگاه به آینده)."""
    out = []
    for i in range(START, len(xs) - HZ[1]):
        seg = xs[: i + 1]
        t, _ = engine.lens_trend(seg); m, _ = engine.lens_momentum(seg)
        if t is None or m is None:
            continue
        try:
            s_, _ = lens_structure(seg, "")
        except Exception:
            s_ = None
        out.append((i, {**({"structure": s_ * 100} if s_ is not None else {}), **{"trend": t * 100, "momentum": m * 100, "combo": (t * .55 + m * .45) * 100}}))
    return out


def scorecard(hist, markets):
    acc = {}
    for sym, xs in hist.items():
        if len(xs) < START + 40 or markets.get(sym) in ("fx",):
            continue
        for i, sc in _signals(xs):
            for name, v in sc.items():
                if abs(v) < 15:
                    continue
                side = 1 if v > 0 else -1
                for h in HZ:
                    r = (xs[i + h] / xs[i] - 1) * side
                    a = acc.setdefault(name, {}).setdefault(h, [])
                    a.append(r)
    models = []
    labels = {"trend": "روند (میانگین‌ها)", "momentum": "مومنتوم (RSI و بازده)", "structure": "ساختار قیمت (سقف/کف)", "combo": "ترکیبی (امتیاز اصلی)"}
    for name, byh in acc.items():
        row = {"model": name, "label": labels.get(name, name)}
        for h, rs in byh.items():
            row[f"n{h}"] = len(rs)
            row[f"hit{h}"] = round(sum(r > 0 for r in rs) / len(rs), 3)
            row[f"avg{h}"] = round(st.mean(rs), 4)
        row["grade"] = ("خوب" if row.get("hit20", 0) >= .56 and row.get("avg20", 0) > 0
                        else "ضعیف" if row.get("hit20", 0) < .5 or row.get("avg20", 0) < 0 else "متوسط")
        models.append(row)
    models.sort(key=lambda r: -r.get("avg20", 0))
    return {"models": models, "horizons": list(HZ),
            "note": "سیگنال‌ها فقط وقتی شمرده شدن که |امتیاز| ≥ ۱۵؛ فروش = شکست اگر قیمت بالا رفته. گذشته تضمین آینده نیست."}
