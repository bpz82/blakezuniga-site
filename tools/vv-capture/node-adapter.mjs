// tools/vv-capture/node-adapter.mjs : Node-side glue for the recognizer (t947u). The recognizer core itself is environment-free; this file supplies what a browser
// would supply differently: image decoding (sharp instead of canvas), the transformers.js module (npm instead of CDN) and the on-disk index/cache locations.
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEmbedder } from '../../shared/vault-capture/embedder.js';
import { parseIndex, searchIndex } from '../../shared/vault-capture/index.js';
import { createRecognizer } from '../../shared/vault-capture/recognizer.js';
import { quadIoU } from '../../shared/vault-capture/geometry.js';
import { norm, artistCompatible } from '../../shared/vault-capture/catalog.js';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO = join(HERE, '../..');
export const CACHE = process.env.VV_CAPTURE_CACHE || join(HERE, '../../../cache');

export async function loadRgba(file) { const { data, info } = await sharp(file).removeAlpha().ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), width: info.width, height: info.height }; }
export async function decodeImage(buf) { const { data, info } = await sharp(Buffer.from(buf)).removeAlpha().ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), width: info.width, height: info.height }; }

let _tf; export async function transformers() { return (_tf ||= await import('@huggingface/transformers')); }
export async function nodeEmbedder(model, opts = {}) { const th = Number(process.env.VV_THREADS || 0); return createEmbedder({ transformers: await transformers(), model, cacheDir: join(CACHE, 'models'), ...(th ? { sessionOptions: { intraOpNumThreads: th, interOpNumThreads: 1 } } : {}), ...opts }); }
export function loadIndexFiles(model, dirName = model) {
  const dir = join(CACHE, "index", dirName), meta = JSON.parse(readFileSync(join(dir, 'vv-index.json'), 'utf8'));
  // t976u r5 review: an index holding the owner's real crops is a PRODUCTION index; scoring with it would hand the answer to the scorer. Refuse it here, the one loader every scoring tool uses.
  if (Array.isArray(meta.viewNames) && meta.viewNames.includes('extra-real-crop')) throw new Error('refusing to score with index ' + dirName + ': it holds owner real-crop views (production only)');
  const bin = readFileSync(join(dir, 'vv-index.bin'));
  const index = parseIndex(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  return { index, targets: JSON.parse(readFileSync(join(dir, 'targets.json'), 'utf8')), meta, binBytes: bin.length, metaBytes: readFileSync(join(dir, 'vv-index.json')).length };
}
const RECORDS = JSON.parse(readFileSync(join(REPO, 'apps/vinyl-vault/records.json'), 'utf8')).map((r) => ({ id: r.id, artist: r.artist, album: r.album }));   // text only; covers are never read here
/** Same-album test for scoring: identical id, same normalised title + compatible artist (e.g. "(Remaster)" vs plain), or the catalog entries carry the same artwork (raw embedding cosine >= 0.9). */
export function makeSameAlbum(model, index, dirName = model) {
  const dir = join(CACHE, "index", dirName); let raw = null, pos = null;
  try { const ids = JSON.parse(readFileSync(join(dir, 'emb-cache.ids.json'), 'utf8')), buf = readFileSync(join(dir, 'emb-cache.f32')), f = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4), d = f.length / ids.length; raw = { f, d }; pos = new Map(ids.map((id, i) => [id, i])); } catch { /* no cache: text rule only */ }
  const byId = new Map(index.entries.map((e) => [e.id, e]));
  return (a, b) => {
    if (a === b) return true; const ea = byId.get(a), eb = byId.get(b); if (!ea || !eb) return false;
    if (norm(ea.album) === norm(eb.album) && artistCompatible(ea.artist, eb.artist)) return true;
    if (raw && pos.has(a) && pos.has(b)) { let s = 0; const oa = pos.get(a) * raw.d, ob = pos.get(b) * raw.d; for (let k = 0; k < raw.d; k++) s += raw.f[oa + k] * raw.f[ob + k]; if (s >= 0.9) return true; }
    return false;
  };
}
/** THE one scoring function (t976u): synthetic evaluate() and tools/vv-capture/real-eval.mjs both call it. Greedy one-to-one match of predicted sleeves to ground-truth
 * sleeves by quad IoU >= iouMin (best pairs first); a ground-truth sleeve with no match counts as missed. Returns {falseSleeves, rows}, rows = one per scored GT sleeve
 * {gi, g, want (index id or undefined), s (matched predicted sleeve or null), ids, ok1 (top-1 is the same album), ok5}. Sleeves flagged g.unsure are left out of rows. */
