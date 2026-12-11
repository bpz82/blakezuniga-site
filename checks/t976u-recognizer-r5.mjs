// t976u-recognizer-r5 (round 5): behaviours added to lift real-photo accuracy. SYNTHETIC / fixture inputs only (the real photos are private and not in the repo).
// Node 22+, no model, no network, a few seconds. Exit 0 = PASS, 1 = FAIL.
// (A) index.js: the `views` option restricts which index views are searched (a round-5 index holds several photo-like views per album; the tuner picks which).
// (B) index.js addExtraViews(): an album's extra view (a real crop, production only) is found by a query that looks like it; albums without one repeat view 0, so no other search changes.
// (C) recognizer.js decideSleeves(): tCheck reports a box that misses the accept bar but has a decent top-1 as status 'check' (found-but-dropped); off by default; capped; no duplicates.
// (D) tools/vv-capture/synth-views.mjs: every named photo-like view is a 224 px image, differs from the clean artwork, and is deterministic.
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync } from 'node:fs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const I = await imp('shared/vault-capture/index.js'), R = await imp('shared/vault-capture/recognizer.js');

const rng = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const unit = (v) => { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1; return Float32Array.from(v, (x) => x / s); };
const rv = (r, n) => unit(Array.from({ length: n }, () => r() - 0.5));
const DIM = 24, TD = 12, N = 20, r = rng(11);
const mk = (k, views) => ({ meta: { id: 'fake:' + k, source: 'fake', artist: 'A' + k, album: 'B' + k, year: 1970, artworkUrl: 'https://example.invalid/' + k }, views });
const albums = Array.from({ length: N }, (_, k) => mk(k, [{ vec: rv(r, DIM), thumb: rv(r, TD) }, { vec: rv(r, DIM), thumb: rv(r, TD) }]));
const build = (al) => { const s = I.serializeIndex(al, { model: 'fake', dim: DIM, thumbDim: TD }); return I.parseIndex(s.metaJson, s.bin); };

// ---- (A) views option ----
{
  const idx = build(albums), q = { vec: albums[3].views[1].vec, thumb: albums[3].views[1].thumb };   // looks exactly like album 3's SECOND view
  const all = I.searchIndex(idx, q, 3), v1 = I.searchIndex(idx, q, 3, { views: [1] }), v0 = I.searchIndex(idx, q, 3, { views: [0] });
  t('(A) all views: a query equal to view 1 of album 3 finds album 3 first', all[0].i === 3, 'top ' + all[0].i);
  t('(A) views [1]: still album 3 (same score as all views)', v1[0].i === 3 && Math.abs(v1[0].score - all[0].score) < 1e-4, 'score ' + v1[0].score.toFixed(3) + ' vs ' + all[0].score.toFixed(3));
  t('(A) views [0]: view 1 is not searched, so the exact match is no longer found at that score', v0[0].score < all[0].score - 0.3, 'score ' + v0[0].score.toFixed(3) + ' vs ' + all[0].score.toFixed(3));
  const th0 = I.searchThumb(idx, q.thumb, 1, { views: [0] })[0], thAll = I.searchThumb(idx, q.thumb, 1)[0];
  t('(A) searchThumb honours views too', th0.score < thAll.score - 0.3, th0.score.toFixed(3) + ' vs ' + thAll.score.toFixed(3));
  const bad = I.searchIndex(idx, q, 3, { views: [9] });
  t('(A) an out-of-range view list falls back to all views (never an empty search)', bad[0].i === 3);
}

// ---- (B) addExtraViews ----
{
  const crop = { vec: rv(r, DIM), thumb: rv(r, TD) };   // stands in for a real crop of album 7's own sleeve
  const plain = build(albums), ext = typeof I.addExtraViews === 'function' ? build(I.addExtraViews(albums, new Map([['fake:7', crop]]))) : null;
  t('(B) addExtraViews exists', !!ext);
  if (ext) {
    const hit = I.searchIndex(ext, crop, 1)[0], miss = I.searchIndex(plain, crop, 1)[0];
    t('(B) a query like the real crop now finds ITS album (7) with a near-perfect score', hit.i === 7 && hit.score > 1.3, 'top ' + hit.i + ' ' + hit.score.toFixed(3));
    t('(B) without the extra view the same query does not', miss.i !== 7 || miss.score < 1.0, 'top ' + miss.i + ' ' + miss.score.toFixed(3));
    let same = 0; for (let k = 0; k < N; k++) { const q = albums[k].views[0], a = I.searchIndex(plain, q, 1)[0], b = I.searchIndex(ext, q, 1)[0]; if (a.i === b.i && Math.abs(a.score - b.score) < 1e-3) same++; }
    t('(B) every other album repeats its view 0: queries for the clean views are unchanged (20/20)', same === N, same + '/' + N);
    t('(B) the index now has 3 views per album', ext.views === 3, 'views ' + ext.views);
  }
}

