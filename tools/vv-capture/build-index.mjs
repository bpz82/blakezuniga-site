// tools/vv-capture/build-index.mjs : builds the reference index from the gathered CATALOG artwork (never apps/vinyl-vault/covers).
// Usage: node build-index.mjs [--model dinov2-small] [--views 2] [--cache /abs/cache]
// Reads  <cache>/catalog/items.json (+ art/*.jpg downloaded by gather-deezer.mjs)
// Writes <cache>/index/<model>/vv-index.json + vv-index.bin (the browser files) and targets.json (harness-only: repo record id -> index entry id).
// View 0 = the clean artwork. View 1 = the same artwork degraded like a phone photo of a sleeve (soft, dim, warm) so a dim/blurry crop has a near neighbour.
// Distractors whose artwork is an identical edition of a target album (embedding cosine >= DUP) are dropped: they are the same album, not "other albums".
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as transformers from '@huggingface/transformers';
import { createEmbedder } from '../../shared/vault-capture/embedder.js';
import { serializeIndex } from '../../shared/vault-capture/index.js';
import { thumbDescriptor, THUMB_T } from '../../shared/vault-capture/descriptor.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const CACHE = arg('cache', join(HERE, '../../../cache')), MODEL = arg('model', 'dinov2-small'), VIEWS = Number(arg('views', 2)), DUP = 0.96;
const items = JSON.parse(readFileSync(join(CACHE, 'catalog/items.json'), 'utf8')).filter((x) => x.artFile);
const out = join(CACHE, 'index', MODEL); mkdirSync(out, { recursive: true });
const ecJson = join(out, 'emb-cache.ids.json'), ecBin = join(out, 'emb-cache.f32');
const cache = new Map(); let dim = 0;
if (existsSync(ecJson) && existsSync(ecBin)) { const ids = JSON.parse(readFileSync(ecJson, 'utf8')), buf = readFileSync(ecBin), f = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4); dim = f.length / ids.length; ids.forEach((id, i) => cache.set(id, f.slice(i * dim, (i + 1) * dim))); }
const keyOf = (it, v) => (v === 0 ? it.id : it.id + '#v' + v);
const rgba = async (pipeline) => { const { data, info } = await pipeline.removeAlpha().ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, width: info.width, height: info.height }; };
// view 0: as downloaded. view 1: 192 px, blur 1.6, gain 0.62, warm cast. (A fixed, documented degradation; the harness never sees these parameters tuned on TEST.)
const viewImage = (it, v) => (v === 0 ? rgba(sharp(it.artFile)) : rgba(sharp(it.artFile).resize(192, 192).blur(1.6).linear([0.66, 0.6, 0.48], [0, 0, 0])));
const need = []; for (const it of items) for (let v = 0; v < VIEWS; v++) if (!cache.has(keyOf(it, v))) need.push([it, v]);
let emb = null; const t0 = Date.now();
if (need.length) {
  emb = await createEmbedder({ transformers, model: MODEL, cacheDir: join(CACHE, 'models') });
  for (let i = 0; i < need.length; i += 16) {
    const chunk = need.slice(i, i + 16), vs = await emb.embed(await Promise.all(chunk.map(([it, v]) => viewImage(it, v))));
    chunk.forEach(([it, v], k) => cache.set(keyOf(it, v), vs[k])); dim = emb.dim; if ((i / 16) % 20 === 0) console.log('embedded', i + chunk.length, '/', need.length, ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
  const ids = [...cache.keys()], f = new Float32Array(ids.length * dim); ids.forEach((id, i) => f.set(cache.get(id), i * dim)); writeFileSync(ecJson, JSON.stringify(ids)); writeFileSync(ecBin, Buffer.from(f.buffer));
}
const dotv = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const targets = items.filter((x) => x.role === 'target'), kept = []; let dropped = 0;
for (const it of items) { if (it.role !== 'target' && targets.some((t) => dotv(cache.get(it.id), cache.get(t.id)) >= DUP)) { dropped++; continue; } kept.push(it); }
const albums = [];
for (const it of kept) {
  const views = []; for (let v = 0; v < VIEWS; v++) views.push({ vec: cache.get(keyOf(it, v)), thumb: thumbDescriptor(await viewImage(it, v), THUMB_T) });
  albums.push({ meta: { id: it.id, source: it.source, artist: it.artist, album: it.album, year: it.year, artworkUrl: it.artworkUrl, artSha256: it.artSha256 }, views });
}
const { metaJson, bin } = serializeIndex(albums, { model: MODEL, dim, thumbDim: THUMB_T * THUMB_T * 3, extra: { built: 't947u-stage1', note: 'catalog artwork only', droppedIdenticalArtDistractors: dropped } });
writeFileSync(join(out, 'vv-index.json'), JSON.stringify(metaJson)); writeFileSync(join(out, 'vv-index.bin'), Buffer.from(bin));
const tg = {}; for (const it of kept) if (it.role === 'target') tg[it.recordId] = it.id; writeFileSync(join(out, 'targets.json'), JSON.stringify(tg));
const roles = {}; for (const it of kept) roles[it.role] = (roles[it.role] || 0) + 1;
console.log('index', MODEL, 'dim', dim, 'views', VIEWS, 'thumbDim', THUMB_T * THUMB_T * 3, 'albums', albums.length, roles, 'dropped identical-art distractors', dropped, 'json', statSync(join(out, 'vv-index.json')).size, 'B bin', statSync(join(out, 'vv-index.bin')).size, 'B', 'build', ((Date.now() - t0) / 1000).toFixed(0) + 's');
