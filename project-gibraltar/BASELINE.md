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

## The ~20 binary assets

The deployed script also bundles product photos and two font families
(`LiberationSans`, `Carlito`) as separate multipart parts — not committed here
yet (binary transfer through this session's tooling wasn't attempted this
round). Full list of asset part names as of the 2026-12-17 snapshot:

```
./gib-ln-lpg-heavy.jpg          ./gib-ln-lpg-n-large.jpg
./gib-ln-lpg-n.jpg              ./gib-ln-lpg-p.jpg
./gib-ln-pbv.jpg                ./gib-ln-em3.jpg
./gib-ln-ex.jpg                 ./gib-ln-pbp.jpg
./gib-ln-diesel-heavy.jpg       ./gib-ln-em4.jpg
./gib-ln-pbf.jpg                ./gib-ln-q.jpg
./gib-photo-XC320.jpg           ./gib-photo-XE425.jpg
./gib-ln-diesel-p.jpg
./7289909672f13c191244ef2d1486ebf18e35d8b5-XA430.jpg
./0b39aaa0d687c46cd862791bfac7aa10aa794c0d-swft-logo.jpg
./e618c9422111c121a32d82edc4ffe9564d5f2435-LiberationSans-Regular.ttf
./9cbcd7b0452d8ed404aae6cd410f9f354132a8aa-LiberationSans-Bold.ttf
./a689af61717d9a527978f8e56e0cc612f6f7c575-Carlito-Regular.ttf
./dbbf9085aab04bc01400627b7f3b3c54f6c73a92-Carlito-Bold.ttf
```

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