// ---- (C) tCheck: found but dropped ----
{
  const quad = (x) => [[x, 0], [x + 100, 0], [x + 100, 100], [x, 100]], mkc = (x, s1, s2, id) => ({ i: x, c: { quad: quad(x), score: 0.8, look: 0.8 }, top: [{ i: id, score: s1 }, { i: id + 1, score: s2 }], s1, s2 });
  const scored = [mkc(0, 0.95, 0.5, 1), mkc(300, 0.70, 0.66, 2), mkc(600, 0.5, 0.2, 3), mkc(900, 0.68, 0.64, 4), mkc(310, 0.69, 0.67, 5)];   // 0 accepted; 300 and 900 near-ties; 600 weak; 310 overlaps 300
  const pre = scored.map((s) => ({ i: s.i, c: s.c, ts: 0.5, crop: null }));
  const off = R.decideSleeves(pre, scored), on = R.decideSleeves(pre, scored, { ...R.RECOGNIZER_DEFAULTS, tCheck: 0.6, maxCheck: 8 }), cap = R.decideSleeves(pre, scored, { ...R.RECOGNIZER_DEFAULTS, tCheck: 0.6, maxCheck: 1 });
  t('(C) default (tCheck 0): only the clear winner is kept (round-4 behaviour)', off.kept.length === 1, 'kept ' + off.kept.length);
  t('(C) tCheck 0.6: the two near-tie boxes (s1 0.70, 0.68) are kept too, the weak 0.5 one and the overlapping duplicate are not', on.kept.length === 3 && !on.kept.some((k) => k.i === 600 || k.i === 310), 'kept ' + on.kept.map((k) => k.i).join(','));
  t('(C) the added boxes are status check (never confident, never silently accepted)', on.kept.filter((k) => k.weak).length === 2 && on.kept.filter((k) => k.weak).every((k) => R.statusOf(k) === 'check'));
  t('(C) maxCheck bounds how many are added (1)', cap.kept.length === 2, 'kept ' + cap.kept.length);
}

// ---- (D) synthetic photo-like views ----
{
  let S = null; try { S = await imp('tools/vv-capture/synth-views.mjs'); } catch (e) { t('(D) synth-views.mjs loads', false, String(e.message).slice(0, 100)); }
  if (S) {
    const sharp = createRequire(path.join(ROOT, 'tools/vv-capture/synth-views.mjs'))('sharp'), dir = mkdtempSync(path.join(os.tmpdir(), 'vv-synth-')), file = path.join(dir, 'art.png');
    const px = Buffer.alloc(300 * 300 * 3); for (let y = 0; y < 300; y++) for (let x = 0; x < 300; x++) { const o = (y * 300 + x) * 3; px[o] = (x * 255 / 300) | 0; px[o + 1] = (y * 255 / 300) | 0; px[o + 2] = ((x + y) % 64) * 4; }
    await sharp(px, { raw: { width: 300, height: 300, channels: 3 } }).png().toFile(file);
    const base = await sharp(file).resize(224, 224, { fit: 'fill' }).removeAlpha().raw().toBuffer();
    for (const name of ['glare', 'persp', 'cool']) {
      const f = S.SYNTH_VIEWS[name]; if (!f) { t('(D) view ' + name + ' exists', false); continue; }
      const a = await (await f(file)).removeAlpha().raw().toBuffer({ resolveWithObject: true }), b = await (await f(file)).removeAlpha().raw().toBuffer();
      let d = 0; for (let k = 0; k < base.length; k += 7) d += Math.abs(a.data[k] - base[k]);
      t('(D) ' + name + ': 224 x 224, differs from the clean artwork, deterministic', a.info.width === 224 && a.info.height === 224 && d / (base.length / 7) > 4 && Buffer.compare(a.data, b) === 0, 'size ' + a.info.width + 'x' + a.info.height + ' mean diff ' + (d / (base.length / 7)).toFixed(1));
    }
  }
}