export function scorePhoto(out, gtSleeves, { targets, sameAlbum, iouMin = 0.4 }) {
  const pairs = []; gtSleeves.forEach((g, gi) => out.sleeves.forEach((s, si) => { const iou = quadIoU(s.quad, g.quad, 4); if (iou >= iouMin) pairs.push({ gi, si, iou }); }));
  pairs.sort((a, b) => b.iou - a.iou); const gUsed = new Set(), sUsed = new Set(), match = new Map();
  for (const q of pairs) if (!gUsed.has(q.gi) && !sUsed.has(q.si)) { gUsed.add(q.gi); sUsed.add(q.si); match.set(q.gi, q.si); }
  const rows = [];
  gtSleeves.forEach((g, gi) => {
    if (g.unsure) return;
    const want = targets[g.recordId], si = match.get(gi), s = si === undefined ? null : out.sleeves[si], ids = s ? s.candidates.map((c) => c.id) : [];
    rows.push({ gi, g, want, s, ids, ok1: !!(s && want && sameAlbum(ids[0], want)), ok5: !!(s && want && ids.some((x) => sameAlbum(x, want))) });
  });
  const counts = { sleeves: rows.length, found: 0, inIndex: 0, inIndexTop1: 0, inIndexTop5: 0, top1: 0, top5: 0, foundInIndex: 0, notInIndex: 0, notInIndexFlaggedUnknown: 0 };
  for (const { want, s, ok1, ok5 } of rows) {
    if (s) counts.found++; if (ok1) counts.top1++; if (ok5) counts.top5++;
    if (want) { counts.inIndex++; if (s) counts.foundInIndex++; if (ok1) counts.inIndexTop1++; if (ok5) counts.inIndexTop5++; } else { counts.notInIndex++; if (s && s.status === 'unknown') counts.notInIndexFlaggedUnknown++; }
  }
  return { falseSleeves: out.sleeves.length - sUsed.size, rows, counts };
}
/** Sum of scorePhoto() counts over several photos (so no caller adds up hits itself). */
export const SCORE_COUNT_KEYS = Object.freeze(['sleeves', 'found', 'inIndex', 'inIndexTop1', 'inIndexTop5', 'top1', 'top5', 'foundInIndex', 'notInIndex', 'notInIndexFlaggedUnknown']);
export function sumCounts(list) { const out = Object.fromEntries(SCORE_COUNT_KEYS.map((k) => [k, 0])); for (const c of list) for (const k of Object.keys(c)) out[k] = (out[k] || 0) + c[k]; return out; }
export function loadManifest() { return JSON.parse(readFileSync(join(CACHE, 'synthetic/manifest.json'), 'utf8')); }

