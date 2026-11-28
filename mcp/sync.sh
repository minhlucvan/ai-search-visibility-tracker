#!/usr/bin/env bash
# Copy the shared engine from ../src into mcp/lib (run before testing or publishing).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p lib
cp ../src/util.js ../src/analyze.js ../src/llm.js lib/
echo "synced engine into mcp/lib"
