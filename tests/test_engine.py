"""تست‌های آفلاین موتور: بدون شبکه، سریع. اجرا: python -m pytest tests -q"""
import os, sys, math, json
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("TELEGRAM_CHAT_ID", "x")
import engine


def series(n=250, start=100.0, step=0.5):
    return [start + i * step for i in range(n)]


def test_clip_bounds():
    assert engine.clip(5) == 1 and engine.clip(-5) == -1 and engine.clip(0.3) == 0.3


def test_sma_and_rsi():
    xs = series(60)
    assert engine.sma(xs, 50) == sum(xs[-50:]) / 50
    assert engine.sma(xs[:10], 50) is None
    assert engine.rsi(xs) == 100.0           # فقط صعودی
    assert engine.rsi([1, 2, 3]) is None


def test_rsi_range():
    import random
    random.seed(1)
    xs = [100 + random.uniform(-3, 3) for _ in range(100)]
    assert 0 <= engine.rsi(xs) <= 100


def test_trend_lens_up_and_down():
    v, _ = engine.lens_trend(series())
    assert v == 1
    v, _ = engine.lens_trend(series(step=-0.3))
    assert v == -1
    v, note = engine.lens_trend(series(20))
    assert v is None


def test_score_asset_shape_short_history():
    out = engine.score_asset(series(10), "crypto", {})
    assert isinstance(out, dict)


def test_score_asset_values_bounded():
    out = engine.score_asset(series(), "stock", {})
    if out and out.get("value") is not None:
        assert -100 <= out["value"] <= 100


def test_risk_plan_stop_below_price():
    xs = series()
    plan = engine.risk_plan(xs, {"value": 40})
    assert plan["stop"] < xs[-1] < plan["target"]
    assert engine.risk_plan(xs[:5], {"value": 40}) is None
    assert engine.risk_plan(xs, None) is None


def test_stock_fng_monotonic():
    assert engine.stock_fng_from_vix(None) is None
    assert engine.stock_fng_from_vix(10) > engine.stock_fng_from_vix(30)


def test_calendar_dates_sorted_and_valid():
    import datetime as dt
    for name in ("FOMC_DECISIONS", "BLS_CPI", "BLS_NFP", "BEA_PCE_GDP"):
        ds = [dt.date.fromisoformat(d) for d in getattr(engine, name)]
        assert ds == sorted(ds), name
        assert len(set(ds)) == len(ds), name


def test_changelog_wellformed():
    p = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "docs", "changelog.json")
    items = json.load(open(p, encoding="utf-8"))
    assert 0 < len(items) <= 40
    assert all(set(i) >= {"date", "text"} for i in items)
