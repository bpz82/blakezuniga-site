// tools/vv-capture/real-tune.mjs : the ONLY way a real-photo tunable gets its value (t976u anti-overfit rule). Searches a small declared grid on the TUNE photos and writes the
// chosen {config, finderOptions} JSON. Usage: VV_THREADS=1 node real-tune.mjs --tune 1,2,3 [--grid file.json] [--require-zero-false] --out chosen.json
// --require-zero-false (t976u r7): a combination with falseSleeves > 0 is INELIGIBLE (not just penalised). Among eligible combinations: most in-index top-1, then FEWEST ring crops embedded, then the STRICTEST ring bar (largest tRingAccept, then tRing), then fewest axes off default.
// tuneLoop() below is the ONE tune loop; real-loo.mjs calls it (leave-one-photo-out) and the CLI at the bottom is a thin wrapper.
// The bot runs `--tune 4,5` and scores photos 1,2,3 with the result (the swapped split), so nothing here may look at any photo outside --tune.
// Search = coordinate stages: each stage tries every combination of its own axes (others fixed at the best of the previous stages) and keeps the best objective.
// Objective (per combination, on the tune photos): in-index top-1 hits - 2 * false sleeves - 0.02 * mean embedded crops per photo (CPU tie-break).
// Embeddings are cached by crop hash, so stages that only change decision thresholds cost no model time.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readJsonArg, evalReal, cachedEmbedder } from './real-eval.mjs';
import { nodeEmbedder } from './node-adapter.mjs';
import { RECOGNIZER_DEFAULTS } from '../../shared/vault-capture/recognizer.js';
import { FINDER_DEFAULTS } from '../../shared/vault-capture/finder.js';
import { LATTICE_DEFAULTS } from '../../shared/vault-capture/lattice.js';

/** Pure: THE photo-id validator (real-loo.mjs imports it too). Ids must be a non-empty list of unique integers: evalReal treats 1 and '1' as the same photo, so a string id would slip past every leakage comparison. */
export function assertPhotoIds(ids, what = 'photos') {
  if (!Array.isArray(ids) || !ids.length) throw new Error(what + ': must be a non-empty array of integer photo ids');
  for (const n of ids) if (!Number.isInteger(n)) throw new Error(what + ': photo ids must be integers, got ' + JSON.stringify(n));
  if (new Set(ids).size !== ids.length) throw new Error(what + ': duplicate photo id in ' + JSON.stringify(ids));
  return ids;
}

/** Pure: the CLI's tune-set rule. A tune set is 1,2,3 or 4,5, never a mix (the other side is the TEST). real-loo.mjs does not use this (its folds mix by design) but passes `exclude` to tuneLoop instead. */
export function checkTuneSet(tune) {
  if (!tune.length) return 'empty tune set';
  if (tune.some((n) => !(n >= 1 && n <= 5))) return 'photos are 1..5';
  if (tune.some((n) => n <= 3) && tune.some((n) => n >= 4)) return 'refusing: a tune set must be 1,2,3 or 4,5, never a mix (the other side is the TEST)';
  return null;
}

// target: 'config' (recognizer config), 'finder' (finder option), 'lattice' (finder.lattice.<key>). Stage 1 = what reaches the model; stage 2 = decision thresholds.
export const DEFAULT_GRID = {
  base: { config: { maxEmbed: 16, maxEmbedCap: 30 }, finder: { lattice: {} } },   // cap 30 = the CPU bound (a real photo holds 20-24 sleeves; the budget follows the finder up to it)
  stages: [
    [{ target: 'lattice', key: 'latticeHalf', values: [0.4, 0.42, 0.44, 0.46] }, { target: 'config', key: 'inset', values: [0, 0.02, 0.04] }],
    [{ target: 'config', key: 'tAccept', values: [0.8, 0.9, 1.0] }, { target: 'config', key: 'wMargin', values: [2, 3, 4] }, { target: 'config', key: 'tFloor', values: [0.5, 0.6] }],
    [{ target: 'config', key: 'rerankInsets', values: [[], [0.05]] }, { target: 'finder', key: 'latticeSnap', values: [true, false] }],
  ],
};
// Ties (equal objective) go to the combination that differs from the shipped defaults on the fewest axes: a plateau must not pick its edge.
export const dflt = (ax) => (ax.target === 'config' ? RECOGNIZER_DEFAULTS[ax.key] : ax.target === 'lattice' ? LATTICE_DEFAULTS[ax.key] : FINDER_DEFAULTS[ax.key]);
const distance = (combo) => combo.filter(([ax, v]) => JSON.stringify(v) !== JSON.stringify(dflt(ax))).length;
const product = (axes) => axes.reduce((acc, ax) => acc.flatMap((c) => ax.values.map((v) => [...c, [ax, v]])), [[]]);
const build = (state) => ({ config: { ...state.config }, finderOptions: { ...state.finder, lattice: { ...(state.finder.lattice || {}), ...state.lattice } } });

/** Pure: is combination a better than b? Unconstrained: objective, ties to fewer axes off default (round 5/6 rule). requireZeroFalse: ineligible rows never win; eligible ones compare by top-1, then fewest ring crops,
 * then the strictest ring bar, then fewest axes off default. Rows: {obj, top1, falseSleeves, meanRing, dist, bar:[tRingAccept, tRing]}. */
