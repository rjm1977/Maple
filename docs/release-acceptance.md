# Release acceptance checklist

Run these checks on a Preview deployment before any Production promotion.

## Safety and environment

- [ ] Deployment is Preview, not Production.
- [ ] Vercel SSO protection remains enabled.
- [ ] Preview reads and writes only the Preview state path.
- [ ] Production aliases, state path and record counts remain unchanged.
- [ ] No test-only records are visible in Production.
- [ ] No secrets are committed to Git.

## Core application

- [ ] Main application loads without a runtime error.
- [ ] Prospecting shows prospect records, contacts and sites.
- [ ] Accounts shows existing customers only.
- [ ] Global search opens the right company record.
- [ ] Prospect creation remains a simple single-screen flow.
- [ ] Duplicate company warning still works.

## My Work

- [ ] Overdue tasks rank first.
- [ ] Due-today tasks rank before future tasks.
- [ ] Undated tasks remain visible after dated work.
- [ ] Open works from every queue row.
- [ ] Complete works from every queue row.
- [ ] Completion survives reload.
- [ ] Failed cloud save restores the original task and gives a clear warning.

## Company 360

- [ ] Prospect and customer detail page headings and back links are correct.
- [ ] Snapshot counts agree with related CRM records.
- [ ] Contacts, equipment, sites, opportunities, actions and history are linked to the correct company.
- [ ] AI Copilot, Email and Road Mode receive the correct company ID.
- [ ] Log interaction saves the activity.
- [ ] Optional next action is saved as one linked task in the same save.
- [ ] Failed interaction save does not leave a false success state or duplicate records.

## AI and communications

- [ ] AI status reports the configured Groq free-tier model.
- [ ] No paid model fallback is enabled.
- [ ] AI outputs remain drafts/recommendations until approved.
- [ ] Email sending remains disabled until Gmail App Password is configured.
- [ ] No email is sent during testing without an explicit test recipient and approval.

## Before Production

- [ ] Complete source for all API handlers is in Git.
- [ ] Build is reproducible from the committed source.
- [ ] All relevant interactive tests pass in Preview.
- [ ] Backup and restore have been exercised.
- [ ] Production rollout has a rollback path and an explicitly approved change set.
