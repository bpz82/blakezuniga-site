// tools/vv-capture/miss-kinds.mjs : DEV only. Splits the misses into: sleeve not found / flagged unknown (type-it) / accepted but wrong album / not-in-index.
import { readFileSync } from 'node:fs';
import { evaluate } from './node-adapter.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const rd = (f) => (f ? JSON.parse(readFileSync(f, 'utf8')) : {});
const r = await evaluate({ split: 'dev', model: 'dinov2-small', limit: Number(arg('n', 100)), config: rd(arg('cfg')) });
const k = { missed: 0, unknown: 0, wrongAccepted: 0, notInIndex: 0, unknownButTop5: 0 };
for (const m of r.misses) { if (m.notInIndex) k.notInIndex++; else if (m.status === 'missed') k.missed++; else if (m.status === 'unknown') k.unknown++; else k.wrongAccepted++; }
console.log('dev top1(in-index)', r.inIndexTop1Pct.toFixed(1) + '%', 'sleeves', r.sleeves, 'misses', r.misses.length, JSON.stringify(k), 'false', r.falseSleeves, 'median', r.medianMs, 'stages', JSON.stringify(r.meanStageMs));
