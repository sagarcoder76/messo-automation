#!/usr/bin/env bash
# Packages the extension into dist/messo-automation-<version>.zip for the Chrome Web Store.
set -euo pipefail
cd "$(dirname "$0")"
VERSION=$(python3 -c "import json;print(json.load(open('manifest.json'))['version'])")
mkdir -p dist
OUT="dist/messo-automation-${VERSION}.zip"
rm -f "$OUT"
zip -qr "$OUT" manifest.json popup.html popup.js content-panel.js lib icons
echo "Built $OUT"
