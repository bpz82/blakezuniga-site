# t947u recognizer round 3 (Claude, Dec 10 2026 ~03:36-05:10 ET). DEV ONLY; TEST not run (the bot runs it).
All numbers are INTERIM SYNTHETIC DEV (100 photos, 457 sleeves, 445 in-index, 12 not-in-index), `VV_THREADS=1`, via tools/vv-capture/dev-eval.mjs.
CPU = process.cpuUsage() user+system around each recognize() call (counts native onnxruntime threads): box CPU ms, NOT phone. Box load was 11-22 with up to 7 evals in parallel, so wall ms are noisy; CPU ms are the comparable number.
OCR: the offline harness wires no OCR, so NO DEV number below includes the OCR tie-break.

## Method
1. Dump: one DEV run that embedded EVERY finder candidate (maxEmbed 40, no thumbnail floor, no dedup) and saved each quad's embedding and thumbnail (`debug: 'full'`).
2. Offline replay (scratch r3/sim.mjs, outside the repo) calls the real exported `chooseForEmbed` / `decideSleeves` / `statusOf` from recognizer.js on the dump. It reproduces the round-2 DEV run exactly (74.6 / recall 83.2 / 86 false / 466 predicted), and every real run below matched its replay prediction.
3. Candidates were screened in replay, then the real dev-eval run gave the numbers below.

## Causes of the 113 in-index DEV misses at round 2 (replay classification)
- 26 never proposed by the finder (finder-only: 27 of 457 sleeves; mostly small, 2-5% of the photo, mostly >=80% visible)
- 18 proposed but cut before the model by the maxEmbed=12 cap / ordering
- 13 right album at top-1 but dropped (fused score < tAccept and not "sleeve-like" enough for the unknown path)
- 20 embedded, wrong top-1, dropped (8 with the right album in top 5)
- 15 reported with a wrong top-1 (8 in top 5); 21 reported "unknown" with a wrong top-1 (6 in top 5)
- Ceiling: embedding ALL 40 candidates gives only 77.5% top-1 at ~10 s CPU per photo. The cap is not the main loss; the descriptor ranking is (275 quads on real in-index sleeves have the right album outside the top 5).
- Margin (s1 minus the runner-up) separates the classes: quads with the right top-1 have median margin 0.30; not-in-index, wrong-album and false quads all have a median of ~0.03.

## DEV per lever (real runs)
| run | in-index top-1 | top-5 (all sleeves, dev-eval) | recall | false | unknown-handled | CPU median / p90 ms |
|---|---|---|---|---|---|---|
| round 2 (maxEmbed 12) | 74.6 | 75.7 | 83.2 | 86 | 0/12 | 1989 / 2235 |
| L1 cap 16 | 75.7 | 76.8 | 83.6 | 106 | 0/12 | 2359 / 2772 (+19%) |
| L1 cap 20 / 24 (replay only) | 76.4 / 77.1 | - | 84.5 / 85.3 | 118 / 127 | 0/12 | ~+30% / ~+40% (est.) |
| L1 ordering orderMix 0.5 / 0.3 at cap 16 (replay) | 75.7 / 76.0 | - | 84.2 / 84.7 | 110 / 116 | - | same as cap 16 |
| L2 multi-scale finder (480 + 640) | 76.6 | 77.2 | 86.0 | 89 | 0/12 | 2430 / 2791 (+22%) |
| L3 decision (wMargin 3, tAccept 0.85, unknownMargin 0.05), cap 12 | 75.7 | 77.2 | 85.1 | 90 | 5/12 | 1934 / 2163 (+0%) |
| cap 16 + L3 (tAccept 0.9) | 76.9 | 77.9 | 85.8 | 92 | 4/12 | 2337 / 2710 (+17%) |
| cap 16 + L3 + multi-scale | 77.5 | 78.1 | 86.9 | 99 | 4/12 | 2735 / 3201 (+37%) |
| decision + multi-scale, cap 12 | 76.6 | 77.7 | 86.7 | 98 | 4/12 | 2176 / 2478 (+9%; see noise note) |
| cap 16 + L3 + rerank, 1 inset (0.08), max 3 | 77.3 | 77.5 | 85.8 | 95 | 4/12 | 2519 / 2896 (+27%) |
| cap 16 + L3 + rerank, 2 insets (0.08, -0.01), max 4 | 77.8 | 77.9 | 86.0 | 97 | 5/12 | 3080 / 3455 (+55%) |
| **FINAL defaults** (cap 16 + L3, tAccept 0.9, tFloor 0.6), no flags | **76.9** | 77.9 | 85.8 | 91 | 4/12 | **2249 / 2543 (+13%)** |
CPU noise: the same config read 2337 in a parallel batch and 2249 in the final run, so treat differences under ~5-10% as noise. Multi-scale alone read 2430 but read 2176 combined with L3 at cap 12; its finder-only cost is a steady +480 ms (finder-eval).

