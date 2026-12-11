// shared/vault-capture/finder.js : sleeve finder for the Vinyl Vault recognizer (t947u). Classical, on-device, no model, no network.
// Pipeline: downscale -> blur -> per-channel Sobel -> thin edges (NMS + hysteresis) -> edge-pixel chaining into straight segments merged into lines -> assemble quads from
// two near-parallel line pairs that cross at ~90 deg -> keep quads that look like a (perspective-distorted) square and whose sides have edge support
// (occluded sides are tolerated) -> non-max suppression. Returns candidates; the MATCHER (not this file) decides which are real sleeves,
// because a real sleeve embeds close to a catalog cover and a false quad does not.
import { downscaleToMax, orderQuad, polyArea, quadBBox, quadIoU } from './geometry.js';
import { completeLattice } from './lattice.js';

export const FINDER_DEFAULTS = Object.freeze({
  maxEdge: 480,            // analysis resolution (long edge)
  extraScales: Object.freeze([]), extraScaleWeight: 1, extraScaleOptions: Object.freeze({}),   // extra analysis long edges (multi-scale; chosen on DEV), the score weight of their quads, lighter options for them
  maxLines: 70,
  linkAngles: Object.freeze([0.2, 0.4]),  // edge pixels chain only if their gradient directions agree within ~11 deg (tight pass) / ~23 deg (loose pass)
  minSegPixels: 10, minSegLength: 12,
  ransacMinPixels: 24, ransacComps: 30, ransacLines: 4, ransacTrials: 40,   // peel straight runs off non-straight chains
  mergeAngle: 0.06, mergeDist: 2.5, gapFill: 4,   // collinear segments merge into one line (3.4 deg, 2.5 px); gaps up to 4 px are bridged
  minAreaFrac: 0.012, maxAreaFrac: 0.7,
  minAspect: 0.55, maxAspect: 1.8,
  minSideCoverage: 0.3, minMeanCoverage: 0.5,
  nmsIoU: 0.5, maxCandidates: 24, featureTop: 600,
  contrastFull: 28, activityFull: 14,   // appearance saturates at these (colour distance / gradient units)
  lattice: false,          // grid completion (t976u, lattice.js): when the quads form a grid of equal squares, return every lattice cell instead (true, or an options object for completeLattice)
  latticeSnap: true,       // false: a quad the finder already proposed keeps its own shape, the lattice only ADDS the cells nobody proposed
  latticeOthers: 0,        // ...plus this many best non-grid quads (0 = none)
});

function blur121(src, w, h) {   // separable [1 2 1]/4 on RGBA -> Float32 RGB planes
  const out = [new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h)], tmp = new Float32Array(w * h);
  for (let c = 0; c < 3; c++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = src[(y * w + Math.max(0, x - 1)) * 4 + c], b = src[(y * w + x) * 4 + c], d = src[(y * w + Math.min(w - 1, x + 1)) * 4 + c]; tmp[y * w + x] = (a + 2 * b + d) / 4; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[c][y * w + x] = (tmp[Math.max(0, y - 1) * w + x] + 2 * tmp[y * w + x] + tmp[Math.min(h - 1, y + 1) * w + x]) / 4;
  }
  return out;
}

function edgeMap(img, w, h) {
  const P = blur121(img.data, w, h), mag = new Float32Array(w * h), ang = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    let bm = 0, bgx = 0, bgy = 0;
    for (let c = 0; c < 3; c++) {
      const p = P[c], i = y * w + x;
      const gx = (p[i - w + 1] + 2 * p[i + 1] + p[i + w + 1]) - (p[i - w - 1] + 2 * p[i - 1] + p[i + w - 1]);
      const gy = (p[i + w - 1] + 2 * p[i + w] + p[i + w + 1]) - (p[i - w - 1] + 2 * p[i - w] + p[i - w + 1]);
      const m = gx * gx + gy * gy; if (m > bm) { bm = m; bgx = gx; bgy = gy; }
    }
    mag[y * w + x] = Math.sqrt(bm) / 4; ang[y * w + x] = Math.atan2(bgy, bgx);
  }
  // NMS along the gradient direction
  const nms = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, m = mag[i]; if (m < 2) continue;
    const dx = Math.round(Math.cos(ang[i])), dy = Math.round(Math.sin(ang[i]));
    if (m >= mag[i + dy * w + dx] && m >= mag[i - dy * w - dx]) nms[i] = m;
  }
  const vals = []; for (let i = 0; i < nms.length; i += 3) if (nms[i] > 0) vals.push(nms[i]);
  vals.sort((a, b) => a - b);
  // adaptive but bounded: a few huge edges (glare, printed text) must not raise the bar above what a moderate sleeve edge can reach
  const lo = Math.min(18, Math.max(6, vals[Math.floor(vals.length * 0.55)] || 6)), hi = Math.min(48, Math.max(lo * 1.8, vals[Math.floor(vals.length * 0.85)] || 12));
  // hysteresis (stack flood from strong)
  const keep = new Uint8Array(w * h), stack = [];
  for (let i = 0; i < nms.length; i++) if (nms[i] >= hi) { keep[i] = 1; stack.push(i); }
  while (stack.length) { const i = stack.pop(), x = i % w, y = (i / w) | 0; for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const xx = x + ox, yy = y + oy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (!keep[j] && nms[j] >= lo) { keep[j] = 1; stack.push(j); } } }
  return { mag: nms, raw: mag, ang, keep, hi };
}

