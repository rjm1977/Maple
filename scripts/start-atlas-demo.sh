#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
# User-owned storage outside Git. Never commit a catalogue or CRM database.
export ATLAS_DEMO_HOME="${ATLAS_DEMO_HOME:-$HOME/.local/share/maple-atlas-demo}"
if [[ "${CODESPACES:-false}" == true && -z "${ATLAS_DEMO_HOME_OVERRIDE:-}" ]]; then
  export ATLAS_DEMO_HOME="/workspaces/.maple-atlas-demo"
fi
mkdir -p "$ATLAS_DEMO_HOME"
chmod 700 "$ATLAS_DEMO_HOME"
if [[ ! -f "$ATLAS_DEMO_HOME/node_modules/@electric-sql/pglite/dist/index.js" ]]; then
  npm install --prefix "$ATLAS_DEMO_HOME" --no-package-lock --no-audit --no-fund @electric-sql/pglite@0.3.14
fi
if [[ ! -s "$ATLAS_DEMO_HOME/atlas-fusion.json" || "${1:-}" == "--refresh" ]]; then
  if [[ ! -x "$ATLAS_DEMO_HOME/venv/bin/overturemaps" ]]; then
    python3 -m venv "$ATLAS_DEMO_HOME/venv"
    "$ATLAS_DEMO_HOME/venv/bin/pip" install --disable-pip-version-check overturemaps==2.1.1
  fi
  temp=$(mktemp -d "$ATLAS_DEMO_HOME/download.XXXXXX")
  trap 'rm -rf "$temp"' EXIT
  if timeout 180 "$ATLAS_DEMO_HOME/venv/bin/overturemaps" download --bbox=-4.06,51.55,-3.64,51.72 --type=place -f geojson -o "$temp/places.geojson" && python3 scripts/prepare-atlas-demo.py "$temp/places.geojson" "$ATLAS_DEMO_HOME"; then
    echo "Regional source refreshed."
  elif [[ -s "$ATLAS_DEMO_HOME/atlas-fusion.json" ]]; then
    echo "Refresh failed; retaining previously saved regional map."
  else
    echo "Real mapped source unavailable. Trial cannot start without a catalogue." >&2
    exit 1
  fi
  rm -rf "$temp"
  trap - EXIT
fi
echo "Open forwarded port 8787. Keep its visibility Private."
exec node scripts/atlas-demo-server.mjs