## Chosen config and why
`maxEmbed 16, wMargin 3, tAccept 0.9, tFloor 0.6, unknownMargin 0.05` (recognizer.js RECOGNIZER_DEFAULTS); finder `extraScales []`; `rerankInsets []`.
- This is the best top-1 inside the ~+25% CPU budget with the fewest false sleeves among the options that gain: +2.3 pt top-1, +2.6 pt recall, +5 false sleeves, unknown-handled 0 -> 4/12, ~+13-17% box CPU.
- The L3 decision alone at cap 12 is free (+1.1 pt, unknown 5/12). Use it if CPU matters more than the extra 1.2 pt.
- Multi-scale (decision + 640 scale at cap 12: 76.6, recall 86.7) is a close alternative with better recall but more false sleeves (98). Stacking everything (77.5) costs +37%. It is left as a finder option.
- Rerank: +0.4 / +0.9 pt for +8% / +40% CPU over the final config. Not worth it now; left as an option.
- tFloor 0.6 was added after the contract check caught the margin term accepting a low-score false quad and the not-in-index square in its synthetic scene (4 FAILs). On DEV it costs nothing (the replay is identical apart from 1 fewer false sleeve). The contract expectations were NOT changed.
- confidenceOf() is unchanged, but it reads tAccept, so the displayed confidence of a low-s1 clear winner is now lower (still monotone; contract (B) passes).

## DEV misses after (final config, replay classification; 103 in-index misses of 445)
26 never proposed (finder) | 9 cut by the embed cap | 10 right top-1 but dropped below the accept score | 19 embedded, wrong top-1, dropped (8 in top 5)
| 15 reported with a wrong top-1 (5 in top 5) | 23 reported unknown with a wrong top-1 (9 in top 5) | 1 matched an overlapping quad with a wrong top-1.
Not-in-index: 4/12 flagged unknown (was 0/12). 8 correct in-index top-1 sleeves are labelled 'unknown' (suggestion still first): a UX cost that the hit counting does not see.
Main remaining loss: the descriptor ranking (right album not in the top 5) and small sleeves the finder never proposes. Neither cap, ordering nor thresholds can reach 95%.
The DEV ceiling with every candidate embedded is 77.5%.

## Checks (after)
contract PASS (3 new tests in (G): they FAIL on round-2 code with "R.fuseText is not a function" and PASS here), leak PASS, determinism PASS; tripwire 244 violations (<= 246), 0 in any vault-capture / vv-capture file.

Finder-only (r3/finder-eval.mjs, DEV, maxCandidates 40): single scale 480 recall@40 94.1%, 27 never proposed, finder CPU 506 ms; +640 scale 95.2%, 22, 990 ms; +360 scale 94.7%, 24, 945 ms; 640 alone 92.6%;
+640 with a lighter line pass at the extra scale (one link angle, no RANSAC) 94.3%, 26, 962 ms, so the cost is the edge map, not the line pass.

## What changed
- recognizer.js: the choose and decide stages are now exported pure functions (`chooseForEmbed`, `decideSleeves`, `statusOf`, `fuseText`), so the tuner replays the same code.
  Accept score = s1 + wMargin*(s1-s2) against tAccept (a clear winner may sit lower, a near-tie must sit higher). A kept sleeve with margin < unknownMargin and s1 < tConfident is reported `unknown` + type-it, and its suggestions are still listed.
  OCR tie-break: only when `ocr` is injected and a kept, non-confident sleeve has margin < ocrMargin, each top-k score gains wText*textSim(cover text, artist album). It never runs for a confident match, so contract (A) still holds: no OCR and no network on a clear hit. wText 0.1 is NOT tuned (no OCR in the harness).
  Optional multi-crop rerank (`rerankInsets`) is off by default; see the table.
- finder.js: `extraScales` (multi-scale): the per-scale pass is `proposeAtScale`, and quads from all scales share one non-max suppression. Default `[]` gives byte-identical output (recall equal).
- node-adapter.mjs / dev-eval.mjs / t947u-capture-accuracy.mjs: per-photo box CPU ms (median/p90), labelled NOT phone. Bars and hit counting are unchanged.
