# Baseline snapshot — 2026-12-17

This is a first git snapshot of the live `project-gibraltar` Cloudflare Worker
(`https://project-gibraltar.rjmaple.workers.dev/`), taken because the Worker had
no version history at all: edits (mine and at least one other process's) were
going straight to the live script with no diff, no rollback and no record of
who changed what. This repo exists so that stops being true.

## What's in here, byte-for-byte from the live Worker

- `src/index.js` — the Worker's main module (2026-12-18 capture): routing,
  D1 queries, PDF rendering, the inlined SVG icon-generation code
  (`PICTURES`), and the `bareStockLayout` draft-quote tier. This is
  esbuild-style bundle output (`tslib`, `__commonJS`/`__name` bundler
  scaffolding mixed in with the hand-written logic), not hand-authored
  source on its own — see the note below on how it was captured and on
  the hash mismatch against the 2026-12-17 fingerprint.
- `src/commercial-polish-v32.mjs`
- `src/family-package-v2.mjs`
- `src/commercial-package.mjs`
- `src/ui.html` — the full client-side page: markup, CSS (including the
  "v3" icon hover-animation system — `data-gib-motion`, `.motion-*`,
  `.fx-*`, the `gib2-*` keyframes, and the `scissorPose()` / `begin()` /
  `finish()` JS that drives it), and the app's routing/rendering JS.
- `wrangler.jsonc` — reconstructed from the deployed script's settings
  (`compatibility_date`, the one D1 binding). Not derived from a real
  wrangler config, because the Worker doesn't have one anywhere I could
  find — it was deployed directly via the Cloudflare API.

## `index.js`: captured, but already proof the Worker keeps changing

`index.js` was first fingerprinted (not copied) on 2026-12-17, because the
chat-based tool used to assemble this repo caps a single response at roughly
6,000 tokens and 2.4MB of text didn't fit:

```
2026-12-17 fingerprint
  size:   2,432,714 bytes
  sha256: eda094f7cf9b22cf5b9d99e8dcab6198ea38421373b73783aff9a8d5233b1f59
```

On 2026-12-18, a way was found to pull the whole file in one call (the same
tool, with its size cap explicitly disabled for a single request), and it's
now committed in full as `src/index.js`:

```
2026-12-18 capture (now committed)
  size:   2,433,108 bytes
  sha256: 3e8ae6f0783aebf35dc5fb86a1f9e8bdf174de12fdd3bcb819c9d333cdcaa9f4
```

**The hash and size don't match the previous day's fingerprint.** That's not
a transfer artifact — it's evidence the live Worker's main module changed
between the two captures, less than a day apart, with nothing recording what
changed or who/what changed it. That's exactly the risk this repo exists to
catch. If something downstream looks wrong, diff this commit against whatever
gets pulled next rather than assuming nothing moved.

## The ~20 binary assets — now committed too

All 21 bundled assets (product photos used in quote PDFs, plus the
LiberationSans and Carlito font families the PDF renderer uses) are committed
under `assets/`, decoded from the live Worker's multipart response on
2026-12-18. 3.1MB total. Verified against `index.js`'s own `from "./..."`
import statements — every path it imports now exists in this repo, with
nothing left over and nothing missing.

## `rival-engine.mjs` — a module this baseline didn't know existed

While pulling the asset list, a 22nd part turned up that isn't an image or
font: `rival-engine.mjs`, 15,567 bytes of real source (not bundler output).
It's genuinely imported and wired into `index.js`:

```
index.js:54288: import {rivals as gibRivalEngine} from "./rival-engine.mjs";
index.js:54252: if (path === "/api/rivals") { ... }
```

It's a read-only "stock rival" comparison engine — given a brand+id, it
profiles a machine's market segment (value / performance / industrial /
high-voltage, by model-number pattern against named manufacturer source
URLs), finds comparable in-stock or showroom alternatives across Hangcha and
Logisnext by capacity/lift/wheel-layout/battery-chemistry, scores and ranks
them, and returns the best same-market and cross-brand candidates plus an
"incoming" rival still on order. The header comment says
`// Gibraltar stock rival engine. Read-only; no quote or stock mutations.`

**It's live and callable (`GET /api/rivals?brand=hangcha&id=...`) but nothing
in `ui.html` calls it.** No fetch to `/api/rivals` anywhere in the client
code. Whether that's a feature mid-rollout, something ATOM built and hasn't
wired into the UI yet, or something meant to be called from elsewhere isn't
knowable from here — worth asking before assuming it's unfinished work versus
intentionally backend-only.

## Why `Maple` and not a dedicated `project-gibraltar` repo

This session's GitHub access is repository-scoped to whatever repos are
already attached (`rjmaple/Atom`, `rjmaple/Maple`), and account-wide repo
creation (`gh api users/.../repos`, `gh repo create`) isn't available from
here. `Atom` is a large, unrelated, actively-developed project of its own, so
this lives under a `project-gibraltar/` folder in the otherwise-empty `Maple`
repo instead. Moving it into its own repo later is a plain `git subtree`/copy
exercise whenever account-wide repo creation is available.

## A note on `Atom`

While investigating this, I found that `rjmaple/Atom` is a separate, large,
actively-developed system with its own document pipeline (`ATOM-*.md`,
`swft_commercial_quote_packages_v2`, publisher/replay docs dated the same days
as live changes to this Worker). I can't confirm from here whether Atom is
what overwrote `ui.html`'s animation system mid-session, but the shared D1
naming conventions and matching dates are circumstantial evidence worth
knowing about if the Worker changes unexpectedly again: check whether an Atom
job deploys to this script before assuming it's hand-edited.
