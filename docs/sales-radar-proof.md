# Sales Radar proof v2

Open `/sales-proof.html` in protected Vercel Preview. The one fictional account stays isolated from the live and regular Preview CRMs. The test endpoint uses the existing CRM’s private, version-checked Blob handler, on a separate path. No email, AI or external calls are initiated. Site maps reuse the existing map library and display fictional site pins.

- The Radar opens a chase directly on the saved quote, with the buyer, a fictional phone number and the most recent relevant call note. Live quotes still opens a list.
- New enquiry opens one short form. It uses the same fictional company, a site selected by the seller, one opportunity, one history note and one follow-up in a single save.
- Company 360 has a separate site-map view. Pick a pin to see the seven arms for that depot. Unknown coverage remains unknown. The example map is not for navigation.
- A call outcome closes the old chase and writes one outcome and one new follow-up. The empty chase list explains where the deal went and when the new action is due. Quotes remain open and their issued values unchanged.
- Drafts live in the current tab. Confirmed shared saves appear on another browser after opening or refreshing the same Preview. If the shared endpoint is unavailable, the screen says so and offers `?local=1` as an explicit single-tab fallback. It does not silently report a local note as shared.
- Validation: build with `VERCEL_ENV=preview node scripts/package-vercel-preview.mjs` and run `node scripts/sales-proof-smoke.cjs` plus `node scripts/sales-radar-v2-smoke.cjs` with Playwright Chromium and Leaflet installed. The v2 test runs the real version-checked handler over an isolated test store and uses fake map tiles. Production is explicitly disabled in both the build and the proof route.