export function better(a, b, requireZeroFalse = false) {
  if (!b) return true;
  if (requireZeroFalse) {
    const ea = a.falseSleeves === 0, eb = b.falseSleeves === 0; if (ea !== eb) return ea;
    if (ea) {
      if (a.top1 !== b.top1) return a.top1 > b.top1;
      if (Math.abs(a.meanRing - b.meanRing) > 1e-9) return a.meanRing < b.meanRing;
      if (a.bar[0] !== b.bar[0]) return a.bar[0] > b.bar[0];
      if (a.bar[1] !== b.bar[1]) return a.bar[1] > b.bar[1];
      return a.dist < b.dist;
    }
    return a.falseSleeves < b.falseSleeves || (a.falseSleeves === b.falseSleeves && a.obj > b.obj + 1e-9);   // nothing eligible yet: least bad first, never chosen over an eligible row
  }
  return a.obj > b.obj + 1e-9 || (Math.abs(a.obj - b.obj) <= 1e-9 && a.dist < b.dist);
}

/** THE tune loop. photos in `tune` are the ONLY photos evaluated. `exclude` (leave-one-out): a photo that must never be in the tune set; throws if it is. Returns the chosen {tunedOn, index?, config, finderOptions, trace}. */
export async function tuneLoop({ tune, grid, embedder, requireZeroFalse = false, exclude = null, log = () => {}, evaluate = evalReal }) {
  assertPhotoIds(tune, 'tune'); if (exclude !== null) assertPhotoIds([exclude], 'exclude');
  if (exclude !== null && tune.includes(exclude)) throw new Error('leakage: photo ' + exclude + ' is in its own tune set');
  let state = { config: { ...grid.base.config }, finder: { ...grid.base.finder }, lattice: { ...(grid.base.finder?.lattice || {}) } }; const trace = [];
  for (const [si, axes] of grid.stages.entries()) {
    let best = null;
    for (const combo of product(axes)) {
      const cand = { config: { ...state.config }, finder: { ...state.finder }, lattice: { ...state.lattice } };
      for (const [ax, v] of combo) { if (ax.target === 'config') cand.config[ax.key] = v; else if (ax.target === 'lattice') cand.lattice[ax.key] = v; else cand.finder[ax.key] = v; }
      const { config, finderOptions } = build(cand), r = await evaluate({ photos: tune, config, finderOptions, embedder, indexName: grid.base.index });
      const meanEmb = r.embedded.reduce((a, b) => a + b, 0) / r.embedded.length, meanRing = (r.ringEmbedded || []).reduce((a, b) => a + b, 0) / Math.max(1, (r.ringEmbedded || []).length), obj = r.top1 - 2 * r.falseSleeves - 0.02 * meanEmb;
      const row = { combo, top1: r.top1, falseSleeves: r.falseSleeves, obj, meanRing, dist: distance(combo), bar: [cand.config.tRingAccept || 0, cand.config.tRing || 0] };
      trace.push({ stage: si + 1, combo: Object.fromEntries(combo.map(([ax, v]) => [ax.key, v])), top1: r.top1, top1Pct: r.top1Pct, top5Pct: r.top5Pct, recallPct: r.recallPct, falseSleeves: r.falseSleeves, meanEmbedded: +meanEmb.toFixed(1), meanRingEmbedded: +meanRing.toFixed(2), obj: +obj.toFixed(2), eligible: !requireZeroFalse || r.falseSleeves === 0 });
      log('stage', si + 1, JSON.stringify(trace[trace.length - 1].combo), 'top1', r.top1Pct + '%', 'false', r.falseSleeves, 'emb', meanEmb.toFixed(1), 'ring', meanRing.toFixed(2), 'obj', obj.toFixed(2));
      if (better(row, best, requireZeroFalse)) best = { ...row, cand };
    }
    if (requireZeroFalse && best.falseSleeves > 0) throw new Error('--require-zero-false: no eligible combination in stage ' + (si + 1) + ' (every one has false sleeves)');
    state = best.cand;
  }
  return { tunedOn: tune, ...(grid.base.index ? { index: grid.base.index } : {}), ...build(state), trace };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const tune = String(arg('tune', '')).split(',').filter(Boolean).map(Number), bad = checkTuneSet(tune);
  if (bad) { console.error(bad + '\nusage: real-tune.mjs --tune 1,2,3 [--grid file.json] [--require-zero-false] --out chosen.json'); process.exit(2); }
  const grid = arg('grid') ? readJsonArg('@' + arg('grid')) : DEFAULT_GRID, rz = process.argv.includes('--require-zero-false');
  const emb = cachedEmbedder(await nodeEmbedder('dinov2-small'));
  const chosen = { ...(await tuneLoop({ tune, grid, embedder: emb, requireZeroFalse: rz, log: console.error })) };
  chosen.command = 'node tools/vv-capture/real-tune.mjs --tune ' + tune.join(',') + (arg('grid') ? ' --grid ' + arg('grid') : '') + (rz ? ' --require-zero-false' : '');
  if (arg('out')) writeFileSync(arg('out'), JSON.stringify(chosen, null, 1) + '\n');
  console.log(JSON.stringify({ tunedOn: chosen.tunedOn, config: chosen.config, finderOptions: chosen.finderOptions }));
}
