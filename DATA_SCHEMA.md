# docs/data.json (produced by radar.py every ~10 min)

```jsonc
{
  "updated": "2026-11-28T18:55+03:30",          // Tehran time ISO
  "jalali": "۱۴۰۵/۰۹/۰۷",
  "markets_open": {"tse": false, "nyse": true, "gold": true, "crypto": true},
  "regime": {"label": "رونددار صعودی", "code": "trend_up|trend_down|range|volatile", "note": "..."},
  "fng": {"crypto": 10, "crypto_label": "ترس شدید", "crypto_prev": 12},
  "assets": {
    "BTC": {
      "name": "بیت‌کوین", "market": "crypto|gold|oil|stock|index|fx|iran", "chart": "BINANCE:BTCUSDT",
      "price": 59331.0, "chg": -0.32,              // 24h %, null if unknown (show «ناموجود», never 0)
      "spark": [ ... last 30 daily closes ... ],
      "asof": "2026-11-28T18:55+03:30",
      "score": {
        "value": 34,                               // Hub Score -100..+100, null if not enough data
        "label": "خرید ضعیف",                       // one of: فروش قوی، فروش، نگه‌دار، خرید، خرید قوی
        "state": "aligned_up|aligned_down|mixed|neutral|insufficient",
        "confidence": "بالا|متوسط|پایین",
        "aligned": "۳ از ۵",                        // lenses agreeing with the sign
        "lenses": {                                 // each -1..+1 or null; plus asof + note (Persian)
          "trend":     {"v": 0.6, "note": "بالای میانگین ۵۰ و ۲۰۰ روزه"},
          "momentum":  {"v": 0.2, "note": "RSI ۵۸"},
          "valuation": {"v": null, "note": "داده ندارد"},
          "flow":      {"v": 0.4, "note": "خرید مدیران / ETF"},
          "sentiment": {"v": -0.8, "note": "ترس شدید (معکوس)"},
          "macro":     {"v": -0.2, "note": "دلار قوی"}
        },
        "plan": {"stop": 55000, "target": 68000, "size_pct": 4}   // risk suggestion, optional
      },
      "backtest": {"years": 5, "hit_rate": 0.56, "strategy_ret": 0.42, "bh_ret": 0.31, "max_dd": -0.28, "passed": true}
    }
  },
  "insiders": [{"date":"2026-11-23","ticker":"TMS","company":"...","insiders":"3","price":"$4.32","value":"+$1,180,461"}],
  "news":  [{"title":"...","link":"...","source":"CoinDesk","time":"..."}],
  "library": [{"title":"...","link":"...","source":"Damodaran"}],
  "calendar": [{"date":"2026-12-03","title":"گزارش ذخایر نفت EIA","market":"oil"}],
  "scorecard": {"signals": 12, "hits": 7, "avg_ret": 1.8, "recent": [{"date":"...","sym":"BTC","label":"خرید","ret_5d":2.1}]},
  "health": {"CoinGecko": true, "Yahoo": true, "OpenInsider": true}
}
```

User-private data (watchlist overrides, portfolio holdings, trade journal, pre-trade checklist answers) lives ONLY in Telegram.WebApp.CloudStorage, never in the repo.

## score additions (A2 slice 1, 2026-11-28)
- `score.conf_score` 0–100: lens agreement ×0.5 + data coverage ×0.3 + score strength ×0.2 (×0.8 in volatile regime). `confidence` label: ≥75 بالا, ≥50 متوسط.
- `score.model` {regime, weights (regime-adjusted, normalized), coverage}.
- `score.lenses[k].w` weight used. External lenses may carry age → exponential decay by per-lens half-life (engine.HALF_LIFE).
