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

// ---- (C) t976u r6 review fixes (ChatGPT r6 items 3-5) ----
{
  const key = (R) => JSON.stringify(R.cells.map((c) => [c.i, c.j, c.member >= 0 ? 1 : 0]));
  const a = L.completeLattice(cands, W, Hh, { extend: 3, probe: () => 45, maxCells: 17 }), b = L.completeLattice(cands, W, Hh, { extend: 3, probe: () => 45, maxCells: 17 });
  t('(C3) extend 3 with maxCells 17 on the 15-member fixture returns the 15 interior + 2 nearest ring cells (was null: the window bound counted the whole extension)', !!a && a.cells.length === 17 && a.cells.filter((c) => c.member >= 0).length === 15 && a.cells.filter((c) => c.member < 0).length === 2 && a.cells.filter((c) => c.member < 0).every((c) => c.ring === 1), a ? 'cells=' + a.cells.length : 'null');
  t('(C3) ... and the result is deterministic', !!a && !!b && key(a) === key(b));
  t('(C3) an absurd extend (99) is still refused, with the interior bound intact (15 interior cells over 4 x maxCells 3 -> null)', L.completeLattice(cands, W, Hh, { extend: 99, probe: () => 45 }) === null && L.completeLattice(cands, W, Hh, { maxCells: 3 }) === null);
  const n1 = L.completeLattice(cands, W, Hh, { extend: 1 }), p1 = L.completeLattice(cands, W, Hh, { extend: 1, probe: () => 45 });
  t('(C4) extend 1 with NO probe adds no ring cell (15 cells; was 20: every in-bounds ring cell was admitted)', !!n1 && n1.cells.length === 15 && n1.cells.every((c) => c.member >= 0), n1 ? 'cells=' + n1.cells.length : 'null');
  t('(C4) extend 1 with a passing probe still proposes the ring (20 cells)', !!p1 && p1.cells.length === 20);
  // (C5) strongly foreshortened 3 x 5 grid: the horizon lies ~0.4 pitch before the near row, so extension rows -2/-3 would project to the OPPOSITE projective side yet inside the image
  const near = [50, 1000, 950, 1000], far = [470, 300, 530, 300], Hs = G.solveHomography([[0, 0], [3, 0], [3, 5], [0, 5]], [near.slice(0, 2), near.slice(2), far.slice(2), far.slice(0, 2)]);
  const cs = (i, j) => G.orderQuad([[i + .5 - hs, j + .5 - hs], [i + .5 + hs, j + .5 - hs], [i + .5 + hs, j + .5 + hs], [i + .5 - hs, j + .5 + hs]].map(([u, v]) => G.applyH(Hs, u, v)));
  const fc = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) fc.push({ quad: cs(i, j), score: 0.9 - (j * 3 + i) * 0.01, activity: 45 });
  const rs = L.completeLattice(fc, W, Hh, { extend: 3, probe: () => 45, maxCells: 100 });
  const sgn = (c) => Math.sign(rs.H[6] * c.i + rs.H[7] * c.j + rs.H[8]), ms = rs ? sgn(rs.cells.find((c) => c.member >= 0)) : 0;
  t('(C5) foreshortened grid: no proposed ring cell lies on the opposite projective side from the members', !!rs && rs.cells.length > 15 && rs.cells.every((c) => sgn(c) === ms), rs ? 'cells=' + rs.cells.length + ' opposite=' + rs.cells.filter((c) => sgn(c) !== ms).length : 'null');
  // (C5b) t976u r6b: a candidate whose projection lies BEYOND the horizon (the projected cell (1,-2), highest score) must not be a member; the fit keeps ONE side, then extends on that side
  const mkSide = (Hq, bad, near) => { const q = (i, j) => G.orderQuad([[i + .5 - hs, j + .5 - hs], [i + .5 + hs, j + .5 - hs], [i + .5 + hs, j + .5 + hs], [i + .5 - hs, j + .5 + hs]].map(([u, v]) => G.applyH(Hq, u, v)));
    const c = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) c.push({ quad: q(i, j), score: 0.9 - (j * 3 + i) * 0.01, activity: 45 });
    c.unshift({ quad: q(bad[0], bad[1]), score: 0.99, activity: 45 }); return c; };
  const checkSide = (label, cc) => {
    const R = L.completeLattice(cc, W, Hh, { extend: 3, probe: () => 45, maxCells: 100 });
    const sg = (c) => Math.sign(R.H[6] * c.i + R.H[7] * c.j + R.H[8]);
    const ok = !!R && R.members.every((m) => Math.sign(R.H[6] * m.i + R.H[7] * m.j + R.H[8]) === Math.sign(R.H[6] * R.members[0].i + R.H[7] * R.members[0].j + R.H[8])) && R.cells.every((c) => sg(c) === sg(R.cells.find((x) => x.member >= 0)));
    t(label, ok, R ? 'members=' + R.members.length + ' cells=' + R.cells.length : 'null');
  };
  { // (C5c) t976u r6c: the members returned are byte-identical in SHAPE to round 5 ({i, j, k, resid} only; no side metadata leaks out), for the default, extend 0 and extend 1 calls
    const keys = (R) => R && R.members.map((m) => Object.keys(m).sort().join(',')).filter((v, n, a) => a.indexOf(v) === n).join('|');
    const d0 = L.completeLattice(fc, W, Hh, {}), e0 = L.completeLattice(fc, W, Hh, { extend: 0 }), e1 = L.completeLattice(fc, W, Hh, { extend: 1, probe: () => 45 });
    t('(C5c) returned members carry only i,j,k,resid as in round 5 (default, extend 0 and extend 1): no enumerable side field', !!d0 && keys(d0) === 'i,j,k,resid' && keys(e0) === 'i,j,k,resid' && keys(e1) === 'i,j,k,resid', [keys(d0), keys(e0), keys(e1)].join(' / '));
    t('(C5c) default and extend 0 results are deeply identical', JSON.stringify(d0) === JSON.stringify(e0));
  }
  checkSide('(C5b) a highest-scoring candidate beyond the horizon (cell (1,-2)) is rejected: members and ring cells share ONE projective side', mkSide(Hs, [1, -2]));
  // mirrored: the same fixture flipped (far row first), bad candidate beyond the near edge on the other end
  const Hm = G.solveHomography([[0, 0], [3, 0], [3, 5], [0, 5]], [far.slice(0, 2), far.slice(2), near.slice(2), near.slice(0, 2)]);
  checkSide('(C5b) mirrored fixture (far row first), bad candidate beyond the horizon: one projective side', mkSide(Hm, [1, 7]));
}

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
