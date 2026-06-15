#!/usr/bin/env bash
# Packages only the shippable extension files into dist/pagepdf.zip
# (for Chrome Web Store / Edge Add-ons upload or a GitHub release asset).
set -euo pipefail

cd "$(dirname "$0")"
OUT="dist"
ZIP="$OUT/pagepdf.zip"

rm -rf "$OUT"
mkdir -p "$OUT"

# Files/dirs that make up the actual extension.
FILES=(
  manifest.json
  popup.html
  popup.css
  popup.js
  background.js
  offscreen.html
  offscreen.js
  icons
)

zip -r "$ZIP" "${FILES[@]}" \
  -x "*.DS_Store" >/dev/null

echo "Built $ZIP"
unzip -l "$ZIP" | tail -n +2
