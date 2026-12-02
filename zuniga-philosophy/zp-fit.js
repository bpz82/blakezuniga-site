/*
 * Zuniga Philosophy landing (Blake t619u, preview only). OWNS: the one-screen layout + the pad's camera framing + the resize
 * decision. PURE (no three.js, no DOM): checks import this file directly and zp-landing.js uses the same functions.
 * fitLayout({w,h}): copy + Apply sizes (-> CSS vars), heroH = what remains. (padFit / padTitleSizes: check-side, checks/t640u-zp-fit-checkside.mjs.)
 * padFitPoints / fitDistance / pitchFit (t640u): the camera ORBITS the pad (zp-orbit.js), so the pad is framed at every
 * idle-spin yaw and its distance grows with the dragged pitch so it never leaves the hero. resizePlan(): what a size change needs.
 */
import { padSpec, PAD_SCALE } from './zp-entrance.js';

export const HOME_L = 118.54696740515774; // = zp-scene.js HOME_L (zp-fit stays three-free, so it cannot import it)
export const PAD_K = HOME_L * 0.16 * 0.27 * PAD_SCALE; // world units per pad inch (= zp-landing.js k)
export const FOV = 36;
export const ELEV = 0.11; // camera looks slightly down so the floor glow reads
export const FIT_NDC = { x: 0.9, y: 0.88, yTop: 0.9, yBot: -0.92 }; // the pad's window in the hero (NDC)
export const MIN_HERO_FRAC = 0.38;

