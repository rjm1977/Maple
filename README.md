# FSI Sales Engine

Private business application for South Wales Fork Trucks Hire Ltd.

## Current release

- **Preview:** v0.14.0 workflow and Company 360 upgrade in progress
- **Production:** v0.12.0 remains protected and unchanged
- **Production data:** separate from Preview
- **AI:** Groq free-tier model `openai/gpt-oss-20b`; no paid fallback
- **AI safety:** no automatic CRM writes or email sending; human approval remains required

## Source recovery warning

This repository contains a verified recovery of the application UI and supporting configuration from the v0.13.0 Preview deployment, plus the v0.14.0 client-side upgrade.

The following deployed server-side functions are **not yet included as readable source** because the source retrieval service truncated them:

- `src/api/assistant.js`
- `src/api/demo-company.js`
- `src/api/send-email.js`
- `src/api/state.js`

The exact already-deployed Vercel file hashes are available in the recovery notes and have been reused for Preview-only deployment. Do not connect this partial repository to automatic Vercel deployment or promote it to Production until those API files have been restored and independently reviewed.

## Data protection

- Do not alter or combine the Production and Preview Blob storage paths.
- Do not import synthetic Preview records into Production.
- Keep Vercel SSO protection enabled.
- Do not add credentials, API keys or app passwords to Git.
- Preserve the simplified one-screen prospect form.
- Preserve the Groq free-tier model and human approval gates.

See [FSI 2.0 programme](docs/FSI-2.0-programme.md) and [release acceptance checks](docs/release-acceptance.md).
