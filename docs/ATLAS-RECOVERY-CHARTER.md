# Atlas recovery charter — 4 December 2026

## Product
A territory-limited industrial prospecting engine for one time-poor salesperson. One postcode or a verified appointment location. Default screen returns five actionable, evidence-ranked prospects, with additional candidates collapsed. Human actions: call a sourced number, open verified/listed premises with status visible, save or skip, correct evidence if necessary. No required manual import, scoring, category selection or AI prompts. No automatic messages or confirmed sales claims.

## Preserve
Base: preview/atlas-autopilot-connected (do not discard original modules or tests); feature/maple-fusion-cloud contains separate Cloudflare D1 and Worker pilot. Existing deployment remains untouched by this charter. Recover scripts/atlas_bulk.py, scripts/companies_house_filter.py, scripts/export_atlas.py, scripts/overture_industrial.py, scripts/atlas_reconcile.py, scripts/atlas_fusion.py and tests. Preserve src/atlas-one.js, atlas-commercial.js, atlas-fusion.js, atlas-ai.js, atlas-autopilot.js, maple-identity.js and quick-check rules. Previous history reports 19,577 regional legal candidates, 58 SA11 candidates and 164 mapped sites; current data is not assumed retained or current.

## Correct architecture
1. Cloud CI (standard GitHub Actions runner) performs bounded public snapshot ingestion and reconciliation; no work PC dependence. Review source licensing, terms and provenance. Do not publish customer data, secrets, or raw contact datasets in public GitHub.
2. Add versioned indexed D1 catalogue with separate company, site, match/evidence, refresh manifest and private disposition tables. Exact company-number key; distinct site ID; no fuzzy automatic merges. Stage a new version and validate counts, source date, territory boundaries and duplicate conflicts before switching active manifest. Retain last known-good snapshot. Import only regional candidate rows and bounded enrichment; account for D1 index writes and remaining daily allowance, split over days if necessary. Do not store multi-MB snapshot as one row.
3. Worker serves small indexed postcode results (exact district, validated full postcode and distance only for actual geocoded sites). No external request or AI dependency for ordinary search. Explicit boundary configuration using approved local authorities or postcode index; prefixes alone are insufficient.
4. Recover site-first evidence, legal identity suggestions and conservative ranking. Distinguish registered offices, mapped listings, independently checked trading premises, listed contact numbers and genuinely confirmed buying signals. FSA is a supplementary source. No routine shared Overpass calls.
5. Recover automatic calendar-area suggestions, saved/skipped memory, and the original structured grounded sector advice. AI optional, free-plan verification mandatory before use; no paid fallback. No invented phone or buyer.
6. Production auth and backup/restore gate: private per-user data; never mix demo cookie with CRM; employer permission and retention review before real customer data. Independent encrypted cloud backup, tested restore. Verify free-tier status and enforce caps; no paid plans, no local permanent storage.

## Release gates in order
A. Rebuild official snapshot and persist it in cloud D1, prove real SA11 lookup with meaningful candidate set, compare previous 58 as a historical reference only. Test out-of-territory exclusion, duplicate IDs, stale/malformed import rejection and rollback.
B. Restore mapped industrial sites and legal/site evidence reconciliation. Confirm status and source dates; run exact postcode, radius and site-vs-registered-office checks.
C. Browser end-to-end: actual postcode form → cloud API → indexed results → save/skip → reload → fresh device/session; assert actual live result count and evidence, no fake rows. Mobile and desktop. Cached search target under 2s measured; show visible errors, partial coverage and source age. Search remains available when live source or AI is down.
D. Connect verified free AI and calendar-driven Autopilot only after A–C. Actual provider inference and failure tests; baseline deterministic rankings always usable. Scheduled refresh must complete in bounded, retryable stages; no claims of real-time buying intent.

No deployment or catalogue import is authorized by this documentation change alone. Do not retire original Workshop or claim the project commercially usable before real authenticated browser tests and security gates.
