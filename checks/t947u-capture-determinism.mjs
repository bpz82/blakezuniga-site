// t947u-capture-determinism (Blake t947u 7:50 PM ET Dec 9 2026: INTERIM SYNTHETIC shelf photos must be a seeded, reproducible generator). PREVIEW ONLY.
// Runs: Node 22+, ~3 s (renders one photo twice). Exit 0 = PASS, 1 = FAIL. BEHAVIOUR: the real tools/vv-capture/gen-synthetic.mjs: the same seed gives the same manifest hash
// (in this process AND in a fresh child process), a different seed gives a different one, the committed manifest (tools/vv-capture/synthetic-manifest.json, the seed record) equals a
// fresh regeneration, rendering one photo twice gives identical pixels, and the set meets the spec (>= 150 photos, 1-8 sleeves each, every cover several times, 4-point quads,
// every sleeve >= 70% visible, dev/test split disjoint and roughly half each, TEST never overlaps DEV photos).
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const finish = () => { console.log(fails ? `FAIL t947u-capture-determinism (${fails} failing)` : 'PASS t947u-capture-determinism'); process.exit(fails ? 1 : 0); };
let G;
try { G = await import(pathToFileURL(path.join(ROOT, 'tools/vv-capture/gen-synthetic.mjs')).href); } catch (e) { t('the synthetic generator loads', false, String(e && e.message).slice(0, 200)); finish(); }
const records = JSON.parse(readFileSync(path.join(ROOT, 'apps/vinyl-vault/records.json'), 'utf8')), SEED = 947, N = 200;
const a = G.buildManifest(SEED, N, records), b = G.buildManifest(SEED, N, records), c = G.buildManifest(SEED + 1, N, records);
t('same seed -> same manifest hash (same process)', a.manifestSha256 === b.manifestSha256 && JSON.stringify(a.photos) === JSON.stringify(b.photos), a.manifestSha256.slice(0, 16));
t('a different seed -> a different manifest hash', a.manifestSha256 !== c.manifestSha256);
{ const dir = mkdtempSync(path.join(tmpdir(), 't947u-det-')), f = path.join(dir, 'm.json');
  try { execFileSync(process.execPath, [path.join(ROOT, 'tools/vv-capture/gen-synthetic.mjs'), '--plan-only', '--seed', String(SEED), '--photos', String(N), '--manifest', f], { stdio: 'pipe' }); const m = JSON.parse(readFileSync(f, 'utf8'));
    t('same seed -> same manifest hash in a FRESH process (no hidden state, no clock, no Math.random)', m.manifestSha256 === a.manifestSha256, m.manifestSha256.slice(0, 16)); }
  catch (e) { t('the generator CLI runs --plan-only', false, String(e.message).slice(0, 160)); } finally { rmSync(dir, { recursive: true, force: true }); } }
{ let committed = null; try { committed = JSON.parse(readFileSync(path.join(ROOT, 'tools/vv-capture/synthetic-manifest.json'), 'utf8')); } catch { /* handled below */ }
  t('the committed manifest (tools/vv-capture/synthetic-manifest.json) records seed 947 and equals a fresh regeneration', !!committed && committed.seed === SEED && committed.manifestSha256 === a.manifestSha256 && G.manifestHash(committed) === a.manifestSha256, committed ? committed.manifestSha256.slice(0, 16) : 'missing'); }
t('the manifest is labelled INTERIM SYNTHETIC', /INTERIM SYNTHETIC/.test(a.label));
// spec
const ids = new Set(records.map((r) => r.id)), per = {}; let minVis = 1, sizesOK = true, quadsOK = true;
for (const p of a.photos) { if (p.sleeves.length < 1 || p.sleeves.length > 8) sizesOK = false; for (const s of p.sleeves) { per[s.recordId] = (per[s.recordId] || 0) + 1; minVis = Math.min(minVis, s.visible); if (!ids.has(s.recordId) || s.quad.length !== 4 || !s.quad.every((q) => q.length === 2 && q.every(Number.isFinite))) quadsOK = false; } }
t('>= 150 photos, 1-8 sleeves each, every quad has 4 finite points and a real record id', a.photos.length >= 150 && sizesOK && quadsOK, a.photos.length + ' photos');
t('every one of the 111 covers appears several times (>= 5)', Object.keys(per).length === records.length && Math.min(...Object.values(per)) >= 5, 'min ' + Math.min(...Object.values(per)) + ' max ' + Math.max(...Object.values(per)));
t('every sleeve is at least 70% visible (occlusion up to ~30%)', minVis >= 0.7, 'min ' + minVis);
const dev = a.photos.filter((p) => p.split === 'dev'), test = a.photos.filter((p) => p.split === 'test');
t('dev and test are disjoint, cover every photo, and are about half each', dev.length + test.length === a.photos.length && new Set([...dev, ...test].map((p) => p.file)).size === a.photos.length && Math.abs(dev.length - test.length) <= 2, dev.length + '/' + test.length);
t('the style spread is real (dim, glare, blur, occluders, several backgrounds all occur)', a.photos.some((p) => p.style.gain < 0.55) && a.photos.some((p) => p.style.glare) && a.photos.some((p) => p.style.blur > 1.5) && a.photos.some((p) => p.occ.length) && new Set(a.photos.map((p) => p.style.bg)).size >= 5);
// pixel determinism of the renderer
{ const cover = new Map(records.map((r) => [r.id, path.join(ROOT, 'apps/vinyl-vault', r.cover)])), p0 = a.photos[0];
  const j1 = await G.renderPhoto(p0, (id) => cover.get(id), null), j2 = await G.renderPhoto(p0, (id) => cover.get(id), null);
  t('rendering the same photo twice gives byte-identical JPEGs', createHash('sha256').update(j1).digest('hex') === createHash('sha256').update(j2).digest('hex') && j1.length > 20000, j1.length + ' bytes'); }
finish();
