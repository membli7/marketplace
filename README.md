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

## Acceptance checks — 9 December 2026

Tested locally in Chrome before pushing the development branch:

- Default markets route and embedded TradingView AAPL chart rendered, including
  the provider's delayed-data label. TradingView logged a 403 for its support
  endpoint; this did not prevent the chart from loading.
- Long and short risk-sized forms returned 1.6 units and a modeled loss of 10
  for a 1,000 balance, 1% budget, 5 price-unit stop distance and 2 total fees.
- Coinbase BTC fixed history and ETH latest closed bars each returned 864 bars
  and completed replay. Synthetic replay, previous-bar navigation and fills-only
  filtering also worked.
- Greenhouse Wikimedia listings and full job requirements loaded. Shopping
  links incorporated the entered search term.
- Screen-review rendering was checked at a 390 × 844 viewport. The viewport
  override was reset after checking.
- Fixed the assistant's reference to the removed legacy planner function.
  Confirmed the entry/stop/target response in the browser.
- Observed an on-device AI request remain pending. Added an eight-second timeout
  that falls back to local review and destroys the model. Browser verification
  confirmed a response and re-enabled submission after the timeout.
- All 31 automated tests pass, including both assistant regression paths.

Limitations: screenshot OCR and file imports were not verified end to end because
the browser automation extension lacked file-URL access and the native picker
fallback was unavailable. Screen capture permission was not exercised. Direct
reader transfer is restricted by the extension manifest to the hosted production
origin; localhost correctly showed the installation/file-import fallback. No
extension permissions, production settings or hosting configuration were changed.
These remaining checks are required before deployment. No deployment was performed.
