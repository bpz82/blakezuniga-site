#!/usr/bin/env bash
# WB-38 helper: thin wrapper; the runner is tools/zp-pay-run-checks.mjs (same arguments).
exec node "$(dirname "$0")/zp-pay-run-checks.mjs" "$@"
