#!/usr/bin/env bash
# tools/stage-zp-chat-preview.sh <out-dir> <books.clean.json> [--data <generated-data-dir>] [--with-embed] (t721u; t737u options)
# Builds a Cloudflare Pages direct-upload layout for the ZP notes chat preview. Deploys NOTHING, no network.
#   <out>/site/                     this worktree's files (tracked, or untracked and not ignored), WITHOUT
#                                   .git*, CNAME, checks/, tools/, functions/, zp-chat-data/, node_modules/
#   <out>/functions/                copied from the worktree (imports ../../shared and ../../zp-chat-data)
#   <out>/shared/                   copied from the worktree; same relative layout as the worktree
#   <out>/zp-chat-data/notes-index.json   built from the PRIVATE books file (never under site/)
#   t737u: <out>/zp-chat-data/ also gets notes-vectors.js + calibration.json + suggestions.json (tools/zp-chat-stage-data.mjs).
#     --data <dir> (or env ZP_CHAT_DATA_DIR): copy index + vectors + calibration + suggestions from the
#     tools/zp-chat-deploy-data.mjs output. Without it: index from the books file, NO vectors (BM25 only), EMPTY pool.
#   --with-embed: ALSO stage functions/api/zp-embed.js (the gated deploy-time embed endpoint). The default (the FINAL
#     deploy) never ships it; the verify step asserts whichever was asked for.
#   t787u: <out>/zp-chat-data/notes-library.json   the members' notes page library (tools/build-zp-library.mjs: exclusions applied; ids + text
#                                   only), built from the same books file, with and without --data. Never under site/.
#   <out>/wrangler.jsonc            Pages project config: top-level AI binding + the question-log (t779u) and members (t797s) KV bindings on the PRODUCTION namespaces (go-live c);
#                                   env.preview = AI + the same two bindings on the PREVIEW namespaces; no secrets; ONE plain top-level var, the link-origin flag = "1" (go-live b, production only; its name is read from shared/zp-mail.js))
# Then runs tools/stage-zp-chat-verify.mjs (layout, esbuild bundle, notes not under site/).
# <out-dir> must be absent or empty (nothing is deleted).
# Deploy steps: see the t721u build report (how to stage, upload with wrangler pages deploy <out>/site, and set the
# dashboard-only switches ZP_CHAT_PREVIEW_OPEN / ZP_CHAT_DEBUG / GROQ_API_KEY). Nothing here deploys.
set -euo pipefail

USAGE="usage: stage-zp-chat-preview.sh <out-dir> <books.clean.json> [--data <generated-data-dir>] [--with-embed]"
OUT="${1:?$USAGE}"
BOOKS="${2:?$USAGE}"
shift 2
DATA="${ZP_CHAT_DATA_DIR:-}"
WITH_EMBED=0
while [ $# -gt 0 ]; do
  case "$1" in
    --data) DATA="${2:?$USAGE}"; shift 2 ;;
    --with-embed) WITH_EMBED=1; shift ;;
    *) echo "$USAGE" >&2; exit 2 ;;
  esac
done
if [ -n "$DATA" ] && [ ! -d "$DATA" ]; then
  echo "FAIL generated data dir not found" >&2
  exit 2
fi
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
#    t737u: functions/api/zp-embed.js (the deploy-time embed endpoint) is copied only with --with-embed.
n_fn=0
while IFS= read -r -d '' f; do
  rel="${f#"$REPO"/}"
  if [ "$rel" = "functions/api/zp-embed.js" ] && [ "$WITH_EMBED" != "1" ]; then continue; fi
  mkdir -p "$OUT/$(dirname "$rel")"
  cp "$f" "$OUT/$rel"
  n_fn=$((n_fn + 1))
done < <(find "$REPO/functions" -type f -print0)
cp -R "$REPO/shared" "$OUT/shared"
# combined preview: shared/zp-deliver.js imports ../emails/*.render.mjs (the apply / access / invite functions bundle it), so emails/ is
# also staged beside shared/ (the previews under site/emails/ are the served copies). No notes data lives in emails/.
cp -R "$REPO/emails" "$OUT/emails"

# 3. private chat data: index, vectors module, calibration, suggestions (t737u). Counts only are printed.
if [ -n "$DATA" ]; then
  node "$REPO/tools/zp-chat-stage-data.mjs" "$OUT/zp-chat-data" "$BOOKS" "$DATA"
else
  node "$REPO/tools/zp-chat-stage-data.mjs" "$OUT/zp-chat-data" "$BOOKS"
fi

# 3b. t787u: the library the notes page browses (GET /api/zp-library imports it). Built from the private books file; counts only are printed.
node "$REPO/tools/build-zp-library.mjs" "$BOOKS" "$OUT/zp-chat-data/notes-library.json"

