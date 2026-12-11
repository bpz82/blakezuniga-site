// tools/vv-capture/real-loo.mjs : leave-one-photo-out over the five real photos (t976u r7). For each photo p in 1..5: tune on the OTHER four with the declared grid (the ONE tune loop,
// tuneLoop() from real-tune.mjs, same --require-zero-false constraint), then score photo p alone with the chosen config. Prints per-fold top-1 and the pooled in-index top-1.
// LEAKAGE RULE (enforced in code): folds() never puts a photo in its own tune set, and tuneLoop is called with exclude = p, so it throws if that ever happened.
// Scoring is evalReal() -> scorePhoto() (the ONE scoring function); the pooled numbers are sumCounts() of the per-fold counts, never hand-added.
// Usage (the BOT runs this; it loads photos 4 and 5): VV_THREADS=1 nice -n 10 node tools/vv-capture/real-loo.mjs --grid tools/vv-capture/grid-r7.json --require-zero-false --out loo.json
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readJsonArg, evalReal, cachedEmbedder } from './real-eval.mjs';
import { nodeEmbedder, sumCounts } from './node-adapter.mjs';
import { tuneLoop, assertPhotoIds } from './real-tune.mjs';

/** Pure: one fold per photo. test = the photo, tune = every other photo (never the test photo). */
export function folds(photos = [1, 2, 3, 4, 5]) { assertPhotoIds(photos, 'photos'); return photos.map((p) => ({ test: p, tune: photos.filter((q) => q !== p) })); }

/** Pure: pooled in-index top-1 from per-fold {counts}. Uses sumCounts (the one summing function). */
export function pool(foldResults) {
  const S = sumCounts(foldResults.map((f) => f.counts));
  return { counts: S, inIndex: S.inIndex, top1: S.inIndexTop1, top1Pct: +(100 * S.inIndexTop1 / Math.max(1, S.inIndex)).toFixed(1) };
}

/** The LOO driver. tune / score are injectable so the fold logic is testable without photos. */
export async function runLoo({ photos = [1, 2, 3, 4, 5], grid, embedder, requireZeroFalse = false, log = () => {}, tune = tuneLoop, score = evalReal }) {
  assertPhotoIds(photos, 'photos'); const results = [];
  for (const f of folds(photos)) {
    if (f.tune.includes(f.test)) throw new Error('leakage: photo ' + f.test + ' is in its own tune set');
    const chosen = await tune({ tune: f.tune, grid, embedder, requireZeroFalse, exclude: f.test, log });
    const r = await score({ photos: [f.test], config: chosen.config, finderOptions: chosen.finderOptions, embedder, indexName: grid.base.index });
    results.push({ test: f.test, tunedOn: f.tune, config: chosen.config, finderOptions: chosen.finderOptions, counts: r.counts, top1: r.top1, inIndex: r.inIndex, top1Pct: r.top1Pct, falseSleeves: r.falseSleeves });
    log('fold test=' + f.test, 'tuned on', f.tune.join(','), 'top1', r.top1 + '/' + r.inIndex, r.top1Pct + '%', 'false', r.falseSleeves);
  }
  return { folds: results, pooled: pool(results), falseSleeves: results.reduce((a, f) => a + f.falseSleeves, 0) };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  if (!arg('grid')) { console.error('usage: real-loo.mjs --grid file.json [--require-zero-false] [--out loo.json]'); process.exit(2); }
  const grid = readJsonArg('@' + arg('grid')), emb = cachedEmbedder(await nodeEmbedder('dinov2-small'));
  const res = await runLoo({ grid, embedder: emb, requireZeroFalse: process.argv.includes('--require-zero-false'), log: console.error });
  console.log(JSON.stringify({ folds: res.folds.map((f) => ({ test: f.test, tunedOn: f.tunedOn, top1: f.top1, inIndex: f.inIndex, top1Pct: f.top1Pct, falseSleeves: f.falseSleeves })), pooled: res.pooled.top1Pct, pooledTop1: res.pooled.top1 + '/' + res.pooled.inIndex, falseSleeves: res.falseSleeves }, null, 1));
  if (arg('out')) writeFileSync(arg('out'), JSON.stringify(res, null, 1) + '\n');
}
