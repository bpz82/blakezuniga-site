// t976u-capture-grid (round 4, real photos): behaviours added for sleeves laid out in a grid on a floor. SYNTHETIC / fixture inputs only (the real photos are private and not in the repo).
// Node 22+, no model, no network, a few seconds. Exit 0 = PASS, 1 = FAIL.
// (A) lattice.js: from a handful of loose, jittered quads of a perspective grid, completeLattice() proposes EVERY cell on one lattice (snapped, IoU >= 0.8 with the truth), and
//     returns null for scattered quads (no grid -> the plain finder output is kept).
// (B) finder option lattice on a drawn grid scene with one sleeve missing: the missing cell is still proposed (plain finder cannot propose what is not drawn).
// (C) adaptive embed budget: 24 distinct sleeves, default maxEmbed 16 embeds only 16; maxEmbedCap 30 embeds all 24 and recognises them; the plain default is unchanged.
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const finish = () => { console.log(fails ? `FAIL t976u-capture-grid (${fails} failing)` : 'PASS t976u-capture-grid'); process.exit(fails ? 1 : 0); };
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const G = await imp('shared/vault-capture/geometry.js'), F = await imp('checks/lib/t947u-fakes.mjs');

// ---- (A) lattice.js ----
let L = null; try { L = await imp('shared/vault-capture/lattice.js'); } catch (e) { t('(A) lattice.js exists', false, String(e.message).slice(0, 100)); }
if (L) {
  const rng = F.mulberry(5), H = G.solveHomography([[0, 0], [4, 0], [4, 5], [0, 5]], [[120, 150], [880, 190], [960, 1260], [60, 1230]]), hs = 0.485;
  const cell = (i, j) => G.orderQuad([[i + 0.5 - hs, j + 0.5 - hs], [i + 0.5 + hs, j + 0.5 - hs], [i + 0.5 + hs, j + 0.5 + hs], [i + 0.5 - hs, j + 0.5 + hs]].map(([u, v]) => G.applyH(H, u, v)));
  const truth = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) truth.push({ i, j, quad: cell(i, j) });
  const jit = (q) => { const c = q.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]); return q.map(([x, y]) => [c[0] + (x - c[0]) * 1.12 + (rng() - 0.5) * 14, c[1] + (y - c[1]) * 1.12 + (rng() - 0.5) * 14]); };
  const have = truth.filter((_, k) => k % 3 !== 2), cands = have.map((c, k) => ({ quad: jit(c.quad), score: 0.9 - k * 0.01 }));   // 14 of 20, loose + jittered
  cands.push({ quad: [[10, 10], [200, 20], [190, 200], [20, 180]], score: 0.5 });
  const R = L.completeLattice(cands, 1008, 1344);
  t('(A) a perspective 4x5 grid, 14 loose quads + 1 stray: completeLattice proposes all 20 cells', !!R && R.cells.length === 20, R ? 'cells=' + R.cells.length : 'null');
  const good = R ? truth.filter((c) => R.cells.some((x) => G.quadIoU(x.quad, c.quad, 4) >= 0.8)).length : 0;
  t('(A) every cell (including the 6 nobody proposed) lands on the true cell at IoU >= 0.8', good === 20, good + '/20');
  const scattered = [[100, 100], [700, 300], [300, 900], [800, 1100], [500, 600], [150, 600], [850, 700]].map(([x, y], k) => ({ quad: [[x, y], [x + 120 + 15 * k, y + 5], [x + 130, y + 140 + 9 * k], [x - 5, y + 120]], score: 0.8 }));
  const flat = cands.map((c) => ({ ...c, activity: 9 })), busy = cands.map((c) => ({ ...c, activity: 45 }));
  t('(A) a regular grid of FLAT quads (tiles, a table: mean activity 9) is not a grid of sleeves: null', L.completeLattice(flat, 1008, 1344) === null);
  t('(A) the same grid with cover-art activity (45) is accepted', !!L.completeLattice(busy, 1008, 1344));
  t('(A) scattered quads (no grid): null, the plain finder output is kept', L.completeLattice(scattered, 1008, 1344) === null);
}