# 4. Pages project config. No env values, no keys. ZP_CHAT_PREVIEW_OPEN and ZP_CHAT_DEBUG are set in the dashboard only.
#    t779u: the question-log KV namespace (free, title zp-chat-questions, created by WEBSITE) is the PREVIEW namespace of the log (env.preview).
#    THIS LINE IS THE ONE OWNER of the preview namespace id (it is an id, not a secret);
#    the binding NAME is owned by shared/zp-chat-log.js (BINDING) and is read from there, never retyped here.
#    Pages does not inherit bindings into env.preview, so the AI binding is repeated there (top-level ai stays for production).
ZP_CHAT_LOG_KV_ID="69746c612c3244b3a22714d1a89cd44e"
ZP_CHAT_LOG_BINDING="$(node --input-type=module -e "import('$REPO/shared/zp-chat-log.js').then((m) => process.stdout.write(m.BINDING))")"
if [ -z "$ZP_CHAT_LOG_BINDING" ]; then echo "FAIL could not read BINDING from shared/zp-chat-log.js" >&2; exit 2; fi
#    t797s: the members store (free KV namespace zp-members, created by the operator) is the PREVIEW namespace of the members store. THIS LINE IS THE ONE OWNER of
#    its preview namespace id (an id, not a secret); the binding NAME is owned by shared/zp-pay-config.js ENV_NAMES.membersKv and is read from there.
#    Order is stable: LOG, then MEMBERS.
ZP_MEMBERS_KV_ID="4babe773f65d4a7b907d50798327f0dc"
ZP_MEMBERS_BINDING="$(node --input-type=module -e "import('$REPO/shared/zp-pay-config.js').then((m) => process.stdout.write(m.ENV_NAMES.membersKv))")"
if [ -z "$ZP_MEMBERS_BINDING" ]; then echo "FAIL could not read ENV_NAMES.membersKv from shared/zp-pay-config.js" >&2; exit 2; fi
#    go-live (c): PRODUCTION deployments of this project get their OWN two namespaces, separate from preview (free KV namespaces created by the operator:
#    zp-chat-questions-prod = the question log, zp-members-prod = the members store). THESE TWO LINES ARE THE ONE OWNER of the production ids (ids, not secrets);
#    they are bound at the top level of wrangler.jsonc with the same binding names, in the same order (LOG, then MEMBERS).
ZP_CHAT_LOG_KV_ID_PROD="f0c3c5086b5640c687c419e872465fe8"
ZP_MEMBERS_KV_ID_PROD="6d853960621b4abeb31cb78d925acf10"
# kv-id-guard:begin  (run in isolation by checks/proof-zp-members-kv.mjs; reads the four ids above, no other state)
#    Fails the stage (exit 2) if any id is empty or not 32 lowercase hex characters, or if any two of the four ids are equal
#    (in particular a production id equal to a preview id: production and preview must never share a namespace).
kv_ids=("$ZP_CHAT_LOG_KV_ID" "$ZP_MEMBERS_KV_ID" "$ZP_CHAT_LOG_KV_ID_PROD" "$ZP_MEMBERS_KV_ID_PROD")
for i in 0 1 2 3; do
  if ! [[ "${kv_ids[$i]}" =~ ^[0-9a-f]{32}$ ]]; then echo "FAIL KV namespace id #$i is empty or not 32 hex characters" >&2; exit 2; fi
done
for i in 0 1 2 3; do
  for j in 0 1 2 3; do
    if [ "$i" -lt "$j" ] && [ "${kv_ids[$i]}" = "${kv_ids[$j]}" ]; then echo "FAIL KV namespace ids #$i and #$j are equal (production must not share a namespace with preview)" >&2; exit 2; fi
  done
done
# kv-id-guard:end
#    go-live (b): PRODUCTION deployments build every email link on the live origin through ONE plain (non-secret) Pages var at the top level of wrangler.jsonc
#    (env.preview gets none, so the preview alias keeps the preview origin). The var NAME is owned by shared/zp-mail.js (ZP_MAIL.linkOriginEnvFlag) and is read there, never retyped here.
ZP_LINK_FLAG_NAME="$(node --input-type=module -e "import('$REPO/shared/zp-mail.js').then((m) => process.stdout.write(m.ZP_MAIL.linkOriginEnvFlag))")"
if [ -z "$ZP_LINK_FLAG_NAME" ]; then echo "FAIL could not read linkOriginEnvFlag from shared/zp-mail.js" >&2; exit 2; fi
cat > "$OUT/wrangler.jsonc" <<JSONC
{
  "name": "bz-zp-preview",
  "compatibility_date": "2026-12-01",
  "pages_build_output_dir": "./site",
  "ai": { "binding": "AI" },
  "vars": { "$ZP_LINK_FLAG_NAME": "1" },
  "kv_namespaces": [
    { "binding": "$ZP_CHAT_LOG_BINDING", "id": "$ZP_CHAT_LOG_KV_ID_PROD" },
    { "binding": "$ZP_MEMBERS_BINDING", "id": "$ZP_MEMBERS_KV_ID_PROD" }
  ],
  "env": {
    "preview": {
      "ai": { "binding": "AI" },
      "kv_namespaces": [
        { "binding": "$ZP_CHAT_LOG_BINDING", "id": "$ZP_CHAT_LOG_KV_ID" },
        { "binding": "$ZP_MEMBERS_BINDING", "id": "$ZP_MEMBERS_KV_ID" }
      ]
    }
  }
}
JSONC

echo "staged site files: $n_site; function files: $n_fn; embed endpoint staged: $WITH_EMBED"

# 5. verify (layout, bundle, notes not under site/, size guard, embed endpoint present only when asked)
# t787u: the REAL private books file is named books.clean.json; only then must the library counts equal the landing line (zp-fit.js
# COPY_LINES[2]). A fixture books file (any other name) is still checked for shape, exclusions and the site/ leak scan.
VERIFY_ARGS=()
[ "$WITH_EMBED" = "1" ] && VERIFY_ARGS+=(--with-embed)
[ "$(basename "$BOOKS")" = "books.clean.json" ] && VERIFY_ARGS+=(--expect-copy-counts)
node "$REPO/tools/stage-zp-chat-verify.mjs" "$OUT" ${VERIFY_ARGS[@]+"${VERIFY_ARGS[@]}"}

