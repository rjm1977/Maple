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
deploy pipeline. See `BASELINE.md` for exactly what is and isn't committed
yet, and why (short version: `index.js`, the main module, is a 2.4MB bundle
not yet transferred into git — it's fingerprinted instead so future changes
can be detected).

## Layout

```
src/
  index.js                 — NOT YET COMMITTED (see BASELINE.md) — main module:
                              routing, D1 queries, PDF rendering, inlined SVG
                              icon generation (`PICTURES`), bareStock quote tier
  ui.html                  — client-side app: markup, CSS, icon hover-animation
                              system, routing/rendering JS
  commercial-polish-v32.mjs — REV "gibraltar-commercial-polish-v32-20261217"
  family-package-v2.mjs     — family/master model package compiler + validator
  commercial-package.mjs    — REV "swft-commercial-package-v1-20261217"
wrangler.jsonc             — reconstructed deploy config (see note inside it)
BASELINE.md                 — what this snapshot covers, what's missing, why
```

## How deploys actually happen right now

There's no CI and no `wrangler deploy` wired up yet. The live Worker is a
multipart/form-data upload via the Cloudflare API
(`PUT /accounts/{account}/workers/scripts/project-gibraltar`), historically
done by hand-editing bytes fetched from the live script. That's the gap this
repo exists to close — once `index.js` and the assets are committed, deploys
should go through a normal `wrangler deploy` (or an API call built from this
repo's own files) instead of live byte surgery.

## Why this exists

Something — possibly the separate `Atom` project in this same GitHub account,
possibly something else — overwrote `ui.html`'s icon-animation system on the
live Worker mid-session with no warning, no diff and no way to tell what had
changed or roll it back. That's the concrete failure this repo is meant to
prevent happening again unnoticed.
