#!/usr/bin/env bash
# The validation ladder: every rung must pass.
set -euo pipefail
cd "$(dirname "$0")/.."
npm run lint
npm run typecheck
npm test
npm run build
echo "verify: PASS"
