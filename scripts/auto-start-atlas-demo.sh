#!/usr/bin/env bash
# Only automatically start inside the user's own Codespace, not CI or ordinary clones.
set -euo pipefail
[[ "${CODESPACES:-false}" == "true" ]] || exit 0
cd "$(dirname "$0")/.."
umask 077
export ATLAS_DEMO_HOME="/workspaces/.maple-atlas-demo"
mkdir -p "$ATLAS_DEMO_HOME"
chmod 700 "$ATLAS_DEMO_HOME"
# Keep a single server per Codespace, including repeated editor attachments.
nohup flock -n "$ATLAS_DEMO_HOME/launcher.lock" bash scripts/start-atlas-demo.sh >>"$ATLAS_DEMO_HOME/launcher.log" 2>&1 </dev/null &
echo "Atlas automatic startup requested. The private port opens when the server listens."
