// tools/vv-capture/funnel.mjs : where do ground-truth sleeves drop out of the cascade? (DEV split)
import { readFileSync } from 'node:fs';
import { evaluate, loadIndexFiles, makeSameAlbum } from './node-adapter.mjs';
import { quadIoU } from '../../shared/vault-capture/geometry.js';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const model = arg('model', 'dinov2-small'), rd = (f) => (f ? JSON.parse(readFileSync(f, 'utf8')) : {});
const r = await evaluate({ split: 'dev', model, limit: Number(arg('n', 40)), config: { debug: true, ...rd(arg('cfg')) }, finderOptions: rd(arg('finder')) });
const { index, targets } = loadIndexFiles(model), same = makeSameAlbum(model, index);
let gt = 0, hasCand = 0, hasCand7 = 0, passThumb = 0, embedded = 0, correctTop1 = 0; const thumbT = [], thumbF = [], s1T = [], s1F = [];
for (const ph of r.debugAll) for (const g of ph.gt) {
  if (!g.id) continue; gt++;
  const cs = ph.cands.map((c) => ({ ...c, iou: quadIoU(c.quad, g.quad, 4) })), m5 = cs.filter((c) => c.iou >= 0.5), m7 = cs.filter((c) => c.iou >= 0.7);
  if (m5.length) hasCand++; if (m7.length) hasCand7++;
  const best = m5.sort((a, b) => b.thumb - a.thumb)[0]; if (!best) continue;
  thumbT.push(best.thumb); if (best.thumb >= 0.3) passThumb++; const e = m5.find((c) => c.embedded); if (e) { embedded++; s1T.push(e.s1); if (e.top1 != null && same(index.entries[e.top1].id, g.id)) correctTop1++; }
  for (const c of cs) if (c.iou < 0.2) { thumbF.push(c.thumb); if (c.embedded) s1F.push(c.s1); }
}
const q = (a, f) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(f * (s.length - 1))].toFixed(3) : 'na'; };
console.log('in-index GT sleeves', gt, '| finder cand IoU>=0.5:', hasCand, '(' + (100 * hasCand / gt).toFixed(1) + '%) IoU>=0.7:', hasCand7, '| thumb>=0.3:', passThumb, '| embedded:', embedded, '| top1 correct among embedded:', correctTop1);
console.log('thumb score of true cand p5/p25/p50', q(thumbT, 0.05), q(thumbT, 0.25), q(thumbT, 0.5), '| of false cands p50/p90/p99', q(thumbF, 0.5), q(thumbF, 0.9), q(thumbF, 0.99));
console.log('fused s1 of true cand p5/p25/p50', q(s1T, 0.05), q(s1T, 0.25), q(s1T, 0.5), '| of false cands p50/p90/p99', q(s1F, 0.5), q(s1F, 0.9), q(s1F, 0.99));
