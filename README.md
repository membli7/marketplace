# Marketplace

Static financial research workspace with market charts, a trading screen assistant,
position planning and historical paper replay. Jobs, shopping and browser imports
remain available as supporting tools. No broker execution backend is included.

## Development

Serve `dist` with any static HTTP server (for example `python -m http.server 8000 --directory dist`).
There is no package installation or compilation step. Run tests with:

```
node --test tests/*.test.cjs
```

`dist/app.js` handles navigation, watchlists, jobs, planning and imports.
`dist/risk-engine.js` contains the independently tested long/short scenario calculator.
`dist/partner.js` handles local OCR and screen-review assistance.
`dist/paper-engine.js` contains the deterministic long-or-cash replay engine;
`dist/paper-desk.js` loads candle data and renders its results.
`extension` contains the Chrome reader source. Its packaged download is in `dist`.

Watchlists and saved browser captures use local browser storage. Replay results and
planner inputs are not persisted. The app has no accounts or server-side database.
TradingView charts, Greenhouse job boards and Coinbase candle requests need network
access. Chart availability and delays depend on the external provider.

## Deployment

`.openai/hosting.json` identifies the existing hosting project and serves `dist`.
The repository has no CI workflow or separate build/deployment script. That file
alone does not establish which commit is currently live. Do not publish until tests
and browser acceptance checks pass. This increment leaves hosting configuration unchanged.

## Finance-first increment

- Markets are the default route; all existing hash routes remain available.
- The planner supports long and short linear-price scenarios with fixed round-trip fees.
- Optional account balance plus risk percentage sizes units so modeled stop loss,
  including fees, equals the selected risk budget. Without both fields, enter units.
  Partial risk inputs are rejected.
- Results clear when inputs change, and invalid inputs replace previous results.

The calculator assumes the same currency throughout and fractional units. It does
not enforce instrument lot sizes, available buying power, margin or contract multipliers.
Short scenarios omit borrowing/funding costs. Stops are scenarios, not guaranteed
fills. The paper replay remains long or cash only; neither tool submits orders.

Before publication, check desktop/mobile navigation, long and short planner forms,
the chart provider, synthetic and Coinbase replays, job listings, OCR permissions
and extension imports in a real browser. Automated tests cover calculation and
handler behavior, not live provider availability or browser rendering.
