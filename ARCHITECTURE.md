# Radar Sarmaye — Information architecture (A1, 2026-11-28)

Principle: every screen answers one decision. Each section lists **Decision → Inputs → Algorithm → Output**. Signals, not advice; null shows «ناموجود».

## 1. Screens (Mini App tabs + planned sub-screens)

| # | Screen | Decision it serves | Inputs | Algorithm | Output |
|---|---|---|---|---|---|
| 1 | امروز (Today) | "Anything I must act on today?" | all assets, regime, alerts, signals, calendar | priority = |score Δ| × confidence + event proximity + alert hits | 3–5 cards: market regime, top movers, top scores, today's events, new whale/insider signals |
| 2 | رادار (Radar) | "Which asset is strongest/weakest now?" | price history, lenses | Hub Score (multi-lens weighted, regime-aware) | ranked list, filter by class; tap → Asset Hub |
| 2a | Asset Hub (any ticker) | "Buy, hold or sell X?" | price, lenses, model per class, fundamentals, news | per-class model (A2) + decision engine (A3) | score + confidence, lens bars, entry/stop/targets, size, scenarios, "what would change my mind", backtest, pro-site deep links |
| 2b | Screener (A5) | "What else fits my criteria?" | precomputed universe (S&P500+NDX, top crypto) | filters + quant grades vs sector | sortable table → Asset Hub |
| 3 | نهنگ‌ها (Smart money) | "What are informed players doing?" | Congress, 13F (Dataroma), insiders cluster buys, ETF flows, whale alerts, unlocks | signal scoring: size × actor credibility × freshness decay | unified signal feed + per-source lists |
| 4 | سبد من (Portfolio) | "Is my allocation right? rebalance?" | holdings (Telegram CloudStorage only), prices, toman rate | A4: risk parity / max-diversification, correlation, drawdown, toman-adjusted P&L | allocation vs target, rebalance suggestions, risk metrics, monthly review note |
| 5 | تقویم (Calendar) | "What event can move my assets?" | macro calendar, earnings, unlocks, FOMC | impact tag per asset class + proximity | dated list with impact chips and affected assets |
| 6 | بپرس (Ask/Learn) | "Explain this to me" | templates, glossary, pro-sites hub (A7) | Persian template explainer | answers, explainers, library of 50+ pro sites by category |
| 7 | Scorecard (A6, inside Radar/Ask) | "Can I trust these signals?" | logged signals + outcomes | hit-rate/avg return per model, monthly self-review | model report card |
| 8 | Bot (Telegram) | "Tell me without opening the app" | same data.json | thresholds, digest 08:00 Tehran | alerts, daily digest, commands (/p, /watch, …) |

## 2. Per-asset-class models (A2 target)
- **Stocks**: quant grades value / growth / profitability / momentum / revisions, each vs sector (percentile → A..F) + trend.
- **Crypto**: trend, momentum, on-chain proxies, derivatives (funding/OI), sentiment (F&G), flows (ETF, whales, unlocks).
- **Gold**: real yields, DXY, central-bank buying, COT positioning, ETF holdings, trend.
- **Oil**: inventories (EIA), curve shape, COT, trend.
- **Iran (dollar, coin)**: free-market dollar trend, coin bubble vs intrinsic, premium/discount.
- Common: confidence = lens agreement × data coverage; regime-aware weights (risk-on/off); signal decay half-life per lens.

## 3. Decision engine (A3)
Entry zone, ATR stop, targets (R multiples), position size = risk budget / stop distance, bull/base/bear scenarios, invalidation conditions ("what would change my mind"), Persian explainer from templates.

## 4. Code module layout (target; migrate gradually, keep data.json schema stable)
```
radar.py            orchestrator: fetch → analyse → build data.json → alerts/digest/bot
sources/            one module per external source (prices, yahoo, coingecko, tgju, feeds: capitol, dataroma, farside, whales, defillama, sec, nasdaq, fred, eia, cftc)
analytics/
  indicators.py     sma, rsi, atr, vol, macd
  lenses.py         generic lenses (trend, momentum, valuation, flow, sentiment, macro)
  models/           stocks.py crypto.py gold.py oil.py iran.py  (A2)
  hub_score.py      weighting, regime, confidence, decay
  decision.py       plan, sizing, scenarios, invalidation (A3)
  portfolio.py      optimizer, correlation, drawdown (A4)
  screener.py       universe + grades (A5)
  evaluation.py     signal log, scorecard, backtests (A6)
explain/            Persian templates
docs/               Mini App (index.html, app.js, app.css) — views per tab, components (trow, card, chip, bar, spark)
config.yml          watchlist, thresholds, weights
DATA_SCHEMA.md      contract between backend and UI
```
Today engine.py + feeds.py hold most of this; each A-item moves its piece into the layout above.

## 5. Data flow
GitHub Actions (every 10 min, US IP) → sources → analytics → `docs/data.json` (Pages) → Mini App reads it; bot sends alerts/digest. User data (portfolio, notes) stays in Telegram CloudStorage; repo has no personal data.

## 6. Pro-sites integration (A7)
Each of the 50 tweet sites + forum additions is wired as one of: **data** (feeds a model), **watcher** (new letter/memo → alert), **deep link** (per-ticker), **library** (category entry with "what pros use it for").