// ---- (E) t976u r5 GPT review: replay safety, integer view ids, index-build guards, production-crop refusal ----
{
  const quad = (x) => [[x, 0], [x + 100, 0], [x + 100, 100], [x, 100]], mkc = (x, s1, s2, id) => ({ i: x, c: { quad: quad(x), score: 0.8, look: 0.8 }, top: [{ i: id, score: s1 }, { i: id + 1, score: s2 }], s1, s2 });
  const scored = [mkc(0, 0.95, 0.5, 1), mkc(300, 0.70, 0.66, 2)], pre = scored.map((s) => ({ i: s.i, c: s.c, ts: 0.5, crop: null }));
  const st = (r) => r.kept.map((k) => R.statusOf(k)).join(',');
  const a = st(R.decideSleeves(pre, scored)), b = st(R.decideSleeves(pre, scored, { ...R.RECOGNIZER_DEFAULTS, tCheck: 0.6 })), c = st(R.decideSleeves(pre, scored));
  t('(E) replaying the SAME scored input: off -> on -> off gives the same status as the first off call', a === c && b !== a, a + ' | ' + b + ' | ' + c);
  t('(E) the caller\'s scored objects are never flagged weak', scored.every((s) => !s.weak));
}
{
  const idx = build(albums), q = { vec: albums[3].views[1].vec, thumb: albums[3].views[1].thumb }, all = I.searchIndex(idx, q, 3);
  const frac = I.searchIndex(idx, q, 3, { views: [0.5] }), mixed = I.searchIndex(idx, q, 3, { views: [0.5, 1] });
  t('(E) a fractional view id [0.5] is ignored: falls back to all views, finite score', Number.isFinite(frac[0].score) && frac[0].i === all[0].i && Math.abs(frac[0].score - all[0].score) < 1e-6, 'score ' + frac[0].score);
  const v1 = I.searchIndex(idx, q, 3, { views: [1] });
  t('(E) a mixed mask [0.5, 1] uses only the integer id 1', mixed[0].i === v1[0].i && Math.abs(mixed[0].score - v1[0].score) < 1e-6, mixed[0].score + ' vs ' + v1[0].score);
}
{
  const { spawnSync } = await import('node:child_process'), { mkdtempSync: mkd, mkdirSync, cpSync, existsSync } = await import('node:fs');
  const tmp = mkd(path.join(os.tmpdir(), 'vv-bidx-')), tool = path.join(ROOT, 'tools/vv-capture/build-index.mjs');
  const run = (args) => spawnSync(process.execPath, [tool, '--cache', tmp, ...args], { encoding: 'utf8', timeout: 60000 });
  const r1 = run(['--synth-views', 'glare']);
  t('(E) build-index --synth-views without --out-name is refused before writing anything', r1.status !== 0 && /need --out-name/.test(r1.stderr) && !existsSync(path.join(tmp, 'index/dinov2-small')), 'exit ' + r1.status);
  mkdirSync(path.join(tmp, 'index/seed'), { recursive: true });
  const r2 = run(['--out-name', 'seed', '--seed-cache', path.join(tmp, 'index/seed')]);
  t('(E) build-index refuses an output directory that is the --seed-cache directory', r2.status !== 0 && /seed-cache directory/.test(r2.stderr), 'exit ' + r2.status);
  mkdirSync(path.join(tmp, 'catalog'), { recursive: true }); writeFileSync(path.join(tmp, 'catalog/items.json'), '[]');
  mkdirSync(path.join(tmp, 'index/other'), { recursive: true });
  writeFileSync(path.join(tmp, 'index/other/emb-cache.ids.json'), JSON.stringify(['x'])); writeFileSync(path.join(tmp, 'index/other/emb-cache.f32'), Buffer.alloc(4 * 8));
  writeFileSync(path.join(tmp, 'index/other/vv-index.json'), JSON.stringify({ model: 'dinov2-base', dim: 8 }));
  const r3 = run(['--out-name', 'new1', '--seed-cache', path.join(tmp, 'index/other')]);
  t('(E) build-index refuses a seed cache built by another model', r3.status !== 0 && /seed cache in .* is model dinov2-base/.test(r3.stderr), 'exit ' + r3.status);
}


