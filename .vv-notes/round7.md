# Round 7 (t976u): gate extension-ring cells on the recognizer's own score. PREVIEW ONLY. Box CPU is NOT phone time.

Tune photos 1,2,3 only (64 in-index sleeves, 051 "?"). Photos 4,5 never loaded, viewed, run or scored (they are EXPLORATORY for the bot: the round-6 diagnosis looked at them). VV_THREADS=1, nice 10, one job at a time. No index rebuilt; `cache/index/*` untouched.

## Cause
Round 6's `extendActivity` (edge strength) is a weak discriminator: loose enough to propose true ring cells = proposes floor/shelf too (1-3: 25 -> 4 false sleeves, 35 -> 2, 45+ -> 0). After embedding, the recognizer separates them far better: a ring cell that is a catalog sleeve scores s1 ~0.7-1.0, a floor cell does not.

## Change (owners: lattice.js, finder.js, recognizer.js, real-tune.mjs, real-loo.mjs; no second hit-counting or tune loop)
- `lattice.js`: ring cells already carry `ring: <ring distance>` (r6); that is the flag, unchanged. `finder.js:297`: a candidate from such a cell gets `ring: true` (conditional spread: members and interior gap cells have no `ring` key, shape byte-identical to r6).
- `recognizer.js` new cfg `tRing`, `tRingAccept` (default 0 = off = r6). Bar: a ring candidate is kept only if `s1 >= tRing` AND `s1 + wMargin*(s1-s2) >= tRingAccept` (same accept form as `acc`, own level). A failing ring candidate is removed from every pass of `decideSleeves` (kept, tCheck 'check', unknown); a never-embedded ring candidate is never 'unknown' when the gate is on. Non-ring: unchanged.
- `chooseForEmbed`: gate on -> the non-ring choice is exactly r6 on the non-ring set; ring crops only fill what is left of the budget, never above `max(maxEmbed, maxEmbedCap)`. Gate off: the old code path.
- `recognize` stats: `stats.ringEmbedded` (ring crops embedded), debug rows carry `ring:true`. `real-eval.mjs` returns `ringEmbedded[]` and `counts` (sumCounts of scorePhoto counts).
- `real-tune.mjs`: the loop is now exported `tuneLoop()` (CLI is a thin wrapper, `checkTuneSet` keeps refusing a mixed CLI tune set). New `--require-zero-false`: a combo with falseSleeves > 0 is INELIGIBLE; no eligible combo = error. **Tie rule** among eligible combos: most in-index top-1, then FEWEST mean ring crops embedded, then STRICTEST ring bar (largest tRingAccept, then tRing), then fewest axes off default.
- `real-loo.mjs` (new): `folds()`, `pool()` (sumCounts), `runLoo()` calling `tuneLoop` with `exclude = test photo` (throws on leakage).

## Real tune, photos 1-3 only (`real-tune.mjs --tune 1,2,3 --grid tools/vv-capture/grid-r7.json --require-zero-false`, log `r7out/tune-123.log`)
Grid declared before the run: extendActivity {25,35,45,55} x tRing {0,0.7} x tRingAccept {0,1.0}. top-1 is 90.6% (58/64) for EVERY combo. False sleeves and cost:
| extendActivity | bar off | any bar on | embedded/photo | ring crops/photo | extra vs 55 |
|---|---|---|---|---|---|
| 25 | **4 false** | 0 false | 25.3 | 2.67 | +2.6 crops |
| 35 | **1 false** | 0 false | 23.7 | 1.00 | +1.0 |
| 45 | 0 | 0 | 23.0 | 0.33 | +0.3 |
| 55 | 0 | 0 | 22.7 | 0.00 | 0 |
Eligible-only (bar off at 25 and 35 is ineligible, "bar on" = tRing 0.7 and/or tRingAccept 1.0, each alone is enough here). CPU: the model is ~2.0 s of ~3.5 s box CPU for 22.7 crops (~90 ms/crop), so +2.6 crops at 25 is ~+0.23 s/photo box CPU (~+7%); 35 is ~+0.09 s.
**What 1-3 can and cannot show:** they hold no missing column, so the tune shows only the COST (false ring sleeves killed by the bar), not the GAIN. Gain mechanism is proved on fixtures: `checks/t976u-ring-bar.mjs` (B)/(C) (high-scoring ring kept; floor-like and near-tie ring dropped; with the bar off they become 'check' sleeves/unknown).
Chosen by the tie rule: extendActivity 55, tRing 0.7, tRingAccept 1.0 (`r7out/chosen-r7.json`) = the r6 config plus the bar. Honest: the tie rule's "fewest ring crops" picks 55, which proposes 0 ring crops on 1-3, so on these photos the bar is inert in the chosen config; its value is that 25/35 are now safe. `r7out/chosen-r7-act35.json` is the same with extendActivity 35 (eligible: 0 false, 1.0 ring crop/photo) for the bot to try on the exploratory photos; the choice of 55 over 35 is the tie rule, not evidence.

