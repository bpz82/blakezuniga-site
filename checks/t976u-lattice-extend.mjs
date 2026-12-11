// t976u-lattice-extend (round 6): grid completion `extend` is a real, bounded lever. SYNTHETIC inputs only (never real photos). Node 22+, no model. Exit 0 = PASS.
// A whole column the finder produced NO member for is never proposed at extend 0 (round-5 behaviour, unchanged); extend 1 proposes exactly that column when the cells pass the cover-art activity probe,
// never leaves the image, never exceeds maxCells (nearest rings first, deterministic), and a flat floor / rug is not proposed.
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const G = await imp('shared/vault-capture/geometry.js'), F = await imp('checks/lib/t947u-fakes.mjs'), L = await imp('shared/vault-capture/lattice.js'), Fi = await imp('shared/vault-capture/finder.js');

// ---- (A) lattice.js on a perspective 4 x 5 grid whose whole column i = 3 has no finder member ----
const W = 1008, Hh = 1344, H = G.solveHomography([[0, 0], [4, 0], [4, 5], [0, 5]], [[120, 40], [880, 70], [960, 1290], [60, 1260]]), hs = 0.485;
const cell = (i, j) => G.orderQuad([[i + 0.5 - hs, j + 0.5 - hs], [i + 0.5 + hs, j + 0.5 - hs], [i + 0.5 + hs, j + 0.5 + hs], [i + 0.5 - hs, j + 0.5 + hs]].map(([u, v]) => G.applyH(H, u, v)));
const rng = F.mulberry(9), jit = (q) => { const c = q.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]); return q.map(([x, y]) => [c[0] + (x - c[0]) * 1.08 + (rng() - 0.5) * 8, c[1] + (y - c[1]) * 1.08 + (rng() - 0.5) * 8]); };
const cands = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) cands.push({ quad: jit(cell(i, j)), score: 0.9 - (j * 3 + i) * 0.01, activity: 45 });   // columns 0-2 only
const onCol3 = (R) => [0, 1, 2, 3, 4].filter((j) => R.cells.some((c) => c.member < 0 && G.quadIoU(c.quad, cell(3, j), 4) >= 0.8));
const r0 = L.completeLattice(cands, W, Hh), r1 = L.completeLattice(cands, W, Hh, { extend: 1, probe: () => 45 });
t('(A) extend 0 (default): the missing column is NOT proposed (15 cells, round-5 behaviour)', !!r0 && r0.cells.length === 15 && r0.cells.every((c) => c.i <= 2), r0 ? 'cells=' + r0.cells.length : 'null');
t('(A) extend 1 + a cover-like probe: proposes exactly the missing column i = 3 (5 cells at IoU >= 0.8 with the true cells), nothing else', !!r1 && r1.cells.length === 20 && r1.cells.filter((c) => c.member < 0).length === 5 && onCol3(r1).length === 5, r1 ? 'cells=' + r1.cells.length + ' col3=' + onCol3(r1).length : 'null');
const rf = L.completeLattice(cands, W, Hh, { extend: 1, probe: () => 9 });
t('(A) extend 1 but the probe says FLAT (activity 9, a floor or rug): nothing is added (15 cells)', !!rf && rf.cells.length === 15, rf ? 'cells=' + rf.cells.length : 'null');
const r3 = L.completeLattice(cands, W, Hh, { extend: 3, probe: () => 45 }), mx = W * 0.01, my = Hh * 0.01;
t('(A) extend 3: every proposed cell stays inside the image (edgeMargin) and rings beyond the image are not proposed', !!r3 && r3.cells.every((c) => c.quad.every(([x, y]) => x >= -mx && x <= W + mx && y >= -my && y <= Hh + my)) && r3.cells.length === 20, r3 ? 'cells=' + r3.cells.length : 'null');
const rc = L.completeLattice(cands, W, Hh, { extend: 1, probe: () => 45, maxCells: 17 }), rc2 = L.completeLattice(cands, W, Hh, { extend: 1, probe: () => 45, maxCells: 17 });
t('(A) maxCells 17 bounds the result (members kept, extension trimmed) instead of discarding the grid', !!rc && rc.cells.length === 17 && rc.cells.filter((c) => c.member >= 0).length === 15, rc ? 'cells=' + rc.cells.length : 'null');
t('(A) the trimmed result is deterministic (same cells in the same order on a second run)', !!rc && !!rc2 && JSON.stringify(rc.cells.map((c) => [c.i, c.j])) === JSON.stringify(rc2.cells.map((c) => [c.i, c.j])));
t('(A) an absurd extend (99) is refused (null, scan bounded before any loop); a negative extend behaves as 0', (() => { const a = L.completeLattice(cands, W, Hh, { extend: 99, probe: () => 45 }), b = L.completeLattice(cands, W, Hh, { extend: -2 }); return a === null && !!b && b.cells.length === 15; })());
const flatCands = cands.map((c) => ({ ...c, activity: 9 }));
t('(A) a grid of flat members is still not a grid with extend 1 (null)', L.completeLattice(flatCands, W, Hh, { extend: 1, probe: () => 45 }) === null);

// ---- (B) finder: a drawn 4 x 4 grid, column 3 left as flat floor ----
{
  const pats = Array.from({ length: 30 }, (_, k) => F.pattern(k + 1)), sq = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) sq.push({ x: 40 + c * 190, y: 40 + r * 190, size: 100, pat: pats[r * 3 + c] });
  const scene = F.drawScene(800, 800, sq, 3), truth = (r, c) => [[40 + c * 190, 40 + r * 190], [140 + c * 190, 40 + r * 190], [140 + c * 190, 140 + r * 190], [40 + c * 190, 140 + r * 190]];
  const has = (cs, r, c) => cs.some((x) => G.quadIoU(x.quad, truth(r, c), 3) >= 0.4);
  const e0 = Fi.findSleeveCandidates(scene, { lattice: { latticeHalf: 0.263 } }), e1 = Fi.findSleeveCandidates(scene, { lattice: { latticeHalf: 0.263, extend: 1 } });
  t('(B) finder, extend 0: the 12 drawn sleeves are found, the empty floor column is not proposed', [0, 1, 2, 3].every((r) => !has(e0, r, 3)) && e0.length >= 10, 'cands ' + e0.length);
  t('(B) finder, extend 1: the empty (flat) floor column is STILL not proposed (activity gate), and the 12 sleeves are unchanged', [0, 1, 2, 3].every((r) => !has(e1, r, 3)) && e1.length === e0.length, 'cands ' + e1.length + ' vs ' + e0.length);
  const flatImg = F.drawScene(800, 800, [], 4), n1 = Fi.findSleeveCandidates(flatImg, { lattice: { extend: 1 } });
  t('(B) a flat texture with extend 1 proposes nothing', n1.length === 0, 'cands ' + n1.length);
}

console.log(fails ? `FAIL t976u-lattice-extend (${fails} failing)` : 'PASS t976u-lattice-extend'); process.exit(fails ? 1 : 0);
