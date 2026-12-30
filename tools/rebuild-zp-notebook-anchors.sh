#!/usr/bin/env bash
set -euo pipefail

ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
DATA_DIR=/workspace/website/task-temp/WB-116
PAGES_MANIFEST=${1:-$DATA_DIR/pages-manifest.json}
QUOTES=${2:-$DATA_DIR/quotes.json}
OCR_CACHE=${3:-$DATA_DIR/ocr-cache.json}

if (( $# > 3 )); then
  echo "Usage: $0 [pages-manifest.json [quotes.json [ocr-cache.json]]]" >&2
  exit 2
fi

python3 "$ROOT/tools/zp-notebook-anchors.py" \
  --pages-manifest "$PAGES_MANIFEST" \
  --quotes "$QUOTES" \
  --out "$DATA_DIR/anchors.json" \
  --ocr-cache "$OCR_CACHE" \
  --web-out "$ROOT/zp-member/notes/app/data/notebook-anchors.json"
