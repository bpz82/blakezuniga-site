// tools/vv-capture/gen-synthetic.mjs : INTERIM SYNTHETIC shelf-photo generator (t947u stage 1). NOT real photos. Seeded + reproducible.
// Composites the repo's 111 cover files (the TEST QUERIES; they are never indexed) into phone-style shelf photos: 1-8 sleeves, in-plane rotation up to 25 deg
// plus perspective tilt, stacks/overlaps, occluders (hand, book, disc, price tag), dim/warm/uneven light, glare, blur, sensor noise, JPEG artefacts, varied backgrounds.
// Ground truth (record id + quad TL,TR,BR,BL in photo px + visible fraction) goes in the manifest. Half the photos are split=test, half split=dev (never tune on test).
// Usage: node tools/vv-capture/gen-synthetic.mjs [--out <dir>] [--photos 200] [--seed 947] [--plan-only] [--manifest <file>]
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { solveHomography, polyArea, quadBBox } from '../../shared/vault-capture/geometry.js';

const HERE = dirname(fileURLToPath(import.meta.url)), REPO = join(HERE, '../..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const flag = (k) => process.argv.includes('--' + k);
export const PHOTO_W = 1008, PHOTO_H = 1344;     // the size the app will process (a 3024x4032 phone photo is 3x this)
export const GEN_VERSION = 't947u-synth-v1';

export function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = (rng, a, b) => a + (b - a) * rng();
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const gauss = (rng) => { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const r1 = (x) => Math.round(x * 10) / 10;

// ---------- layout planning (cheap: geometry + visibility masks only) ----------
function projectSquare(rng, cx, cy, side, tiltMax) {
  const rz = R(rng, -25, 25) * Math.PI / 180, rx = R(rng, -tiltMax, tiltMax) * Math.PI / 180, ry = R(rng, -tiltMax, tiltMax) * Math.PI / 180;
  const asp = R(rng, 0.97, 1.03), f = PHOTO_W * 1.3;
  const cz = Math.cos(rz), sz = Math.sin(rz), cxr = Math.cos(rx), sxr = Math.sin(rx), cyr = Math.cos(ry), syr = Math.sin(ry);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
    let x = a * side / 2 * asp, y = b * side / 2, z = 0, t;
    t = y * cxr - z * sxr; z = y * sxr + z * cxr; y = t;            // tilt about x
    t = x * cyr + z * syr; z = -x * syr + z * cyr; x = t;           // tilt about y
    t = x * cz - y * sz; y = x * sz + y * cz; x = t;                // in-plane rotation
    const k = f / (f + z); return [cx + x * k, cy + y * k];
  });
}

function rasterQuad(q, fn) {   // calls fn(px,py,u,v) for pixels inside the quad (unit coords u,v in [0,1])
  const H = solveHomography(q, [[0, 0], [1, 0], [1, 1], [0, 1]]); if (!H) return;
  const [x0, y0, x1, y1] = quadBBox(q);
  for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(PHOTO_H - 1, Math.ceil(y1)); y++) for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(PHOTO_W - 1, Math.ceil(x1)); x++) {
    const w = H[6] * (x + 0.5) + H[7] * (y + 0.5) + 1, u = (H[0] * (x + 0.5) + H[1] * (y + 0.5) + H[2]) / w, v = (H[3] * (x + 0.5) + H[4] * (y + 0.5) + H[5]) / w;
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) fn(x, y, u, v);
  }
}