// Edge-pixel chaining -> straight segments -> merged collinear lines. Replaces a Hough accumulator, whose peak suppression merged the
// near-parallel edges of stacked sleeves. Each returned line keeps an occupancy prefix-sum along its direction (`pre`), so coverage() can tell
// an occluded side (partly empty) from a missing one.
// One edge-pixel set -> a segment {th, rho, c, s, len, mx, my, t0, t1}, or null if it is too short or not straight.
function segFromPixels(pix, w, o) {
  let mx = 0, my = 0; for (const i of pix) { mx += i % w; my += (i / w) | 0; } mx /= pix.length; my /= pix.length;
  let sxx = 0, syy = 0, sxy = 0; for (const i of pix) { const ex = i % w - mx, ey = ((i / w) | 0) - my; sxx += ex * ex; syy += ey * ey; sxy += ex * ey; }
  const tr = sxx + syy, det = sxx * syy - sxy * sxy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det)), l1 = tr / 2 + disc, l2 = Math.max(0, tr / 2 - disc);
  const sd1 = Math.sqrt(l1 / pix.length), sd2 = Math.sqrt(l2 / pix.length), len = sd1 * Math.sqrt(12);   // uniform-length estimate of the extent
  if (len < o.minSegLength || sd2 > Math.max(1.1, 0.045 * len)) return null;                           // too short or not straight
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(ang), uy = Math.sin(ang);            // principal axis (line direction)
  let th = Math.atan2(ux, -uy); if (th < 0) th += Math.PI; if (th >= Math.PI) th -= Math.PI;             // normal angle in [0,pi)
  const c = Math.cos(th), s = Math.sin(th), rho = mx * c + my * s; let t0 = Infinity, t1 = -Infinity;
  for (const i of pix) { const t = (i % w - mx) * (-s) + (((i / w) | 0) - my) * c; if (t < t0) t0 = t; if (t > t1) t1 = t; }
  return { th, rho, c, s, len: t1 - t0, mx, my, tmid: 0, t0, t1 };
}
// Determinism note: sampling is seeded (fixed LCG); the trig (atan2/sin/cos/hypot) is the same as the pre-round-2 finder, and exact cross-engine bit-identity of it is not proven (nice-to-fix, tracked in finder-round2 notes).
// Deterministic RANSAC (fixed LCG, no Math.random: the recognizer must give the same answer twice) that peels up to o.ransacLines straight runs off one non-straight chain.
function splitStraight(pix, w, o, out) {
  let seed = (pix.length * 2654435761 + pix[0] * 40503) >>> 0; const rnd = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
  let rest = pix;
  for (let it = 0; it < o.ransacLines && rest.length >= o.minSegPixels; it++) {
    const stride = Math.max(1, Math.floor(rest.length / 250)), sub = []; for (let k = 0; k < rest.length; k += stride) sub.push(rest[k]);
    let bn = 0, bx = 0, by = 0, bnx = 0, bny = 0;
    for (let tr = 0; tr < o.ransacTrials; tr++) {
      const a = sub[rnd(sub.length)], b = sub[rnd(sub.length)], ax = a % w, ay = (a / w) | 0, dx = (b % w) - ax, dy = ((b / w) | 0) - ay, L = Math.hypot(dx, dy); if (L < 8) continue;
      const nx = -dy / L, ny = dx / L; let n = 0; for (const q of sub) if (Math.abs((q % w - ax) * nx + (((q / w) | 0) - ay) * ny) < 1.1) n++;
      if (n > bn) { bn = n; bx = ax; by = ay; bnx = nx; bny = ny; }
    }
    if (bn * stride < o.minSegPixels) break;
    const inl = [], oth = []; for (const q of rest) (Math.abs((q % w - bx) * bnx + (((q / w) | 0) - by) * bny) < 1.3 ? inl : oth).push(q);
    const tp = (q) => (q % w - bx) * bny - (((q / w) | 0) - by) * bnx; inl.sort((p, q) => tp(p) - tp(q));
    let run = [inl[0]]; const flush = () => { if (run.length >= o.minSegPixels) { const sg = segFromPixels(run, w, o); if (sg) out.push(sg); } };
    for (let k = 1; k < inl.length; k++) { if (tp(inl[k]) - tp(inl[k - 1]) > o.gapFill + 1) { flush(); run = []; } run.push(inl[k]); }
    flush(); rest = oth;
  }
}
function chainSegments(E, w, h, o, linkAngle) {
  const N = w * h, parent = new Int32Array(N).fill(-1);
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const angOK = (i, j) => { let d = Math.abs(E.ang[i] - E.ang[j]) % Math.PI; d = Math.min(d, Math.PI - d); return d < linkAngle; };
  for (let i = 0; i < N; i++) if (E.keep[i]) parent[i] = i;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!E.keep[i]) continue;
    for (const [dx, dy] of [[1, 0], [-1, 1], [0, 1], [1, 1]]) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx;
      if (E.keep[j] && angOK(i, j)) { const a = find(i), b = find(j); if (a !== b) parent[a] = b; }
    }
  }
  const comps = new Map();
  for (let i = 0; i < N; i++) if (E.keep[i]) { const r = find(i); let c = comps.get(r); if (!c) comps.set(r, c = []); c.push(i); }
  const segs = [], bad = [];
  for (const pix of comps.values()) { if (pix.length < o.minSegPixels) continue; const sg = segFromPixels(pix, w, o); if (sg) segs.push(sg); else if (pix.length >= o.ransacMinPixels) bad.push(pix); }
  // A chain that is not straight (a sleeve side fused with background texture, a neighbouring side or glare) is not thrown away: straight runs are peeled off it
  bad.sort((x, y) => y.length - x.length);
  for (const pix of bad.slice(0, o.ransacComps)) splitStraight(pix, w, o, segs);
  return segs;
}
function segmentLines(E, w, h, o) {
  // Two chaining passes: a TIGHT link angle keeps a sleeve side from fusing with the neighbouring side at a shared corner (a fused chain is not straight and
  // would be thrown away); a LOOSE one still chains the noisy gradient directions of blurred / JPEG'd / dim edges. Duplicates collapse in the merge below.
  // Back-compat: a scalar o.linkAngle (the pre-round-2 option) means ONE pass at that angle and wins over o.linkAngles. Only the first 3 passes are used (bounded work).
  const passes = typeof o.linkAngle === 'number' ? [o.linkAngle] : o.linkAngles.slice(0, 3);
  const segs = []; for (const la of passes) segs.push(...chainSegments(E, w, h, o, la));
  segs.sort((a, b) => b.len - a.len);
  const diag = Math.ceil(Math.hypot(w, h)), L = 2 * diag + 1, lines = [];
  const tOfPt = (ln, x, y) => (x - ln.px) * ln.dx + (y - ln.py) * ln.dy;
  for (const sg of segs) {
    let host = null;
    for (const ln of lines) {
      let da = Math.abs(sg.th - ln.theta); da = Math.min(da, Math.PI - da); if (da > o.mergeAngle) continue;
      const dist = Math.abs((sg.mx - ln.px) * ln.cos + (sg.my - ln.py) * ln.sin); if (dist > o.mergeDist) continue;
      host = ln; break;
    }
    if (!host) {
      if (lines.length >= o.maxLines) continue;
      host = { theta: sg.th, rho: sg.rho, cos: sg.c, sin: sg.s, dx: -sg.s, dy: sg.c, px: sg.rho * sg.c, py: sg.rho * sg.s, occ: new Uint8Array(L), total: 0, votes: 0 }; lines.push(host);
    }
    const ex = [sg.mx + (-sg.s) * sg.t0 - 0, sg.my + sg.c * sg.t0], ey = [sg.mx + (-sg.s) * sg.t1, sg.my + sg.c * sg.t1];   // endpoints of the segment
    let a = Math.round(tOfPt(host, ex[0], ex[1])) + diag, b = Math.round(tOfPt(host, ey[0], ey[1])) + diag; if (a > b) [a, b] = [b, a];
    for (let t = Math.max(0, a); t <= Math.min(L - 1, b); t++) host.occ[t] = 1; host.total += sg.len; host.votes = host.total;
  }
  for (const ln of lines) {   // dilate by gap tolerance, then prefix sums
    const d = new Uint8Array(L); for (let t = 0; t < L; t++) if (ln.occ[t]) for (let k = -o.gapFill; k <= o.gapFill; k++) if (t + k >= 0 && t + k < L) d[t + k] = 1;
    ln.pre = new Int32Array(L + 1); for (let t = 0; t < L; t++) ln.pre[t + 1] = ln.pre[t] + d[t]; ln.occ = null;
  }
  lines.sort((a, b) => b.total - a.total);
  return { lines, diag };
}
const tOf = (ln, p, diag) => (p[0] - ln.px) * ln.dx + (p[1] - ln.py) * ln.dy + diag;
function coverage(ln, pa, pb, diag) {
  let a = tOf(ln, pa, diag), b = tOf(ln, pb, diag); if (a > b) [a, b] = [b, a];
  const L = ln.pre.length - 1, i0 = Math.max(0, Math.floor(a)), i1 = Math.min(L, Math.ceil(b)); if (i1 <= i0) return 0;
  return (ln.pre[i1] - ln.pre[i0]) / Math.max(1, b - a);
}
function intersect(a, b) {
  const det = a.cos * b.sin - a.sin * b.cos; if (Math.abs(det) < 1e-3) return null;
  return [(a.rho * b.sin - a.sin * b.rho) / det, (a.cos * b.rho - a.rho * b.cos) / det];
}
const angBetween = (a, b) => { let d = Math.abs(a.theta - b.theta); d = Math.min(d, Math.PI - d); return d; };   // 0..pi/2 between line orientations

