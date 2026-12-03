# FSI Foundation: controlled migration design

Baseline: b6640906716fcc9c34bf5c82500862a36256ec87 (182 regression tests plus real connected browser test). Recovery branch: archive/fsi-verified-182. Do not promote this preview to production.

## Current change
Separate snapshot validation and financial invariants from the Blob transport without changing the API or capacity. Scope search before tokenising and reuse depot membership and field tokens. Exercise 1,000 companies and 10,000 linked activities in memory; this is not a live storage capacity claim.

## Next migration gate
Keep the seven canonical collections and their stable IDs. Proposed relational tables: companies, contacts, sites, equipment, opportunities, tasks, activities, workspace_settings, workspace_versions and audit_events. Preserve original fields, explicit missing values, source activity references and archived records. Use workspace-scoped composite foreign keys to prohibit cross-company depot/deal links; enforce one primary contact per company. Store amounts as exact decimal values or integer pennies with separate quote basis and explicit known/unknown flags. Use an atomic transaction and optimistic version checks for multi-record approvals. Index company, depot, opportunity, due date, stage and renewal lookups.

Before any cutover: verify provider commercial-use terms and free quotas, design authenticated access and backup retention, test restore into an isolated workspace, compare record counts and canonical field-level content, validate financial totals and linked IDs, and run all regression and connected browser tests with a separate fictional database. Never silently discard legacy records. Keep Blob authoritative until verified; no production migration, no secrets copied, no billing changes. Backup export/restore and relational persistence are not implemented in this commit.

## Release checklist
- Preserve working build and original source.
- All existing regressions and new scale tests pass.
- Actual Groq and private Blob browser test remains mandatory on the development branch.
- Report measured timings separately from synthetic workload and live capacity.
- Preview only; production and actual customer data untouched.