function makeOccluder(rng, target) {   // an object placed so it overlaps the target sleeve's edge/corner
  const kind = pick(rng, ['finger', 'finger', 'book', 'disc', 'tag', 'hand']);
  const [bx0, by0, bx1, by1] = quadBBox(target), cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2, s = Math.max(bx1 - bx0, by1 - by0);
  const edge = rng() * Math.PI * 2, ex = cx + Math.cos(edge) * s * 0.5, ey = cy + Math.sin(edge) * s * 0.5;
  const ang = edge + Math.PI + R(rng, -0.5, 0.5);
  const o = { kind, x: ex, y: ey, ang, hue: R(rng, 0, 1), skin: pick(rng, [[224, 172, 140], [198, 134, 100], [141, 85, 60], [255, 219, 190]]) };
  if (kind === 'finger') { o.len = s * R(rng, 0.45, 0.8); o.wid = s * R(rng, 0.09, 0.14); }
  else if (kind === 'hand') { o.len = s * R(rng, 0.5, 0.8); o.wid = s * R(rng, 0.28, 0.4); }
  else if (kind === 'book') { o.len = s * R(rng, 0.4, 0.7); o.wid = s * R(rng, 0.2, 0.35); }
  else if (kind === 'disc') { o.len = o.wid = s * R(rng, 0.25, 0.4); }
  else { o.len = s * R(rng, 0.12, 0.2); o.wid = s * R(rng, 0.06, 0.12); }
  return o;
}
// signed distance (negative inside) of the occluder in photo px
function occSD(o, x, y) {
  const dx = x - o.x, dy = y - o.y, c = Math.cos(-o.ang), s = Math.sin(-o.ang), lx = dx * c - dy * s + 0, ly = dx * s + dy * c;
  if (o.kind === 'disc') return Math.hypot(x - (o.x + Math.cos(o.ang) * o.len * 0.2), y - (o.y + Math.sin(o.ang) * o.len * 0.2)) - o.len / 2;
  const hl = o.len / 2, hw = o.wid / 2, px = lx - hl, qx = Math.abs(px) - hl, qy = Math.abs(ly) - hw, rr = o.kind === 'finger' ? hw : o.kind === 'hand' ? hw * 0.5 : 2;
  return Math.hypot(Math.max(qx + rr, 0), Math.max(qy + rr, 0)) + Math.min(Math.max(qx + rr, qy + rr), 0) - rr;
}

