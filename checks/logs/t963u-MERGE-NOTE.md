# t963u merge note (checking process rebuild): written Dec 10 2026, ~2:50 AM ET (updated at the end of the run)

## What to merge, per line (all branches are local, nothing pushed, nothing deployed, no site file edited, no file deleted)
| line | branch | tip | based on | how to merge |
|---|---|---|---|---|
| MAIN / launch candidate | preview-checks-main-int-t963u | 5134328 | preview-launch-t965u bbdf520 (already merged in) | fast-forward `preview-launch-t965u` to it (`git merge --ff-only preview-checks-main-int-t963u` from the candidate worktree); only checks/, tools/ and logs change, no site file |
| SLIDE | preview-checks-slide-int-t963u | ba2133b | preview-home-slide-t948u 756d81b | fast-forward; same MAIN converts that apply (SLIDE has no t640u-module-boundaries, so the counter fix is n/a) |
| VV | preview-checks-vv-int-t963u | fcc497b | preview-vv-community-p1 8ccc8a6 | fast-forward |
| ZP | preview-checks-zp-int-t963u | 06258a7 | preview-zp-backbtn-t952u 39fcbcb + the sample convert 795c055 | fast-forward / merge |

## Tools added to every line (tools/)
- `tools/suite.mjs`: ONE command, ONE verdict. `node tools/suite.mjs --tree . --target <preview-url> [--served-from <staged dir>]` runs every REGISTRY.md check against a clean git export, node pool + browser pool (2) in parallel, reruns a red once alone, SKIP/ENV never counts as green, and proves deployed == exported by sha256 when --target is given. Last line `SUITE GREEN n/n` or `SUITE RED ...`. Without --target the best it prints is `GREEN*` (exit 1 unless `--no-target`): nobody proved the deployed bytes.
- `tools/phone-diff.mjs` + `phone-diff-pages.json`: 393 px screenshot diff, live vs preview, per page (`--live <url|dir> --preview <url|dir> --site main|zp`). Live-vs-live noise floor measured first; structural live-vs-live disagreement = UNSTABLE (never green).
- `tools/review-gpt.sh`: the ChatGPT reviewer step (rubric, 2-round cap). MAIN has `tools/pw-launch.mjs` (copy of ZP's zp-pw-launch.mjs; t468u forbids ZP-named files there).
- `checks/t640u-module-boundaries.mjs` (ZP + MAIN): boundary counter is now a raw-count ratchet vs `checks/t640u-boundary-baseline.json` + list-change guard (allowlist / globals / baseline vs the live tip via git, or `checks/t640u-boundary-lists.sha256` with --no-git); an overdue deleteBy is a WARN (the 2027-03-12 date bomb is gone). After merging, set `LIVE_TIP` in that file to the commit that contains the baseline (until then the baseline ratchet has no live reference: plant P4 documents this).
- t737u-zp-chat-real: SKIP now exits 2 (ENV, not green). t770u-zp-chat-sage reads the Sage reference from the private store so the leak scan runs.


## Live main moved to d320ca7 (label fix)
Candidate + d320ca7 conflicts only in checks/REGISTRY.md (both sides append rows: keep both). I proved it on a throwaway branch `preview-checks-main-d320-t963u` (REGISTRY union): t457u-title-amp-world, t545u, t640u-module-boundaries PASS there. The livefix's own browser check t649u died on the loaded box (page closed after 399 s): rerun it alone on a quiet box.

## Suite results (one command each; GREEN* = no --target given, there is no deployed preview yet: add `--target <preview url>` to get a plain GREEN)
| line | command result |
|---|---|
| MAIN 5134328 (suite ran on 8626748; the tip adds only this note) | SUITE GREEN* 22/22 (458 s) |
| SLIDE ba2133b | SUITE GREEN* 20/20 (401 s) |
| VV fcc497b | SUITE GREEN* 24/24 (16.7 s) |
| ZP | first full run at 96b920d: RED 46/55 (3855 s) deployed==exported: 99/99 served files byte-identical to zp.blakezuniga.com. Reds and causes: t479u + t495u (MAIN/VV SEO checks mis-registered on the ZP line, red before my change too; delete group A), proof-zp-button (old byte pin '(g) stray files' flagged my new check files; FIXED in 9cc7639/06258a7: check files are not site files, plant on index.html still fails), t640u-asset-never-black (red on a PRISTINE 39fcbcb export too: this box's Chrome after the restore, not my change), t640u-device-one-source + t640u-orbit-shared (software-GL browser rows: `__amp7Shown` never true, screenshot timeout; same reds as the pre-change run), ENV t640u-orbit-direction + t640u-zp-adopts-shared (600 s timeouts under load), SKIP t770u-zp-chat-sage real-data rows (private data absent: SKIP is never green by design). Rerun on 06258a7: see FINAL REPORT. |

## Phone diff (393 px, live vs preview)
- MAIN: live https://blakezuniga.com vs candidate export: CHANGED, as intended by the swipe-tile work: home tiles 77.5 -> 102 px, 28 elements at 393, 17 at 1280; vinyl-vault, amp13 and 404 pages unchanged within the measured noise. Report: `/workspace/website/checks-algorithm-t963u/phone-diff-out/main/report.md` (+ per-page PNGs). Blake should look at the home pair.
- ZP: no site file differs between the ZP branch and 39fcbcb (only checks/, tools/), so the diff is expected NO LAYOUT CHANGE; result in the FINAL REPORT.

## Converts installed IN PLACE (reviewer PASS, or data-fingerprint replacement approved by design)
- MAIN: t457u-title-amp-world (t452u's 3 passing rows folded in: fov 38/72/95), t545u-vv-edgar-winter (data fingerprint instead of the git baseline: ChatGPT still lists "git baseline readable" - that is the approved design; Blake's OK by name).
- SLIDE: same two + t479u/t495u/t802u behaviour versions (the byte-pin versions are ALREADY RED on 756d81b because of the swipe tiles; needs Blake's OK by name).
- VV: t473u-app-button-font (PASS), t545u (as above), t479u/t495u/t802u behaviour versions (byte pins already red on VV's accounts/comments change; t479u allows same-origin /api/vault/*; needs Blake's OK by name).
- ZP: proof-zp-apply-addon, proof-zp-email1, proof-zp-members-kv, proof-zp-no-price, proof-zp-paytoken, proof-zp-prelaunch-t880u, proof-zp-pwtoggle, t560u-apps-scroll, t619u-zp-one-screen, t623u-slow-layout-panel, t640u-device-one-source (all ChatGPT PASS), plus t640u-module-boundaries, t737u (SKIP -> ENV), t770u (Sage reference found) and proof-zp-button (stray-file row only).

## Converts still PROPOSED (old check untouched and gating; each needs Blake's one yes by name, then `cp checks/proposed-t963u/<id>.mjs checks/<id>.mjs`)
Each is a behaviour version the reviewer still marks as testing a little less after 2 rounds (leftover claim after the id):

### MAIN: converts in checks/proposed-t963u/ (old check keeps gating) with the leftover the reviewer still lists
- `t457u-sign-centered` (r2): 1) O4 The NEW check allows inward seating deviations that the OLD seated-y assertion rejects.
- `t468u-launch-no-zp` (r2): 1) O5 Duplicate allowed widgets.js import hunk can pass. 2) O6 Additional ZP tile runtime behavior can pass. 3) O8 A ZP ID in an extra exported list can pass.
- `t473u-app-button-font` (r2): 1) O3 Phone sizing formula can regress at unsampled widths. 2) O4 Desktop sizing formula can regress at unsampled widths. 3) O5 Breakpoint and helper regressions can escape the sampled widths, and isolated NaN or zero mismatches c
- `t479u-vv-seo` (r2): 1) O8 empty alt assignments outside sampled states 2) O9 competing alt assignments 3) O24 harness CSS behavior 4) O25 harness JS behavior 5) O26 widget behavior beyond registration 6) O27 chrome CSS behavior 7) O28 chrome JS behav
- `t495u-bz-seo-ai` (r2): 1) O4 extra fallback content 2) O33 first-paint resource inventory 3) O34 script and style block counts 4) O35 page behavior outside JSON-LD 5) O37 hidden-text rules in ignored CSS 6) O38 Vinyl Vault mount behavior 7) O39 indented
- `t802u-vv-remove-three` (r2): 1) O3 baseline catalog count 2) O36 Vault behavior outside the tested mount and keeper popups 3) O37 baseline SEO output under coordinated generator and shipped-output changes 4) O38 harness integration 5) O39 harness styling 6) O

