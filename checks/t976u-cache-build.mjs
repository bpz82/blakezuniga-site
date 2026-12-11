// t976u-cache-build (round 6 review fixes): the PRODUCTION cache-reuse + embed step of tools/vv-capture/build-index.mjs. SYNTHETIC inputs only (stub embedder, a 32 px grey png). Node 22+, no model, no network. Exit 0 = PASS.
// (1) embedMissing (the pure step build-index.mjs calls): a stub embedder whose FIRST call returns the wrong width while emb.dim is still 0 (the real embedder's dim is 0 until it has run) is refused,
//     nothing is inserted into the cache; a wrong-width extra-crop batch is refused too; a later bad batch leaves the cache untouched; good batches are committed.
// (2) a refused seed leaves an absent output directory absent and an existing one untouched (build-index.mjs, run as a subprocess).
// (3) a seed vector file whose byte length is not a multiple of 4, or not ids x width x 4, is refused with a clear message.
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const G = await import(pathToFileURL(path.join(ROOT, 'tools/vv-capture/cache-guard.mjs')).href);

// ---- (1) embedMissing ----
{
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }], keyOf = (it, v) => (v ? it.id + '#v' + v : it.id), extraKey = (it) => it.id + '#extra';
  const need = items.flatMap((it) => [0, 1].map((v) => [it, v]));   // 6 rows -> with chunk 4: two batches
  const mkStub = (widths) => { const calls = []; const embed = async (imgs) => { const w = widths[Math.min(calls.length, widths.length - 1)]; calls.push(imgs.length); return imgs.map(() => new Float32Array(w).fill(1)); }; embed.calls = calls; embed.dim = 0; return embed; };
  const run = async (cache, width, widths, extraNeed = []) => { const embed = mkStub(widths); try { const w = await G.embedMissing({ cache, width, need, extraNeed, embed, keyOf, extraKey, imageOf: async () => 'img', extraImageOf: async () => 'img', chunk: 4 }); return { w, embed }; } catch (e) { return { err: e.message, embed }; } };
  if (typeof G.embedMissing !== 'function') t('(1) cache-guard exports embedMissing (the pure embed step build-index.mjs uses)', false);
  else {
    let cache = new Map([['z', new Float32Array(8)]]), r = await run(cache, 8, [16]);
    t('(1) a stub embedder (dim still 0) whose FIRST batch is 16 wide over reused 8-wide rows is refused, and nothing is inserted into the cache', !!r.err && /16 wide/.test(r.err) && /nothing written/.test(r.err) && cache.size === 1 && !cache.has('a'), r.err || 'accepted');
    cache = new Map([['z', new Float32Array(8)]]); r = await run(cache, 8, [8, 16]);
    t('(1) a good first batch then a wrong-width SECOND batch is refused and the cache keeps only the reused row (staged rows are never committed)', !!r.err && cache.size === 1 && r.embed.calls.length === 2, r.err || 'accepted');
    cache = new Map([['z', new Float32Array(8)]]); r = await run(cache, 8, [8, 8, 16], [{ id: 'x' }]);
    t('(1) a wrong-width EXTRA-crop batch is refused before anything is committed', !!r.err && cache.size === 1 && !cache.has('a') && r.embed.calls.length === 3, r.err || 'accepted');
    cache = new Map(); r = await run(cache, 0, [8, 16]);
    t('(1) with no reused rows the first batch sets the width and later batches must match it', !!r.err && cache.size === 0, r.err || 'accepted');
    cache = new Map([['z', new Float32Array(8)]]); r = await run(cache, 8, [8], [{ id: 'x' }]);
    t('(1) all-good batches (incl. the extra crop) are committed: 6 rows + extra + the reused row, width returned', !r.err && r.w === 8 && cache.size === 8 && cache.has('x#extra') && cache.has('c#v1'), r.err || 'size ' + cache.size);
  }
}

