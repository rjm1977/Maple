# FSI Foundation pilot

Separate, fictional-data-only prototype of a local relational store. Do not deploy this demo server for real customer records. Requires Node 24 with built-in node:sqlite; no new npm packages, account or subscription. Run from repository root:

    node scripts/foundation-smoke.mjs
    node foundation/demo-server.mjs

The demo binds localhost by default. It expects HTTPS for Secure cookies (localhost browser exception may apply); a temporary HTTPS sandbox is used for remote demonstrations. FSI_DEMO_DIR selects a private directory for the per-session SQLite files. Never commit the database files.

## Engineering donor

Reviewed [Atomic CRM](https://github.com/marmelab/atomic-crm) at revision 3db4d5befc143a8def15ce4c1f504b0918a287fc, including MIT license, supabase/migrations/20240730075029_init_db.sql and 20260314120000_activity_log_view.sql. Adapted relational links, indexes and the unified activity view pattern. The implementation is original FSI SQLite code, not a port of Atomic CRM's React, PostgREST, RLS or Supabase authentication. Atomic CRM's licence permits reuse, with copyright and licence notice retained for substantial copied material. No upstream code dependency has been installed. Authentication for commercial use remains outstanding.

## Scope and limitations

- Snapshot compatibility retains the existing UI and commercial logic; the server writes only changed record rows, but the client still uploads/downloads the full snapshot. Record-level endpoints and offline sync are future work.
- Per-collection tables, foreign keys, indexed account queries, version conflict checking, transactional commits and metadata-only audit counts. JSON payloads preserve existing FSI fields; full typed relational modelling remains future work.
- Deliberately isolated from Vercel Blob, Groq, Gmail and procurement APIs. No production changes, data import or real customer data.
- Demo cookie provides session isolation, not authenticated business-user identity. Temporary storage, not a durable service or production backup. Do not use for employer data.
- SQLite on persistent local disk is not appropriate for ephemeral serverless storage. A commercial deployment needs employer approval, proper login and authorization, durable hosting, backup and recovery, and migration compatibility tests. Existing production remains unchanged.