function assembleQuads(lines, diag, w, h, o) {
  const pairs = [];   // near-parallel line pairs that are well separated
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const ang = angBetween(lines[i], lines[j]); if (ang > 0.62) continue;   // < ~35 deg
    const sep = Math.abs(lines[i].rho - (Math.cos(lines[i].theta - lines[j].theta) >= 0 ? lines[j].rho : -lines[j].rho)); if (sep < Math.min(w, h) * 0.07) continue;
    pairs.push([i, j]);
  }
  const out = [], area = w * h;
  for (let p = 0; p < pairs.length; p++) for (let q = p + 1; q < pairs.length; q++) {
    const [a, b] = pairs[p], [c, d] = pairs[q]; if (a === c || a === d || b === c || b === d) continue;
    const A = lines[a], B = lines[b], C = lines[c], D = lines[d];
    const ac = angBetween(A, C), ad = angBetween(A, D), bc = angBetween(B, C), bd = angBetween(B, D);
    if (Math.min(ac, ad, bc, bd) < 0.96 || Math.max(ac, ad, bc, bd) > Math.PI / 2 + 1e-6) continue;   // cross at 55..90 deg
    const pts = [intersect(A, C), intersect(A, D), intersect(B, D), intersect(B, C)]; if (pts.some((x) => !x)) continue;
    const sides = [[A, pts[0], pts[1]], [D, pts[1], pts[2]], [B, pts[2], pts[3]], [C, pts[3], pts[0]]];
    const mx = w * 0.06, my = h * 0.06; if (pts.some((x) => x[0] < -mx || x[0] > w + mx || x[1] < -my || x[1] > h + my)) continue;
    const ar = polyArea(pts); const aa = Math.abs(ar); if (aa < o.minAreaFrac * area || aa > o.maxAreaFrac * area) continue;
    const len = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]), s0 = len(pts[0], pts[1]), s1 = len(pts[1], pts[2]), s2 = len(pts[2], pts[3]), s3 = len(pts[3], pts[0]);
    const asp = ((s0 + s2) / 2) / ((s1 + s3) / 2); if (asp < o.minAspect || asp > o.maxAspect) continue;
    if (Math.max(s0, s2) / Math.min(s0, s2) > 1.9 || Math.max(s1, s3) / Math.min(s1, s3) > 1.9) continue;
    // convexity: all cross products same sign
    let pos = 0; for (let k = 0; k < 4; k++) { const u = pts[k], v = pts[(k + 1) % 4], z = pts[(k + 2) % 4]; if ((v[0] - u[0]) * (z[1] - v[1]) - (v[1] - u[1]) * (z[0] - v[0]) > 0) pos++; } if (pos !== 0 && pos !== 4) continue;
    const cov = sides.map(([ln, u, v]) => coverage(ln, u, v, diag)).sort((x, y) => y - x);
    if (cov[2] < o.minSideCoverage || (cov[0] + cov[1] + cov[2] + cov[3]) / 4 < o.minMeanCoverage * 0.8) continue;
    const meanTop3 = (cov[0] + cov[1] + cov[2]) / 3, support = (cov[0] + cov[1] + cov[2] + 0.5 * cov[3]) / 3.5;
    if (meanTop3 < o.minMeanCoverage) continue;
    const squareness = 1 - Math.min(1, Math.abs(Math.log(asp)) * 1.2);
    out.push({ quad: orderQuad(pts), score: support * (0.6 + 0.4 * squareness) * (0.7 + 0.3 * Math.min(1, aa / (area * 0.08))), support, cov });
  }
  // three-sided completion: a sleeve whose 4th side is hidden under another sleeve/object. Two near-parallel sides (A,B) + one crossing side (C);
  // the missing side is placed assuming a square (side along A,B = distance between A and B along C), tried on both sides of C.
  for (const [a, b] of pairs) for (let c = 0; c < lines.length; c++) {
    if (c === a || c === b) continue;
    const A = lines[a], B = lines[b], C = lines[c], ac = angBetween(A, C), bc = angBetween(B, C);
    if (Math.min(ac, bc) < 0.96 || Math.max(ac, bc) > Math.PI / 2 + 1e-6) continue;
    const pa = intersect(A, C), pb = intersect(B, C); if (!pa || !pb) continue;
    const base = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]); if (base < Math.min(w, h) * 0.1) continue;
    const covA0 = 0, covC = coverage(C, pa, pb, diag); if (covC < o.minMeanCoverage) continue;
    const ua = [-A.sin, A.cos], ub = [-B.sin, B.cos];
    for (const sg of [1, -1]) {
      // direction of A/B oriented consistently (both unit vectors point the same way along the sides)
      const flip = ua[0] * ub[0] + ua[1] * ub[1] < 0 ? -1 : 1, sa = sg, sb = sg * flip;
      const qa = [pa[0] + ua[0] * base * sa, pa[1] + ua[1] * base * sa], qb = [pb[0] + ub[0] * base * sb, pb[1] + ub[1] * base * sb];
      const covA = coverage(A, pa, qa, diag), covB = coverage(B, pb, qb, diag); void covA0;
      if (covA < o.minMeanCoverage * 0.8 || covB < o.minMeanCoverage * 0.8) continue;
      const pts = [pa, qa, qb, pb]; const mx = w * 0.06, my = h * 0.06; if (pts.some((x) => x[0] < -mx || x[0] > w + mx || x[1] < -my || x[1] > h + my)) continue;
      const aa = Math.abs(polyArea(pts)); if (aa < o.minAreaFrac * area || aa > o.maxAreaFrac * area) continue;
      let pos = 0; for (let k = 0; k < 4; k++) { const u = pts[k], v = pts[(k + 1) % 4], z = pts[(k + 2) % 4]; if ((v[0] - u[0]) * (z[1] - v[1]) - (v[1] - u[1]) * (z[0] - v[0]) > 0) pos++; } if (pos !== 0 && pos !== 4) continue;
      const lenA = Math.hypot(qa[0] - pa[0], qa[1] - pa[1]), lenB = Math.hypot(qb[0] - pb[0], qb[1] - pb[1]); if (Math.max(lenA, lenB) / Math.min(lenA, lenB) > 1.6) continue;
      const support = (covA + covB + covC) / 3.5;
      out.push({ quad: orderQuad(pts), score: support * 0.85 * (0.7 + 0.3 * Math.min(1, aa / (area * 0.08))), support, cov: [covA, covB, covC, 0], threeSided: true });
    }
  }
  return out;
}

