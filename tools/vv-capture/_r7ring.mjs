// t976u r7: distribution of fused s1 for EXTENSION-RING cells on the TUNE photos 1,2,3 only (hard-coded; never 4,5), ring bar off. Prints only aggregates (no pixels, no crops).
// A ring cell is "real" if a ground-truth sleeve overlaps it at IoU >= 0.4, else "floor" (it would be a false sleeve if kept). Usage: VV_THREADS=1 node _r7ring.mjs <extendActivity>
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { GT, cachedEmbedder } from './real-eval.mjs';
import { CACHE, loadIndexFiles, nodeEmbedder, loadRgba, decodeImage } from './node-adapter.mjs';
import { createRecognizer } from '../../shared/vault-capture/recognizer.js';
import { quadIoU } from '../../shared/vault-capture/geometry.js';

const act = Number(process.argv[2] || 25), chosen = JSON.parse(readFileSync(new URL('../../.vv-notes/r6out/chosen-r6.json', import.meta.url), 'utf8'));
const { index } = loadIndexFiles('dinov2-small', chosen.index), emb = cachedEmbedder(await nodeEmbedder('dinov2-small'));
const fo = { ...chosen.finderOptions, lattice: { ...chosen.finderOptions.lattice, extend: 1, extendActivity: act } };
const rec = createRecognizer({ embedder: emb, index, config: { ...chosen.config, debug: true }, finderOptions: fo, decodeImage });
const rows = [];
for (const n of [1, 2, 3]) {
  const p = GT.photos[n - 1], img = await loadRgba(join(CACHE, 'real', p.file)), out = await rec.recognize(img);
  for (const d of out.debug.filter((x) => x.ring)) { const real = p.sleeves.some((g) => quadIoU(d.quad, g.quad, 4) >= 0.4); rows.push({ photo: n, real, embedded: d.embedded, s1: d.s1 }); }
}
const q = (a) => (a.length ? { n: a.length, min: Math.min(...a).toFixed(3), max: Math.max(...a).toFixed(3), sorted: a.sort((x, y) => x - y).map((x) => x.toFixed(2)).join(' ') } : { n: 0 });
const em = rows.filter((r) => r.embedded);
console.log(JSON.stringify({ extendActivity: act, ringCells: rows.length, embedded: em.length, perPhotoEmbedded: [1, 2, 3].map((n) => em.filter((r) => r.photo === n).length), floorS1: q(em.filter((r) => !r.real).map((r) => r.s1)), realS1: q(em.filter((r) => r.real).map((r) => r.s1)) }, null, 1));
