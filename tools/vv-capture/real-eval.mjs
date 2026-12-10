// tools/vv-capture/real-eval.mjs : score the recognizer (and the finder alone) on Blake's REAL floor photos (t976u). The photos live in <cache>/real (never in the repo);
// the labels are real-gt.json. Scoring is node-adapter.mjs scorePhoto(), the SAME function the synthetic evaluate() uses (IoU>=0.4 greedy match, same-album, in-index top-1).
// Usage: VV_THREADS=1 node real-eval.mjs <photos e.g. 1,2,3> ['<recognizer config JSON | @file>'] ['<finder options JSON | @file>']   (--finder-only: recall of the finder quads vs GT only)
// ORACLE=1 feeds the ground-truth quads in as the finder. Photos 4,5 are the held-out TEST of round 4: they need --heldout (real-tune.mjs passes it only for a swapped tune set).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { HERE, CACHE, loadIndexFiles, nodeEmbedder, makeSameAlbum, decodeImage, loadRgba, scorePhoto } from './node-adapter.mjs';
import { createRecognizer } from '../../shared/vault-capture/recognizer.js';
import { findSleeveCandidates } from '../../shared/vault-capture/finder.js';
import { quadIoU } from '../../shared/vault-capture/geometry.js';

export const GT = JSON.parse(readFileSync(join(HERE, 'real-gt.json'), 'utf8'));
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)], pc = (a, b) => +(100 * a / Math.max(1, b)).toFixed(1);
export const readJsonArg = (v) => (!v ? {} : v.startsWith('@') ? JSON.parse(readFileSync(v.slice(1), 'utf8')) : JSON.parse(v));

/** Embedder wrapper with a crop-hash cache: re-running with only decision thresholds changed costs no model time (tuning runs). Same vectors, so identical results. */
export function cachedEmbedder(emb) {
  const cache = new Map(), key = (im) => createHash('sha1').update(Buffer.from(im.data.buffer, im.data.byteOffset, im.data.byteLength)).digest('hex');
  return { ...emb, embed: async (imgs) => { const ks = imgs.map(key), todo = []; ks.forEach((k, i) => { if (!cache.has(k)) todo.push(i); }); if (todo.length) { const v = await emb.embed(todo.map((i) => imgs[i])); todo.forEach((i, j) => cache.set(ks[i], v[j])); } return ks.map((k) => cache.get(k)); } };
}

/** Finder-only recall on the GT: share of GT sleeves with a proposed quad at IoU >= iou among the top k candidates, plus the finder's own CPU. */
export async function evalFinder({ photos, finderOptions = {}, finder = findSleeveCandidates, ks = [10, 24, 40], iou = 0.6 }) {
  const out = { photos, perPhoto: [], recall: {} }, tot = Object.fromEntries(ks.map((k) => [k, 0])); let n = 0;
  for (const ph of photos) {
    const p = GT.photos[ph - 1], img = await loadRgba(join(CACHE, 'real', p.file)), t0 = process.cpuUsage(), cands = finder(img, { maxCandidates: 40, ...finderOptions }), cu = process.cpuUsage(t0);
    const gs = p.sleeves.filter((g) => !g.unsure), row = { photo: ph, gt: gs.length, cands: cands.length, cpuMs: Math.round((cu.user + cu.system) / 1000) };
    for (const k of ks) { const top = cands.slice(0, k); const hit = gs.filter((g) => top.some((c) => quadIoU(c.quad, g.quad, 4) >= iou)).length; row['recall@' + k] = hit; tot[k] += hit; }
    n += gs.length; out.perPhoto.push(row);
  }
  for (const k of ks) out.recall['@' + k] = pc(tot[k], n);
  out.medianCpuMs = med(out.perPhoto.map((r) => r.cpuMs)); return out;
}

/** Full recognizer on the real photos. Returns the metrics object. */
export async function evalReal({ photos, config = {}, finderOptions = {}, embedder = null, oracle = false, model = 'dinov2-small' }) {
  const { index, targets } = loadIndexFiles(model), emb = embedder || await nodeEmbedder(model), same = makeSameAlbum(model, index); let CUR = null;
  const rec = createRecognizer({ embedder: emb, index, config, finderOptions, decodeImage, ...(oracle ? { finder: () => CUR.sleeves.map((g) => ({ quad: g.quad, score: 1, look: 1 })) } : {}) });
  const M = { sleeves: 0, inIdx: 0, top1: 0, top5: 0, found: 0, foundIn: 0, fals: 0, pred: 0, unk: 0, unkH: 0, cpu: [], wall: [], embedded: [], misses: [] };
  for (const n of photos) {
    const p = GT.photos[n - 1]; CUR = p; const img = await loadRgba(join(CACHE, 'real', p.file));
    const t0 = Date.now(), c0 = process.cpuUsage(), out = await rec.recognize(img), cu = process.cpuUsage(c0);
    M.wall.push(Date.now() - t0); M.cpu.push(Math.round((cu.user + cu.system) / 1000)); M.pred += out.sleeves.length; M.embedded.push(out.stats.embedded);
    const sc = scorePhoto(out, p.sleeves, { targets, sameAlbum: same }); M.fals += sc.falseSleeves;
    for (const { g, want, s, ids, ok1, ok5 } of sc.rows) {
      M.sleeves++; if (s) M.found++;
      if (want) { M.inIdx++; if (s) M.foundIn++; if (ok1) M.top1++; if (ok5) M.top5++; } else { M.unk++; if (s && s.status === 'unknown') M.unkH++; }
      if (want && !ok1) M.misses.push({ photo: n, id: g.recordId, label: g.label, got: s ? (s.candidates[0] ? s.candidates[0].artist + ' - ' + s.candidates[0].album + ' @' + s.candidates[0].score.toFixed(2) : '(no cand)') + ' [' + s.status + ']' : 'NOT FOUND', inTop5: ok5, rank: s ? ids.findIndex((x) => same(x, want)) : -1, variant: g.artVariant || '' });
    }
  }
  return { photos, sleeves: M.sleeves, inIndex: M.inIdx, top1: M.top1, top1Pct: pc(M.top1, M.inIdx), top5Pct: pc(M.top5, M.inIdx), recallPct: pc(M.found, M.sleeves), recallInIdxPct: pc(M.foundIn, M.inIdx), falseSleeves: M.fals, predicted: M.pred, notInIndex: M.unk, notInIndexFlaggedUnknown: M.unkH, embedded: M.embedded, cpuMs: M.cpu, wallMs: M.wall, medianCpuMs: med(M.cpu), misses: M.misses };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const ci0 = process.argv.indexOf('--chosen'), args = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !(ci0 > 0 && all[i - 1] === '--chosen')), flag = (f) => process.argv.includes(f);
  const photos = (args[0] || '1,2,3').split(',').map(Number);
  if (photos.some((n) => n === 4 || n === 5) && !flag('--heldout')) { console.error('refusing: photos 4,5 are the held-out TEST of round 4 (pass --heldout only when they are the TUNE set of a swapped run)'); process.exit(2); }
  const ci = process.argv.indexOf('--chosen'), chosen = ci > 0 ? readJsonArg('@' + process.argv[ci + 1]) : null;   // --chosen <real-tune.mjs --out file>
  const config = chosen ? chosen.config : readJsonArg(args[1]), finderOptions = chosen ? chosen.finderOptions : readJsonArg(args[2]);
  const res = flag('--finder-only') ? await evalFinder({ photos, finderOptions }) : await evalReal({ photos, config, finderOptions, oracle: !!process.env.ORACLE });
  console.log(JSON.stringify(res, null, 1));
}
