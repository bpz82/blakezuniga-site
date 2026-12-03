#!/usr/bin/env bash
# tools/stage-zp-chat-preview.sh <out-dir> <books.clean.json> (t721u)
# Builds a Cloudflare Pages direct-upload layout for the ZP notes chat preview. Deploys NOTHING, no network.
#   <out>/site/                     this worktree's files (tracked, or untracked and not ignored), WITHOUT
#                                   .git*, CNAME, checks/, tools/, functions/, zp-chat-data/, node_modules/
#   <out>/functions/                copied from the worktree (imports ../../shared and ../../zp-chat-data)
#   <out>/shared/                   copied from the worktree; same relative layout as the worktree
#   <out>/zp-chat-data/notes-index.json   built from the PRIVATE books file (never under site/)
#   <out>/wrangler.jsonc            Pages project config with the AI binding (no secrets, no env values)
# Then runs tools/stage-zp-chat-verify.mjs (layout, esbuild bundle, notes not under site/).
# <out-dir> must be absent or empty (nothing is deleted).
# Deploy steps: see the t721u build report (how to stage, upload with wrangler pages deploy <out>/site, and set the
# dashboard-only switches ZP_CHAT_PREVIEW_OPEN / ZP_CHAT_DEBUG / GROQ_API_KEY). Nothing here deploys.
set -euo pipefail

OUT="${1:?usage: stage-zp-chat-preview.sh <out-dir> <books.clean.json>}"
BOOKS="${2:?usage: stage-zp-chat-preview.sh <out-dir> <books.clean.json>}"
REPO="$(cd "$(dirname "$0")/.." && pwd)"

if [ -e "$OUT" ] && [ -n "$(ls -A "$OUT" 2>/dev/null)" ]; then
  echo "FAIL out-dir must be absent or empty: $OUT" >&2
  exit 2
fi
if [ ! -f "$BOOKS" ]; then
  echo "FAIL books file not found" >&2
  exit 2
fi

mkdir -p "$OUT/site" "$OUT/zp-chat-data"

# 1. site: tracked or untracked-but-not-ignored files, minus the excluded paths. No git metadata.
n_site=0
while IFS= read -r -d '' f; do
  case "$f" in
    .git|.git/*|.git*|CNAME|checks/*|tools/*|functions/*|zp-chat-data/*|node_modules/*) continue ;;
  esac
  mkdir -p "$OUT/site/$(dirname "$f")"
  cp "$REPO/$f" "$OUT/site/$f"
  n_site=$((n_site + 1))
done < <(cd "$REPO" && git ls-files -z --cached --others --exclude-standard)

# 2. functions and shared, beside site/, so ../../shared and ../../zp-chat-data resolve as in the worktree.
cp -R "$REPO/functions" "$OUT/functions"
cp -R "$REPO/shared" "$OUT/shared"

# 3. notes index from the private books file. Counts only are printed.
node "$REPO/tools/build-zp-notes-index.mjs" "$BOOKS" "$OUT/zp-chat-data/notes-index.json"

# 4. Pages project config. No env values, no keys. ZP_CHAT_PREVIEW_OPEN and ZP_CHAT_DEBUG are set in the dashboard only.
cat > "$OUT/wrangler.jsonc" <<'JSONC'
{
  "name": "bz-zp-preview",
  "compatibility_date": "2026-12-01",
  "pages_build_output_dir": "./site",
  "ai": { "binding": "AI" }
}
JSONC

echo "staged site files: $n_site"

# 5. verify (layout, bundle, notes not under site/)
node "$REPO/tools/stage-zp-chat-verify.mjs" "$OUT"
