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

Follow-up after the user enabled file-URL access for the browser automation extension:

- Uploaded a generated test PNG. Local OCR extracted `TEST QUOTE` and the correct
  `Bid: 99.80 Ask: 100.20` values.
- Imported a test Marketplace Reader JSON capture, reviewed it, saved it, and
  confirmed it remained present after reloading the page.
- Imported an invalid JSON record and verified the error message appeared while
  the previously saved capture remained intact.
- Imported 430 synthetic OHLC bars from CSV. Replay completed with the same
  +6.95% strategy result as the built-in synthetic dataset.

Follow-up in an isolated Chromium profile:

- Shared a synthetic quote tab using automated tab selection. Reading the live
  video frame returned `TEST QUOTE`, bid `99.80` and ask `100.20`.
- Stopped sharing during a second, deliberately delayed frame read. The video
  track ended, the preview detached, and the capture controls closed. The
  previous quote and stopped status survived completion of the pending read.
- Loaded the extension from the distributed Reader ZIP. Its toolbar popup
  captured the quote and omitted the source URL's query string. Edited the
  title and text, selected Market, and sent it to Marketplace. The imports
  page showed the edited text for review. Saving persisted it across reload.
- The browser served branch files at the manifest's allowed HTTPS origin for
  the receive check. Localhost showed the expected fallback. No deployment
  was performed.

## Real-use considerations

Marketplace supports personal research, scenario planning and paper replay.
The chart runs in a separate TradingView origin. Chart prices can be delayed,
and replay uses historical candles with modeled execution costs. Verify the
symbol, timestamp, OCR figures and order details against your own source
before acting on them.

Saved captures persist in the current browser profile until removed or site
data is cleared. Use a trusted profile, share only the intended tab and remove
private information in Reader before sending. The Reader makes the reviewed
record available to the allowed Marketplace origin for 15 minutes.

### Sensitive-record review (9 December 2026)

Keep sensitive records off the current production site pending verification of
its effective signed-in audience, editor privileges, hosting logs and retention.
The operator also needs to verify signed-in response controls and the exact
release before approving a sensitive-data use case.

- The Sites control plane reported an active site and external visitor invites
  disabled. It returned no effective access policy or user role for this review.
- Read-only HTTPS GETs without credentials returned 401 for the homepage,
  app script, OCR worker and Reader ZIP. Each response included
  `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. These were
  authentication responses. The checks did not establish headers on signed-in
  pages or whether authorized users meet a particular organization's policy.
- On this branch, a document content policy restricts scripts to the site,
  permits WebAssembly and OCR workers, and limits external frames and fetches
  to the configured providers. Document controls cannot set hosting log
  retention, HSTS or the response-header-only framing policy.
- The app passes a browser-rendered canvas to its OCR worker. It uses a fixed
  English model, reads its assets locally, disables the OCR library's model
  cache, and releases the worker on session reset. In two synthetic Chromium
  sessions all observed HTTP requests were same-origin GETs. Clear stopped
  each worker, cleared the text and released the preview. This test covered
  screenshot OCR. Reader Save deliberately persists its record in local storage.
- The review used synthetic records. This PR has not been deployed.

### OCR inventory

| Browser asset | Pinned npm release and upstream file |
| --- | --- |
| Client, worker and corresponding license notices | `tesseract.js@7.0.0`, `dist/` |
| Embedded WebAssembly LSTM core | `tesseract.js-core@7.0.0`, `tesseract-core-lstm.wasm.js` |
| English model | `@tesseract.js-data/eng@1.0.0`, `4.0.0_best_int/eng.traineddata.gz` |

The review checked npm archive integrity before extracting the files. The
automated suite compares the vendored bytes to their SHA-256 digests, and
the page pins the client script with Subresource Integrity. Preserve upstream
bytes when updating and rerun real browser recognition with external requests
blocked.

OSV returned no entries for these three exact npm versions on the review date.
The WebAssembly build also contains native code. The core release pins a
Tesseract fork at `2a9c1c49c360462733c386d2a44fcd22c4e21411`. Source comparison confirmed that two
fixes shipped in native Tesseract 5.5.5 are absent from this fork. The original
statements remain in both files and the upstream corrections are absent:
[layout arithmetic](https://github.com/tesseract-ocr/tesseract/commit/023f16ea031859d4f716e61edffed79d3ad857b5)
and [underline detection termination](https://github.com/tesseract-ocr/tesseract/commit/9d6a2471b4f918cf49b3d901d17782dd8ee363e4).
A 45-second application timeout bounds a stalled read and allows retry.
A patched browser core and verification of its native revision are still
required before approving sensitive-record OCR. This finding applies to the
branch bundle; the exact deployed bytes require authenticated verification.
[Core source inventory](https://github.com/naptha/tesseract.js-core/tree/v7.0.0/third_party)
and [native engine advisories](https://github.com/tesseract-ocr/tesseract/security/advisories).

For the hosting review, the Site owner can inspect Share → Who has access.
A workspace administrator can resolve group membership and workspace-wide
privileges. The Worker log API returned “Sites project not found” for the
reviewing account. That result establishes neither absence of logs nor their
retention period. Request a written statement of logged fields, access,
export and deletion periods from the host through the workspace administrator.
An authorized ordinary viewer can verify the final HTML response headers in
the browser Network panel. Use the successful document response and redact
cookies and tokens from any evidence.
