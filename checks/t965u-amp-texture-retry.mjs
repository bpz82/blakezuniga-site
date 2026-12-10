// t965u-amp-texture-retry: the amp's texture loader path (amp13/amp.js resources() + loadTextures -> shared/skin.js loadSkin ->
// shared/assets.js loadTexture) under a stub THREE / TextureLoader, fake timers. No browser; Node, < 2 s.
//  (1) first-attempt failure: the failed key resolves null AT ONCE (before any timer) after exactly 1 request for that url;
//  (2) background retries: exactly the shared/assets.js RETRY_DELAYS (1000, 2000, 4000, 8000 ms after the first failure), at most 4
//      retries (5 requests per url in total), the scheduled delays sum <= 15 s, then no more requests and no more timers (no unbounded loop).
//      This is a statement about the SCHEDULED delays under fake timers; it does not measure wall-clock time;
//  (3) a late success AFTER the mount's resource bag was disposed is disposed at once and NOT retained (bag.own never sees it); a late
//      success BEFORE dispose is owned by the bag (and disposed by bag.dispose());
//  (4) a successful load is exactly one request per file, no timer, every texture owned once and never disposed by the loader;
//  (5) t965u G2: prefetchAmpTextures: a late success after the prefetch resolved is disposed at once (exactly once) and kept by nobody; the
//      on-time textures in the returned map are not disposed.
// The code under test is cut out of the real amp13/amp.js text (it imports the vendored three at the top, so it is not importable in
// Node) and run with the REAL shared/skin.js, shared/assets.js, amp13/amp.skin.js.
// usage: node checks/t965u-amp-texture-retry.mjs [root] [--amp-rev <git rev>]   (--amp-rev: read amp13/amp.js from that commit, to show
// the check FAILS on the pre-fix tree and on 77d774a, whose loader had no retry). Exits nonzero on fail.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const revI = args.indexOf('--amp-rev');
const rev = revI >= 0 ? args[revI + 1] : '';
const rootArg = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--amp-rev');
const root = path.resolve(rootArg || process.env.CHECK_ROOT || path.join(here, '..'));
let fails = 0;
const t = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// shared/*.js are plain ES modules without a package.json type: copy to a temp dir with one
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't965u-retry-'));
fs.mkdirSync(path.join(tmp, 'shared')); fs.mkdirSync(path.join(tmp, 'amp13'));
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
for (const f of ['shared/assets.js', 'shared/skin.js', 'amp13/amp.skin.js']) fs.writeFileSync(path.join(tmp, f), rd(f));
const ASSETS = await import(pathToFileURL(path.join(tmp, 'shared/assets.js')).href);
const SKIN = await import(pathToFileURL(path.join(tmp, 'shared/skin.js')).href);
const AMP_SKIN = (await import(pathToFileURL(path.join(tmp, 'amp13/amp.skin.js')).href)).default;
const DELAYS = [...ASSETS.RETRY_DELAYS];
t('shared/assets.js RETRY_DELAYS is 0, 1000, 2000, 4000, 8000 (at most 4 retries, scheduled delays sum <= 15 s)', JSON.stringify(DELAYS) === '[0,1000,2000,4000,8000]');

// ---- cut the loader path out of amp.js ----
const src = rev ? execFileSync('git', ['-C', root, 'show', `${rev}:amp13/amp.js`], { encoding: 'utf8', maxBuffer: 1 << 27 }) : rd('amp13/amp.js');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('cannot find ' + a + ' .. ' + b); return src.slice(i, j); };
const resSrc = cut('function resources() {', '// Dispose an object subtree');
const loadSrc = cut(src.includes('async function loadTextures(') ? 'async function loadTextures(' : 'function loadTextures(', '/* amp8 (Blake t174u): start the texture downloads early');
// t965u G2: the prefetch path (resolveBase + prefetchAmpTextures), also cut out of the real text (import.meta.url is only the no-document fallback of resolveBase)
const preSrc = cut('let PREFETCH = null;', '// "It\'s dark"').replace('export function prefetchAmpTextures', 'function prefetchAmpTextures').replace('import.meta.url', "'https://h.test/amp13/amp.js'");
const factory = new Function('THREE', 'AMP10_PHONE', 'loadSkin', 'AMP_SKIN', 'resolveSkin', 'defaultBase', `${resSrc}\n${loadSrc}\n${preSrc}\nreturn { resources, loadTextures, prefetchAmpTextures };`);

