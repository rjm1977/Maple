# Cloudflare connection pilot

This branch preserves the existing FSI application unchanged. The separate cloudflare directory is a fixed synthetic SQLite, FTS5 and transaction rollback probe. It is not a deployed CRM, migration or user authentication system. No real records, credentials, email or uploads are accepted.

In Cloudflare, use the existing `maple` Worker. Under **Settings → Build**, connect only `rjm1977/Maple` and set:

| Setting | Value |
| --- | --- |
| Production branch (of this isolated Worker only) | `feature/fsi-cloudflare-pilot` |
| Root directory | `cloudflare` |
| Build command | Leave blank |
| Deploy command | `npx wrangler deploy` |

Keep the free plan. The dashboard Worker name and `wrangler.json` both use `maple`. Retry the build after saving these settings. In **Settings → Domains & Routes**, make sure the `workers.dev` route is enabled for the pilot. Verify [the health endpoint](https://maple.rjmaple.workers.dev/health) returns HTTP 200 with `fictionalOnly`, `sqlite`, `fts5`, `transactionRollback` and `ok` all true. A successful build alone does not verify that the route is serving the pilot.

Do not route a custom domain, connect real records, or switch Vercel production.

A future port must preserve record-level version checking, authenticated sessions, data retention and export, offline sync and existing CRM behaviour. The Node SQLite implementation cannot simply be deployed unchanged to Workers.
