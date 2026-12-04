#!/usr/bin/env bash
# tools/run-zp-chat-real.sh <check.mjs> (t787u): runs one real-data chat check with the data env baked in (paths only, no secret).
# t770u-zp-chat-sage must NOT get ZP_CHAT_DATA_DIR: run it with plain node, not this script.
export ZP_CHAT_DATA_DIR=/workspace/website/preview-zp-light-chat-t727u/build-t640u/zp-chat-data-t780u
export T780U_AUDIT=/workspace/website/preview-zp-light-chat-t727u/build-t640u/audit-t780u/audit-before-85daf1a.json
cd "$(dirname "$0")/.."
node "$1"
