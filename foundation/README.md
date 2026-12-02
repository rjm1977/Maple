# FSI Foundation pilot

Separate, fictional-data-only prototype of a local relational store. Do not deploy this demo server for real customer records. Requires Node 24 with built-in node:sqlite; no account or subscription for the SQL store; the intelligence workspace uses pinned npm libraries. Run from repository root:

    npm --prefix foundation install --ignore-scripts --no-audit --no-fund
    node scripts/foundation-smoke.mjs
    node scripts/supercharge-smoke.mjs
    node foundation/demo-server.mjs

The demo binds localhost by default. It expects HTTPS for Secure cookies (localhost browser exception may apply); a temporary HTTPS sandbox is used for remote demonstrations. FSI_DEMO_DIR selects a private directory for the per-session SQLite files. Never commit the database files.

## Engineering donor

Reviewed [Atomic CRM](https://github.com/marmelab/atomic-crm) at revision 3db4d5befc143a8def15ce4c1f504b0918a287fc, including MIT license, supabase/migrations/20240730075029_init_db.sql and 20260314120000_activity_log_view.sql. Adapted relational links, indexes and the unified activity view pattern. The implementation is original FSI SQLite code, not a port of Atomic CRM's React, PostgREST, RLS or Supabase authentication. Atomic CRM's licence permits reuse, with copyright and licence notice retained for substantial copied material. No upstream code dependency has been installed. Authentication for commercial use remains outstanding.

## Scope and limitations

- Snapshot compatibility retains the existing UI and commercial logic; the server writes only changed record rows, but the client still uploads/downloads the full snapshot. Record-level endpoints and offline sync are future work.
- Per-collection tables, foreign keys, indexed account queries, version conflict checking, transactional commits and metadata-only audit counts. JSON payloads preserve existing FSI fields; full typed relational modelling remains future work.
- Deliberately isolated from Vercel Blob, Groq and Gmail. The public Find a Tender API is enabled for bounded market scans. No production changes, data import or real customer data.
- Demo cookie provides session isolation, not authenticated business-user identity. Temporary storage, not a durable service or production backup. Do not use for employer data.
- SQLite on persistent local disk is not appropriate for ephemeral serverless storage. A commercial deployment needs employer approval, proper login and authorization, durable hosting, backup and recovery, and migration compatibility tests. Existing production remains unchanged.

## Supercharge edition

- SQLite FTS5: ranked record evidence, deterministic industry synonyms and transactional index updates; not semantic AI.
- Reverse selling: compare six confirmed specification fields against open opportunities; not technical approval or an inventory system.
- Market Hunter: existing national procurement API, bounded recent scan, official source links. NRW waste/industrial datasets use conditional licences, so automated ingestion is not enabled.
- Capture: local text and selectable PDF extraction using PDF.js (up to 20 pages, 8 MB; no OCR or table reconstruction); rules propose possible clues and seller chooses one. Device-local SpeechRecognition only when available, no cloud fallback. Whisper.cpp and Docling are not installed; transcript/Markdown exports may be imported.
- ECharts and Dexie (Apache 2.0): locally served, no paid chart or storage service. Offline page asset cache, workspace-bound pending notes and explicit sync; no caching of API responses. Not full CRM offline operation. Browser storage can be cleared; not a backup. Never use the public demo for employer or confidential customer information.
- Exact retry note ID is idempotent; conflicts and lost workspace identity retain pending notes. No auto-import, automatic email, or automatic creation of opportunities.

## Unified commercial loop

My Work now shows up to five evidence-based recommendations, one per unscheduled account. Existing open commitments receive directly related stock or Radar evidence rather than new tasks; unrelated opportunity evidence remains in supporting views. A seller can explicitly save one stock focus from the Intelligence workspace; a version-checked SQLite write persists it in workspace settings. Unknown fields never count as matches and any conflict excludes a stock recommendation. Stock matching is preliminary screening, not engineering approval. Market discovery is still a user-triggered, bounded read-only public feed. Notes are still individually approved; conservative negation/uncertainty suppression is not full natural-language understanding. Existing live email and AI integrations are deliberately disabled in the isolated demo, and the recovered source is missing the send-email handler. Do not promote until these are recovered and verified, authentication and durable hosting are implemented, and full browser regression tests pass.
