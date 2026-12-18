# Project Gibraltar

Cloudflare Worker that generates forklift quotes across three ranges —
Hangcha (new), Logisnext (new Mitsubishi), and Used CAT (used Caterpillar) —
from a live D1 database of stock.

- Live: https://project-gibraltar.rjmaple.workers.dev/
- Worker script name: `project-gibraltar`
- Account: `1d250ebb2808965de8dff373dfe1f6d3`
- D1 database: `project-gibraltar` (`8925ce4b-259e-4b26-a1ca-f08becf90a5d`)

## Status of this repo

This is a **baseline snapshot**, started 2026-12-17, not yet a working
deploy pipeline. All five source files (`index.js` included, captured
2026-12-18) are committed in full. See `BASELINE.md` for the full detail —
notably, `index.js`'s hash changed between its 2026-12-17 fingerprint and its
2026-12-18 capture, confirming the live Worker was modified in between with
no record of what changed.

## Layout

```
src/
  index.js                 — main module: routing, D1 queries, PDF rendering,
                              inlined SVG icon generation (`PICTURES`),
                              bareStock quote tier. Esbuild-style bundle
                              output, not pure hand-authored source.
  ui.html                  — client-side app: markup, CSS, icon hover-animation
                              system, routing/rendering JS
  commercial-polish-v32.mjs — REV "gibraltar-commercial-polish-v32-20261217"
  family-package-v2.mjs     — family/master model package compiler + validator
  commercial-package.mjs    — REV "swft-commercial-package-v1-20261217"
  rival-engine.mjs          — read-only "stock rival" comparison engine; see
                              BASELINE.md — live backend endpoint
                              (`/api/rivals?brand=&id=`), not yet called by
                              ui.html
assets/                     — the ~20 bundled product photos and two font
                              families (LiberationSans, Carlito), used by PDF
                              quote rendering in index.js
wrangler.jsonc             — reconstructed deploy config (see note inside it)
BASELINE.md                 — what this snapshot covers, what's missing, why
```

Every file the live `index.js` imports is now accounted for and committed —
confirmed by diffing index.js's own `from "./..."` import list against this
repo's contents.

## How deploys actually happen right now

There's no CI and no `wrangler deploy` wired up yet. The live Worker is a
multipart/form-data upload via the Cloudflare API
(`PUT /accounts/{account}/workers/scripts/project-gibraltar`), historically
done by hand-editing bytes fetched from the live script. That's the gap this
repo exists to close — once `index.js` and the assets are committed, deploys
should go through a normal `wrangler deploy` (or an API call built from this
repo's own files) instead of live byte surgery.

## Testing

```
npm install
npm run check-quote-fit
```

`scripts/check-quote-fit.mjs` is a regression guard for the bug fixed on
2026-12-18 (109 quote-ready Hangcha units whose Cab spec value was too long
to fit the quote PDF, so PDF generation threw for every one of them — see
BASELINE.md). It extracts the real `rowValue()`/`displayValue()` logic
straight out of `src/index.js` at run time (so it can't silently drift from
what's actually deployed), runs it against every known Breeze model/spec
combination in `fixtures/quote-records-specs.json`, and fails if any value
would no longer fit the PDF's spec column at a legible size. Refresh the
fixture from D1 (see the script's header comment) whenever the real
supplier data changes meaningfully. It currently covers the free-text
"Breeze" supplier-wording tier only — see the script's header for why, and
what's not yet covered.

## Why this exists

Something — possibly the separate `Atom` project in this same GitHub account,
possibly something else — overwrote `ui.html`'s icon-animation system on the
live Worker mid-session with no warning, no diff and no way to tell what had
changed or roll it back. That's the concrete failure this repo is meant to
prevent happening again unnoticed.
