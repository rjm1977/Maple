# FSI Sales Engine 2.0 programme

## Objective

Build on the existing FSI Sales Engine rather than replacing it. The test for success is one continuous sales journey:

Speculative business → first contact → qualification → fleet understanding → site survey → equipment match → quotation → follow-up → order → delivery → after-sales.

Information should be recorded once against the company and reused throughout that journey.

## Operating principles

1. Keep the existing CRM, Blob data and working features. Do not migrate or reset customer records as part of an interface change.
2. Keep Production and Preview storage strictly separate.
3. Maintain the simplified, single-screen prospect capture process.
4. Keep AI on the existing Groq free-tier model unless the owner expressly approves a change. No paid model fallback, automatic email sending or unapproved CRM updates.
5. Make the human approval step visible for customer-facing communications and commercial record changes.
6. Minimise clicks, repeated typing and duplicate records. Assume the salesperson is short of time and frequently working between calls and site visits.
7. A release is not complete because it says READY. Test the real page, endpoints, save/reload behaviour and relevant user journeys.

## Phase 0: source and release safety

**Status: in progress**

- Recover the deployed client source and configuration into GitHub.
- Restore the four API handler source files from an authoritative source.
- Establish an explicitly Preview-only release process.
- Keep environment variables out of source control.
- Confirm storage paths, SSO protection and Production aliases before each release.

The current recovery branch is deliberately marked incomplete until the four API handlers have been restored.

## Phase 1: daily workflow and Company 360

**Client-side scope prepared in v0.14.0**

- Separate Prospecting from Accounts. Prospecting is for new business; Accounts is the existing customer portfolio.
- Keep Contacts and Sites accessible from the prospecting workspace without presenting existing customers as prospects.
- Prioritise My Work by overdue, due-today, upcoming and undated tasks, then by recorded task priority.
- Bind every Open and Complete task action, not only the first rendered row.
- Add a Company 360 snapshot for fleet records, sites, live opportunities and open actions.
- Add an interaction log for telephone calls, emails, meetings, site visits and notes.
- Allow the user to create the next follow-up in the same save as the interaction.
- Keep quick actions in company context: AI Copilot, email, Road Mode, follow-up, equipment and site.

### Acceptance checks

- Every task row's Open button opens the correct company, including customer accounts.
- Every task row's Complete button saves the status, remains completed after reload, and cannot silently lose a failed save.
- Overdue items appear before due-today, upcoming and undated work.
- A prospect and a customer each open the correct kind of Company 360 record.
- Logging an interaction adds one history item; adding a next action adds one linked task in the same successful save.
- A failed save restores the local activities/tasks without leaving a false success message.
- Existing prospect capture and duplicate checks continue to work.

## Phase 2: continuous prospect-to-customer journey

- Make prospect stages, first-contact outcome, source, qualification, next action and decision date explicit.
- Retain one company identity when a prospect becomes a customer.
- Promote the same record instead of creating a second customer record.
- Carry contacts, notes, sites, equipment information, opportunities and history through conversion.
- Put the next sensible action beside the current stage.

## Phase 3: integrated FSI AI Sales Assistant

- Use the currently selected company and its related CRM context as the default input.
- Reuse available company, contact, fleet, survey and opportunity information rather than asking for it again.
- Support prospect research, introductory email drafting, reply analysis, survey structuring, equipment-fit analysis and quotation checks.
- Make it clear what information the AI read and what work it performed.
- Present proposed changes and customer-facing drafts for approval before saving or sending.
- Keep a visible work log with request state, duration and outcome.
- Do not add paid AI dependencies or auto-run actions without approval.

## Phase 4: surveys and equipment intelligence

- Structure survey information around sites, operating environment, loads, lift heights, travel, shifts, hours, aisle constraints, surfaces, attachments, power/charging and safety requirements.
- Capture the customer's current fleet and replacement/part-ex opportunities.
- Match equipment against actual capacity, lift height, duty cycle, environment, power source and attachment needs.
- Explain why a machine is suitable and flag any requirement that is unknown or needs confirmation.
- Allow survey notes to feed the opportunity and quotation without re-keying.

## Phase 5: commercial opportunities and quotations

- Keep expected revenue, quoted revenue, expected gross profit, probability, expected close date, competitors, blockers, equipment requirements and next action together.
- Separate pipeline value from quoted value and confirmed orders.
- Provide a quotation preparation/checking workflow for machine, hire, term, delivery, training, servicing and commercial assumptions.
- Record quote revisions and the date sent.
- Require human approval for commercial changes and customer-facing documents.

## Phase 6: delivery and after-sales

- Convert a won opportunity into a delivery handover using the same company, site, equipment and contacts.
- Track order confirmation, preparation, delivery, training, handover and outstanding actions.
- Carry service, maintenance, hire review, renewal and customer-care reminders into My Work.
- Keep the installed fleet visible on Company 360.

## Technical direction

Do not migrate the existing Blob store just to make the architecture look modern. First restore complete source control, define and test the state schema, introduce automated backup/restore checks, and measure whether the current Blob model is actually limiting reliability or concurrency. A database assessment should compare ongoing cost, backup/recovery, concurrency, query needs and migration risk. Any later migration must be reversible and tested against a copied dataset before touching Production.