// Cheap appearance cues that separate a real sleeve from an empty grid cell (tiles, shelf boards, crate slats):
// contrast = colour step across the sides (inside vs just outside); activity = mean edge strength inside the quad (cover art is busy).
function quadFeatures(small, raw, w, h, quad) {
  const px = (x, y, c) => { x = Math.max(0, Math.min(w - 1, Math.round(x))); y = Math.max(0, Math.min(h - 1, Math.round(y))); return small.data[(y * w + x) * 4 + c]; };
  const avg = (x, y) => [0, 1, 2].map((c) => (px(x, y, c) + px(x - 1, y, c) + px(x + 1, y, c) + px(x, y - 1, c) + px(x, y + 1, c)) / 5);
  const cx = quad.reduce((s, p) => s + p[0], 0) / 4, cy = quad.reduce((s, p) => s + p[1], 0) / 4, cont = [];
  for (let i = 0; i < 4; i++) {
    const a = quad[i], b = quad[(i + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; let nx = -dy / L, ny = dx / L;
    if ((cx - a[0]) * nx + (cy - a[1]) * ny < 0) { nx = -nx; ny = -ny; }
    let sum = 0; const K = 7;
    for (let k = 0; k < K; k++) { const t = 0.12 + 0.76 * (k + 0.5) / K, x = a[0] + dx * t, y = a[1] + dy * t, I = avg(x + nx * 4, y + ny * 4), O = avg(x - nx * 4, y - ny * 4); sum += Math.hypot(I[0] - O[0], I[1] - O[1], I[2] - O[2]); }
    cont.push(sum / K);
  }
  cont.sort((u, v) => v - u);
  let act = 0, n = 0;
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
    const u = 0.15 + 0.7 * (i + 0.5) / 7, v = 0.15 + 0.7 * (j + 0.5) / 7;
    const x = (1 - v) * ((1 - u) * quad[0][0] + u * quad[1][0]) + v * ((1 - u) * quad[3][0] + u * quad[2][0]), y = (1 - v) * ((1 - u) * quad[0][1] + u * quad[1][1]) + v * ((1 - u) * quad[3][1] + u * quad[2][1]);
    let m = 0; for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const xx = Math.max(0, Math.min(w - 1, Math.round(x + ox))), yy = Math.max(0, Math.min(h - 1, Math.round(y + oy))); m = Math.max(m, raw[yy * w + xx]); }
    act += m; n++;
  }
  return { contrast: (cont[0] + cont[1] + cont[2]) / 3, activity: act / n };
}

