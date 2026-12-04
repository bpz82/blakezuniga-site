#!/usr/bin/env bash
# tools/run-zp-checks.sh [<log-dir>] [<name> ...] (t787u) — runs the ZP proofs + chat checks one by one and prints "<name> exit=<n> <last PASS/FAIL line>".
# Env baked in for the real-data chat checks (paths only, no secret): ZP_CHAT_DATA_DIR and T780U_AUDIT. t770u-zp-chat-sage runs WITHOUT ZP_CHAT_DATA_DIR.
# Uses a log dir for the full outputs (default /tmp/zp-checks-logs). Calls no live model.
set -u
REPO="$(cd "$(dirname "$0")/.." && pwd)"
LOGS="${1:-/tmp/zp-checks-logs}"
shift 2>/dev/null || true
mkdir -p "$LOGS"
DATA=/workspace/website/preview-zp-light-chat-t727u/build-t640u/zp-chat-data-t780u
AUDIT=/workspace/website/preview-zp-light-chat-t727u/build-t640u/audit-t780u/audit-before-85daf1a.json
ALL="proof-zp-paytoken proof-zp-accept-gate proof-zp-email2 proof-zp-email1 proof-zp-pay proof-zp-sending proof-zp-apply-addon proof-zp-apply-shell proof-zp-no-price proof-zp-price-owner proof-zp-light proof-zp-light-pay proof-zp-light-chat proof-zp-gold-gif t560u-zp-landing t619u-zp-one-screen t640u-module-boundaries t468u-launch-no-zp wb38-zp-join-one-screen t721u-zp-chat t721u-zp-chat-ui t721u-zp-chat-ui-browser t721u-zp-chat-realnotes t737u-zp-chat-poolexempt t737u-zp-chat-real t737u-zp-chat-semantic t754u-zp-chat-beta t754u-zp-chat-eval-tool t754u-zp-chat-eval t754u-zp-chat-probes t756u-zp-chat-exclude t759u-zp-chat-tune t770u-zp-chat-sage t780u-zp-chat-grounded proof-zp-notes-page proof-zp-members-app"
LIST="${*:-$ALL}"
cd "$REPO"
for n in $LIST; do
  if [ "$n" = "t770u-zp-chat-sage" ]; then
    node "checks/$n.mjs" > "$LOGS/$n.log" 2>&1
  else
    ZP_CHAT_DATA_DIR="$DATA" T780U_AUDIT="$AUDIT" node "checks/$n.mjs" > "$LOGS/$n.log" 2>&1
  fi
  code=$?
  echo "$n exit=$code | $(grep -E '^(PASS|FAIL|SKIP)' "$LOGS/$n.log" | tail -1 | cut -c1-170)"
done