{
  const { spawnSync } = await import('node:child_process'), { mkdtempSync: mkd, mkdirSync } = await import('node:fs');
  const tmp = mkd(path.join(os.tmpdir(), 'vv-cropidx-')); mkdirSync(path.join(tmp, 'index/prod'), { recursive: true });
  writeFileSync(path.join(tmp, 'index/prod/vv-index.json'), JSON.stringify({ model: 'dinov2-small', views: 6, viewNames: ['v0', 'v1', 'glare', 'persp', 'cool', 'extra-real-crop'] }));
  const adapter = pathToFileURL(path.join(ROOT, 'tools/vv-capture/node-adapter.mjs')).href;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `const A = await import(${JSON.stringify(adapter)}); try { A.loadIndexFiles('dinov2-small', 'prod'); console.log('LOADED'); } catch (e) { console.log('ERR ' + e.message); }`], { encoding: 'utf8', env: { ...process.env, VV_CAPTURE_CACHE: tmp }, timeout: 60000 });
  t('(E) the scoring loader refuses an index that holds owner real-crop views', /refusing to score with index prod/.test(r.stdout), (r.stdout + r.stderr).trim().slice(0, 120));
}
// ---- (F) t976u r6 (ChatGPT r5 open item): cache reuse guards: metadata present+equal, width before mixing, artwork identity ----
{
  const { spawnSync } = await import('node:child_process'), fsm = await import('node:fs');
  const sharp = createRequire(path.join(ROOT, 'tools/vv-capture/synth-views.mjs'))('sharp'), tool = path.join(ROOT, 'tools/vv-capture/build-index.mjs');
  const png = path.join(fsm.mkdtempSync(path.join(os.tmpdir(), 'vv-f-art-')), 'a.png'); await sharp(Buffer.alloc(32 * 32 * 3, 120), { raw: { width: 32, height: 32, channels: 3 } }).png().toFile(png);
  const W = 8, mkCache = (dir, { meta, sidecar, ids = ['a', 'a#v1'] } = {}) => {
    fsm.mkdirSync(dir, { recursive: true }); fsm.writeFileSync(path.join(dir, 'emb-cache.ids.json'), JSON.stringify(ids)); fsm.writeFileSync(path.join(dir, 'emb-cache.f32'), Buffer.from(new Float32Array(ids.length * W).fill(0.1).buffer));
    if (meta) fsm.writeFileSync(path.join(dir, 'vv-index.json'), JSON.stringify(meta)); if (sidecar) fsm.writeFileSync(path.join(dir, 'emb-cache.art.json'), JSON.stringify(sidecar));
  };
  const root = () => { const d = fsm.mkdtempSync(path.join(os.tmpdir(), 'vv-f-')); fsm.mkdirSync(path.join(d, 'catalog'), { recursive: true }); fsm.writeFileSync(path.join(d, 'catalog/items.json'), JSON.stringify([{ id: 'a', role: 'target', recordId: 1, artFile: png, artSha256: 'H1', source: 's', artist: 'x', album: 'y' }])); return d; };
  const run = (d, args) => spawnSync(process.execPath, [tool, '--cache', d, ...args], { encoding: 'utf8', timeout: 60000 }), M = { model: 'dinov2-small', dim: W };
  const refused = (r, re) => r.status !== 0 && re.test(r.stderr);
  let d = root(); mkCache(path.join(d, 'seed'), { sidecar: { a: 'H1' } });
  t('(F-a) a seed cache with NO vv-index.json is refused (was accepted)', refused(run(d, ['--out-name', 'o', '--seed-cache', path.join(d, 'seed')]), /no vv-index\.json/));
  d = root(); mkCache(path.join(d, 'seed'), { meta: { dim: W }, sidecar: { a: 'H1' } });
  t('(F-a) a seed whose vv-index.json has no model field is refused', refused(run(d, ['--out-name', 'o', '--seed-cache', path.join(d, 'seed')]), /no model field/));
  d = root(); mkCache(path.join(d, 'seed'), { meta: { model: 'dinov2-small' }, sidecar: { a: 'H1' } });
  t('(F-a) a seed whose vv-index.json has no dim field is refused', refused(run(d, ['--out-name', 'o', '--seed-cache', path.join(d, 'seed')]), /no dim field/));
  d = root(); mkCache(path.join(d, 'seed'), { meta: { model: 'dinov2-small', dim: 16 }, sidecar: { a: 'H1' } });
  t('(F-a) a seed declaring dim 16 over 8-wide vectors is refused', refused(run(d, ['--out-name', 'o', '--seed-cache', path.join(d, 'seed')]), /declares dim 16/));
  d = root(); mkCache(path.join(d, 'index/o'), { sidecar: { a: 'H1' } });
  t('(F-a) the OUTPUT dir\'s own emb-cache without a vv-index.json is refused too', refused(run(d, ['--out-name', 'o']), /no vv-index\.json/));
  d = root(); mkCache(path.join(d, 'seed'), { meta: { ...M, entries: [] } });
  t('(F-c) a legacy cache with no sidecar and no artSha256 entries is refused (cannot verify artwork)', refused(run(d, ['--out-name', 'o', '--seed-cache', path.join(d, 'seed')]), /artwork cannot be verified/));
  d = root(); mkCache(path.join(d, 'seed'), { meta: M, sidecar: { a: 'H1' } });
  const ok = run(d, ['--out-name', 'o', '--seed-cache', path.join(d, 'seed')]), sc = path.join(d, 'index/o/emb-cache.art.json');
  t('(F-c) a valid seed (meta equal, hash equal) is reused with no embedding, and the sidecar is written with the cache', ok.status === 0 && fsm.existsSync(sc) && JSON.parse(fsm.readFileSync(sc, 'utf8')).a === 'H1', 'exit ' + ok.status + ' ' + String(ok.stderr).slice(0, 120));
  d = root(); mkCache(path.join(d, 'seed'), { meta: { ...M, entries: [{ id: 'a', artSha256: 'H1' }] } });
  const lg = run(d, ['--out-name', 'o', '--seed-cache', path.join(d, 'seed')]);
  t('(F-c) a legacy cache (no sidecar) is verified from its sibling index entries, no embedding, and then gets a sidecar', lg.status === 0 && fsm.existsSync(path.join(d, 'index/o/emb-cache.art.json')), 'exit ' + lg.status + ' ' + String(lg.stderr).slice(0, 120));
  // pure helper: width, and a stable id whose artwork changed is re-embedded (stub embedder, no model)
  let G = null; try { G = await imp('tools/vv-capture/cache-guard.mjs'); } catch (e) { t('(F) cache-guard.mjs loads', false, String(e.message).slice(0, 100)); }
  if (G) {
    let threw = ''; try { G.checkWidth(8, 16); } catch (e) { threw = e.message; }
    t('(F-b) reused width 8 vs embedder width 16 is refused before any mixing', /nothing written/.test(threw), threw.slice(0, 80));
    const items = [{ id: 'a', artSha256: 'NEW' }, { id: 'b', artSha256: 'B1' }], rows = new Map([['a', new Float32Array(8)], ['a#v1', new Float32Array(8)], ['b', new Float32Array(8)], ['b#v1', new Float32Array(8)], ['gone', new Float32Array(8)]]);
    const ru = G.reuseRows(rows, { items, hashes: new Map([['a', 'OLD'], ['b', 'B1']]), width: 8 });
    t('(F-c) stable id "a" whose artwork changed (OLD -> NEW) is not reused; unchanged "b" is; an id gone from the catalog is dropped', !ru.kept.has('a') && !ru.kept.has('a#v1') && ru.kept.has('b') && !ru.kept.has('gone') && ru.stale.join() === 'a', [...ru.kept.keys()].join());
    const embedded = []; const stub = (id) => { embedded.push(id); return new Float32Array(8).fill(1); };
    for (const [it, k] of items.flatMap((it) => ['', '#v1'].map((s) => [it, it.id + s]))) if (!ru.kept.has(k)) ru.kept.set(k, stub(k));
    t('(F-c) the stub embedder was asked for exactly the changed id\'s rows (a, a#v1) and the new rows are fresh', embedded.join() === 'a,a#v1' && ru.kept.get('a')[0] === 1 && ru.kept.get('b')[0] === 0, embedded.join());
    let t2 = ''; try { G.cacheArtHashes({ sidecar: null, meta: { entries: [] }, where: 'x' }); } catch (e) { t2 = e.message; }
    t('(F-c) legacy without sidecar/hashes refuses unless the explicit flag is given', /artwork cannot be verified/.test(t2) && G.cacheArtHashes({ sidecar: null, meta: null, where: 'x', allowUnverified: true }).unverified === true);
  }
}

console.log(fails ? `FAIL t976u-recognizer-r5 (${fails} failing)` : 'PASS t976u-recognizer-r5'); process.exit(fails ? 1 : 0);
