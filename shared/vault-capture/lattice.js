// shared/vault-capture/lattice.js : grid completion for the sleeve finder (t976u). Pure geometry, no DOM, no model.
// Sleeves laid out in a grid on a floor are equal squares on ONE plane, so their centres are the image of an integer lattice under one homography H.
// Given the finder's (noisy, partly missing) quads: pick the best seed quad, read integer lattice coordinates off its local homography, refit H by least squares on
// the centres that land near lattice points (re-assigning after every refit so the fit grows outwards), then propose EVERY lattice cell inside the grid's extent
// as a sleeve quad (cell corners = H(i +- half, j +- half)). Missing, occluded or glared sleeves get a proposal; loose quads get snapped to the common lattice.
// Returns null when there is no grid (fewer than minInliers consistent quads), so scattered / stacked photos keep the plain finder output.
import { solveHomography, applyH, polyArea, orderQuad } from './geometry.js';

export const LATTICE_DEFAULTS = Object.freeze({
  latticeHalf: 0.485,      // half the sleeve side in lattice-pitch units (0.5 / (1 + gap)); sleeves in a grid sit a few % apart
  tol: 0.3,                // max |centre - lattice point| (pitch units) for a quad to count as a lattice member
  minInliers: 6,           // fewer consistent quads than this -> not a grid
  maxSeeds: 14,            // seed quads tried (best finder score first): bounded CPU
  sizeLo: 0.6, sizeHi: 1.7,   // a member's side may differ from the lattice cell's by this factor (rejects quads that cover several cells)
  extend: 0,               // lattice rings (0-3) proposed around the member extent, for a whole row/column the finder missed. Each ring cell must stay inside the image, pass the cover-art activity gate (options.probe(quad) -> activity, set by the finder) and fit maxCells
  edgeMargin: 0.01,        // a proposed cell must lie inside the image (fraction of its size)
  maxCells: 36,
  extendActivity: null,    // activity a ring cell must reach (null = minActivity); real covers measure 40+, a rug or shelf less (t976u r6)
  minActivity: 25,         // members must look like cover art (mean in-quad edge strength, finder units): a regular pattern of flat quads (tiles, a table) is not a grid of sleeves. Real covers measure 40+, a flat texture ~9
  rmsMax: 0.12,            // refit residual (pitch units) above this -> not a clean grid
});

const centreOf = (q) => {   // diagonal intersection: exactly the image of the square's centre under a projective map
  const [a, b, c, d] = q, r = [c[0] - a[0], c[1] - a[1]], s = [d[0] - b[0], d[1] - b[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4];
  const t = ((b[0] - a[0]) * s[1] - (b[1] - a[1]) * s[0]) / den; return [a[0] + t * r[0], a[1] + t * r[1]];
};
function inv3(H) {
  const [a, b, c, d, e, f, g, h, i] = H, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C; if (Math.abs(det) < 1e-18) return null;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}
/** Least-squares homography lattice (u,v) -> image (x,y) from n >= 4 correspondences (normal equations of the DLT, image coords scaled for conditioning). */
function fitH(pairs, S) {
  const N = 8, M = Array.from({ length: N }, () => new Float64Array(N + 1));
  for (const { u, v, x, y } of pairs) {
    const X = x / S, Y = y / S;
    for (const [row, rhs] of [[[u, v, 1, 0, 0, 0, -X * u, -X * v], X], [[0, 0, 0, u, v, 1, -Y * u, -Y * v], Y]]) {
      for (let r = 0; r < N; r++) { for (let c = 0; c < N; c++) M[r][c] += row[r] * row[c]; M[r][N] += row[r] * rhs; }
    }
  }
  for (let c = 0; c < N; c++) {   // gaussian elimination with partial pivoting
    let p = c; for (let r = c + 1; r < N; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-10) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < N; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= N; k++) M[r][k] -= f * M[c][k]; }
  }
  const h = new Array(N);
  for (let r = N - 1; r >= 0; r--) { let s = M[r][N]; for (let k = r + 1; k < N; k++) s -= M[r][k] * h[k]; h[r] = s / M[r][r]; }
  // undo the image scaling: x = S * (h0 u + h1 v + h2) / (h6 u + h7 v + 1)
  return [h[0] * S, h[1] * S, h[2] * S, h[3] * S, h[4] * S, h[5] * S, h[6], h[7], 1];
}
const wOf = (H, u, v) => H[6] * u + H[7] * v + H[8];
/** A cell's quad is only valid when all 4 corners lie on the SAME side of the homography's horizon (same sign of w, none ~0) and map to finite image points;
 * otherwise the projection flips across infinity and the 'quad' is nonsense (GPT review t976u). Returns null for such cells. */