// ---- (2) + (3) build-index.mjs as a subprocess: refusals happen before any filesystem change ----
{
  const sharp = createRequire(path.join(ROOT, 'tools/vv-capture/synth-views.mjs'))('sharp'), tool = path.join(ROOT, 'tools/vv-capture/build-index.mjs');
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'vv-cb-')), png = path.join(base, 'a.png');
  await sharp(Buffer.alloc(32 * 32 * 3, 120), { raw: { width: 32, height: 32, channels: 3 } }).png().toFile(png);
  const W = 8, mkCache = (dir, { meta, sidecar, ids = ['a', 'a#v1'], bytes } = {}) => {
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'emb-cache.ids.json'), JSON.stringify(ids)); fs.writeFileSync(path.join(dir, 'emb-cache.f32'), bytes || Buffer.from(new Float32Array(ids.length * W).fill(0.1).buffer));
    if (meta) fs.writeFileSync(path.join(dir, 'vv-index.json'), JSON.stringify(meta)); if (sidecar) fs.writeFileSync(path.join(dir, 'emb-cache.art.json'), JSON.stringify(sidecar));
  };
  const root = () => { const d = fs.mkdtempSync(path.join(base, 'c-')); fs.mkdirSync(path.join(d, 'catalog'), { recursive: true }); fs.writeFileSync(path.join(d, 'catalog/items.json'), JSON.stringify([{ id: 'a', role: 'target', recordId: 1, artFile: png, artSha256: 'H1', source: 's', artist: 'x', album: 'y' }])); return d; };
  const run = (d, args) => spawnSync(process.execPath, [tool, '--cache', d, ...args], { encoding: 'utf8', timeout: 60000 });
  const listing = (dir) => fs.readdirSync(dir).sort().join(',');
  let d = root(); mkCache(path.join(d, 'seed'), { sidecar: { a: 'H1' } });   // no vv-index.json: refused
  let r = run(d, ['--out-name', 'o', '--seed-cache', path.join(d, 'seed')]);
  t('(2) a refused seed (no vv-index.json) leaves an ABSENT output directory absent', r.status !== 0 && /no vv-index\.json/.test(r.stderr) && !fs.existsSync(path.join(d, 'index/o')), (r.stderr || '').split('\n').find((l) => /refusing|Error/.test(l)) || 'exit ' + r.status);
  d = root(); mkCache(path.join(d, 'seed'), { sidecar: { a: 'H1' } }); fs.mkdirSync(path.join(d, 'index/o'), { recursive: true }); fs.writeFileSync(path.join(d, 'index/o/keep.txt'), 'x');
  r = run(d, ['--out-name', 'o', '--seed-cache', path.join(d, 'seed')]);
  t('(2) a refused seed leaves an EXISTING output directory untouched (same listing, same file)', r.status !== 0 && listing(path.join(d, 'index/o')) === 'keep.txt' && fs.readFileSync(path.join(d, 'index/o/keep.txt'), 'utf8') === 'x');
  d = root(); mkCache(path.join(d, 'seed'), { meta: { model: 'dinov2-small', dim: W }, sidecar: { a: 'H1' } });
  r = run(d, ['--out-name', 'o', '--seed-cache', path.join(d, 'seed')]);
  t('(2) a valid seed still builds and creates the output directory (write phase)', r.status === 0 && fs.existsSync(path.join(d, 'index/o/vv-index.json')), (r.stderr || '').slice(0, 120));
  d = root(); mkCache(path.join(d, 'seed'), { meta: { model: 'dinov2-small', dim: W }, sidecar: { a: 'H1' }, bytes: Buffer.alloc(2 * W * 4 + 2) });
  r = run(d, ['--out-name', 'o', '--seed-cache', path.join(d, 'seed')]);
  t('(3) a seed vector file whose byte length is not a multiple of 4 is refused with a clear message, and no output directory is made', r.status !== 0 && /multiple of 4/.test(r.stderr) && !fs.existsSync(path.join(d, 'index/o')), (r.stderr || '').split('\n').find((l) => /Error|refusing/.test(l)) || 'exit ' + r.status);
  d = root(); mkCache(path.join(d, 'seed'), { meta: { model: 'dinov2-small', dim: W }, sidecar: { a: 'H1' }, bytes: Buffer.alloc(2 * 4 * 5 + 4) });
  r = run(d, ['--out-name', 'o', '--seed-cache', path.join(d, 'seed')]);
  t('(3) a seed vector file that is not ids x whole width x 4 bytes is refused', r.status !== 0 && /whole rows/.test(r.stderr) && !fs.existsSync(path.join(d, 'index/o')), (r.stderr || '').split('\n').find((l) => /Error|refusing/.test(l)) || 'exit ' + r.status);
  d = root(); mkCache(path.join(d, 'seed'), { meta: { model: 'dinov2-small', dim: W }, sidecar: { a: 'H1' }, ids: [], bytes: Buffer.alloc(W * 4) });
  r = run(d, ['--out-name', 'o', '--seed-cache', path.join(d, 'seed')]);
  t('(3) a NON-EMPTY vector file with ZERO ids is corrupt and refused (no output directory)', r.status !== 0 && /zero ids/.test(r.stderr) && !fs.existsSync(path.join(d, 'index/o')), (r.stderr || '').split('\n').find((l) => /Error|refusing/.test(l)) || 'exit ' + r.status);
  t('(3) binWidth: empty file + zero ids is still 0; non-empty + zero ids throws', G.binWidth(0, 0) === 0 && (() => { try { G.binWidth(32, 0); return false; } catch (e) { return /zero ids/.test(e.message); } })());
}

console.log(fails ? `FAIL t976u-cache-build (${fails} failing)` : 'PASS t976u-cache-build'); process.exit(fails ? 1 : 0);
