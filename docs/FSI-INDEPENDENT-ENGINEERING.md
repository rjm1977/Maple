# Independent engineering pipeline
This dedicated testing branch runs three separate GitHub Actions jobs without using a Vercel deployment, paid runner, customer data, or service credential. The branch disables automatic Vercel deployments in its own vercel.json. Do not merge the branch to production. The public repository must not contain secrets or customer data, including in workflow logs.

The regression job runs the exact current packaging and regression script in a non-Vercel environment. The database job executes the real embedded PostgreSQL laboratory with synthetic records, independent restore, stale-version rejection, and referential/financial checks. The Chromium job uses the actual UI source but simulated AI and in-memory storage; it is not a live integration test. The original live Vercel Groq/Blob gate is retained unchanged on the development branch. Hosted PostgreSQL, remote durability, and credentialed AI/cloud require separate tests before release.

Review all jobs and failure logs before modifying the development branch. A passing CI run is not a production release. Do not loosen assertions or introduce secrets into this pipeline.