function planPhoto(rng, deck) {
  const N = pick(rng, [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 8, 8]);
  for (let attempt = 0; attempt < 60; attempt++) {
    const n = attempt < 40 ? N : Math.max(1, N - 1 - (attempt - 40) / 5 | 0);
    const mode = n === 1 ? 'single' : pick(rng, ['grid', 'grid', 'stack', 'stack', 'scatter']);
    const ids = []; for (let i = 0; i < n; i++) ids.push(deck.next());
    const quads = [], tiltMax = pick(rng, [8, 15, 25, 25]);
    if (mode === 'single') { const s = R(rng, 0.5, 0.85) * PHOTO_W; quads.push(projectSquare(rng, PHOTO_W * R(rng, 0.42, 0.58), PHOTO_H * R(rng, 0.38, 0.55), s, tiltMax)); }
    else if (mode === 'grid') {
      const cols = n <= 2 ? n : n <= 4 ? 2 : n <= 6 ? 3 : 4, rows = Math.ceil(n / cols), gap = R(rng, 0.02, 0.1);
      const s = Math.min(PHOTO_W * 0.92 / (cols * (1 + gap)), PHOTO_H * 0.9 / (rows * (1 + gap))) * R(rng, 0.85, 1);
      const ox = PHOTO_W / 2 - (cols * s * (1 + gap)) / 2 + s * (1 + gap) / 2, oy = PHOTO_H / 2 - (rows * s * (1 + gap)) / 2 + s * (1 + gap) / 2;
      for (let i = 0; i < n; i++) quads.push(projectSquare(rng, ox + (i % cols) * s * (1 + gap) + R(rng, -0.04, 0.04) * s, oy + Math.floor(i / cols) * s * (1 + gap) + R(rng, -0.04, 0.04) * s, s * R(rng, 0.92, 1.05), tiltMax));
    } else if (mode === 'stack') {
      const vertical = rng() < 0.5, s = (vertical ? PHOTO_W * R(rng, 0.45, 0.65) : PHOTO_W * 0.45 / Math.max(1, n * 0.45)) * 1, step = s * R(rng, 0.72, 0.86);
      const sc = Math.min(s, vertical ? PHOTO_H * 0.9 / (1 + (n - 1) * 0.8) : PHOTO_W * 0.9 / (1 + (n - 1) * 0.8));
      const sx = PHOTO_W / 2 - (vertical ? 0 : (n - 1) * sc * 0.8 / 2), sy = PHOTO_H / 2 - (vertical ? (n - 1) * sc * 0.8 / 2 : 0);
      for (let i = 0; i < n; i++) quads.push(projectSquare(rng, sx + (vertical ? R(rng, -0.1, 0.1) * sc : i * Math.min(step, sc * 0.82)), sy + (vertical ? i * Math.min(step, sc * 0.82) : R(rng, -0.1, 0.1) * sc), sc * R(rng, 0.95, 1.05), tiltMax));
    } else {
      const s0 = PHOTO_W * clamp(0.55 / Math.sqrt(n), 0.2, 0.5);
      for (let i = 0; i < n; i++) quads.push(projectSquare(rng, PHOTO_W * R(rng, 0.22, 0.78), PHOTO_H * R(rng, 0.18, 0.82), s0 * R(rng, 0.85, 1.1), tiltMax));
    }
    // occluders (35% of photos get one or two)
    const occ = []; if (rng() < 0.35) for (let i = 0, k = 1 + (rng() < 0.3 ? 1 : 0); i < k; i++) occ.push(makeOccluder(rng, quads[Math.floor(rng() * quads.length)]));
    // visibility: later sleeves on top; occluders on top of everything
    const ids16 = new Int16Array(PHOTO_W * PHOTO_H).fill(-2), full = new Array(n).fill(0);
    quads.forEach((q, k) => { if (polyArea(q) <= 0) full[k] = -1; rasterQuad(q, (x, y) => { ids16[y * PHOTO_W + x] = k; full[k]++; }); });
    const quadPx = quads.map((q) => Math.abs(polyArea(q)));
    const covered = new Array(n).fill(0);
    const bb = occ.map((o) => { const r = o.len + o.wid; return [Math.max(0, o.x - r), Math.max(0, o.y - r), Math.min(PHOTO_W - 1, o.x + r), Math.min(PHOTO_H - 1, o.y + r)]; });
    occ.forEach((o, oi) => { const [x0, y0, x1, y1] = bb[oi]; for (let y = y0 | 0; y <= y1; y++) for (let x = x0 | 0; x <= x1; x++) if (occSD(o, x + 0.5, y + 0.5) < 0) { const k = ids16[y * PHOTO_W + x]; if (k >= 0) covered[k]++; ids16[y * PHOTO_W + x] = -1; } });
    const vis = new Array(n).fill(0); for (let i = 0; i < ids16.length; i++) if (ids16[i] >= 0) vis[ids16[i]]++;
    const fr = vis.map((v, k) => v / Math.max(1, quadPx[k]));
    const onPhoto = quads.map((q, k) => (quadPx[k] ? (full[k] + 0) / quadPx[k] : 0));
    const ok = fr.every((f, k) => f >= 0.7 && onPhoto[k] >= 0.92 && quadPx[k] > (0.19 * PHOTO_W) ** 2);   // sleeves at least ~190 px (a phone shot of <=8 covers)
    if (!ok) { deck.undo(n); continue; }
    return { mode, tiltMax, occ, sleeves: quads.map((q, k) => ({ recordId: ids[k], quad: q.map(([x, y]) => [r1(x), r1(y)]), visible: Math.round(fr[k] * 1000) / 1000 })) };
  }
  throw new Error('layout failed');
}

function makeDeck(rng, ids) {   // shuffled deck so every cover appears several times; undo returns drawn ids on rejected layouts
  let pile = [], drawn = [];
  const refill = () => { const a = ids.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } pile = pile.concat(a); };
  return { next() { if (pile.length < 12) refill(); const v = pile.shift(); drawn.push(v); return v; }, undo(n) { const back = drawn.splice(drawn.length - n, n); pile = back.concat(pile); } , commit() { drawn = []; } };
}

export function planAll(seed, nPhotos, recordIds) {
  const rng = mulberry32(seed), deck = makeDeck(mulberry32(seed ^ 0x9e3779b9), recordIds), photos = [];
  for (let i = 0; i < nPhotos; i++) {
    const prng = mulberry32((seed * 1000003 + i * 7919) >>> 0), plan = planPhoto(prng, deck); deck.commit();
    const style = { bg: pick(prng, ['wood', 'carpet', 'darkshelf', 'wall', 'crate', 'tile', 'concrete']), bgHue: prng(), gain: R(prng, 0.42, 1.08), warm: R(prng, 0, 1), gradAng: R(prng, 0, Math.PI * 2), gradAmt: R(prng, 0.05, 0.5),
      glare: prng() < 0.45, glareSleeve: Math.floor(prng() * plan.sleeves.length), glareAmt: R(prng, 0.35, 0.9), blur: prng() < 0.55 ? R(prng, 0.6, 2.4) : 0.3, noise: R(prng, 2, 14), jpegQ: Math.round(R(prng, 38, 82)), seed: Math.floor(prng() * 2 ** 31) };
    photos.push({ file: 'photo-' + String(i).padStart(3, '0') + '.jpg', index: i, split: i % 2 === 0 ? 'dev' : 'test', ...plan, style });
  }
  void rng; return photos;
}