// ---- (B) finder option on a drawn grid with one sleeve missing ----
const Fi = await imp('shared/vault-capture/finder.js'), pats = Array.from({ length: 30 }, (_, k) => F.pattern(k + 1));
{
  const sq = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (!(r === 1 && c === 2)) sq.push({ x: 40 + c * 190, y: 40 + r * 190, size: 100, pat: pats[r * 4 + c] });
  const scene = F.drawScene(800, 800, sq, 3), truth = (r, c) => [[40 + c * 190, 40 + r * 190], [140 + c * 190, 40 + r * 190], [140 + c * 190, 140 + r * 190], [40 + c * 190, 140 + r * 190]];
  const plain = Fi.findSleeveCandidates(scene, {}), grid = Fi.findSleeveCandidates(scene, { lattice: { latticeHalf: 0.263 } });
  const has = (cands, r, c) => cands.some((x) => G.quadIoU(x.quad, truth(r, c), 3) >= 0.6);
  t('(B) lattice:true proposes the cell where the sleeve is missing (row 1, col 2)', has(grid, 1, 2), 'plain has it: ' + has(plain, 1, 2));
  let n = 0; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (has(grid, r, c)) n++;
  t('(B) lattice:true covers all 16 cells of the 4x4 grid', n === 16, n + '/16');
}

// ---- (C) adaptive embed budget ----
{
  const I = await imp('shared/vault-capture/index.js'), D = await imp('shared/vault-capture/descriptor.js'), R = await imp('shared/vault-capture/recognizer.js');
  const N = 24, albums = pats.slice(0, N).map((p, k) => { const im = F.patternImage(p); return { meta: { id: 'fake:' + k, source: 'fake', artist: 'Artist ' + k, album: 'Album ' + k, year: 1970, artworkUrl: 'https://example.invalid/a/' + k + '.jpg' }, views: [{ vec: F.gridVec(im), thumb: D.thumbDescriptor(im) }, { vec: F.gridVec(im), thumb: D.thumbDescriptor(im) }] }; });
  const ser = I.serializeIndex(albums, { model: 'fake-grid', dim: 48, thumbDim: D.THUMB_T * D.THUMB_T * 3 }), index = I.parseIndex(ser.metaJson, ser.bin);
  const sq = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) sq.push({ x: 20 + c * 120, y: 20 + r * 120, size: 100, pat: pats[r * 4 + c] });
  const scene = F.drawScene(520, 760, sq, 9), finder = () => sq.map((s, k) => ({ quad: [[s.x, s.y], [s.x + 100, s.y], [s.x + 100, s.y + 100], [s.x, s.y + 100]], score: 0.9 - k * 0.001, look: 0.9 }));
  const run = async (config) => { const emb = F.fakeEmbedder(), out = await R.createRecognizer({ embedder: emb, index, finder, config }).recognize(scene); return { emb: emb.calls.images, out }; };
  const base = await run({}), wide = await run({ maxEmbedCap: 30 });
  t('(C) default budget unchanged: 24 sleeves, 16 embedded', base.emb === 16, 'embedded ' + base.emb);
  t('(C) maxEmbedCap 30 follows the finder: all 24 distinct sleeves embedded', wide.emb === 24, 'embedded ' + wide.emb);
  const ok = wide.out.sleeves.filter((s) => { const k = sq.findIndex((q) => G.quadIoU(s.quad, [[q.x, q.y], [q.x + 100, q.y], [q.x + 100, q.y + 100], [q.x, q.y + 100]], 3) > 0.7); return k >= 0 && s.candidates[0]?.id === 'fake:' + k; }).length;
  t('(C) and they are recognised (>= 22 of 24 correct top-1)', ok >= 22, ok + '/24');
  const capped = await run({ maxEmbedCap: 20 });
  t('(C) the cap bounds the CPU: maxEmbedCap 20 embeds 20 at most', capped.emb === 20, 'embedded ' + capped.emb);
}
// ---- (D) GPT review must-fixes (t976u) ----
if (L) {
  const conv = (q) => { let sg = 0; for (let k = 0; k < 4; k++) { const a = q[k], b = q[(k + 1) % 4], d = q[(k + 2) % 4]; sg += Math.sign((b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0])); } return Math.abs(sg) === 4; };
  const Hp = [150, 0, -40, 0, 150, 400, 1 / 3, 0, 1];   // horizon at u = -3
  const ok = typeof L.cellQuad === 'function';
  const near = ok ? L.cellQuad(Hp, 0, 0, 0.42) : null, far = ok ? L.cellQuad(Hp, -3, 0, 0.42) : 'x', nan = ok ? L.cellQuad([1, 0, 0, 0, 1, 0, 0, 0, 0], 1, 1, 0.42) : 'x';
  t('(D) lattice cell: a normal cell is returned as a convex quad', !!near && conv(near));
  t('(D) lattice cell crossing the projective horizon (u -0.42..0.42 around u = -3) is rejected (null)', far === null, String(far && far !== 'x' ? JSON.stringify(far.map((p) => p.map((v) => +v.toFixed(0)))) : far));
  t('(D) lattice cell with a degenerate (w = 0) homography is rejected (null)', nan === null, String(nan && nan !== 'x' ? 'quad' : nan));
  const wide = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) wide.push({ quad: [[100 + i * 200, 100 + j * 200], [280 + i * 200, 100 + j * 200], [280 + i * 200, 280 + j * 200], [100 + i * 200, 280 + j * 200]], score: 0.8 });
  const W = L.completeLattice(wide, 1008, 1344, { extend: 30 }), t1 = Date.now();
  t('(D) a member extent of 60+ rings is not scanned: completeLattice returns null quickly', W === null, (W ? 'cells=' + W.cells.length : 'null') + ' ' + (Date.now() - t1) + 'ms');
}
{
  const R = await imp('shared/vault-capture/recognizer.js');
  // 40 candidates: 16 junk (low finder score 0.05) ranked FIRST by the mixed rank (thumbnail evidence high), then 24 real sleeves (finder score 0.9)
  const pre = [];
  for (let k = 0; k < 16; k++) pre.push({ c: { quad: [[k * 60, 2000], [k * 60 + 50, 2000], [k * 60 + 50, 2050], [k * 60, 2050]], score: 0.05 }, ts: 0.99, tag: 'junk' });
  for (let k = 0; k < 24; k++) pre.push({ c: { quad: [[(k % 6) * 160, Math.floor(k / 6) * 160], [(k % 6) * 160 + 150, Math.floor(k / 6) * 160], [(k % 6) * 160 + 150, Math.floor(k / 6) * 160 + 150], [(k % 6) * 160, Math.floor(k / 6) * 160 + 150]], score: 0.9 }, ts: 0.6, tag: 'sleeve' });
  const MC = { ...R.RECOGNIZER_DEFAULTS, orderMix: 0 };   // ordering by thumbnail evidence only, so the junk ranks above the sleeves
  const fx = R.chooseForEmbed(pre, MC), ad = R.chooseForEmbed(pre, { ...MC, maxEmbedCap: 30 });
  const nS = ad.filter((x) => x.tag === 'sleeve').length;
  t('(C) mixed scores: adaptive budget embeds all 24 plausible sleeves even when 16 junk quads rank above them', nS === 24 && ad.length <= 30, 'sleeves ' + nS + '/' + ad.length);
  t('(C) mixed scores: the fixed default budget is still 16', fx.length === 16, 'embedded ' + fx.length);
}
{
  const sq = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) sq.push({ x: 40 + c * 190, y: 40 + r * 190, size: 100, pat: pats[r * 4 + c] });
  const scene = F.drawScene(800, 800, sq, 3);
  const capped = Fi.findSleeveCandidates(scene, { lattice: { latticeHalf: 0.263 }, latticeOthers: 20, maxCandidates: 8 });
  t('(B) grid completion respects maxCandidates on the final result', capped.length <= 8, 'returned ' + capped.length + ' (max 8)');

}

