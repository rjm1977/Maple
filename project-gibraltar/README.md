# Project Gibraltar

Cloudflare Worker that generates forklift quotes across three ranges —
Hangcha (new), Logisnext (new Mitsubishi), and Used CAT (used Caterpillar) —
from a live D1 database of stock.

- Live: https://project-gibraltar.rjmaple.workers.dev/
- Worker script name: `project-gibraltar`
- Account: `1d250ebb2808965de8dff373dfe1f6d3`
- D1 database: `project-gibraltar` (`8925ce4b-259e-4b26-a1ca-f08becf90a5d`)

## Status of this repo

Started as a **baseline snapshot** on 2026-12-17; as of 2026-12-18 it's a
working CI/CD pipeline — see "How deploys happen now" below. All source
files are committed in full and re-synced against the live Worker as of
2026-12-18. See `BASELINE.md` for the full history, including the repeated
pattern of this repo drifting out of sync with live because changes were
deployed by API instead of through git — which the pipeline below exists to
stop happening again.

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

## How deploys happen now: GitHub is the source of truth

As of 2026-12-18, **this repo is the only thing that should ever change the
live Worker.** A push to `main` that touches `project-gibraltar/**` runs
[`.github/workflows/deploy-gibraltar.yml`](../.github/workflows/deploy-gibraltar.yml),
which:

1. On every push and pull request: installs deps, syntax-checks every
   `src/*.js`/`*.mjs` file, runs `npm run check-quote-fit`, and runs
   `wrangler deploy --dry-run` as a build gate.
2. On push to `main` only (not on pull requests): actually runs
   `wrangler deploy` via `cloudflare/wrangler-action`, then curls `/health`
   a few times to confirm the live site is actually up afterwards.

**This replaces the old byte-patch-the-live-script-directly technique.**
Earlier sessions (mine and ChatGPT's) deployed straight against the
Cloudflare API, which is exactly why this repo kept drifting out of sync
with what was actually live (see `BASELINE.md` for the recurring pattern,
and the 2026-12-18 "re-sync" entries for the most recent instance of it).
Going forward: **edit files in this repo, commit, push to `main`, and the
deploy happens by itself.** Do not call the Cloudflare Workers API directly
to deploy a change — including from an AI session — or this repo will
silently go stale again and the next ordinary push will roll back whatever
wasn't committed. If you're coordinating with another session (human or AI)
working on this project, make sure they're working the same way.

One-time setup needed before this will actually deploy anything: add two
repository secrets under **Settings → Secrets and variables → Actions**:

- `CLOUDFLARE_API_TOKEN` — a Cloudflare API token scoped to
  *Account → Workers Scripts → Edit* for this account
  (`1d250ebb2808965de8dff373dfe1f6d3`). Create one at
  <https://dash.cloudflare.com/profile/api-tokens>.
- `CLOUDFLARE_ACCOUNT_ID` — `1d250ebb2808965de8dff373dfe1f6d3`.

Until those secrets exist, the `validate` job still runs (and is useful on
its own as CI), but the `deploy` job will fail at the authentication step —
it will not silently no-op.

```
npx wrangler deploy --dry-run   # verify the build still succeeds, locally
npx wrangler dev                # local dev server
npx wrangler deploy             # manual deploy, if you ever need to bypass CI
```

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