// ---------- rendering ----------
function vnoise(w, h, cell, rng) {   // smooth value noise 0..1
  const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2, g = new Float32Array(gw * gh); for (let i = 0; i < g.length; i++) g[i] = rng();
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const gy = y / cell, y0 = gy | 0, fy = gy - y0, sy = fy * fy * (3 - 2 * fy); for (let x = 0; x < w; x++) { const gx = x / cell, x0 = gx | 0, fx = gx - x0, sx = fx * fx * (3 - 2 * fx);
    const a = g[y0 * gw + x0], b = g[y0 * gw + x0 + 1], c = g[(y0 + 1) * gw + x0], d = g[(y0 + 1) * gw + x0 + 1]; out[y * w + x] = (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy; } }
  return out;
}
function hsl(h, s, l) { const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h * 12) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0) * 255, f(8) * 255, f(4) * 255]; }

function renderBackground(style, W, H) {
  const rng = mulberry32(style.seed), px = new Float32Array(W * H * 3), n1 = vnoise(W, H, 90, rng), n2 = vnoise(W, H, 14, rng), n3 = vnoise(W, H, 3, rng);
  let base, f;
  switch (style.bg) {
    case 'wood': base = hsl(0.07 + style.bgHue * 0.04, 0.45, 0.32 + style.bgHue * 0.15); f = (x, y) => 0.75 + 0.5 * (0.5 + 0.5 * Math.sin(y * 0.09 + n1[y * W + x] * 14 + Math.sin(x * 0.004) * 3)) * 0.6 + 0.3 * n3[y * W + x]; break;
    case 'carpet': base = hsl(style.bgHue, 0.15, 0.4); f = (x, y) => 0.7 + 0.5 * n3[y * W + x] + 0.2 * n2[y * W + x]; break;
    case 'darkshelf': base = hsl(0.08, 0.2, 0.1 + style.bgHue * 0.08); f = (x, y) => 0.8 + 0.4 * n1[y * W + x] + 0.1 * n3[y * W + x] + (y % 330 < 6 ? 0.8 : 0); break;
    case 'wall': base = hsl(style.bgHue, 0.06, 0.72); f = (x, y) => 0.85 + 0.2 * n1[y * W + x] + 0.05 * n3[y * W + x]; break;
    case 'crate': base = hsl(style.bgHue, 0.3, 0.3); f = (x, y) => { const k = Math.floor(x / (6 + (Math.floor(x / 40) % 5) * 3)); return 0.4 + 0.9 * ((k * 2654435761 >>> 0) % 255) / 255 * 0.6 + 0.1 * n3[y * W + x]; }; break;
    case 'tile': base = hsl(style.bgHue, 0.1, 0.55); f = (x, y) => ((x % 220 < 5 || y % 220 < 5) ? 0.45 : 0.85) + 0.15 * n2[y * W + x] + 0.05 * n3[y * W + x]; break;
    default: base = hsl(0.1, 0.03, 0.5); f = (x, y) => 0.75 + 0.35 * n1[y * W + x] + 0.2 * n3[y * W + x]; break;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = f(x, y), o = (y * W + x) * 3; px[o] = base[0] * k; px[o + 1] = base[1] * k; px[o + 2] = base[2] * k; }
  return px;
}

