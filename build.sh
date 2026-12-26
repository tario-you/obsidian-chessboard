#!/bin/bash
# build.sh OUT_DIR: makes main.js, styles.css and manifest.json, the three files Obsidian loads
set -eu; OUT=${1:-dist}; mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd); cd "$(dirname "$0")"
[ -e node_modules ] || npm install --no-audit --no-fund
node_modules/.bin/rolldown src/main.js --format cjs --external obsidian --exports named --file "$OUT/main.js" >/dev/null
cat node_modules/@lichess-org/chessground/assets/chessground.{base,brown,cburnett}.css src/look.css > "$OUT/styles.css"; cp manifest.json "$OUT/"
