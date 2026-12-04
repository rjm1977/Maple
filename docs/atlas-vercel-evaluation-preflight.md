# Atlas Autopilot private Vercel evaluation preflight
Branched from independently tested calendar-aware commit 047cc91b6cd068b9c1e7226c752e673b606cf2a5. Existing catch-all workshop router includes the tested Groq SIC-profile adapter (preview-only). Evaluation storage uses a new private Blob key to avoid mutating existing previews. Automatic deployment disabled. No data, credentials or test runner artifacts copied or published.

## Outstanding gates
- A separately provisioned validated regional Companies House and Overture Fusion source is required. Test snapshots are temporary, and no permanent catalogue provider is configured on Vercel. Do not transfer runner artifacts or modify their safeguards. Groq and Blob preview environment names exist; their runtime status has not been verified for this branch.
- The previous catalogue export is about 5 MB; standard Vercel Function response limit is 4.5 MB. Choose supported streaming or bounded paging and test on the actual preview.
- The current project is not linked to a Git repository. Use an authorized deployment from reviewed source (or an explicitly configured connection) after the release gates pass. No production, billing or protection changes.
- A single private preview release should require successful authenticated real-data and Groq checks, no manual upload in the browser, isolated trial state, and a mobile browser pass. This checkpoint is preparation only, not a deployment or hosted demo.
