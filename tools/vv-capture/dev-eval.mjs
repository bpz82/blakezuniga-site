// tools/vv-capture/dev-eval.mjs : tuning runs. DEV split by default. Refuses to run the TEST split unless --i-know-this-is-test (tuning on TEST is not allowed).
// Usage: node dev-eval.mjs --model clip-b32 [--n 40] [--cfg file.json] [--finder file.json] [--split dev]
import { readFileSync } from 'node:fs';
import { evaluate } from './node-adapter.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
if (arg('threads')) process.env.VV_THREADS = arg('threads');
const split = arg('split', 'dev'); if (split === 'test' && !process.argv.includes('--i-know-this-is-test')) { console.error('refusing: do not tune on TEST'); process.exit(2); }
const rd = (f) => (f ? JSON.parse(readFileSync(f, 'utf8')) : {});
const r = await evaluate({ split, model: arg('model', 'dinov2-small'), indexName: arg('index', undefined), limit: Number(arg('n', 1e9)), config: rd(arg('cfg')), finderOptions: rd(arg('finder')) });
console.log(split, r.embedderName, 'photos', r.photos, 'sleeves', r.sleeves, 'top1(all)', r.top1Pct.toFixed(1) + '%', 'top1(in-index)', r.inIndexTop1Pct.toFixed(1) + '%', 'unknown-handled', r.unknownHandled + '/' + r.unknownSleeves, 'top5', r.top5Pct.toFixed(1) + '%', 'recall', r.recallPct.toFixed(1) + '%', 'false', r.falseSleeves, 'pred', r.predicted,
  'median', r.medianMs + 'ms', 'p90', r.p90Ms + 'ms', 'box CPU ms (NOT phone) median', r.medianCpuMs, 'p90', r.p90CpuMs, 'stages', JSON.stringify(r.meanStageMs));
if (process.argv.includes('--misses')) for (const m of r.misses.slice(0, 60)) console.log(' ', m.photo, m.recordId, '|', m.trueAlbum, '=>', m.predicted, m.score, m.status, 'vis', m.visible, m.inTop5 ? 'top5' : '');
