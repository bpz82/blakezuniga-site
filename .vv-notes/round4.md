# Round 4 (t947u / t976u): real photos. PREVIEW ONLY. Box CPU numbers are NOT phone time.

Tune photos 1,2,3 only (66 scored sleeves, 64 in-index). Photos 4,5 were never loaded, viewed, run or scored (real-eval.mjs refuses them without `--heldout`; real-tune.mjs refuses a mixed tune set).

## Causes found on photos 1-3 (finder-only, IoU >= 0.6 vs GT)
The sleeves ARE mostly proposed; they were lost downstream.
1. **Ranking/cap, not detection**: 40 candidates held 72.7% of the GT sleeves, but only 18.2% were in the top 10 and 59.1% in the top 24. About half of the ~31 candidates are rug or neighbour-spanning junk, so the best 16 by score (maxEmbed 16) skipped real sleeves.
2. **Loose quads**: side lines run on into the neighbouring sleeve (overlay check), so many of the "found" quads crop a bit of the next album.
3. **Fixed budget 16 < 20-24 sleeves**: even a perfect finder cannot reach them all.
4. Not causes: rug edges (kept off by the edge thresholds), candidate cap 40, NMS.

## Levers (photos 1-3; box CPU median ms/photo, VV_THREADS=1)
| step | top-1 | top-5 | recall | false | CPU ms |
|---|---|---|---|---|---|
| L0 round 3 (ab719be) | 31.3 | 32.8 | 43.9 | 2 | 3119 |
| L1 + lattice grid completion (maxEmbed 16) | 59.4 | 60.9 | 68.2 | 0 | 3104 |
| L2 + adaptive embed budget (cap 30) | 85.9 | 87.5 | 93.9 | 0 | 4382 |
| L3 real-tune chosen (below) | 85.9 | 87.5 | 93.9 | 0 | 4317 |
Finder-only recall@24 (IoU 0.6): 59.1% -> 97% (100% at latticeHalf 0.485); @10: 18.2% -> 45.5%. Finder CPU ~0.63 s -> ~0.88 s per photo.
Bar NOT met: 85.9% < 95% in-index top-1 (tune set); < 2 s NOT met (about 4.3 s box CPU, ~22 DINOv2-small crops at ~150 ms each).

## What was built
- `shared/vault-capture/lattice.js` (new, pure geometry): sleeves on a floor are equal squares on one plane, so their centres are an integer lattice under ONE homography. Seed from a good quad, read integer cell coordinates, refit H by least squares on the member centres (re-assigning each pass), propose every cell inside the member extent. Gates: >= 6 members, refit rms <= 0.12 pitch, members must look like cover art (mean edge activity >= 25; real covers 40+, a flat tiled texture ~9, found on DEV photo-002). Returns null when there is no grid.
- `finder.js`: option `lattice` (off by default), `latticeSnap`, `latticeOthers`; `proposeAtScale` also returns a `look()` closure for proposed cells.
- `recognizer.js` `chooseForEmbed`: adaptive budget `maxEmbedCap` / `budgetMinScore` (0 = round 3 behaviour, the default).
- `tools/vv-capture/node-adapter.mjs`: `scorePhoto()` is the ONE hit-counting function; `evaluate()` and `real-eval.mjs` both call it. DEV n=10 before/after the extraction is identical (`r4out/dev-before.txt`, `dev-after-step1.txt`: in-index top-1 76.3%, top-5 73.2%, recall 85.4%, false 12).
- `real-eval.mjs` (metrics + misses + per-photo CPU, `--finder-only`, `ORACLE=1`), `real-tune.mjs`.

## Chosen config and the command that chose it
`VV_THREADS=1 node tools/vv-capture/real-tune.mjs --tune 1,2,3 --out chosen-123.json` (committed copy: `.vv-notes/r4out/chosen-123.json`, full trace inside; ties go to the combination closest to the shipped defaults).
Grid: latticeHalf {0.40,0.42,0.44,0.46} x inset {0,0.02,0.04}; then tAccept {0.8,0.9,1.0} x wMargin {2,3,4} x tFloor {0.5,0.6}; then rerankInsets {[],[0.05]} x latticeSnap {true,false}. Fixed: maxEmbed 16, maxEmbedCap 30. Objective: top-1 hits - 2 x false sleeves - 0.02 x mean crops.
Chosen: `config {maxEmbed 16, maxEmbedCap 30, inset 0.02, tAccept 0.9, wMargin 3, tFloor 0.6, rerankInsets []}`, `finderOptions {lattice {latticeHalf 0.42}, latticeSnap true}`. Thresholds stayed at the round-3 defaults (plateau: nothing in 0.8-1.0 x 2-4 beat them with 0 false sleeves). Rerank (+4 crops) added nothing.
Run it: `node tools/vv-capture/real-eval.mjs 1,2,3 --chosen .vv-notes/r4out/chosen-123.json`.
The lattice is OFF in the shipped defaults (opt-in) because it needs the finderOptions above; the app/bot must pass the chosen config.

## Synthetic DEV n=10 (regression guard; TEST never run)
- baseline: in-index top-1 76.3%, top-5 73.2%, recall 85.4%, false 12, CPU 2272 ms.
- chosen config (lattice 0.42 + cap 30): in-index top-1 78.9%, top-5 78.0%, recall 90.2%, false 18 (up), median CPU 2537 ms.
- Lattice with a 0.485 half, snap, others 0: 68.4% (worse: it replaced the finder's quads on photo-010). `latticeSnap:false, latticeOthers:40` keeps DEV at exactly 76.3% but costs ~1.6 pt on real (79.7 vs 81.3 at that time). DEV false sleeves rise with the cap (cap alone: 18).

## Remaining misses on photos 1-3 (9 of 64)
4 NOT FOUND (a lattice quad exists but nothing passed the accept bar; unknown reports are capped at 3: LedZep II, LedZep IV, AC/DC, Yardbirds), 2 edition-art variants (014, 023), 3 real wrong-album (Night at the Opera, Yellow Submarine, Sabbath). Recognizer ceiling work (glare, worn sleeves) not done.

## What the swap cannot undo (leakage from looking at 1-3)
The lattice design itself, the activity gate value 25, the cap 30, the ranges in the grid (latticeHalf lower values were added after seeing 0.44 win on 1-3), and the decision to include inset/latticeSnap axes. Numbers picked by script: latticeHalf, inset, thresholds, rerank, snap.

## Checks
`checks/t976u-capture-grid.mjs` (synthetic only): on ab719be 6 FAIL (lattice.js missing, lattice option ignored 15/16, cap ignored 16 embedded); after: 12 PASS. Outputs: `r4out/check-fail-before.txt`, `check-pass-after.txt`. Contract, leak, determinism PASS; tripwire 244 not allowlisted = baseline 244, zero new.
