#!/bin/bash
# ─── Byg macOS .app fil ──────────────────────────────────────────────────────
# Kør dette script for at bygge en distribuerbar .app og .dmg fil.
# Resultatet gemmes i mappen "dist/"

set -e
cd "$(dirname "${BASH_SOURCE[0]}")"

echo ""
echo "  Bygger Administrationsfirma.app..."
echo "  ──────────────────────────────────"

if ! command -v node &> /dev/null; then
  echo "  ⚠  Node.js mangler. Download på https://nodejs.org"; exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "  → Installerer afhængigheder (kan tage 3-5 min første gang)..."
  npm install
  echo "  ✓ Afhængigheder installeret"
fi

echo "  → Bygger app (dette tager ca. 1-2 minutter)..."
npm run build-mac

echo ""
echo "  ✓ Færdig! Find din app i mappen: dist/"
echo "    Du kan installere .dmg-filen direkte."
echo ""
