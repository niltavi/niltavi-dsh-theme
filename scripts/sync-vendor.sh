#!/bin/sh
# Refresh both palette snapshots, then run `npm run build`.
set -e
cd "$(dirname "$0")/.."
ASAR="/Applications/DeepSeek Harness.app/Contents/Resources/app.asar"
TMP="$(mktemp -d)"
npx --yes @electron/asar extract "$ASAR" "$TMP/app" >/dev/null
cp "$TMP"/app/dsh/node_modules/@deepseek-ai/dsh-client-ui-theme/src/styles/*.css vendor/dsh-styles/
rm -rf "$TMP"
NILTAVI="${NILTAVI_UI_DIR:-$HOME/.cache/niltavi-ui/repo}"
git -C "$NILTAVI" pull --ff-only -q 2>/dev/null || true
cp "$NILTAVI/src/theme/palette.css" vendor/niltavi-palette.css
