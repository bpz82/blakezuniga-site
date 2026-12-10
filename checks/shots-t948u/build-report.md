# t948u home slide: build report

Branch preview-home-slide-t948u (off 1fb18eb). Nothing pushed, main untouched.
Note: this report and the shots are inside the worktree (checks/shots-t948u/) because the session could not write to /workspace/website/home-slide-t948u/ without approval. Copy them there if wanted.

## What changed
- harness.js layout() (~line 726-733): deleted the fit-shrink (old lines 730-734: `nTiles`, `fit`, `if (size > fit) size = ...`) and reworded 2 comment lines. Base `size` formula untouched. Net: -5 code/comment lines, 0 additions of logic.
- checks/t948u-home-slide.mjs (new), checks/REGISTRY.md (+1 row), checks/logs/t948u-home-slide-{before,after}.log.
- No harness.css change was needed.

## Existing slide code reused (no new mechanism)
- layout(): `rowX = max(rowMin, (vw-total0)/2)` (harness.js:745) starts a too-wide row at the left margin; `maxScroll = max(0, total-(vw-2*rowX))` (:748); `scroll` clamp (:749).
- bindRowPointer pointerdown/move/up (:334-390) drag-scroll when maxScroll > 0; focus scroll-into-view (:396-406); render() translate3d `- scroll` (:600).
- `.zg-ring` overflow hidden + `.zg-dragging` (harness.css:20-65) unchanged.
- ZP same-tab tile and the Flip fix (1fb18eb) untouched.

## Results
Measured (check, real Chrome SwiftShader, vs base 9c3ebd3):
- 393x852: base tiles 102.08 px; before fix (1fb18eb) 77.72 px, row top 680.28 vs 655.92 (FAIL); after fix 102.08 px, row top 655.92 identical (PASS). Row overflows at rest, a right-to-left drag moved tile 0 from x=15.96 to -79.34; after scrolling to the end the ZP tile is at x 274.96..377.04 (right margin 16), fully inside, and is the elementFromPoint hit target.
- 1280x800: 123.84 px both before and after (4 tiles already fit on desktop), so the desktop assertions pass before and after; the fail-before comes from the phone case. Desktop never scrolls (nothing to scroll).
- Fail-before: checks/logs/t948u-home-slide-before.log (exit 1, 2 assertions). Pass-after: checks/logs/t948u-home-slide-after.log (exit 0, ALL PASS).
- Initial view at 393: Contact, Collaborative Projects, Vinyl Vault at base size/position, ZP tile partly peeking at the right edge (see branch-home-393.png).

Suite (suite.sh, clean tree):
- green: t453u t457u(2) t458u t468u t470u(2) t473u (tile formula pin still passes) t475u t545u t547u t623u t845u-slow t857u t926u.
- RED t479u-vv-seo, t495u-bz-seo-ai, t802u-vv-remove-three: each only the assertion "harness.js equals baseline + t845u hunks only" (1 failing each). Not edited, allowed-diff data untouched.
- RED t452u-title-amp-size: pre-existing, fails identically on 1fb18eb (amp ratio 0.1281 / 0.0853), unrelated.
- t948u-home-slide: exit 124 under suite.sh only because the runner's `timeout 120` is shorter than its ~2 min run (4 concurrent SwiftShader loads); passes standalone. Suggest raising the runner timeout for this id.
- Boundary count: 246 not allowlisted (unchanged).

## Proposed minimal allowed-hunk addition (text only, needs Blake's OK by name)
Add one harness.js hunk to checks/t845u-allowed-diff.mjs. OLD (must occur once in baseline) = these 7 lines starting at "// layout) they are ~102 x 102 px":
```
  // layout) they are ~102 x 102 px (the old clunky ones were 123 x 123). Lighter chrome stays (harness.css). Never below 56 px,
  // and the scaled row must fit the margins. The row's bottom edge does not depend on the height (scale is about centre-bottom),
```
NEW =
```
  // layout) they are ~102 x 102 px (the old clunky ones were 123 x 123). Lighter chrome stays (harness.css). Never below 56 px.
  // t948u: tiles keep this size; a row wider than the viewport scrolls (drag) instead of shrinking the tiles. The row bottom edge does not depend on the height (scale is about centre-bottom),
```
and a second hunk: OLD = the 5 fit-shrink lines (the "Vinyl Vault (Blake, 23 Nov 2026)" comment 2 lines + `const nTiles`, `const fit`, `if (size > fit)` lines, see `git diff -U0 -- harness.js`), NEW = empty. Caveat: if the baseline 92ef57b lacks the fit block (it was added 23 Nov, before ba754ae so probably present), the hunk is instead "remove nothing" and the pin would reduce to the 2-line comment hunk; verify OLD occurs once in the baseline.

## Screenshots (checks/shots-t948u/)
base-home-393.png, branch-home-393.png (initial, 3 big tiles + peeking 4th), branch-home-393-swiped.png (ZP in view), base-home-1280.png, branch-home-1280.png.