### SLIDE: converts in checks/proposed-t963u/ (old check keeps gating) with the leftover the reviewer still lists
- `t457u-sign-centered` (r2): 1) O4 The NEW check allows inward seating deviations that the OLD seated-y assertion rejects.
- `t468u-launch-no-zp` (r2): 1) O5 Duplicate allowed widgets.js import hunk can pass. 2) O6 Additional ZP tile runtime behavior can pass. 3) O8 A ZP ID in an extra exported list can pass.
- `t473u-app-button-font` (r2): 1) O3 Phone sizing formula can regress at unsampled widths. 2) O4 Desktop sizing formula can regress at unsampled widths. 3) O5 Breakpoint and helper regressions can escape the sampled widths, and isolated NaN or zero mismatches c

### VV: converts in checks/proposed-t963u/ (old check keeps gating) with the leftover the reviewer still lists
- `t457u-sign-centered` (r2): 1) O4 The seated y can differ from the legacy position and still pass.
- `t921u-vault-popup-unchanged` (r2): 1) O1 historical reference readability 2) O2 404 popup parity 3) O3 network-error popup parity 4) O4 HTML-response popup parity 5) O5 HTTP 503 popup parity 6) O6 HTTP 200 ok-false popup parity 7) O7 empty HTTP 500 popup parity 8) 
- `t921u-vv-motion` (r2): 1) O65 keyboard focus and scroll-hide styling 2) O66 popup safe-area padding 3) O67 popup image cropping 4) O68 vertical grid padding 5) O69 cell focus and hover behavior 6) O70 restrictions on added CSS rules

