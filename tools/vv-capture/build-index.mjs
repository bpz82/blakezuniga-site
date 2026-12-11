// tools/vv-capture/build-index.mjs : builds the reference index from the gathered CATALOG artwork (never apps/vinyl-vault/covers).
// Usage: node build-index.mjs [--model dinov2-small] [--views 2] [--cache /abs/cache] [--out-name dinov2-small-r5] [--seed-cache <dir>] [--synth-views glare,persp,cool] [--extra-views <manifest.json>]
// Reads  <cache>/catalog/items.json (+ art/*.jpg downloaded by gather-deezer.mjs)
// Writes <cache>/index/<out-name or model>/vv-index.json + vv-index.bin (the browser files) and targets.json (harness-only: repo record id -> index entry id).
// View 0 = the clean artwork. View 1 = the same artwork degraded like a phone photo of a sleeve (soft, dim, warm) so a dim/blurry crop has a near neighbour.
// t976u round 5:
//   --out-name  writes to <cache>/index/<out-name>, never over another index (the round-4 index stays reproducible).
//   --seed-cache  reads an existing emb-cache (READ ONLY) so views already embedded are not embedded again; the new cache is written to the out dir.
//   --synth-views  appends photo-like views made from CATALOG artwork only (synth-views.mjs); the same recipe for every album, targets and distractors alike.
//   --extra-views <manifest>  {"<index entry id>": "<image file>"}: adds that album's real crop as ONE more view of THAT album (the other albums repeat their view 0, which never changes a search).
//     PRODUCTION capability only. The crops live in the private cache, never in the repo. NO reported real-photo score may use it: every record is in exactly one real photo, so a crop of its own
//     sleeve is the answer itself (leak). Contract-tested on synthetic inputs by checks/t976u-recognizer-r5.mjs.
// Distractors whose artwork is an identical edition of a target album (embedding cosine >= DUP) are dropped: they are the same album, not "other albums".
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, statSync, existsSync, realpathSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as transformers from '@huggingface/transformers';
import { createEmbedder } from '../../shared/vault-capture/embedder.js';
import { serializeIndex, addExtraViews } from '../../shared/vault-capture/index.js';
import { thumbDescriptor, THUMB_T } from '../../shared/vault-capture/descriptor.js';
import { SYNTH_VIEWS } from './synth-views.mjs';
import { checkCacheMeta, cacheArtHashes, reuseRows, checkWidth, artSidecar, binWidth, embedMissing } from './cache-guard.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const CACHE = arg('cache', join(HERE, '../../../cache')), MODEL = arg('model', 'dinov2-small'), VIEWS = Number(arg('views', 2)), DUP = 0.96;
const OUTNAME = arg('out-name', MODEL), SEED = arg('seed-cache', null), SYNTH = String(arg('synth-views', '')).split(',').filter(Boolean), EXTRA = arg('extra-views', null), TRUST_LEGACY = process.argv.includes('--trust-legacy-cache');
for (const n of SYNTH) if (!SYNTH_VIEWS[n]) throw new Error('unknown synth view ' + n);
const extraMap = EXTRA ? JSON.parse(readFileSync(EXTRA, 'utf8')) : null, SYNTH_N = VIEWS + SYNTH.length, TOTAL = SYNTH_N + (extraMap ? 1 : 0);
const out = join(CACHE, 'index', OUTNAME);
// t976u r5 review: a variant build (synth views or owner real crops) must name its own --out-name, and no build may write into the seed directory or the base <model> index (round 4 stays reproducible).
const real = (p) => { const a = resolve(p); try { return realpathSync(a); } catch { return a; } };
if ((SYNTH.length || extraMap) && OUTNAME === MODEL) throw new Error('refusing: --synth-views/--extra-views need --out-name <new name> so the base ' + MODEL + ' index is not overwritten');
if (real(out) === real(join(CACHE, 'index', MODEL)) && OUTNAME !== MODEL) throw new Error('refusing: --out-name ' + OUTNAME + ' resolves to the base ' + MODEL + ' index');
if (SEED && real(out) === real(SEED)) throw new Error('refusing: the output directory is the --seed-cache directory (the seed is read-only)');
// t976u r6 review: the output directory is created in the write phase below, after every refusal (a refused seed must not leave a directory behind).
const items = JSON.parse(readFileSync(join(CACHE, 'catalog/items.json'), 'utf8')).filter((x) => x.artFile);
const ecJson = join(out, 'emb-cache.ids.json'), ecBin = join(out, 'emb-cache.f32');
const seedJson = existsSync(ecJson) ? ecJson : SEED ? join(SEED, 'emb-cache.ids.json') : ecJson, seedBin = existsSync(ecJson) ? ecBin : SEED ? join(SEED, 'emb-cache.f32') : ecBin;
const cache = new Map(); let dim = 0;
if (existsSync(seedJson) && existsSync(seedBin)) {
  // t976u round 6: ANY cache that supplies rows (the --seed-cache or this output dir's own) must (a) have a sibling vv-index.json that PRESENTS model and dim equal to this build's model and the cache's width,
  // (b) have rows of one width, (c) have each row's artwork hash equal the catalog item's current artSha256 (emb-cache.art.json, or derived from the sibling index entries; else refuse unless --trust-legacy-cache).
  const ids = JSON.parse(readFileSync(seedJson, 'utf8')), buf = readFileSync(seedBin), seedDir = dirname(seedJson); dim = binWidth(buf.byteLength, ids.length, 'cache in ' + seedDir);   // byte length checked (multiple of 4, ids x width x 4) before the Float32Array view
  if (ids.length) {
    const f = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
    const rows = new Map(); ids.forEach((id, i) => rows.set(id, f.slice(i * dim, (i + 1) * dim)));
    const rd = (n) => { const p = join(seedDir, n); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null; }, meta = rd('vv-index.json');
    checkCacheMeta(meta, { model: MODEL, width: dim, where: (seedJson === ecJson ? 'output cache in ' : 'seed cache in ') + seedDir });
    const { map, unverified } = cacheArtHashes({ sidecar: rd('emb-cache.art.json'), meta, where: (seedJson === ecJson ? 'output cache in ' : 'seed cache in ') + seedDir, allowUnverified: TRUST_LEGACY });
    const ru = reuseRows(rows, { items, hashes: map, unverified, width: dim }); for (const [k, v] of ru.kept) cache.set(k, v);
    if (ru.dropped) console.log('cache', seedDir, ':', ru.dropped, 'rows not reused (artwork changed or id gone); re-embedding', ru.stale.length, 'ids');
  }
}
const names = ['v0', 'v1'].slice(0, VIEWS).concat(SYNTH), keyOf = (it, v) => (v === 0 ? it.id : v < VIEWS ? it.id + '#v' + v : it.id + '#' + names[v]), extraKey = (it) => it.id + '#extra';
const rgba = async (pipeline) => { const { data, info } = await pipeline.removeAlpha().ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, width: info.width, height: info.height }; };
const extraImage = (f) => rgba(sharp(f).resize(224, 224, { fit: 'fill' }));
// view 0: as downloaded. view 1: 192 px, blur 1.6, gain 0.62, warm cast. views >= 2: synth-views.mjs. (Fixed, documented degradations; the harness never sees these parameters tuned on TEST.)
const viewImage = async (it, v) => (v === 0 ? rgba(sharp(it.artFile)) : v < VIEWS ? rgba(sharp(it.artFile).resize(192, 192).blur(1.6).linear([0.66, 0.6, 0.48], [0, 0, 0])) : rgba(await SYNTH_VIEWS[names[v]](it.artFile)));
const need = []; for (const it of items) for (let v = 0; v < SYNTH_N; v++) if (!cache.has(keyOf(it, v))) need.push([it, v]);
const extraNeed = extraMap ? items.filter((it) => extraMap[it.id] && !cache.has(extraKey(it))) : [];
let emb = null; const t0 = Date.now();
if (need.length || extraNeed.length) {
  const th = Number(process.env.VV_THREADS || 0);   // box load: VV_THREADS=1 keeps the build to one core
  emb = await createEmbedder({ transformers, model: MODEL, cacheDir: join(CACHE, 'models'), ...(th ? { sessionOptions: { intraOpNumThreads: th, interOpNumThreads: 1 } } : {}) });
  checkWidth(dim, emb.dim);   // emb.dim is 0 until the first embed() call, so this alone is not enough: embedMissing validates every returned batch against the retained width before inserting a row
  dim = await embedMissing({ cache, width: dim, need, extraNeed, embed: (imgs) => emb.embed(imgs), keyOf, extraKey, imageOf: viewImage, extraImageOf: (it) => extraImage(extraMap[it.id]), onProgress: (n, tot) => { if (Math.floor((n - 1) / 16) % 20 === 0) console.log('embedded', n, '/', tot, ((Date.now() - t0) / 1000).toFixed(0) + 's'); } });
}
// t976u r5 review: always persist the output embedding cache (a full seed hit used to skip it, and node-adapter makeSameAlbum then silently lost the artwork-based same-album rule). Real crops never enter it.
mkdirSync(out, { recursive: true });   // write phase: the first filesystem change of this build
{ const ids = [...cache.keys()].filter((k) => !k.endsWith('#extra')), f = new Float32Array(ids.length * dim); ids.forEach((id, i) => f.set(cache.get(id), i * dim)); writeFileSync(ecJson, JSON.stringify(ids)); writeFileSync(ecBin, Buffer.from(f.buffer)); writeFileSync(join(out, 'emb-cache.art.json'), JSON.stringify(artSidecar(ids, items))); }
const dotv = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const targets = items.filter((x) => x.role === 'target'), kept = []; let dropped = 0;
for (const it of items) { if (it.role !== 'target' && targets.some((t) => dotv(cache.get(it.id), cache.get(t.id)) >= DUP)) { dropped++; continue; } kept.push(it); }
const albums = [];
for (const it of kept) {
  const views = []; for (let v = 0; v < SYNTH_N; v++) views.push({ vec: cache.get(keyOf(it, v)), thumb: thumbDescriptor(await viewImage(it, v), THUMB_T) });

  albums.push({ meta: { id: it.id, source: it.source, artist: it.artist, album: it.album, year: it.year, artworkUrl: it.artworkUrl, artSha256: it.artSha256 }, views });
}
const extraViews = new Map(); if (extraMap) for (const it of kept) if (extraMap[it.id]) extraViews.set(it.id, { vec: cache.get(extraKey(it)), thumb: thumbDescriptor(await extraImage(extraMap[it.id]), THUMB_T) });
const { metaJson, bin } = serializeIndex(extraMap ? addExtraViews(albums, extraViews) : albums, { model: MODEL, dim, thumbDim: THUMB_T * THUMB_T * 3, extra: { built: SYNTH.length || extraMap ? 't976u-round5' : 't947u-stage1', viewNames: names.concat(extraMap ? ['extra-real-crop'] : []), note: extraMap ? 'catalog artwork + owner real crops (PRODUCTION index, never scored)' : 'catalog artwork only', droppedIdenticalArtDistractors: dropped } });
writeFileSync(join(out, 'vv-index.json'), JSON.stringify(metaJson)); writeFileSync(join(out, 'vv-index.bin'), Buffer.from(bin));
const tg = {}; for (const it of kept) if (it.role === 'target') tg[it.recordId] = it.id; writeFileSync(join(out, 'targets.json'), JSON.stringify(tg));
const roles = {}; for (const it of kept) roles[it.role] = (roles[it.role] || 0) + 1;
console.log('index', MODEL, 'dim', dim, 'views', TOTAL, 'thumbDim', THUMB_T * THUMB_T * 3, 'albums', albums.length, roles, 'dropped identical-art distractors', dropped, 'json', statSync(join(out, 'vv-index.json')).size, 'B bin', statSync(join(out, 'vv-index.bin')).size, 'B', 'build', ((Date.now() - t0) / 1000).toFixed(0) + 's');
