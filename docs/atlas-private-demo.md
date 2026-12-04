# Private Atlas trial without Vercel
Open the test/atlas-one branch in GitHub Codespaces. Select the Atlas private trial dev container, smallest available machine, and check your included usage / spending limit before creation. In the terminal run:

```bash
bash scripts/start-atlas-demo.sh
```

Open Ports > 8787 > Open in Browser. Confirm Private visibility; do not expose publicly. Click Atlas. The launcher downloads the actual Overture regional pilot (Swansea / Neath / Port Talbot), validates and stores it outside the Git repository. Search happens against that real source snapshot, not live per-company internet verification. Stop the Codespace when finished. To refresh the source deliberately, stop the server (Ctrl+C), then run the launcher with --refresh. Failed refresh retains the previous copy.

The isolated embedded PostgreSQL database starts empty. Existing live CRM is not connected. You can create trial calendar bookings and bookmarks. For registered-company research, supply a separately prepared, authorised regional atlas-real.json in the private demo directory, or use the existing manual catalogue input. No Companies House download or export guard is changed. Mapped data works without the register. No legal snapshot is assumed if none supplied. If you have an authorised Groq key, configure GROQ_API_KEY as an account Codespaces secret for Maple, restart, and AI sector advice can use it. Actions secrets are not copied into Codespaces. Without it, deterministic guidance only. The new server intentionally supports Atlas-related endpoints and isolated CRM only; other hosted integrations are unavailable. No external communication or production deployment. The test harness uses fictional data. Source evidence remains unverified. Free included Codespaces allowance is finite; this is a user-initiated personal trial, not a permanent hosting solution.

Existing Codespace on test/atlas-one: stop any existing launcher with Ctrl+C, then use `git pull --ff-only` followed by `bash scripts/start-atlas-demo.sh`. If the pull refuses because of local edits, stop and retain those edits. Do not reset or overwrite your workspace. The trial uses the existing lab-only workspace naming convention.

## Click-only setup for a newly created Codespace
[Create an Atlas Codespace](https://codespaces.new/rjm1977/Maple/tree/test/atlas-one). The updated dev container runs the launcher automatically on editor attachment, using a lock to avoid duplicate servers. The private port is configured to open the browser and the root redirects directly to Atlas. If automatic opening is blocked by browser/editor settings, click the private forwarded port 8787 in the Ports tab. An older Codespace may still have the original dev container configuration; this change does not remotely update or restart it. No account allowance is verified. The automatic lifecycle configuration is not a hosted deployment or a verified personal Codespace session.