export function cellQuad(H, i, j, hs, side = 0) {
  const c = [[i - hs, j - hs], [i + hs, j - hs], [i + hs, j + hs], [i - hs, j + hs]], ws = c.map(([u, v]) => wOf(H, u, v)), w0 = Math.max(Math.abs(H[2]), Math.abs(H[5]), 1) * 1e-9;
  if (!ws.every((w) => Number.isFinite(w) && Math.abs(w) > w0) || !(ws.every((w) => w > 0) || ws.every((w) => w < 0))) return null;
  if (side && ws[0] * side < 0) return null;   // t976u r6: optional required side of the horizon (+1 / -1); a cell wholly beyond the horizon has all-negative w and is not on the grid's side
  const q = c.map(([u, v]) => applyH(H, u, v)); if (!q.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) return null;
  return orderQuad(q);
}
const sideOf = (q) => Math.sqrt(Math.abs(polyArea(q)));

/** cands: finder candidates [{quad, score, ...}] best first. Returns {H, members:[{k,i,j,resid}], cells:[{i,j,quad,member (index into cands or -1)}], rms} or null. */
export function completeLattice(cands, width, height, options = {}) {
  const o = { ...LATTICE_DEFAULTS, ...options }, S = Math.max(width, height), hs = o.latticeHalf;
  if (cands.length < o.minInliers) return null;
  const cs = cands.map((c) => centreOf(c.quad)); let best = null;
  const assign = (H, Hinv, tol) => {
    const byCell = new Map();
    cands.forEach((c, k) => {
      const [u, v] = applyH(Hinv, cs[k][0], cs[k][1]), i = Math.round(u), j = Math.round(v), resid = Math.hypot(u - i, v - j); if (resid > tol) return;
      const cq = cellQuad(H, i, j, hs); if (!cq) return; const ratio = sideOf(c.quad) / (sideOf(cq) || 1); if (ratio < o.sizeLo || ratio > o.sizeHi) return;
      const key = i + ',' + j, cur = byCell.get(key); if (!cur || c.score > cands[cur.k].score) byCell.set(key, { k, i, j, resid });
    });
    // t976u r6b: ONE consistent projective side. A member whose cell lies on the other side of the horizon is not a member; the side is the one holding more members (ties: higher score sum, then +1). Deterministic.
    const all = [...byCell.values()], tally = { 1: [0, 0], '-1': [0, 0] };
    const sides = all.map((m) => Math.sign(wOf(H, m.i, m.j)));   // kept OUT of the member objects (the members returned stay byte-identical to round 5)
    all.forEach((m, n) => { const t = tally[sides[n]]; if (t) { t[0]++; t[1] += cands[m.k].score; } });
    const side = tally[1][0] > tally['-1'][0] || (tally[1][0] === tally['-1'][0] && tally[1][1] >= tally['-1'][1]) ? 1 : -1;
    const keep = all.filter((m, n) => sides[n] === side); Object.defineProperty(keep, 'side', { value: side, enumerable: false }); return keep;
  };
  for (let si = 0; si < Math.min(o.maxSeeds, cands.length); si++) {
    const q = cands[si].quad; let H = solveHomography([[-hs, -hs], [hs, -hs], [hs, hs], [-hs, hs]], orderQuad(q)); if (!H) continue;
    // the seed's own cell is (0,0); orderQuad gives TL,TR,BR,BL like the lattice corners
    let mem = [], rms = Infinity;
    for (let it = 0; it < 4; it++) {
      const Hinv = inv3(H); if (!Hinv) { mem = []; break; }
      mem = assign(H, Hinv, o.tol * (it === 0 ? 0.7 : 1)); if (mem.length < 4) break;
      const nH = fitH(mem.map((m) => ({ u: m.i, v: m.j, x: cs[m.k][0], y: cs[m.k][1] })), S); if (!nH) { mem = []; break; }
      H = nH;
    }
    const Hinv = inv3(H); if (!Hinv || mem.length < o.minInliers) continue;
    mem = assign(H, Hinv, o.tol); if (mem.length < o.minInliers) continue;
    rms = Math.sqrt(mem.reduce((s, m) => s + m.resid * m.resid, 0) / mem.length);
    const quality = mem.reduce((s, m) => s + 0.5 + cands[m.k].score, 0) - 8 * rms;   // many consistent members, tight fit, strong quads
    const act = mem.reduce((a, m) => a + (cands[m.k].activity ?? Infinity), 0) / mem.length;   // candidates without an appearance cue (tests, other finders) are not gated
    if (act >= o.minActivity && rms <= o.rmsMax && (!best || quality > best.quality)) best = { H, mem, rms, quality, side: mem.side };
  }
  if (!best) return null;
  const { H, mem, rms, side } = best, is = mem.map((m) => m.i), js = mem.map((m) => m.j), byCell = new Map(mem.map((m) => [m.i + ',' + m.j, m.k]));
  const m0 = [Math.min(...is), Math.max(...is), Math.min(...js), Math.max(...js)], ext = Math.max(0, Math.min(3, Math.floor(Number(o.extend) || 0)));   // extend: whole rings, at most 3
  const cells = [], mx = width * o.edgeMargin, my = height * o.edgeMargin, inImg = (quad) => quad.every(([x, y]) => x >= -mx && x <= width + mx && y >= -my && y <= height + my);
  // bound the scan BEFORE the loops: a bad fit can put member coordinates far apart; a grid of sleeves has at most maxCells cells.
  // t976u r6 review: the INTERIOR (member extent) is bounded on its own; ring cells are then added nearest-first up to maxCells, so a cap smaller than the extended window keeps interior + nearest ring cells.
  // An absurd REQUEST (extend > 10) is refused outright (not clamped); anything 4..10 is clamped to 3 rings. The ring scan is at most (extent + 6)^2 positions, so there is no unbounded loop.
  const ex = Math.max(0, Number(o.extend) || 0);
  if (!m0.every(Number.isFinite) || ex > 10 || (m0[1] - m0[0] + 1) * (m0[3] - m0[2] + 1) > 4 * o.maxCells) return null;
  for (let j = m0[2]; j <= m0[3]; j++) for (let i = m0[0]; i <= m0[1]; i++) {
    const quad = cellQuad(H, i, j, hs); if (!quad || !inImg(quad)) continue;
    cells.push({ i, j, quad, member: byCell.has(i + ',' + j) ? byCell.get(i + ',' + j) : -1 });
  }
  if (cells.length > o.maxCells) return null;
  // t976u r6: extension rings (a whole row/column where the finder produced NO member). Each ring cell must lie inside the image, look like cover art (the same activity test the members passed; a floor or rug is not proposed),
  // and the total stays <= maxCells (nearest rings first, then row-major: deterministic). The interior cells above are untouched, so extend 0 is exactly the round-5 behaviour.
  if (ext > 0 && typeof o.probe === 'function') {   // a ring cell needs a PASSING activity probe; with no probe there is no evidence of cover art, so no ring cell is added (finder.js supplies one)
    const ring = [];   // ring cells must lie on the same side of the horizon as the members
    for (let j = m0[2] - ext; j <= m0[3] + ext; j++) for (let i = m0[0] - ext; i <= m0[1] + ext; i++) {
      if (i >= m0[0] && i <= m0[1] && j >= m0[2] && j <= m0[3]) continue;
      ring.push({ i, j, d: Math.max(m0[0] - i, i - m0[1], m0[2] - j, j - m0[3]) });
    }
    ring.sort((a, b) => a.d - b.d || a.j - b.j || a.i - b.i);
    for (const r of ring) {
      if (cells.length >= o.maxCells) break;
      const quad = cellQuad(H, r.i, r.j, hs, side); if (!quad || !inImg(quad)) continue;
      if (!(o.probe(quad) >= (o.extendActivity ?? o.minActivity))) continue;
      cells.push({ i: r.i, j: r.j, quad, member: -1, ring: r.d });
    }
  }
  return { H, members: mem, cells, rms };
}