// Title printed on the pad's page (inches on the 8.5 x 11.75 sheet); ZUNIGA spans mainWidthFrac of the width, PHILOSOPHY is subScale x that size.
export const PAD_TITLE = {
  family: "'ZP Mission Pad'", // canvas family = the explicitly loaded FontFace (zp-font.js)
  familyName: 'ZP Mission Pad',
  main: 'ZUNIGA',
  sub: 'PHILOSOPHY',
  mainWidthFrac: 0.75,
  subScale: 0.45,
  mainBaselineIn: 3.05, // below the 0.9 in binding
  subGapEm: 0.42, // ZUNIGA baseline -> PHILOSOPHY cap top, in ZUNIGA ems
  ink: '#2a221d',
  inkAlpha: 0.86, // the blue rules show through like print
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r2 = (v) => Math.round(v * 100) / 100;
export const avgEm = (perChar) => (s) => s.length * perChar;

// greedy word wrap -> number of lines for text at fontPx inside maxW px (emWidth(str) -> width in em)
export function lineCount(text, fontPx, maxW, emWidth) {
  const words = text.split(' ');
  let lines = 1, cur = '';
  for (const wd of words) {
    const next = cur ? cur + ' ' + wd : wd;
    if (cur && emWidth(next) * fontPx > maxW) { lines++; cur = wd; } else cur = next;
  }
  return lines;
}

export const COPY_TITLE = 'Most Songwriters Are Avid Readers.';
export const COPY_LINES = [
  'Gain access to Blake’s personal book notes.',
  '2521 highlights from almost 40 books.',
  'Philosophy, biographies, and autobiographies of the musicians and philosophers who inspire Blake’s music.',
  // t697u/t698u (Blake, Dec 2 2026): closing line was 'The source material.'
  'A truly unique data set, and ever growing.',
];
export const APPLY_LABEL = 'Apply for Access';

export function fitLayout(vp, metrics) {
  const w = vp.w, h = vp.h;
  const zun = (metrics && metrics.zuniga) || avgEm(0.56);
  const tim = (metrics && metrics.times) || avgEm(0.5);
  const short = h < 720;
  const copyFont = r2(clamp(Math.min(h * 0.0235, w * 0.05), 15, 21));
  const titleFont = r2(clamp(Math.min(h * 0.04, w * 0.062), 20, 40));
  const lineH = short ? 1.22 : 1.32; // tighter line spacing on short screens
  const titleLH = 1.08;
  const lineGap = r2(copyFont * (short ? 0.22 : 0.4)); // between copy lines
  const titleGap = r2(copyFont * (short ? 0.45 : 0.7)); // under the heading
  const copyTop = short ? -8 : -14; // negative margin-top: the copy is pulled up under the pad (t640u)
  const buttonFont = r2(clamp(copyFont * 0.95, 16, 19));
  const buttonH = Math.max(44, Math.round(buttonFont * 2.6));
  const buttonGap = short ? 12 : 20; // copy -> button
  const bottomPad = Math.round(clamp(h * 0.025, 12, 32));
  const copyW = Math.min(760, w - 32) - 8; // #zp-copy width minus its 4 px side padding
  const titleLines = lineCount(COPY_TITLE, titleFont, copyW, zun);
  const lineLines = COPY_LINES.map((s) => lineCount(s, copyFont, copyW, tim));
  const copyH = copyTop + titleLines * titleFont * titleLH + titleGap
    + lineLines.reduce((n, l) => n + l * copyFont * lineH, 0) + (COPY_LINES.length - 1) * lineGap;
  const rest = copyH + buttonGap + buttonH + bottomPad;
  const heroH = Math.max(Math.round(h * MIN_HERO_FRAC), Math.floor(h - rest));
  const totalH = heroH + rest;
  const buttonBottom = heroH + copyH + buttonGap + buttonH;
  return {
    w, h, short, copyFont, titleFont, lineH, titleLH, lineGap, titleGap, copyTop, buttonFont, buttonH, buttonGap, bottomPad,
    copyW, titleLines, lineLines, copyH: r2(copyH), heroH, totalH: r2(totalH), buttonBottom: r2(buttonBottom),
  };
}

// CSS custom properties the page sets on <html> from fitLayout (zp-landing.css reads them, clamp() defaults without JS)
export function layoutVars(L) {
  return {
    '--zp-copy-fs': L.copyFont + 'px',
    '--zp-title-fs': L.titleFont + 'px',
    '--zp-line-lh': String(L.lineH),
    '--zp-title-lh': String(L.titleLH),
    '--zp-line-gap': L.lineGap + 'px',
    '--zp-title-gap': L.titleGap + 'px',
    '--zp-copy-top': L.copyTop + 'px',
    '--zp-btn-fs': L.buttonFont + 'px',
    '--zp-btn-h': L.buttonH + 'px',
    '--zp-btn-gap': L.buttonGap + 'px',
    '--zp-bottom': L.bottomPad + 'px',
  };
}

/* ---------- pad geometry + camera fit (three.js-compatible maths: Euler XYZ, PerspectiveCamera.lookAt) ---------- */
export function eulerXYZ(x, y, z) {
  const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  return [[c * e, -c * f, d], [af + be * d, ae - bf * d, -b * c], [bf - ae * d, be + af * d, a * c]];
}
export const mul = (m, p) => [m[0][0] * p[0] + m[0][1] * p[1] + m[0][2] * p[2], m[1][0] * p[0] + m[1][1] * p[1] + m[1][2] * p[2], m[2][0] * p[0] + m[2][1] * p[1] + m[2][2] * p[2]];

// pad-local corner points (body + glued binding), in world units
export function padLocalCorners(k) {
  const s = padSpec(), b = s.binding;
  const W = s.width * k, H = s.height * k, T = s.thickness * k;
  const bw = W + 2 * b.overhang * k, bh = b.height * k, bt = b.thickness * k, by = H / 2 - bh / 2 + 0.02 * k;
  const pts = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    pts.push([sx * W / 2, sy * H / 2, sz * T / 2]);
    pts.push([sx * bw / 2, by + sy * bh / 2, sz * bt / 2]);
  }
  return pts;
}

// world points the camera must keep in frame (t640u): the pad is fixed, the camera orbits it (zp-orbit.js), so every idle-spin
// yaw is the pad's pose turned about the vertical axis through its centre (24 steps of 15 deg), 1.02 overshoot, +-float
export function padFitPoints(k, padY) {
  const s = padSpec(), pose = s.pose, m = eulerXYZ(pose.tiltX, pose.tiltY, pose.tiltZ);
  const local = padLocalCorners(k), floatY = HOME_L * 0.16 * 0.025, out = [];
  for (let i = 0; i < 24; i++) {
    const c = Math.cos((i * Math.PI) / 12), sn = Math.sin((i * Math.PI) / 12);
    for (const p of local) {
      const q = mul(m, [p[0] * 1.02, p[1] * 1.02, p[2] * 1.02]), x = q[0] * c + q[2] * sn, z = -q[0] * sn + q[2] * c;
      out.push([x, padY + q[1] + floatY, z], [x, padY + q[1] - floatY, z]);
    }
  }
  return out;
}