// one analysis scale: quads (scored, appearance-reranked) in ORIGINAL pixel coordinates, before non-max suppression
function proposeAtScale(img, o, maxEdge) {
  const ds = downscaleToMax(img, maxEdge), scale = ds.scale, w = ds.img.width, h = ds.img.height;
  const small = { data: new Uint8ClampedArray(ds.img.data), width: w, height: h };
  { // dim photos: stretch so the bright end sits near 200 (edges are measured in absolute gradient units)
    const hist = new Uint32Array(256); for (let i = 0; i < small.data.length; i += 16) hist[(small.data[i] + small.data[i + 1] + small.data[i + 2]) / 3 | 0]++;
    let tot = 0; for (const v of hist) tot += v; let acc = 0, p99 = 255; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= tot * 0.99) { p99 = v; break; } }
    const gain = Math.min(4, Math.max(1, 190 / Math.max(30, p99)));
    if (gain > 1.05) for (let i = 0; i < small.data.length; i++) if ((i & 3) !== 3) small.data[i] = small.data[i] * gain;
  }
  const E = edgeMap(small, w, h), { lines, diag } = segmentLines(E, w, h, o);
  if (o.debugOut) Object.assign(o.debugOut, { lines, scale, w, h, edgePixels: E.keep.reduce((a, v) => a + v, 0), hi: E.hi, keep: E.keep, nms: E.mag, coverage: (ln, pa, pb) => coverage(ln, pa, pb, diag) });
  let cands = assembleQuads(lines, diag, w, h, o).sort((a, b) => b.score - a.score).slice(0, o.featureTop);
  for (const c of cands) {   // re-rank by appearance: flat grid cells lose, busy/contrasting quads win
    const f = quadFeatures(small, E.raw, w, h, c.quad); c.contrast = f.contrast; c.activity = f.activity;
    c.look = Math.max(0.05, Math.min(1, Math.max(f.contrast / o.contrastFull, f.activity / o.activityFull)));
    c.score *= c.look;
  }
  const look = (quad) => { const f = quadFeatures(small, E.raw, w, h, quad.map(([x, y]) => [x * scale, y * scale])); return { contrast: f.contrast, activity: f.activity, look: Math.max(0.05, Math.min(1, Math.max(f.contrast / o.contrastFull, f.activity / o.activityFull))) }; };
  return { scale, look, cands: cands.map((c) => ({ quad: c.quad.map(([x, y]) => [x / scale, y / scale]), score: c.score, support: c.support, contrast: c.contrast, activity: c.activity, look: c.look })) };
}