// ---- fake timers + stub THREE ----
const realSetTimeout = globalThis.setTimeout;
let timers = [];
globalThis.setTimeout = (f, ms) => { timers.push({ f, ms }); return timers.length; };
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const BASE = 'https://h.test/amp13/assets/';
const FILES = Object.values(AMP_SKIN.textures).map((e) => BASE + e.desktop);

function env(plan) {   // plan(url, attemptNo 1..) -> 'ok' | 'fail'
  const log = { reqs: [], textures: [] };
  const count = new Map();
  class Texture { constructor(url) { this.url = url; this.disposed = 0; log.textures.push(this); } dispose() { this.disposed++; } }
  class TextureLoader { load(url, onLoad, _p, onErr) { log.reqs.push(url); const n = (count.get(url) || 0) + 1; count.set(url, n); Promise.resolve().then(() => (plan(url, n) === 'ok' ? onLoad(new Texture(url)) : onErr(new Error('net')))); } }
  const THREE = { TextureLoader, SRGBColorSpace: 's', NoColorSpace: '', RepeatWrapping: 1, ClampToEdgeWrapping: 2 };
  const m = factory(THREE, false, SKIN.loadSkin, AMP_SKIN, SKIN.resolveSkin, () => BASE);
  const bag = m.resources();
  const owned = []; const own0 = bag.own.bind(bag); bag.own = (v) => { owned.push(v); return own0(v); };
  return { log, m, bag, owned };
}
const per = (reqs) => { const o = {}; for (const u of reqs) o[u] = (o[u] || 0) + 1; return o; };