async function loadCover(file, sidePx) {
  const { data } = await sharp(file).removeAlpha().resize(sidePx, sidePx, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  return { data, size: sidePx };   // RGB
}

function sampleCover(c, u, v, out) {
  const x = clamp(u * c.size - 0.5, 0, c.size - 1.001), y = clamp(v * c.size - 0.5, 0, c.size - 1.001), x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, s = c.size, d = c.data;
  for (let k = 0; k < 3; k++) out[k] = (d[(y0 * s + x0) * 3 + k] * (1 - fx) + d[(y0 * s + x0 + 1) * 3 + k] * fx) * (1 - fy) + (d[((y0 + 1) * s + x0) * 3 + k] * (1 - fx) + d[((y0 + 1) * s + x0 + 1) * 3 + k] * fx) * fy;
}

export async function renderPhoto(photo, coverFileById, outFile) {
  const W = PHOTO_W, H = PHOTO_H, st = photo.style, rng = mulberry32(st.seed), px = renderBackground(st, W, H), tmp = [0, 0, 0];
  const glareLayer = new Float32Array(W * H);
  for (let k = 0; k < photo.sleeves.length; k++) {
    const sl = photo.sleeves[k], q = sl.quad, side = Math.sqrt(Math.abs(polyArea(q)));
    const cover = await loadCover(coverFileById(sl.recordId), Math.max(64, Math.min(640, Math.round(side * 1.15)))), H0 = solveHomography(q, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    const bright = R(rng, 0.88, 1.08), gA = R(rng, 0, Math.PI * 2), gM = R(rng, 0.03, 0.2), edge = R(rng, 0.006, 0.012), edgeCol = pick(rng, [[235, 230, 215], [30, 30, 30], [210, 200, 180]]);
    // soft drop shadow under the sleeve (offset, local box blur approximated by gaussian falloff)
    const sh = [R(rng, 4, 14), R(rng, 6, 18)], [bx0, by0, bx1, by1] = quadBBox(q);
    for (let y = Math.max(0, by0 - 40 | 0); y < Math.min(H, by1 + 40); y++) for (let x = Math.max(0, bx0 - 40 | 0); x < Math.min(W, bx1 + 40); x++) {
      const ww = H0[6] * (x - sh[0] + 0.5) + H0[7] * (y - sh[1] + 0.5) + 1, u = (H0[0] * (x - sh[0] + 0.5) + H0[1] * (y - sh[1] + 0.5) + H0[2]) / ww, v = (H0[3] * (x - sh[0] + 0.5) + H0[4] * (y - sh[1] + 0.5) + H0[5]) / ww;
      const d = Math.min(u, 1 - u, v, 1 - v) * side; if (d < -14) continue; const a = 0.45 * clamp((d + 14) / 28, 0, 1), o = (y * W + x) * 3; px[o] *= 1 - a; px[o + 1] *= 1 - a; px[o + 2] *= 1 - a;
    }
    rasterQuad(q, (x, y, u, v) => {
      const o = (y * W + x) * 3, dEdge = Math.min(u, 1 - u, v, 1 - v), aa = clamp(dEdge * side, 0, 1);
      const shade = bright * (1 + gM * ((u - 0.5) * Math.cos(gA) + (v - 0.5) * Math.sin(gA)));
      if (dEdge < edge) { tmp[0] = edgeCol[0]; tmp[1] = edgeCol[1]; tmp[2] = edgeCol[2]; } else sampleCover(cover, (u - edge) / (1 - 2 * edge), (v - edge) / (1 - 2 * edge), tmp);
      for (let c = 0; c < 3; c++) px[o + c] = px[o + c] * (1 - aa) + clamp(tmp[c] * shade, 0, 255) * aa;
      if (st.glare && k === st.glareSleeve) glareLayer[y * W + x] = 1;
    });
  }
  // occluders
  for (const o of photo.occ) {
    const r = o.len + o.wid, x0 = Math.max(0, o.x - r) | 0, x1 = Math.min(W - 1, o.x + r) | 0, y0 = Math.max(0, o.y - r) | 0, y1 = Math.min(H - 1, o.y + r) | 0;
    const col = o.kind === 'finger' || o.kind === 'hand' ? o.skin : o.kind === 'book' ? hsl(o.hue, 0.5, 0.2) : o.kind === 'disc' ? [18, 18, 20] : [245, 240, 225];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const d = occSD(o, x + 0.5, y + 0.5); if (d > 0.5) continue; const a = clamp(0.5 - d, 0, 1), sh = o.kind === 'disc' ? (Math.hypot(x - o.x, y - o.y) < o.len * 0.12 ? 2.5 : 1) : 0.85 + 0.3 * clamp(-d / (o.wid / 2 + 1), 0, 1), p = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) px[p + c] = px[p + c] * (1 - a) + clamp(col[c] * sh, 0, 255) * a; }
  }
  // lighting: gain, warm tint, directional gradient, vignette, glare
  const tint = [1, 1 - 0.1 * st.warm, 1 - 0.38 * st.warm], gx = Math.cos(st.gradAng), gy = Math.sin(st.gradAng);
  let gcx = W / 2, gcy = H / 2; if (st.glare) { const q = photo.sleeves[st.glareSleeve].quad; gcx = q.reduce((s, p) => s + p[0], 0) / 4 + R(rng, -60, 60); gcy = q.reduce((s, p) => s + p[1], 0) / 4 + R(rng, -60, 60); }
  const gsx = R(rng, 60, 220), gsy = R(rng, 40, 160), gang = R(rng, 0, Math.PI);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 3, t = ((x / W - 0.5) * gx + (y / H - 0.5) * gy), vig = 1 - 0.35 * (((x / W - 0.5) ** 2 + (y / H - 0.5) ** 2) * 2), L = st.gain * (1 + st.gradAmt * t * 2) * vig;
    let add = 0; if (st.glare) { const dx = x - gcx, dy = y - gcy, c = Math.cos(gang), s = Math.sin(gang), a = (dx * c + dy * s) / gsx, b = (-dx * s + dy * c) / gsy; add = st.glareAmt * 230 * Math.exp(-(a * a + b * b)); }
    for (let c = 0; c < 3; c++) px[o + c] = clamp(px[o + c] * L * tint[c] + add, 0, 255);
  }
  void glareLayer;
  // blur + noise + jpeg
  const raw = Buffer.alloc(W * H * 3); for (let i = 0; i < raw.length; i++) raw[i] = px[i] + 0.5;
  let img = sharp(raw, { raw: { width: W, height: H, channels: 3 } }); if (st.blur > 0.3) img = img.blur(st.blur);
  const blurred = await img.raw().toBuffer(), nr = mulberry32(st.seed ^ 0x5bd1e995);
  for (let i = 0; i < blurred.length; i++) blurred[i] = clamp(blurred[i] + gauss(nr) * st.noise, 0, 255);
  const jpg = await sharp(blurred, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: st.jpegQ, chromaSubsampling: '4:2:0' }).toBuffer();
  if (outFile) writeFileSync(outFile, jpg);
  return jpg;
}