/** img: {data RGBA, width, height}. Returns candidate quads in ORIGINAL pixel coordinates, best first.
 * Multi-scale: the edge/line pass runs at maxEdge and at every extra long edge in o.extraScales (a finer scale catches small sleeves whose sides
 * are too short at maxEdge); quads from all scales go through one non-max suppression, so a sleeve found at two scales is reported once. */
export function findSleeveCandidates(img, options = {}) {
  const o = { ...FINDER_DEFAULTS, ...options };
  const scales = [o.maxEdge, ...(o.extraScales || [])];
  // NMS grid step: round 2 sampled in the PRIMARY scale's analysis pixels with step 3. Map that to original pixels via the primary scale factor
  // (scale = 1 when the photo is <= maxEdge, so small photos keep round 2's step 3), so single-scale output equals round 2 for any photo size.
  const primary = proposeAtScale(img, o, o.maxEdge), step = 3 / primary.scale;
  const cands = scales.flatMap((m, si) => (si ? proposeAtScale(img, { ...o, ...o.extraScaleOptions, debugOut: null }, m).cands.map((c) => ({ ...c, score: c.score * o.extraScaleWeight })) : primary.cands)).sort((a, b) => b.score - a.score);
  const kept = [];
  for (const c of cands) {
    const bb = quadBBox(c.quad); let dup = false;
    for (const k of kept) {
      const kb = k._bb, ix = Math.min(bb[2], kb[2]) - Math.max(bb[0], kb[0]), iy = Math.min(bb[3], kb[3]) - Math.max(bb[1], kb[1]);
      if (ix <= 0 || iy <= 0) continue; const ba = (bb[2] - bb[0]) * (bb[3] - bb[1]), ka = (kb[2] - kb[0]) * (kb[3] - kb[1]);
      if (ix * iy / (ba + ka - ix * iy) < o.nmsIoU * 0.6) continue;
      if (quadIoU(c.quad, k.quad, step) >= o.nmsIoU) { dup = true; break; }
    }
    if (!dup) { c._bb = bb; kept.push(c); if (kept.length >= o.maxCandidates) break; }
  }
  const plain = kept.map(({ _bb, ...c }) => c);
  if (!o.lattice) return plain;
  // grid completion: snap the quads to one lattice, add the cells nobody proposed (glare, a dark or worn sleeve), drop quads that are not on the grid
  const L = completeLattice(plain, img.width, img.height, { ...(o.lattice === true ? {} : o.lattice), probe: (quad) => primary.look(quad).activity }); if (!L) return plain;   // probe: the cover-art activity of a ring cell (lattice extend, t976u r6)
  const memberScore = plain.filter((_, k) => L.members.some((m) => m.k === k)).map((c) => c.score).sort((x, y) => x - y), mid = memberScore[memberScore.length >> 1] || 0.3;
  const cells = L.cells.map((c) => {
    const base = c.member >= 0 ? plain[c.member] : null, f = base || primary.look(c.quad);
    return { quad: base && o.latticeSnap === false ? base.quad : c.quad, score: base ? base.score : 0.5 * mid * f.look, support: base ? base.support : 0, contrast: f.contrast, activity: f.activity, look: f.look, lattice: [c.i, c.j], proposed: !base, ...(c.ring ? { ring: true } : {}) };   // ring: true only on an EXTENSION-ring cell (t976u r7; lattice.js cell.ring = ring distance >= 1); members and interior gap cells keep the round-6 shape byte for byte
  });
  const others = plain.filter((c) => !cells.some((k) => quadIoU(c.quad, k.quad, step) >= 0.2)).slice(0, o.latticeOthers);
  return [...cells, ...others].sort((a, b) => b.score - a.score).slice(0, o.maxCandidates);   // grid completion never returns more than the caller asked for (GPT review t976u)
}
