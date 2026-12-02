# FSI Sales Engine v0.13.0 recovery snapshot

**Status: PARTIAL SOURCE RECOVERY. Do not deploy this branch.**

This branch preserves the exact recoverable source files from the READY Vercel Preview deployment created on 2 December 2026:

- Deployment ID: `dpl_UEJNTXs7ECwVoeAw4BUK5weatuau`
- Preview URL: `https://fsi-sales-intelligence-oj6mqwjn6-rjm2.vercel.app`
- Release reported by the application: `v0.13.0`

## Included

- CRM shell, dashboard and client-side application
- Company/Accounts and Prospecting interface
- AI Copilot interface
- Email composer interface
- Road Mode interface
- Package manifest, Vercel configuration and the exact email-status API handler

All recovered source files are stored under `src/`, matching the paths in the deployment source tree. Static client files were recovered from the Preview deployment itself. Configuration and the email-status handler were recovered from Vercel's deployment file contents.

## Missing source files

These four server-side handlers are part of the live Preview deployment but could not be recovered completely because Vercel's source-content response truncated their contents:

- `src/api/assistant.js`
- `src/api/demo-company.js`
- `src/api/send-email.js`
- `src/api/state.js`

They have deliberately **not** been replaced with guessed or empty implementations. The current live Preview continues to run its existing deployed functions, but this Git branch is not a complete buildable replacement.

## Safety and data boundaries

- This is a code recovery snapshot only. It does not contain the Vercel Blob CRM data.
- Environment variables and credentials are not stored in this repository.
- Do not copy Preview data into Production or change the storage paths as part of source recovery.
- Production was not changed during this recovery.
- Vercel SSO/deployment protection must remain enabled.
- Do not connect this partial branch to automatic Vercel deployment or promote it to Production.

## Next recovery task

Recover and verify the four missing server-side handlers from an authoritative source, then add them to this branch. After that, validate the full project build and exercise state reads/writes, AI requests and email configuration against a separate Preview environment before considering any release.
