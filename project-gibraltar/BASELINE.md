# Baseline snapshot — 2026-12-17

This is a first git snapshot of the live `project-gibraltar` Cloudflare Worker
(`https://project-gibraltar.rjmaple.workers.dev/`), taken because the Worker had
no version history at all: edits (mine and at least one other process's) were
going straight to the live script with no diff, no rollback and no record of
who changed what. This repo exists so that stops being true.

## What's in here, byte-for-byte from the live Worker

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

## What's deliberately NOT in here yet: `index.js`

The Worker's main module, `index.js`, is **2,432,714 bytes** of esbuild-style
bundle output (it contains `tslib`, `__commonJS`/`__name` bundler scaffolding
mixed in with the hand-written routing, D1 queries, PDF rendering and the
inlined SVG icon-generation code). It is not committed in this snapshot because
transferring 2.4MB of text through the chat tooling used to assemble this repo
was impractical in one sitting.

Its content as deployed right now is fingerprinted instead, so a future commit
can tell whether it's changed since this baseline without needing the bytes:

```
index.js
  size:   2,432,714 bytes
  sha256: eda094f7cf9b22cf5b9d99e8dcab6198ea38421373b73783aff9a8d5233b1f59
  captured: 2026-12-17
```

**Next step for whoever picks this up:** pull `index.js` from the live Worker
(`GET /accounts/{account}/workers/scripts/project-gibraltar`, parse the
`multipart/form-data` response, find the part named `index.js`) and commit it
as `src/index.js`, in full, in one dedicated commit. From that point on, every
future edit should go through a normal diff — any tool capable of holding the
whole 2.4MB string can do that in one pass; this snapshot was done through a
chat-based tool with a response-size limit, which is why it's split out here.

## The ~20 binary assets

The deployed script also bundles product photos and two font families
(`LiberationSans`, `Carlito`) as separate multipart parts — not committed here
either, same reasoning as `index.js` (binary transfer through this session's
tooling). Full list of asset part names as of this snapshot:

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
