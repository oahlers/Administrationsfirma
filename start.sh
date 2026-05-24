#!/bin/bash
# ─── Administrationsfirma – Start-script ────────────────────────────────────
# Dette script installerer afhængigheder og starter appen.

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo ""
echo "  Administrationsfirma"
echo "  ─────────────────────────────"

# Tjek Node.js
if ! command -v node &> /dev/null; then
  echo ""
  echo "  ⚠  Node.js er ikke installeret."
  echo "     Download fra: https://nodejs.org"
  echo ""
  exit 1
fi

# Installer afhængigheder hvis node_modules mangler
if [ ! -d "node_modules" ]; then
  echo "  → Installerer afhængigheder (kan tage 3-5 min første gang)..."
  npm install
  echo "  ✓ Installeret"
fi

echo "  → Starter app..."
echo ""
npm start
