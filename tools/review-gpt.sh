#!/usr/bin/env bash
# tools/review-gpt.sh (t963u): the ChatGPT reviewer step for a converted check.
#   tools/review-gpt.sh <old-check-path-or-git-rev:path> <new-check-path> <plants-log> [round]
# Judges the NEW check ONLY against the claims the OLD check made. Builds a prompt (RUBRIC + old + new + plants log), calls
# /workspace/manager/ai.sh gpt WEBSITE "<prompt>" <worktree>, saves checks/logs/<id>-t963u-review-r<round>.md, prints the verdict line.
# Caller stops after round 2: on round >= 2 FAIL the script prints "CAP REACHED" (remaining items are residual).
# Exit: 0 REVIEW PASS, 1 REVIEW FAIL, 2 usage/ENV (no verdict). REVIEW_GPT_DRY=1 writes the prompt to stdout and sends nothing.
set -uo pipefail
OLD="${1:-}"; NEW="${2:-}"; PLANTS="${3:-}"; ROUND="${4:-1}"
[ -z "$OLD" ] || [ -z "$NEW" ] || [ -z "$PLANTS" ] && { echo "usage: $0 <old-check-path-or-git-rev:path> <new-check-path> <plants-log> [round]" >&2; exit 2; }
[ -f "$NEW" ] || { echo "ENV new check not found: $NEW" >&2; exit 2; }
[ -f "$PLANTS" ] || { echo "ENV plants log not found: $PLANTS" >&2; exit 2; }
WT="$(git -C "$(dirname "$NEW")" rev-parse --show-toplevel)" || { echo "ENV new check is not inside a git worktree" >&2; exit 2; }
if [ -f "$OLD" ]; then OLD_TEXT="$(cat "$OLD")"
else OLD_TEXT="$(git -C "$WT" show "$OLD" 2>/dev/null)" || { echo "ENV cannot read old check: $OLD (path or <rev>:<path>)" >&2; exit 2; }; fi
ID="$(basename "$NEW" .mjs)"
OUT="$WT/checks/logs/${ID}-t963u-review-r${ROUND}.md"
mkdir -p "$WT/checks/logs"

PROMPT="$(cat <<EOF
You are the independent reviewer of a converted site check (t963u). Judge the NEW check ONLY against the claims the OLD check made.

RUBRIC
1. List every assertion (claim) the OLD check made: each row / expect / PASS-FAIL condition, as a short numbered list O1, O2, ...
2. For each, answer: is that behavior still caught by the NEW check? yes/no, and name the NEW row (or the plant in the plants log that proves it is caught). A claim is "caught" if breaking the behavior would make the NEW check exit nonzero; the plants log is evidence of that.
3. Decorative values are NOT required: exact hex/px literals retyped from the owning module, comments, log wording, ordering. Do not fail the review for them.
4. New nice-to-have suggestions go under a heading OPTIONAL and never make the review FAIL.
5. Be strict about real behavior: a claim only "caught" by a weaker proxy (a string present, a file exists) when the old one measured the behavior is NOT caught.
6. Round: ${ROUND}. Your output MUST end with exactly ONE final line, either:
   REVIEW PASS
   or
   REVIEW FAIL: <numbered list of old claims no longer caught, e.g. 1) O3 ... 2) O7 ...>
   Nothing after that line.

=== OLD CHECK ($OLD) ===
$OLD_TEXT

=== NEW CHECK ($NEW) ===
$(cat "$NEW")

=== PLANTS LOG ($PLANTS) ===
$(cat "$PLANTS")
EOF
)"

# big checks: ai.sh takes the prompt as one argument (Linux caps one argument at ~128 KB: "Argument list too long"); then the three texts go to files next to the review and the prompt tells the reviewer to read them
if [ "$(printf '%s' "$PROMPT" | wc -c)" -gt 100000 ]; then
  IN="${OUT%.md}.inputs"; mkdir -p "$IN"; printf '%s\n' "$OLD_TEXT" > "$IN/old-check.mjs"; cp "$NEW" "$IN/new-check.mjs"; cp "$PLANTS" "$IN/plants.log"
  PROMPT="$(printf '%s\n' "$PROMPT" | sed '/^=== OLD CHECK/,$d')
The three texts are too large for one prompt; READ them from these files (the OLD check is $IN/old-check.mjs, the NEW check is $IN/new-check.mjs, the plants log is $IN/plants.log) and then answer by the rubric above."
fi

if [ "${REVIEW_GPT_DRY:-}" = "1" ]; then printf '%s\n' "$PROMPT"; exit 0; fi
printf '%s\n' "$PROMPT" > "$OUT.prompt.tmp"
RESP="$("${REVIEW_GPT_AI:-/workspace/manager/ai.sh}" gpt WEBSITE "$PROMPT" "$WT" 2>"$OUT.err.tmp")"; RC=$?
rm -f "$OUT.prompt.tmp"
if [ $RC -ne 0 ] || [ -z "$RESP" ]; then echo "ENV ai.sh gpt failed (exit $RC): $(head -c 300 "$OUT.err.tmp")" >&2; rm -f "$OUT.err.tmp"; exit 2; fi
rm -f "$OUT.err.tmp"
printf '%s\n' "$RESP" > "$OUT"
VERDICT="$(printf '%s\n' "$RESP" | grep -E '^REVIEW (PASS|FAIL)' | tail -1)"
if [ -z "$VERDICT" ]; then echo "ENV reviewer gave no 'REVIEW PASS' / 'REVIEW FAIL:' line (see $OUT)" >&2; exit 2; fi
echo "$VERDICT"
echo "review saved: $OUT"
case "$VERDICT" in
  "REVIEW PASS"*) exit 0 ;;
  *) [ "$ROUND" -ge 2 ] && echo "CAP REACHED: round $ROUND still FAIL; the remaining items are residual (list them in the report)"; exit 1 ;;
esac