// (4) success
{
  timers = []; const e = env(() => 'ok');
  const tx = await e.m.loadTextures(BASE, 4, e.bag); await flush();
  const p = per(e.log.reqs);
  t('(4) success: exactly one request per file (14 files, 14 requests)', e.log.reqs.length === FILES.length && FILES.every((u) => p[u] === 1), JSON.stringify(Object.values(p)));
  t('(4) success: no timer scheduled, every texture non-null, owned once, none disposed', timers.length === 0 && Object.values(tx).every(Boolean) && e.owned.length === FILES.length && e.log.textures.every((x) => x.disposed === 0));
}
// (1) + (2) every file fails every time
{
  timers = []; const e = env(() => 'fail');
  let resolved = false; const pr = e.m.loadTextures(BASE, 4, e.bag).then((x) => { resolved = true; return x; });
  const tx = await pr; await flush();
  t('(1) first-attempt failure: every key resolved null at once, before any timer fired', resolved && Object.values(tx).length === FILES.length && Object.values(tx).every((v) => v === null));
  const p1 = per(e.log.reqs);
  t('(1) first-attempt failure: exactly 1 request per file when the null result arrives', e.log.reqs.length === FILES.length && FILES.every((u) => p1[u] === 1));
  const rounds = [];
  while (timers.length) { const batch = timers; timers = []; rounds.push([...new Set(batch.map((x) => x.ms))]); for (const x of batch) x.f(); await flush(); }
  t('(2) retries are exactly the RETRY_DELAYS after the first failure: 1000, 2000, 4000, 8000 (one delay value per round)', JSON.stringify(rounds) === JSON.stringify([[1000], [2000], [4000], [8000]]), JSON.stringify(rounds));
  const p = per(e.log.reqs);
  t('(2) at most 4 retries: 5 requests per file in total, then no more timers and no more requests (no unbounded loop)', FILES.every((u) => p[u] === 5) && timers.length === 0, JSON.stringify(Object.values(p)));
  t('(2) the scheduled retry delays sum <= 15 s (RETRY_DELAYS; fake timers, not a wall-clock measurement)', rounds.flat().reduce((a, b) => a + b, 0) <= 15000);
  t('(2) failures create no texture', e.log.textures.length === 0);
}
// (3) late success: after dispose, and (control) before dispose
{
  const X = BASE + AMP_SKIN.textures.badge.desktop;
  const plan = () => { let n = 0; return (u) => (u === X && ++n >= 2 ? 'ok' : (u === X ? 'fail' : 'ok')); };
  // after dispose
  timers = []; let e = env(plan());
  let tx = await e.m.loadTextures(BASE, 4, e.bag); await flush();
  t('(3) setup: the failing file is null in the returned map, the other 13 loaded and owned', tx.badge === null && Object.values(tx).filter(Boolean).length === FILES.length - 1 && e.owned.length === FILES.length - 1);
  const ownedBefore = e.owned.length;
  e.bag.dispose(); await flush();
  const retry = timers.find((x) => x.ms === 1000); t('(3) setup: a 1000 ms retry is pending', !!retry);
  retry.f(); await flush();
  const late = e.log.textures.find((x) => x.url === X);
  t('(3) late success after dispose(): the texture arrived and was DISPOSED at once (exactly once)', !!late && late.disposed === 1, late ? 'disposed ' + late.disposed : 'no late texture');
  t('(3) late success after dispose(): NOT retained (the bag never received it)', e.owned.length === ownedBefore && !e.owned.includes(late));
  e.bag.dispose();
  t('(3) a second dispose() does not dispose it again (not in the bag)', late && late.disposed === 1);
  // control: before dispose
  timers = []; e = env(plan());
  tx = await e.m.loadTextures(BASE, 4, e.bag); await flush();
  timers.find((x) => x.ms === 1000).f(); await flush();
  const late2 = e.log.textures.find((x) => x.url === X);
  t('(3) control, late success BEFORE dispose(): owned by the bag and not yet disposed', !!late2 && e.owned.includes(late2) && late2.disposed === 0);
  e.bag.dispose();
  t('(3) control: bag.dispose() then disposes it exactly once', late2 && late2.disposed === 1);
}
// (5) t965u G2: the prefetch path. One file fails its first attempt; the prefetch resolves (failed key null); a retry then succeeds LATE.
// The late texture has no owner (shared/skin.js keeps it out of the returned map): it must be disposed exactly once, at once, and kept by nobody.
// The on-time textures are in the returned map (the mount will own them) and must NOT be disposed.
{
  const X = BASE + AMP_SKIN.textures.badge.desktop;
  const plan = () => { let n = 0; return (u) => (u === X && ++n >= 2 ? 'ok' : (u === X ? 'fail' : 'ok')); };
  timers = []; const e = env(plan());
  const tx = await e.m.prefetchAmpTextures(BASE); await flush();
  const onTime = Object.values(tx).filter(Boolean);
  t('(5) prefetch setup: the failing file is null in the returned map, the other 13 are in it', tx.badge === null && onTime.length === FILES.length - 1);
  const retry = timers.find((x) => x.ms === 1000); t('(5) prefetch setup: a 1000 ms retry is pending', !!retry);
  retry.f(); await flush();
  const late = e.log.textures.find((x) => x.url === X);
  t('(5) prefetch: a late success after the prefetch resolved is DISPOSED at once, exactly once', !!late && late.disposed === 1, late ? 'disposed ' + late.disposed : 'no late texture');
  t('(5) prefetch: the late texture is NOT retained (not in the returned map)', !!late && !Object.values(tx).includes(late) && tx.badge === null);
  t('(5) prefetch: the on-time textures are NOT disposed (the mount owns them)', onTime.every((x) => x.disposed === 0));
  // the same prefetch asked again returns the same map (consumed by the mount): the late texture still does not appear
  const again = await e.m.prefetchAmpTextures(BASE);
  t('(5) prefetch: a second request for the same base returns the same map; the late texture is still not in it', again === tx && !Object.values(again).includes(late));
  // success path of the prefetch: nothing disposed, nothing late
  timers = []; const e2 = env(() => 'ok'); const tx2 = await e2.m.prefetchAmpTextures(BASE); await flush();
  t('(5) prefetch success: every texture in the map, none disposed, no timer', Object.values(tx2).every(Boolean) && e2.log.textures.every((x) => x.disposed === 0) && timers.length === 0);
}
globalThis.setTimeout = realSetTimeout;
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fails ? `\nFAIL ${fails}` : '\nall ok');
process.exit(fails ? 1 : 0);
