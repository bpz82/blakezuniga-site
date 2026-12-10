# Round 5 (t976u): recognizer ceiling, found-but-dropped. PREVIEW ONLY. Box CPU is NOT phone time.

Tune photos 1,2,3 only (64 in-index scored sleeves; 051 stays "?"). Photos 4,5 never loaded, viewed, run or scored. VV_THREADS=1, nice 10, one job at a time.
Bar (>= 95% in-index top-1) NOT met on the tune set: 90.6% (58/64). Held-out and swap numbers are the bot's to measure.

## Causes of the 9 round-4 misses on photos 1-3 (oracle = true boxes; r4 chosen config)
| sleeve | round 4 | cause | fixed by |
|---|---|---|---|
| 001 Yardbirds, 004 LedZep II, 045 LedZep IV, 046 AC/DC (NOT FOUND) | box proposed, nothing passed the accept bar | dark/low-contrast covers: right album not top-1 or fused s1 < 0.6 | 001, 045 fixed by views [0,1,3] + wThumb 0.3 (right top-1 now accepted); 004, 046 now REPORTED as 'check' by tCheck 0.5 (recall 93.9 -> 100) but top-1 still wrong |
| 014 Croce, 023 Skynyrd | edition art (real sleeve differs from catalog art) | no catalog edition of the same album is gathered (only 3 duplicate artist|album pairs, none these) | not fixable here; now shown as 'check' instead of 'unknown' |
| 033 Black Sabbath | wrong album at 0.83 [check], right album rank 1 | thumbnail weight too high | wThumb 0.3 fixed it |
| 036 Night at the Opera, 041 Yellow Submarine | wrong album, 0.68 | glare / worn sleeve | not fixed (036 right album now in top 5) |

## Levers on photos 1-3 (real-tune.mjs, objective = top-1 - 2 x false - 0.02 x crops)
| step | top-1 | top-5 | recall | false | median box CPU ms |
|---|---|---|---|---|---|
| round 4 chosen (reproduced, r4 index) | 85.9 (55/64) | 87.5 | 93.9 | 0 | 3227 |
| r5 index, views [0,1] (= r4), wThumb 0.5 | 85.9 | | | 0 | |
| wThumb 0.3 alone (fusion weight) | 87.5 | | | 0 | same |
| + synthetic view persp [0,1,3] | 89.1 | | | 0 | same (search only) |
| views [0,1,4] cool / [0,1,2,3,4] all | 89.1 / 89.1 | | | 0 | |
| glare view [0,1,2] | 85.9 | | | 0 | no gain |
| + tCheck 0.5 (found-but-dropped), maxCheck 30 | **90.6 (58/64)** | 93.8 | 100 | 0 | 3854 (3052-3893 per photo) |
| tCheck 0.2-0.4 | 90.6 | | | 1 false | |
| tCheck 0.55-0.75, maxUnknown 3 vs 8, tAccept/tFloor/wMargin grids | no change | | | | |
Top-1 views gain +0.0 to +1.6 pts each; most of the gain is wThumb. CPU rose vs the 3227 reproduction only through box noise (box was shared with the launch); embedded crops are identical (22.7/photo): no CPU lever was pulled (target c skipped: (a),(b) first, bar not met).
Oracle on the chosen index (true boxes, no tCheck): 84.4% (below the real run: oracle boxes lack the lattice-snapped quads), so the recognizer is still the ceiling; the remaining 6 misses are all reported as 'check' with suggestions, none is a false sleeve.
Remaining 6 misses: 004 (right album rank 3), 036 (rank 5), 014/023 (edition art), 041 and 046 (wrong album, not in top 5).

## Synthetic DEV n=10 (regression guard; TEST never run)
- round 4 chosen: in-index top-1 78.9, top-5 78.0, recall 90.2, false 18, CPU median 2537.
- r5 chosen (tCheck 0.5): top-1 78.9, top-5 75.6, recall 95.1, false 29, CPU 2585. No top-1 regression, but tCheck adds 11 false sleeves on DEV.
- r5 chosen with tCheck 0: top-1 78.9, recall 87.8, false 11, CPU 2367. If false sleeves matter more than one real recall hit, ship tCheck 0 (real top-1 then 89.1%).
(Outputs `.vv-notes/r5out/dev-r5*.txt`.)

## Chosen config and command
`VV_THREADS=1 node tools/vv-capture/real-tune.mjs --tune 1,2,3 --grid tools/vv-capture/grid-r5.json --out chosen-123.json` (stage 1 view mask x wThumb, 2 tCheck x maxUnknown, 3 tAccept x tFloor), then `--grid tools/vv-capture/grid-r5b.json` (tCheck {0,.2,.3,.4,.5}, maxCheck 30 fixed, wMargin x tAccept) -> `.vv-notes/r5out/chosen-123b.json`.
Chosen: index `dinov2-small-r5`, `{maxEmbed 16, maxEmbedCap 30, inset 0.02, tAccept 0.9, wMargin 3, tFloor 0.6, viewMask [0,1,3], wThumb 0.3, tCheck 0.5, maxCheck 30, maxUnknown 3}`, finder `{latticeSnap true, lattice {latticeHalf 0.42}}`. Tie between [0,1,3] and [0,1,4] went to the script's order. The bot reruns `--tune 4,5 --grid tools/vv-capture/grid-r5.json` for the swap (grid-r5b has maxCheck fixed in base; use it for the second pass). Reproduce: `node tools/vv-capture/real-eval.mjs 1,2,3 --chosen .vv-notes/r5out/chosen-123b.json`.
Index: `build-index.mjs --out-name dinov2-small-r5 --seed-cache ../cache/index/dinov2-small --synth-views glare,persp,cool` (9 min single-thread, 2644 albums x 5 views, entries identical to round 4; the round-4 index is untouched).

## What was built
- `build-index.mjs` options `--out-name --seed-cache --synth-views --extra-views`; `synth-views.mjs` (glare, persp, cool: catalog art only, same recipe for every album). `index.js` `views` option + `addExtraViews`. `recognizer.js` `viewMask`, `tCheck`, `maxCheck`. `node-adapter.mjs/real-eval.mjs/real-tune.mjs/dev-eval.mjs` take an index name.

## Honest statements
- **Real-crop views (`--extra-views`) are UNSCORABLE here and were not used in any number above.** Every record is in exactly one real photo, so a crop of its own real sleeve is the answer itself (photos 4-5 crops leak; photos 1-3 crops cannot help 4-5). The capability is contract-tested on synthetic inputs only (`t976u-recognizer-r5` B) and is for production.
- Look-at-1-3 leakage the swap cannot undo: the choice to try tCheck and the 0.5 grid values (added after seeing the NOT FOUND list), wThumb values 0.3-0.7, which synthetic views to build (glare/persp/cool chosen a priori but kept because persp/cool scored), and the view parameters themselves (fixed numbers, NOT tuned: only WHICH views are searched is tuned). 1-3 gains of +1 sleeve are single samples (1.6 pt).
- A gain of 4 sleeves on 64 is within what the swap may not reproduce; DEV shows no top-1 change and more false sleeves with tCheck.
- Edition art (014, 023) and alternate editions: nothing in the gathered catalog; no network gathering was done.

## Checks
`t976u-recognizer-r5` (new): 77d6ef8 7 FAIL (`r5out/check-fail-before.txt`), after all PASS (`check-pass-after.txt`). Contract, leak (round-4 index; r5 entries are byte-identical to it), determinism, t976u-capture-grid PASS (`r5out/guard-*.txt`). Tripwire 244 not allowlisted = baseline 244, zero new.
