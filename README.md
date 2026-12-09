# Financial Playbook

A browser-based personal finance workspace with manual profile entry, a local
mode, and an optional server-computed stress analysis. It has no login, bank
connection, document uploads, or cross-device sync.

## Privacy modes

- **Local mode:** the dashboard and baseline forecast run in the browser. The
  profile and edits stay in page memory; refreshing or closing the page clears
  them. No profile request is made.
- **Advanced server mode:** after selecting the mode, checking the consent box,
  and submitting the form, the app sends an approval flag and only 11 numbers
  to `POST /api/advanced`:
  balances, monthly income/expenses/contribution, scenario rates/tenure, and
  planned monthly construction spend. Construction budget and past spend stay
  local. The endpoint calculates baseline and
  downside scenarios, returns the results, and does not write profile data to
  a database or file. The endpoint accepts only the listed fields and does not
  log request payloads.

Cloudflare processes server-mode requests on its infrastructure; its provider
policies apply. This is not a guarantee of zero infrastructure-level request
handling or retention. The site has no authentication, so do not treat it as a
private financial vault. The scenarios are illustrative and are not financial
advice.

The static frontend is delivered to the browser and can be inspected by
visitors. The advanced calculation module lives under `functions/` and is
executed server-side; it is not included in the static `public/` assets.

## Run locally

Open `public/index.html` in a browser and choose local mode. No installation or
build is required for the local dashboard. The server mode requires the Pages
Function endpoint and is not available from a plain `file://` page.

## Publish with a private GitHub repository

Create a Cloudflare Pages project connected to this private repository. Use:

- Build command: none
- Build output directory: `public`
- Functions directory: `functions` (Cloudflare Pages detects it automatically)

The included `wrangler.toml` also sets the Pages output directory. Keep the
GitHub repository private; the deployed website itself is public unless
additional access controls are configured. Keeping a repository private hides
the source repository, not the JavaScript and HTML delivered to visitors.

The app's profile values are held in memory and reset on refresh. The
browser-based speech assistant was removed because browser speech recognition
may send audio to a third-party provider. Tracker entries and forecast
assumptions are also session-only.

## Tests

With Node.js installed, run:

```powershell
node --test forecast-model.test.js functions/lib/advanced-model.test.mjs
```

The forecast model tests cover local calculations; the advanced model tests
cover server scenario calculations and input validation.
