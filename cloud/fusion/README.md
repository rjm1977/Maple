# Maple Fusion protected cloud migration pilot

Base: existing Atlas Autopilot preview branch. No changes to the current CRM UI, its storage or production deployment. This is a new isolated API, not a working replacement yet. No real customer records or secrets belong in this public repository.

## Provisioning (account owner or authenticated Cloudflare operator)
1. Confirm the Cloudflare account is on Workers Free, with no chargeable add-ons. Confirm Groq account is Free (not Developer); do not use a paid API key. A flag is not independent verification of billing status.
2. Create a new D1 database called maple-fusion-pilot. Copy wrangler.example.jsonc to an untracked wrangler.jsonc and insert the database ID.
3. Apply schema.sql to the new remote database via Wrangler or the Cloudflare console. Do not run any migration against an existing database.
4. Configure FUSION_TEST_TOKEN as a Worker secret (at least 32 random characters); optionally configure GROQ_API_KEY as a secret. No secrets in Git, URL, browser storage or chat.
5. Only after free-plan verification set FREE_PLAN_CONFIRMED=yes. Deploy the pilot worker from this directory using Wrangler with the explicit config. Do not redirect the current app or import customer records.
6. Use protected /health, /api/state (GET/PUT), and /api/fusion/ai (POST JSON {prompt}) from a trusted server test client. Test missing/wrong auth, concurrent PUT, durable reads on a separate session, provider outage and quota denial. Run the Node tests with Node 24 from repository root: node --test cloud/fusion/test.mjs.
7. Integrate the existing frontend only after verified Cloudflare deployment; migrate other Vercel-only endpoints and implement user authentication, then run existing Workshop regression suite and real-browser tests. Existing structured AI responses require their own validated adapters. No generic AI output is written to CRM.
8. Durable Atlas catalogue, scheduled job execution, independent encrypted cloud backups, and restore rehearsal remain separate release gates. The jobs table is a schema placeholder, not a scheduler.

Snapshot limit is 1.5 MB and existing 1,000-record ceiling is preserved; a future normalized database is required to remove the snapshot size constraint. D1 write is compare-and-swap (revision included in SQL). AI guard uses atomic daily task reservations, fixed provider/model allowlist, explicit opt-in, no paid fallback. Reservations count unsuccessful calls; caps are internal conservative limits, not provider usage/billing guarantees. Provider hard free-plan quotas are essential. No production customer data should be sent to either AI until employer permission, data handling and retention terms are reviewed.