/** Run the recognizer over a split of the INTERIM SYNTHETIC set and score it. Missed sleeves count as wrong. */
export async function evaluate({ split, model, indexName = model, limit = Infinity, config = {}, finderOptions = {}, embedder = null, ocr = null, fetchFn = null, log = () => {} }) {
  const man = loadManifest(), { index, targets } = loadIndexFiles(model, indexName), emb = embedder || await nodeEmbedder(model);
  const sameAlbum = makeSameAlbum(model, index, indexName), rec = createRecognizer({ embedder: emb, index, config, finderOptions, ocr, fetchFn, decodeImage });
  const photos = man.photos.filter((p) => p.split === split).slice(0, limit);
  const debugAll = [], M = { photos: photos.length, sleeves: 0, top1: 0, top5: 0, found: 0, falseSleeves: 0, predicted: 0, misses: [], times: [], cpuMs: [], stageMs: { findMs: 0, warpMs: 0, embedMs: 0, matchMs: 0, ocrMs: 0 }, networkCalls: 0, inIndexSleeves: 0, inIndexTop1: 0, unknownSleeves: 0, unknownHandled: 0 };
  for (const p of photos) {
    const img = await loadRgba(join(CACHE, 'synthetic', p.file)), t0 = Date.now(), c0 = process.cpuUsage(), out = await rec.recognize(img); const dt = Date.now() - t0, cu = process.cpuUsage(c0);
    M.times.push(dt); M.cpuMs.push(Math.round((cu.user + cu.system) / 1000));   // process CPU time (all threads incl. native onnxruntime): load-robust box CPU, NOT phone time
    if (out.debug) debugAll.push({ photo: p.file, gt: p.sleeves.map((g) => ({ quad: g.quad, id: targets[g.recordId] })), cands: out.debug }); for (const k of Object.keys(M.stageMs)) M.stageMs[k] += out.timing[k] || 0; M.networkCalls += out.stats.networkCalls; M.predicted += out.sleeves.length;
    const sc = scorePhoto(out, p.sleeves, { targets, sameAlbum }); M.falseSleeves += sc.falseSleeves; const c = sc.counts;
    M.sleeves += c.sleeves; M.found += c.found; M.inIndexSleeves += c.inIndex; M.inIndexTop1 += c.inIndexTop1; M.unknownSleeves += c.notInIndex; M.unknownHandled += c.notInIndexFlaggedUnknown; M.top1 += c.top1; M.top5 += c.top5;
    for (const r of sc.rows) {
      const { g, want, s, ids, ok1, ok5 } = r, rr = RECORDS.find((x) => x.id === g.recordId);
      if (!ok1) {
        const wi = want ? index.entries.find((e) => e.id === want) : null;
        M.misses.push({ photo: p.file, recordId: g.recordId, notInIndex: !want, trueAlbum: wi ? wi.artist + ' - ' + wi.album : rr.artist + ' - ' + rr.album + (want ? '' : ' [NOT IN CATALOG INDEX]'), predicted: s ? (s.candidates[0] ? s.candidates[0].artist + ' - ' + s.candidates[0].album : '(unknown sleeve, type-it)') : '(sleeve not found)', score: s?.candidates[0]?.score ?? null, status: s ? s.status : 'missed', visible: g.visible, inTop5: ok5 });
      }
    }
    log(p.file, dt + 'ms', 'sleeves', p.sleeves.length, 'pred', out.sleeves.length);
  }
  const pctOf = (arr) => { const s = [...arr].sort((a, b) => a - b); return (q) => s[Math.min(s.length - 1, Math.floor(q * s.length))]; }, pct = pctOf(M.times), cpct = pctOf(M.cpuMs);
  return { ...M, debugAll, top1Pct: 100 * M.top1 / M.sleeves, inIndexTop1Pct: 100 * M.inIndexTop1 / Math.max(1, M.inIndexSleeves), top5Pct: 100 * M.top5 / M.sleeves, inIndexTop5Pct: 100 * M.top5 / Math.max(1, M.inIndexSleeves), recallPct: 100 * M.found / M.sleeves, medianMs: pct(0.5), p90Ms: pct(0.9), medianCpuMs: cpct(0.5), p90CpuMs: cpct(0.9), meanStageMs: Object.fromEntries(Object.entries(M.stageMs).map(([k, v]) => [k, Math.round(v / photos.length)])), embedderName: emb.name, indexCount: index.count };
}
export { searchIndex };
