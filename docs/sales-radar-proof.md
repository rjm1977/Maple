# Sales Radar proof

Open `/sales-proof.html` on the protected Preview. No live CRM, Vercel Blob, Gmail or AI connection is used. Strict content policy blocks outbound fetches. The only records are fictional; writes and drafts live in the current browser tab and survive reload. Reset restores the example.

The screen starts with 20 stable arms: only Live quotes, Quotes to chase, and Promises due today have been wired for this proof. All three derive from the same quoted opportunity and next action. The remaining arms are labelled not wired, not counted as zero.

The Sales Radar leads to the same-screen list, site-scoped Company 360, selected service or exact issued quote, and call outcome. Company 360 reuses the existing service-coverage logic and CRM record fields. On save, the local adapter stores one outcome, completes the previous action and creates a linked follow-up in one write. The original quote snapshot stays the same. Back returns to the filtered worklist with the original record in view. This is a proof-only adapter; no production quote or account workflow is replaced.

Validation: `VERCEL_ENV=preview node scripts/package-vercel-preview.mjs`, then run `node scripts/sales-proof-smoke.cjs` with Playwright and Chromium installed. It checks desktop and mobile, reload, idempotent outcome saves, quote immutability, link scope, browser Back and no requests to CRM or external services.