### Where the bar came from (`r7out/ring-dist-25.txt`, `_r7ring.mjs`, photos 1-3, extendActivity 25, bar off)
8 ring cells embedded (4/2/2 per photo), all floor/shelf (none overlaps a GT sleeve): fused s1 = 0.39 0.41 0.45 0.50 0.52 0.61 0.63 0.65 (max 0.651). tRing 0.7 = max + ~0.05 margin, below the 0.7-1.0 the bot reports for true ring sleeves. The distribution has 8 points on 3 photos; the margin is small data, not a guarantee. tRingAccept 1.0 is just the grid's strict value that the tie rule picked (a near-tie ring needs s1+3*margin >= 1.0); it is stricter than tAccept 0.9.
Known cost: a TRUE sleeve in a ring cell whose album is NOT in the catalog index scores low and is dropped by the bar (not 'unknown', not 'check').

## Verification
- real-eval 1,2,3 with chosen-r7: **58/64 (90.6%), recall 100, false 0**, embedded 24/24/20, ring crops 0 (`r7out/real-eval-123.txt`).
- Synthetic DEV n=10 (r5 index, chosen-r7 cfg+finder, `r7out/dev-after.txt`): top-1 78.9 / recall 95.1 / false 29. Before (r6 chosen, `r6out/r6b-dev-ext.txt`): 78.9 / 95.1 / 29. Identical.
- New `checks/t976u-ring-bar.mjs` (registered): be93c93 = 8 FAIL / 8 PASS before the check ABORTS (re-run r7 review, `ring-bar-fail-before.txt`, temp tree with apps/vinyl-vault/records.json present): be93c93's real-tune.mjs has no import guard, so importing it runs its CLI and `process.exit(2)`s ("usage: real-tune.mjs"), killing the check at section (D) before (D)/(E) run. The earlier "17 FAIL" was wrong; ChatGPT counted 16 FAIL on its own tree (four tuner failures there came from a missing records.json in the temp tree), so the exact count depends on the tree; every count is a non-zero FAIL or a hard abort. The PASSes are the "bar off = r6 / non-ring unchanged" regression guards, which hold before and after by design. Now 27 PASS, 0 FAIL (`ring-bar-pass-after.txt`).
- Kept PASS: contract, leak, determinism, t976u-capture-grid, recognizer-r5, lattice-extend, cache-build (`r7out/guard-*.txt`). Tripwire: 244 not allowlisted = baseline 244, zero new (`r7out/tripwire.txt`).

## Target 2: 071 (Concert for Bangladesh), diagnosis (bot-measured, recorded)
No crop or lattice-size problem. The lattice cell (IoU 0.76 with the GT box) and the GT box warp to almost identical, correctly framed crops; neighbours in the same row are 120-137 px wide vs the cell's 112 (perspective at the far edge). Even the GT crop ranks the true album outside the top 400: the catalog art is the 2020 film/DVD cover (Harrison photo), the real sleeve is the original orange triple-LP box. This is EDITION ART like 014/023 (note in real-gt.json). Out of scope this round (also dark covers, a different model).

## Target 3: leave-one-photo-out (the bot runs it; I may not, it loads photos 4 and 5)
`VV_THREADS=1 nice -n 10 node tools/vv-capture/real-loo.mjs --grid tools/vv-capture/grid-r7.json --require-zero-false --out loo.json`
Per fold p in 1..5: tune on the other four (one `tuneLoop`, same constraint), score p alone via evalReal/scorePhoto; prints per-fold top-1 and the pooled in-index top-1 (sumCounts). Proven only on fixtures (`t976u-ring-bar.mjs` (E): 5 folds, each photo tested once, never in its own tune set, pooled = sum of folds, tuneLoop throws on leakage) plus `node --check`.

## Anti-overfit / honest limits
- From looking at photos 1-3: the 25..55 activity values (r6), the tRing 0.7 level (ring s1 distribution above), tRingAccept 1.0 and its grid. Photos 4-5 are exploratory (round 6's diagnosis looked at them); nothing here used them.
- Nothing derived from the real photos is committed beyond scores and per-photo results: `r7out/real-eval-123.txt` contains per-photo album ids, labels and predictions (no pixels, no crops).
- tRing 0.7 is PROVISIONAL: it is calibrated on 8 false ring cells and no true ring cells, and at the chosen activity 55 no ring crop reached the model on photos 1-3, so 1-3 cannot distinguish 0.7 from 0; the 106-type recall cost is real.
- Round 7 review fixes (a091559 -> next): photo ids are validated as unique integers at folds()/runLoo/tuneLoop (`assertPhotoIds` in real-tune.mjs, used by real-loo.mjs; `'1'` vs `1` no longer slips past the leakage guards); recognizer `stats.ringEmbedded` now counts extra rerank crops of ring candidates (tuner tie rule uses real work). Test `checks/t976u-r7-review.mjs`: a091559 = 20 FAIL / 6 PASS (`r7out/r7-review-fail-before.txt`), now 26 PASS. No chosen config value changed; real-eval 1,2,3 still 58/64, 0 false; DEV n=10 still 78.9 / 95.1 / 29 (`r7out/dev-after-r7review.txt`).
- The CPU of a looser gate is bounded by `maxEmbedCap` 30 (24 used on 1-3).
- Money: nothing paid, no network, no model download.
