# FSI personal commercial performance and career evidence

## Purpose
FSI must evidence the salesperson's own transferable B2B business development, sales management and account development performance. This is a core requirement, not another manual tracker. The intended career use is a credible commercial CV and interview evidence for Gibraltar, including B2B technology/services, telecoms, iGaming supplier-side, fintech and account/partnership roles. It must not imply sector experience or people-management responsibility not actually held.

## Design constraints
- Use existing company, contact, activity, task, opportunity and equipment records; record once. No extra data import, new paid AI service or email sending required.
- Integrate a Personal Performance section into My Work, with an expandable monthly/quarterly/annual report. Keep Accounts as the existing portfolio overview.
- Separate personal origination, ownership, closing and support/involvement. For each opportunity maintain explicit originator, lead owner, close role and shared-credit context; unknown attribution stays unknown. Never infer sole credit from record creator.
- Record dates of meaningful stage transitions and quote issuance, qualification, win/loss, delivery and onboarding. A printed draft is not an issued quotation. Track a dated stage history and changes to expected close date and value, not just the current stage.
- Capture the first actual commercial event once, with idempotent event identity. Revisions, rescheduled reminders and repeat AI reviews must not inflate activity counts.
- Distinguish estimated opportunity value, issued quote total/rate, contracted/booked value, invoiced revenue and realised gross profit. Store pricing basis, term, quantity, agreed amount, currency, date and evidence. Avoid mixing recurring rates with total contract values. Do not derive actual revenue/profit from forecasts or annualisation; no double counting renewals, hire periods or multiple payment schedules.
- New accounts: first verified won transaction with an account not previously trading, subject to salesperson confirmation and historical coverage. Record existing-account expansion, repeat sale, competitor displacement, dormant reactivation and referral/partner source explicitly.
- Targets are optional and user-defined. No invented quota or attainment. Unknown values, incomplete history and unverified outcomes must be visible; no false zeroes.
- Private evidence export: anonymise customer names and confidential commercial details for external use, preserve underlying source references for internal verification. No automatic disclosure or invented achievements.

## Measures and evidence
| Area | KPIs / evidence |
|---|---|
| New business | Unique personally sourced prospects, meaningful outbound contacts, inbound leads handled, decision-maker conversations, qualified opportunities, new accounts won, competitor wins, dormant account reactivations |
| Consultative sales | Discovery meetings, site surveys, demos/pitches, technical solution proposals, multi-stakeholder negotiations, finance/contract structures, distinct issued quotes |
| Pipeline management | Open qualified pipeline (total and by stage), weighted pipeline = sum eligible estimated values x recorded probability, unknown values/probabilities count, stage ageing, coverage vs configured target, next-action coverage |
| Conversion | Distinct opportunities qualified/won/lost, win rate = won / (won + lost) in the closed cohort, quote-to-win conversion using clearly defined issued-quote cohort with unresolved count, median sales-cycle duration from recorded qualified date to close, clear denominator and period |
| Financial results | Personally closed booked deal value, verified invoiced revenue, realised gross profit, GP percentage on consistent revenue basis, average/median won deal size, largest verified personally owned win; separate proposals from wins and personal vs shared/involved |
| Account development | Repeat business, existing-account expansion, cross-sell/upsell wins and recorded revenue/GP, service/training/hire opportunities, customer onboarding and verified retention/renewals where eligible historical records exist |
| Sales management discipline | Activity plan vs completion, overdue/undated actions, next-action coverage, forecast snapshots by month and actual closed booked value on matching basis, forecast variance and accuracy only after sufficient actual evidence |
| Partnerships | Qualified referrals, supplier/partner meetings and partner-sourced opportunities/wins; record personal contribution and resulting outcomes |
| Process improvement | Measured time savings from before/after workflow samples, approved AI suggestions, reduction of duplicate administrative steps, reporting consistency. AI-generated outputs alone do not prove productivity |
| Leadership | Only explicitly evidenced mentoring/coaching or coordination, if applicable; do not infer direct reports, team quota ownership or team-management experience |

## Reporting
Default monthly scorecard with current month, previous month, quarter, YTD and rolling 12 months; dates based on appropriate event dates and explicit reporting period. Show personal vs shared/support vs unknown attribution, missing financial fields and coverage. Distinguish leading indicators from lagging outcomes. Capture immutable month-end forecast snapshots; any correction must be auditable. Allow selected competency-specific evidence to become a draft CV bullet or STAR interview example using verified values and anonymised context. Export a monthly CSV or report only on request. Never equate weighted pipeline with achieved revenue.

## Acceptance criteria
1. Logging one call, one site visit or one qualified opportunity updates the correct personal score without extra manual entry. Completing a task alone does not count as a conversation.
2. Reopening, editing or re-saving a record does not increase counts; repeated quotes for one opportunity do not inflate opportunity conversion.
3. Won/lost status dates and original attribution remain available for historical reports; an opportunity without sufficient attribution is excluded from personal wins but shown as unknown/shared where applicable.
4. A weekly hire quote is never counted as full deal revenue; quote total, booked amount, invoiced amount and realised margin remain separate.
5. Forecasts use dated snapshots and compare to the same period/financial basis; missing target or actual displays not available.
6. Demonstrate a month-end summary with synthetic records and verify calculations independently, including missing data, cancellations, reversals, shared wins and date boundaries.
7. All new measures can be traced to CRM record IDs and dates. No production test writes, synthetic record imports or paid AI. Gmail remains suspended.
8. Preserve previous tested release and test preview before production. This document defines a requirement; feature implementation and deployment are separate work.
