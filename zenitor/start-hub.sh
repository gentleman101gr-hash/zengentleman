#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/hub"
exec node server.js