export function makeCamera(target, dist, aspect, elev = ELEV) {
  const pos = [target[0], target[1] + Math.sin(elev) * dist, target[2] + Math.cos(elev) * dist];
  let f = [target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]];
  const fl = Math.hypot(...f); f = f.map((v) => v / fl);
  let r = [-f[2], 0, f[0]]; // f x up(0,1,0)
  const rl = Math.hypot(...r); r = r.map((v) => v / rl);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const ty = Math.tan((FOV * Math.PI) / 360);
  return {
    pos,
    project(p) {
      const v = [p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]];
      const z = v[0] * f[0] + v[1] * f[1] + v[2] * f[2];
      return { x: (v[0] * r[0] + v[1] * r[1] + v[2] * r[2]) / (z * ty * aspect), y: (v[0] * u[0] + v[1] * u[1] + v[2] * u[2]) / (z * ty), z };
    },
  };
}

// how a camera sees points: NDC y range, widest |x|, nearest depth
function extentOf(cam, points) {
  let lo = Infinity, hi = -Infinity, ax = 0, zmin = Infinity;
  for (const p of points) { const q = cam.project(p); lo = Math.min(lo, q.y); hi = Math.max(hi, q.y); ax = Math.max(ax, Math.abs(q.x)); zmin = Math.min(zmin, q.z); }
  return { lo, hi, ax, zmin };
}
const inWindow = (e) => e.zmin > 0 && e.ax <= FIT_NDC.x && e.hi <= FIT_NDC.yTop + 1e-4 && e.lo >= FIT_NDC.yBot - 1e-4;

export function fitDistance(points, aspect) {
  const lo3 = [Infinity, Infinity, Infinity], hi3 = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let i = 0; i < 3; i++) { lo3[i] = Math.min(lo3[i], p[i]); hi3[i] = Math.max(hi3[i], p[i]); }
  const target = lo3.map((v, i) => (v + hi3[i]) / 2);
  // t621u: asymmetric vertical window (air above, little below); the target slides along y to centre the pad in it
  const extent = (d) => { const cam = makeCamera(target, d, aspect); return { ...extentOf(cam, points), z: cam.project(target).z }; };
  const ty = Math.tan((FOV * Math.PI) / 360), mid = (FIT_NDC.yTop + FIT_NDC.yBot) / 2;
  const center = [target[0], target[1], target[2]];
  const fits = (d) => {
    target[1] = center[1];
    for (let i = 0; i < 6; i++) { const e = extent(d); target[1] += ((e.lo + e.hi) / 2 - mid) * e.z * ty; }
    return inWindow(extent(d));
  };
  let lo = 20, hi = 4000;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
  fits(hi);
  return { target: target.slice(), dist: hi };
}

// t640u: camera distance for a dragged pitch p (rad) so the pad's every-yaw silhouette stays in the window around the fixed orbit
// target. Table of least distances (0.1 rad steps over pMin..pMax, +1.5% of the growth for the interpolation), as a ratio to the rest fit (>= 1).
export function pitchFit(points, target, aspect, pMin, pMax, rest) {
  const fits = (d, p) => inWindow(extentOf(makeCamera(target, d, aspect, p), points));
  const n = Math.max(1, Math.round((pMax - pMin) / 0.1)), tab = [];
  for (let j = 0; j <= n; j++) {
    let lo = 20, hi = 4000;
    for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (fits(m, pMin + (j * (pMax - pMin)) / n)) hi = m; else lo = m; }
    tab.push(hi);
  }
  const at = (p) => { const x = Math.min(n, Math.max(0, ((p - pMin) / (pMax - pMin)) * n)), j = Math.min(n - 1, Math.floor(x)); return tab[j] + (tab[j + 1] - tab[j]) * (x - j); };
  const base = at(ELEV);
  return (p) => rest * Math.max(1, 1 + (at(p) / base - 1) * 1.015); // relative to the rest pose, so rest stays the tight fit
}

// t640u: what a change of a measured box (CSS px: the page's main box for layout, the hero for the canvas) requires. Boxes within
// SIZE_EPS_PX of the last applied one are ignored (sub-pixel / scrollbar jitter); anything else is applied ONCE (the page coalesces
// to one per frame) and the canvas is re-rendered in the same frame (render: true), because setSize clears the drawing buffer.
export const SIZE_EPS_PX = 2;
export function resizePlan(prev, next) {
  const no = { layout: false, refit: false, size: false, render: false };
  if (!next || !(next.w > 0) || !(next.h > 0)) return no;
  if (prev && Math.abs(next.w - prev.w) <= SIZE_EPS_PX && Math.abs(next.h - prev.h) <= SIZE_EPS_PX) return no;
  return { layout: true, refit: true, size: true, render: true };
}
