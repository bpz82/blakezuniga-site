// tools/vv-capture/real-tune.mjs : the ONLY way a real-photo tunable gets its value (t976u anti-overfit rule). Searches a small declared grid on the TUNE photos and writes the
// chosen {config, finderOptions} JSON. Usage: VV_THREADS=1 node real-tune.mjs --tune 1,2,3 [--grid file.json] --out chosen.json
// The bot runs `--tune 4,5` and scores photos 1,2,3 with the result (the swapped split), so nothing here may look at any photo outside --tune.
// Search = coordinate stages: each stage tries every combination of its own axes (others fixed at the best of the previous stages) and keeps the best objective.
// Objective (per combination, on the tune photos): in-index top-1 hits - 2 * false sleeves - 0.02 * mean embedded crops per photo (CPU tie-break).
// Embeddings are cached by crop hash, so stages that only change decision thresholds cost no model time.
import { writeFileSync } from 'node:fs';
import { readJsonArg, evalReal, cachedEmbedder } from './real-eval.mjs';
import { nodeEmbedder } from './node-adapter.mjs';
import { RECOGNIZER_DEFAULTS } from '../../shared/vault-capture/recognizer.js';
import { FINDER_DEFAULTS } from '../../shared/vault-capture/finder.js';
import { LATTICE_DEFAULTS } from '../../shared/vault-capture/lattice.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const tune = String(arg('tune', '')).split(',').filter(Boolean).map(Number);
if (!tune.length) { console.error('usage: real-tune.mjs --tune 1,2,3 [--grid file.json] --out chosen.json'); process.exit(2); }
if (tune.some((n) => n < 1 || n > 5)) { console.error('photos are 1..5'); process.exit(2); }
if (tune.some((n) => n <= 3) && tune.some((n) => n >= 4)) { console.error('refusing: a tune set must be 1,2,3 or 4,5, never a mix (the other side is the TEST)'); process.exit(2); }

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
const dflt = (ax) => (ax.target === 'config' ? RECOGNIZER_DEFAULTS[ax.key] : ax.target === 'lattice' ? LATTICE_DEFAULTS[ax.key] : FINDER_DEFAULTS[ax.key]);
const distance = (combo) => combo.filter(([ax, v]) => JSON.stringify(v) !== JSON.stringify(dflt(ax))).length;
const grid = arg('grid') ? readJsonArg('@' + arg('grid')) : DEFAULT_GRID;

const emb = cachedEmbedder(await nodeEmbedder('dinov2-small'));
const build = (state) => ({ config: { ...state.config }, finderOptions: { ...state.finder, lattice: { ...(state.finder.lattice || {}), ...state.lattice } } });
let state = { config: { ...grid.base.config }, finder: { ...grid.base.finder }, lattice: { ...(grid.base.finder?.lattice || {}) } }, trace = [];
const product = (axes) => axes.reduce((acc, ax) => acc.flatMap((c) => ax.values.map((v) => [...c, [ax, v]])), [[]]);
for (const [si, axes] of grid.stages.entries()) {
  let best = null;
  for (const combo of product(axes)) {
    const cand = { config: { ...state.config }, finder: { ...state.finder }, lattice: { ...state.lattice } };
    for (const [ax, v] of combo) { if (ax.target === 'config') cand.config[ax.key] = v; else if (ax.target === 'lattice') cand.lattice[ax.key] = v; else cand.finder[ax.key] = v; }
    const { config, finderOptions } = build(cand), r = await evalReal({ photos: tune, config, finderOptions, embedder: emb, indexName: grid.base.index });
    const meanEmb = r.embedded.reduce((a, b) => a + b, 0) / r.embedded.length, obj = r.top1 - 2 * r.falseSleeves - 0.02 * meanEmb;
    trace.push({ stage: si + 1, combo: Object.fromEntries(combo.map(([ax, v]) => [ax.key, v])), top1: r.top1, top1Pct: r.top1Pct, top5Pct: r.top5Pct, recallPct: r.recallPct, falseSleeves: r.falseSleeves, meanEmbedded: +meanEmb.toFixed(1), obj: +obj.toFixed(2) });
    console.error('stage', si + 1, JSON.stringify(trace[trace.length - 1].combo), 'top1', r.top1Pct + '%', 'false', r.falseSleeves, 'emb', meanEmb.toFixed(1), 'obj', obj.toFixed(2));
    const dist = distance(combo); if (!best || obj > best.obj + 1e-9 || (Math.abs(obj - best.obj) <= 1e-9 && dist < best.dist)) best = { obj, cand, dist };
  }
  state = best.cand;
}
const chosen = { tunedOn: tune, ...(grid.base.index ? { index: grid.base.index } : {}), ...build(state), command: 'node tools/vv-capture/real-tune.mjs --tune ' + tune.join(',') + (arg('grid') ? ' --grid ' + arg('grid') : ''), trace };
if (arg('out')) writeFileSync(arg('out'), JSON.stringify(chosen, null, 1) + '\n');
console.log(JSON.stringify({ tunedOn: chosen.tunedOn, config: chosen.config, finderOptions: chosen.finderOptions }));