{
  const R = await imp('shared/vault-capture/recognizer.js'), pre = [];
  // GPT re-review case: 20 distinct sleeves, each overlapped by a junk quad that ranks ABOVE it (thumbnail evidence), so overlap removal ran before the plausibility test
  for (let k = 0; k < 20; k++) { const x = k * 160; pre.push({ c: { score: 0.05, quad: [[x + 12, 0], [x + 112, 0], [x + 112, 100], [x + 12, 100]] }, ts: 0.99, tag: 'junk' }); pre.push({ c: { score: 0.9, quad: [[x, 0], [x + 100, 0], [x + 100, 100], [x, 100]] }, ts: 0.6, tag: 'sleeve' }); }
  const ad = R.chooseForEmbed(pre, { ...R.RECOGNIZER_DEFAULTS, orderMix: 0, maxEmbedCap: 30 }), nS = ad.filter((x) => x.tag === 'sleeve').length;
  t('(C) overlap with junk: adaptive budget keeps all 20 sleeves when each is overlapped by a higher-ranked junk quad', nS === 20, 'sleeves ' + nS + '/' + ad.length);
  const A = await imp('tools/vv-capture/node-adapter.mjs');
  t('(E) sumCounts([]) returns zero-valued count fields', A.sumCounts([]).sleeves === 0 && A.sumCounts([]).inIndexTop1 === 0, JSON.stringify(A.sumCounts([])));
}

finish();
