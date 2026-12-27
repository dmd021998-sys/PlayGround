#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
export PORT

/usr/bin/time -p npm install --no-audit --no-fund
/usr/bin/time -p npm run build

STATIC_DIR="$PROJECT_DIR/dist"
export STATIC_DIR
METADATA_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
export METADATA_DIR
/usr/bin/time -p mkdir -p "$METADATA_DIR"
/usr/bin/time -p node -e 'const fs = require("node:fs"); const path = require("node:path"); const project = process.cwd(); const directory = path.resolve(project, "dist"); fs.writeFileSync(path.join(process.env.METADATA_DIR, "deployment-output.json"), JSON.stringify({ project, directory }));'
/usr/bin/time -p node server.js
