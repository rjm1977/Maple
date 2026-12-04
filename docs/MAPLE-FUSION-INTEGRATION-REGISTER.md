# Maple Fusion recovery integration register
Goal: one time-poor materials-handling salesperson in South/West Wales and agreed border territory; no subscriptions, no paid fallback, no work-computer storage dependency. Preserve existing code. No integration is considered live merely because its code exists.

## Recovery order and proof gates
| Capability | Existing evidence / implementation | Next gate |
|---|---|---|
| Companies House bulk | scripts/atlas_bulk.py, scripts/atlas_cloud_pack.mjs, scripts/atlas_cloud_stage.py | Real official snapshot staged, hash readback, territory gate, publish once |
| ONS postcode directory | scripts/atlas_cloud_ons.py, scripts/atlas_cloud_recover.py | Official archive verified and exact membership evaluated; do not silently widen territory |
| Cloudflare D1 | atlas_catalogue tables installed; fixture and direct indexed reads verified | Real catalogue present; production auth, backup/recovery and account free plan verified |
| Overture places | scripts/atlas_fusion.py, src/atlas-geo.js, docs/FSI-ATLAS-RECONCILIATION.md | Restore mapped-site catalogue with attribution; expand regional bounding boxes carefully; possible identity is not confirmed |
| OSM/Geofabrik | docs/atlas-contact-quality.md, src/industrial-hunter.js | Regional extract licensing and comparative quality review; no bulk shared Overpass |
| FSA | cloud/fusion/atlas.mjs, src/hunter.js | Persist source observations, district validation and attribution; refresh selectively |
| Postcodes.io | cloud/fusion/atlas.mjs | Use sparingly for address resolution; prefer offline ONS coordinates when retained appropriately |
| First-party business contact discovery | scripts/atlas_fusion.py, src/atlas-quick-check.js | Listed phone and web evidence retained separately from confirmed contact; no scraping Google Maps; Google Maps links only on user click |
| Find a Tender | src/market.js, src/api/market.js, scripts/market-smoke.mjs | Restore live official notice read, relevance filter, evidence link, approval-based follow-up |
| Sell2Wales | previously proposed; source connection previously failed | Official supported feed and terms verified before enabling; no workaround of source access controls |
| Commercial Cortex and Memory | src/commercial-cortex.js, src/commercial-memory.js, src/api/memory.js, tests/commercial-cortex.test.mjs | Reuse existing logic; verify D1 search/index support before selecting implementation; do not duplicate CRM state |
| Neural / Groq | cloud/fusion/neural.mjs, src/atlas-ai.js | Confirm free provider access and real structured output; persistent cache; no CRM data in sector prompts |
| Workers AI | cloud/fusion/router.mjs | Confirm plan/model quota before enabling; no paid fallback |
| Calendar Autopilot | docs/atlas-calendar-autopilot.md, src/territory-commander.js | Use confirmed physical visit/depot only; exact postcode and 3-mile radius when coordinates available; no external calendar sync assumed |
| Hunter / qualification / company capture | src/hunter.js, src/hunter-qualification.js, tests/hunter-capture-gate.test.mjs | One company identity, source provenance, no duplicate CRM entries, explicit approval |
| Reverse Selling and stock matching | api/reverse.js, api/stock-focus.js, src/stock-workspace.js | Restore approved opportunity and specification matching with traceable evidence |
| Sales Radar | src/radar.js, src/radar-intelligence.js, src/api/radar-proof.js | Recover actual customer history, quote follow-ups, lost opportunities, renewal windows; test without fabricated demand |
| Gmail | src/email.js, src/api/email-status.js | Existing drafts/approval flow; verify secure send and consent, do not claim delivery before end-to-end receipt; no automated outreach |
| PDF.js document extraction | previous workshop capability | Verify retained implementation and document extraction, no unapproved upload of customer docs |
| ECharts | previous workshop capability | Verify retained implementation, recover useful compact sales view only |
| Dexie/offline sync | previous workshop capability | Do not restore persistent work-device storage; use cloud memory and ephemeral UI |
| Chromium/GitHub Actions | existing workflow gates | Test synthetic journeys then real sourced postcode searches; no customer data published; no automatic production deployment |

## Operating policy
All sources share one evidence and identity model. Registered office, mapped location, listed contact, verified contact, and actual buying intent are separate. Preserve source date and provenance. No live upstream requests or model calls for ordinary catalogue lookup. Refresh only when necessary; store source-derived evidence per terms; respect rate limits and licensing. No new subscriptions. New sources require a measured value and quota gate, not automatic integration. No feature releases until real catalogue, secure auth and end-to-end acceptance are confirmed.

## Current blocker
Cloudflare manual recovery trigger and encrypted credential configured; no build has run. Free plan not independently verified; billing endpoint denied. Import remains disabled. GitHub secret unavailable on fresh read-only run. The credential was previously shared in chat; replace/revoke before durable operation. This register is a recovery plan, not proof of functioning live integrations.
