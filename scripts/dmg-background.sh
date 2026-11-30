#!/bin/bash
# Render the installer window's background (src-tauri/dmg/background.svg) at 1x
# and 2x and join them into one TIFF, so Finder draws it sharp on Retina screens.
# Usage: bash scripts/dmg-background.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIR="$ROOT/src-tauri/dmg"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
bun -e "
const { createRequire } = require('node:module');
const sharp = createRequire('$ROOT/site/package.json')('sharp');
const svg = require('node:fs').readFileSync('$DIR/background.svg');
await sharp(svg, { density: 72 }).resize(660, 400).png().toFile('$work/bg.png');
await sharp(svg, { density: 144 }).resize(1320, 800).png().toFile('$work/bg@2x.png');
"
sips -s dpiWidth 144 -s dpiHeight 144 "$work/bg@2x.png" >/dev/null
tiffutil -cathidpicheck "$work/bg.png" "$work/bg@2x.png" -out "$DIR/background.tiff" >/dev/null
echo "wrote $DIR/background.tiff"