export function manifestHash(m) { return createHash('sha256').update(JSON.stringify({ v: m.version, seed: m.seed, w: m.width, h: m.height, photos: m.photos })).digest('hex'); }

export function buildManifest(seed, nPhotos, records) {
  const photos = planAll(seed, nPhotos, records.map((r) => r.id));
  const m = { label: 'INTERIM SYNTHETIC - not real photos', version: GEN_VERSION, seed, width: PHOTO_W, height: PHOTO_H, nPhotos, photos };
  m.manifestSha256 = manifestHash(m); return m;
}

// ---------- CLI ----------
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const seed = Number(arg('seed', 947)), nPhotos = Number(arg('photos', 200));
  const out = arg('out', join(HERE, '../../../cache/synthetic')), records = JSON.parse(readFileSync(join(REPO, 'apps/vinyl-vault/records.json'), 'utf8'));
  const man = buildManifest(seed, nPhotos, records), cover = new Map(records.map((r) => [r.id, join(REPO, 'apps/vinyl-vault', r.cover)]));
  mkdirSync(out, { recursive: true });
  const counts = {}; for (const p of man.photos) for (const s of p.sleeves) counts[s.recordId] = (counts[s.recordId] || 0) + 1;
  const vals = Object.values(counts); console.log('photos', man.photos.length, 'sleeves', vals.reduce((a, b) => a + b, 0), 'covers used', vals.length, 'per-cover min/max', Math.min(...vals), Math.max(...vals), 'manifest', man.manifestSha256.slice(0, 16));
  const mf = arg('manifest', join(HERE, 'synthetic-manifest.json')); writeFileSync(mf, JSON.stringify(man)); console.log('manifest ->', mf);
  if (!flag('plan-only')) {
    const t0 = Date.now(); let i = 0;
    const q = man.photos.slice(); await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) { const p = q.shift(); const jpg = await renderPhoto(p, (id) => cover.get(id), join(out, p.file)); p.imageSha256 = createHash('sha256').update(jpg).digest('hex'); if (++i % 20 === 0) console.log('rendered', i, ((Date.now() - t0) / 1000).toFixed(0) + 's'); } }));
    writeFileSync(join(out, 'manifest.json'), JSON.stringify(man)); console.log('images ->', out);
  }
}
