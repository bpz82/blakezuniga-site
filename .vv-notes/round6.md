# Round 6 (t976u): cache guards, grid-extension lever, search speed. PREVIEW ONLY. Box CPU is NOT phone time.

Tune photos 1,2,3 only (64 in-index sleeves, 051 "?"). Photos 4,5 never loaded, viewed, run or scored. VV_THREADS=1, nice 10, one job at a time. No index was rebuilt; `cache/index/dinov2-small*` untouched.

## Target 1: build-index cache reuse (ChatGPT's last r5 item)
Cause: `build-index.mjs` read a seed/own cache and only compared model/dim IF a vv-index.json existed; no artwork identity; width compared per row only.
Fix: new pure module `tools/vv-capture/cache-guard.mjs` (no sharp/model/fs), called once from `build-index.mjs` for whichever cache supplies rows (seed OR the output dir's own):
- (a) `checkCacheMeta`: sibling vv-index.json must exist and PRESENT `model` and `dim`, equal to this build's model and the cache's vector width; anything missing = refuse.
- (b) `checkWidth` runs right after the embedder is created, before any new row is mixed or anything written ("nothing written"); `reuseRows` also refuses a row of the wrong width.
- (c) `emb-cache.art.json` (id -> artSha256) is written with the cache. A reused row needs recorded hash == the catalog item's current artSha256; mismatch = re-embed that id (and an id gone from the catalog is dropped). Legacy cache without the sidecar: hashes come from the sibling vv-index.json `entries[].artSha256` (no embedding); ids not in the index (dropped identical-art distractors) are re-embedded; if the index has no hashes at all the build refuses unless `--trust-legacy-cache`.
Checks: `checks/t976u-recognizer-r5.mjs` section (F), registered in REGISTRY.md. afa07f2: 9 new FAIL (+1 artefact, see below); now all PASS (`r6out/check-F-fail-before.txt`, `check-F-pass-after.txt`). The one "(E) scoring loader" FAIL in the before-file is an artefact of running the old tree from a temp dir (node-adapter path), not part of this change.
Not tested end to end: a real re-embed of a changed id needs the model (no download here); the pure `reuseRows` + stub embedder test covers the decision.

## Target 2: found-but-missing sleeves, general cause
Cause (as diagnosed by the bot, the only thing known about held-out photos): `completeLattice` only completes cells INSIDE the member extent; `LATTICE_DEFAULTS.extend` existed but was untested, ungated (a ring on a floor/rug would be proposed with just a low score), returned null (losing the whole grid) when the extension went over `maxCells`, and used the unclamped value.
Changes (`shared/vault-capture/lattice.js`, `finder.js:293`): extend 0 is byte-for-byte the round-5 path. extend 1..3 adds ring cells that (1) lie inside the image by edgeMargin, (2) pass `probe(quad) >= extendActivity` (default minActivity 25; the finder injects the probe = the same cover-art activity measure the members pass), (3) fit `maxCells` (nearest ring first, then row-major: deterministic; the interior is never dropped), and `cellQuad` horizon rejection applies as for all cells. extend is capped at 3; an absurd request (30 rings) is still refused (null) by the existing scan bound, which now uses the requested extend.
Perspective/horizon: ring cells use the same `cellQuad` (same-sign w), so a cell across the horizon is rejected.
Wrong-album case (cell ~115x98 vs neighbours ~150-170): not investigated beyond the code: lattice-snapped cells are `H(i±half, j±half)` of one homography, so all cells of a grid have the same lattice size; a smaller box comes from latticeSnap false / a finder member kept at its own shape, not from the snap. No general bug found; I treat it as a recognizer/crop limit. (Honest: I could not look at the held-out photo.)
Checks: new `checks/t976u-lattice-extend.mjs` (perspective 4x5 grid, whole column without members): extend 0 -> 15 cells, no column; extend 1 + cover probe -> exactly that column (5 cells IoU>=0.8); probe FLAT -> nothing; extend 3 stays in the image; maxCells 17 trims the extension, keeps the 15 members, deterministic; extend 99 refused; flat members -> null; finder-level: floor column and a flat texture with extend 1 propose nothing. afa07f2: 5 FAIL (ungated ring, null at cap, finder proposes the floor column: 16 vs 12 cands); now PASS (`r6out/check-ext-*.txt`).

### Real tune on photos 1-3 (real-tune.mjs --tune 1,2,3, objective top-1 - 2 x false - 0.02 x crops)
| config | top-1 | false | embedded/photo |
|---|---|---|---|
| extend 0 (round 5) | 90.6% (58/64) | 0 | 22.7 |
| extend 1 or 2, minActivity gate 25 | 90.6% | **4** | 25.3 |
| extend 1, extendActivity 35 | 90.6% | 2 | 23.7 |
| extend 1, extendActivity 45 / 55 / 70 | 90.6% | 0 | 23.0 / 22.7 / 22.7 |
Photos 1-3 contain no whole missing column, so the real tune CANNOT show a gain; it shows the COST: an un-gated or weakly gated ring proposes floor/shelf as sleeves (4 false at 25). Grids: `tools/vv-capture/grid-r6.json`, `grid-r6b.json`.
Synthetic DEV n=10 (`dev-eval`, r5 index, same cfg): extend 0: top-1 78.9, recall 95.1, false 29. extend 1 + extendActivity 55: identical (78.9 / 95.1 / 29). (29 false = the tCheck 0.5 round-5 cost, unchanged.)
### Chosen config
`.vv-notes/r6out/chosen-r6.json` = chosen-123b + `finderOptions.lattice {latticeHalf 0.42, extend 1, extendActivity 55}`. Honest status: the tuner's tie rule (fewest axes off default) would stay at extend 0, because 1-3 give no gain. extend 1 / activity 55 was set by design for the general weakness: it costs nothing measured (0 false on 1-3, identical DEV) and the fixture shows it proposes a missing column and not a floor. 55 sits in the plateau 45-70 (not a tuned peak). Reproduce: `VV_THREADS=1 node tools/vv-capture/real-tune.mjs --tune 1,2,3 --grid tools/vv-capture/grid-r6b.json --out chosen.json`, then `node tools/vv-capture/real-eval.mjs 1,2,3 --chosen .vv-notes/r6out/chosen-r6.json` (58/64, recall 100, false 0). The bot reruns `--tune 4,5 --grid grid-r6b.json` for the swap; whether extend helps is for the bot's held-out run.
Library defaults of every older check are unchanged (extend 0, extendActivity null).

## Target 3: speed (box CPU, VV_THREADS=1, photos 1-3, mean per photo)
| stage | before (r6 chosen) | after search fix |
|---|---|---|
| finder | 490 ms | 468 |
| warp | 197 | 127 |
| embed (model) | 2047 | 1947 |
| match (search) | 502 | 316 |
| median box CPU per photo | 3842 | 3504 (box noise: other jobs run on this box) |
Embed is ~62-65% of the work, match ~15%, finder ~15%, warp ~5%.
Levers tried: `tThumbMin` {0.3,0.4,0.5} x `budgetMinScore` {0.15,0.25,0.35} (grid-r6c): 0.3 and 0.4 identical (90.6%, 22.7 crops); 0.5 loses 12.5 points (78.1%) for 2.7 fewer crops. A real photo holds 20-24 sleeves and 22.7 are embedded, so there is no slack in the crop count; not changed.
Lever pulled: `index.js searchIndex/searchThumb` now skip the rows of views that are not in the view mask (the r5 index has 5 views, the chosen mask searches 3): same scores and ranks (the winning row is always a masked row), match 502 -> 316 ms (-37%), top-1 90.6%, false 0 unchanged. On a phone the search share would shrink by about the same ratio (about 0.6x of the match stage; the model dominates). No test fails before for this (behaviour-preserving); equality is covered by (A) of t976u-recognizer-r5 and the unchanged real/DEV numbers.
Not done: lower finder resolution, batching, int8 / coarse prefilter. The bar of < 2 s on a phone is NOT shown met; the embed stage alone is the ceiling.

## What looking at photos 1-3 shaped / what the swap cannot undo
- From 1-3: extendActivity values (25..70 grid declared after seeing 4 false sleeves at 25); the decision to add an activity threshold for ring cells at all (tune result); the tThumbMin/budgetMinScore ranges.
- The extend hypothesis itself came from the bot's look at a held-out photo, so photos 4-5 are NOT a clean held-out test for THIS lever (the bot will say so).
- `real-gt.json` untouched. No real photo or crop is in the repo. Tripwire: 244 not allowlisted = baseline 244, zero new.
- Money: nothing paid; no network use; no model download.

## Review fixes (ChatGPT r6 review of afa07f2..4d388ed, 5 MUST-FIX; t976u)
1. `build-index.mjs:67-68` + `cache-guard.mjs embedMissing`: the embed step is now a pure function; EVERY returned batch (incl. the extra-crop batch) is validated against the retained cache width (or the first batch's width when nothing was reused) before any row is committed (new rows are staged, committed only when all batches pass). The real embedder's `dim` is 0 until its first call, so `checkWidth(dim, emb.dim)` alone missed this.
2. `build-index.mjs:37,75`: `mkdirSync(out)` moved to the write phase (after every refusal). A refused seed leaves an absent output dir absent, an existing one untouched.
3. `lattice.js:~98-102`: the member extent (interior) is bounded on its own (`<= 4 x maxCells`), ring cells are then added nearest-first up to maxCells. extend > 10 is still refused (null); 4..10 clamp to 3 rings; the ring scan is at most (extent+6)^2 positions, so no unbounded loop on a bad fit. extend 3 + maxCells 17 on the 15-member fixture -> 15 interior + 2 nearest ring cells.
4. `lattice.js:~108`: a ring cell needs a PASSING probe; with no probe no ring cell is added. finder.js:293 still injects the probe (real-eval below unchanged).
5. `lattice.js cellQuad(..., side)` + ring loop: ring cells must lie on the same projective side (sign of w) as the members. Foreshortened-grid fixture: old code proposed 9 opposite-side in-image cells, new code 0.
Nice-to-have: `binWidth` checks byte length % 4 and ids x width x 4 before the Float32Array view.
Checks: `checks/t976u-cache-build.mjs` (new), `t976u-lattice-extend.mjs` section (C). Before/after on 4d388ed vs now: `.vv-notes/r6out/rf-*-fail-before.txt` / `rf-*-pass-after.txt`.
No regression (VV_THREADS=1): real-eval photos 1,2,3 with chosen-r6: top-1 58/64 (90.6%), recall 100, false sleeves 0 (`rf-real-eval-123.txt`). Synthetic DEV n=10 (r5 index): top-1 78.9, recall 95.1, false 29 (`rf-dev-ext.txt`). Photos 4,5 not run. Tripwire 244 not allowlisted (baseline 244, zero new).
r6b item 5 (ChatGPT re-review of dac505c): `lattice.js assign()` now keeps ONE projective side (sign of w at the member cell; side with more members, ties by score sum then +1) so a beyond-horizon candidate is not a member; best.side drives ring cells. Tests `t976u-lattice-extend.mjs` (C5b, repro cell (1,-2) as top-scoring candidate + mirrored fixture) fail on dac505c (16 members, mixed sides), pass now (15 members, 0 opposite). Nit: `cache-guard.mjs binWidth` refuses a non-empty vector file with zero ids; test in `t976u-cache-build.mjs` (3). Before/after: `.vv-notes/r6out/r6b-before.txt`, `r6b-guard-*.txt`.
r6b no regression (VV_THREADS=1): real-eval 1,2,3 with chosen-r6: 58/64 (90.6%), recall 100, false 0 (`r6b-real-eval-123.txt`); DEV n=10 r5 index 78.9 / 95.1 / 29 (`r6b-dev-ext.txt`); contract, leak, determinism, capture-grid, recognizer-r5, lattice-extend, cache-build PASS; tripwire 244 violations = baseline, zero new (`r6b-tripwire.txt`). Photos 4,5 not run.