### ZP: converts in checks/proposed-t963u/ (old check keeps gating) with the leftover the reviewer still lists
- `proof-zp-accept-gate` (r2): 1) O22b extra inline script with a valid whitespace-bearing closing tag can pass 2) O22d shadowed document argument can pass without supplying the page document
- `proof-zp-back-home-t952u` (r2): 1) O8 Chat Back can lose native anchor navigation and still pass. 2) O25 The chat title can collapse to zero rendered width and still pass.
- `proof-zp-book-headings-t884u` (r2): 1) O2 exact Group A and Group B counts 2) O5 exact total of 141 old-renderer headings 3) O14 exact total of 2,346 non-blurb notes
- `proof-zp-email2` (r2): 1) O97 mail-module behavior is only partially caught. The supplied new check misses configured timeout enforcement for send and cancellation, timer cleanup, UTF-8 byte limits for HTML and text, and scheduling with Date inputs.
- `proof-zp-funnel-fixes` (r2): 1) O51 misses hostname-based routing for HTTP and non-default ports, and acceptance of cancel paths exactly 2,100 characters long.
- `proof-zp-light-chat` (r2): 1) O1 existing theme node and meta handling 2) O2 landing theme agreement 3) O3 audit --fill behavior 4) O4 landing audit agreement 5) O5 rejected splice can modify the input file 6) O6 landing CSS generator agreement
- `proof-zp-light-pay` (r2): 1) O1 theme installation drops font URL forwarding 2) O2 audit stops enforcing font families 3) O3 CSS CLI rejects a supported surface 4) O81 stage ignores caller inputs 5) O82 studio wrapper overscales below-cap devices 6) O83 ho
- `proof-zp-light` (r2): 1) O11 Dark gold text can lose its gold hue and translucent accents can become effectively invisible. 2) O12 Invalid sheet gradient CSS can pass the shape and stop checks. 3) O13 Invalid gold submit gradient CSS can pass the gold 
- `proof-zp-members-app` (r2): 1) O3 pager button activation is unchecked 2) O4 keyboard focus styling can regress 3) O5 the Buy control can be hidden 4) O46 password request caching and field clearing on failure are unchecked 5) O113 baseline owner and deploym
- `proof-zp-sending` (r2): 1) O68 approved Email 1 HTML copy and subject can drift with the owner. 2) O72 approved Email 1 plain-text copy can drift with the owner.
- `proof-zp-signin` (r2): 1) O126 cover-button right safe-area and muted-ink token responsiveness can regress undetected. 2) O128 dialog bottom safe-area and sheet paint-token responsiveness can regress undetected.
- `t457u-sign-centered` (r2): 1) O7 The old input-based seated-y assertion is no longer enforced.
- `t468u-launch-no-zp` (r2): 1) O6 A ZP tile ID constant can also be used in unrelated widgets.js code without changing the checked count. 2) O11 A ZP ID constant can feed both ACTIVE and RETIRED without changing the checked count.
- `t470u-panel-steady` (r2): 1) O36 A live-camera fallback for a negative orbit radius still passes the NEW check.
- `t473u-app-button-font` (r2): 1) O3 phone sizing can regress between samples 2) O4 desktop sizing can regress between samples 3) O5 the old width-only predicate grid is only partially covered 4) O23 shrink-to-fit can regress between samples
- `t545u-vv-edgar-winter` (r2): 1) O1 pinned Git baseline readability 2) O2 exactly 114 records 3) O21 collection.jsonld collectionSize of 114 4) O23 exactly 114 hasPart entries 5) O25 llms.txt count of 114 6) O26 home-page Collection identity, metadata, and siz
- `t560u-zp-landing` (r2): 1) O11 mobile exposure 2) O13 mobile clear opacity 3) O14 mobile scene background 4) O15 fog assignment and distances at the live focus radius 5) O16 mobile environment intensity 6) O17 PMREM environment-scene input
- `t633u-phone-top-texture` (r2): 1) O2 The evaluated loadSkin call need not initialize TXP. 2) O13 The desktop strip cutoff can change while the current strip set stays the same.
- `t636u-phone-amp-textures` (r2): 1) O2 no longer catches failure to forward the caller’s base or THREE, or failure to return the loadSkin result.
- `t640u-checks-lib` (r2): 1) O21 Input-based seated center y 2) O24 Lettering-canvas runtime alignment assertion liveness 3) O25 Wide-halo runtime midpoint assertion liveness
- `t640u-intro-one-value` (r1): 1) O3 word fly can bypass INTRO.downS 2) O4 title can hardcode the fly duration 3) O5 duplicate downS definitions inside title.js can pass 4) O6 index.html can drop the INTRO import 5) O8 the two intro clock consumers are not inde
- `t640u-orbit-shared` (r2): 1) O1 Historical fragment provenance and occurrence counts 2) O2 Historical reduced-motion source assertion 3) O3 Exact historical sensitivity substitution assertion 4) O36 Source-mutation application and generated-module import g
- `t640u-skin-manifests` (r1): 1) O3 model count and required registry entries 2) O17 guitar imports 3) O18 guitar loader wiring 4) O19 guitar fallback consumption 5) O20 amp imports 6) O21 amp loader wiring 7) O23 panel helper imports 8) O24 panel manifest and
- `t640u-stage-one-source` (r1): 1) O4 snapshot readability 2) O5 snapshot provenance 3) O12 RGBA repeatability 4) O16 snapshot viewport coverage 5) O17 light counts by type 6) O18 individual light properties 7) O19 historical shader programs and counts 8) O20 mo
- `t640u-zp-adopts-shared` (r1): 1) O3 shared-stage options and dependencies 2) O4 stage wrapper API 3) O5 thin-wrapper restrictions 4) O6 shared orbit delegation and configuration 5) O7 shared paper sizing and full tier rule 6) O8 reference snapshot validation 7
- `t640u-zp-orbit-mirror` (r2): 1) O1 absolute home tuning and live home wiring 2) O3 full preset inheritance and absence of local orbit math 3) O4 shared orbit delegation 4) O7 camera placement and aim relative to the actual pad center 5) O11 index.html identit


## Decisions / caveats
- The ChatGPT limit (1:25-3:11 AM) delayed reviews; all reviews were rerun after 3:11. Interim Grok reviews: `checks/logs/GROK-INTERIM-REVIEWS-t963u.md` on the ZP branch.
- Not installed because no ChatGPT PASS: t640u-checks-lib, t640u-intro-one-value, t640u-skin-manifests, t640u-stage-one-source, t640u-zp-adopts-shared, proof-zp-signin and the rest above. They are listed, not lost.
- Deletes: nothing deleted. The checks to delete (after approval) are in /workspace/website/DELETE-LIST-t965u.md section "Checks (from checks-algorithm-t963u)": t452u on all lines (approved by name), group A (7 mis-targeted/dead ZP files), group B (3 plant files), group C (1 json), conditional t845u-allowed-diff x3, two t640u snapshot jsons, run-log*.mjs, the lane worktrees.
- The check files `checks/proposed-t963u/` copies that equal an in-place file (apply-addon, email1) are harmless duplicates.
