/*
 * Zuniga Philosophy landing (Blake t619u, preview only): PURE one-screen layout + pad camera fit. No three.js, no DOM:
 * checks/t619u-zp-one-screen.mjs imports this file directly and zp-landing.js uses the same functions on the page.
 *
 * fitLayout({w,h}, metrics?): copy + Apply sizes (-> CSS vars), word-wrapped copy height, heroH = what remains (>= 38% h).
 * padFit({heroW,heroH}, font): the camera fit zp-landing.js uses + on-screen cap heights of the printed title.
 */
import { padSpec, PAD_SCALE } from './zp-entrance.js';

export const HOME_L = 118.54696740515774; // same as zp-scene.js (index.html L)
export const PAD_K = HOME_L * 0.16 * 0.27 * PAD_SCALE; // world units per pad inch (zp-landing.js: k = size * 0.27 * PAD_SCALE)
export const FOV = 36;
export const ELEV = 0.11; // camera looks slightly down so the floor glow reads
export const FIT_NDC = { x: 0.9, y: 0.88, yTop: 0.9, yBot: -0.92 }; // t621u: yTop / yBot = the pad's vertical window in the hero (NDC)
export const MIN_HERO_FRAC = 0.38;

// Title printed on the pad's top page (inches on the 8.5 x 11.75 sheet). The page draws it in Zuniga Mission once the font
// has loaded; ZUNIGA spans mainWidthFrac of the page width, PHILOSOPHY is subScale x that font size.
export const PAD_TITLE = {
  family: "'ZP Mission Pad'", // canvas family = the explicitly loaded FontFace (zp-font.js, t621u); CSS keeps 'Zuniga Mission'
  familyName: 'ZP Mission Pad',
  main: 'ZUNIGA',
  sub: 'PHILOSOPHY',
  mainWidthFrac: 0.75,
  subScale: 0.45,
  mainBaselineIn: 3.05, // below the 0.9 in binding: caps start ~1.3 in from the top edge
  subGapEm: 0.42, // gap between the ZUNIGA baseline and the PHILOSOPHY cap top, in ZUNIGA ems
  ink: '#2a221d',
  inkAlpha: 0.86, // slightly transparent: the blue rules show through like print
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

export const COPY_TITLE = 'Gain Access to Blake’s Personal Notes:';
export const COPY_LINES = [
  '2521 highlights from almost 40 books.',
  'Philosophy, biographies, and autobiographies of the musicians and philosophers who inspire Blake’s music.',
  'The source material.',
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
  const copyTop = short ? 2 : 8;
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
function eulerXYZ(x, y, z) {
  const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  return [[c * e, -c * f, d], [af + be * d, ae - bf * d, -b * c], [bf - ae * d, be + af * d, a * c]];
}
const mul = (m, p) => [m[0][0] * p[0] + m[0][1] * p[1] + m[0][2] * p[2], m[1][0] * p[0] + m[1][1] * p[1] + m[1][2] * p[2], m[2][0] * p[0] + m[2][1] * p[1] + m[2][2] * p[2]];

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

// world points the camera must keep in frame: every idle-spin yaw (15 deg steps), 1.02 overshoot, +-float
export function padFitPoints(k, padY) {
  const s = padSpec(), pose = s.pose;
  const local = padLocalCorners(k), floatY = HOME_L * 0.16 * 0.025, out = [];
  for (let i = 0; i < 24; i++) {
    const m = eulerXYZ(pose.tiltX, pose.tiltY + (i * Math.PI) / 12, pose.tiltZ);
    for (const p of local) {
      const q = mul(m, [p[0] * 1.02, p[1] * 1.02, p[2] * 1.02]);
      out.push([q[0], padY + q[1] + floatY, q[2]], [q[0], padY + q[1] - floatY, q[2]]);
    }
  }
  return out;
}

export function makeCamera(target, dist, aspect) {
  const pos = [target[0], target[1] + Math.sin(ELEV) * dist, target[2] + Math.cos(ELEV) * dist];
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

export function fitDistance(points, aspect) {
  const lo3 = [Infinity, Infinity, Infinity], hi3 = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let i = 0; i < 3; i++) { lo3[i] = Math.min(lo3[i], p[i]); hi3[i] = Math.max(hi3[i], p[i]); }
  const target = lo3.map((v, i) => (v + hi3[i]) / 2);
  // t621u: asymmetric vertical window (air above, little below); the target slides along y to centre the pad in it
  const extent = (d) => {
    const cam = makeCamera(target, d, aspect);
    let lo = Infinity, hi = -Infinity, ax = 0, zmin = Infinity;
    for (const p of points) { const q = cam.project(p); lo = Math.min(lo, q.y); hi = Math.max(hi, q.y); ax = Math.max(ax, Math.abs(q.x)); zmin = Math.min(zmin, q.z); }
    return { lo, hi, ax, zmin, z: cam.project(target).z };
  };
  const ty = Math.tan((FOV * Math.PI) / 360), mid = (FIT_NDC.yTop + FIT_NDC.yBot) / 2;
  const center = [target[0], target[1], target[2]];
  const fits = (d) => {
    target[1] = center[1];
    for (let i = 0; i < 6; i++) { const e = extent(d); target[1] += ((e.lo + e.hi) / 2 - mid) * e.z * ty; }
    const e = extent(d);
    return e.zmin > 0 && e.ax <= FIT_NDC.x && e.hi <= FIT_NDC.yTop + 1e-4 && e.lo >= FIT_NDC.yBot - 1e-4;
  };
  let lo = 20, hi = 4000;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
  fits(hi);
  return { target: target.slice(), dist: hi };
}

// font size (inches) of the printed title lines; mainEm / subEm = advance widths in em of 'ZUNIGA' / 'PHILOSOPHY'
export function padTitleSizes(mainEm, subEm) {
  const s = padSpec(), T = PAD_TITLE;
  const mainIn = (s.width * T.mainWidthFrac) / mainEm, subIn = mainIn * T.subScale;
  return { mainIn, subIn, mainW: mainIn * mainEm, subW: subIn * subEm };
}

// on-screen layout of the pad at rest (yaw 0) for a hero of heroW x heroH px; capEm = cap height / em of the font
export function padFit(hero, fontM) {
  const k = PAD_K, s = padSpec(), padY = 14 + (s.height * k) / 2;
  const aspect = hero.heroW / hero.heroH;
  const { target, dist } = fitDistance(padFitPoints(k, padY), aspect);
  const cam = makeCamera(target, dist, aspect);
  const m = eulerXYZ(s.pose.tiltX, s.pose.tiltY, s.pose.tiltZ);
  const face = (xIn, yIn) => { const q = mul(m, [(xIn - s.width / 2) * k, (s.height / 2 - yIn) * k, (s.thickness * k) / 2]); return cam.project([q[0], padY + q[1], q[2]]); };
  const px = (a, b) => Math.hypot((a.x - b.x) * hero.heroW / 2, (a.y - b.y) * hero.heroH / 2);
  const out = { dist, target, pageH: px(face(s.width / 2, 0), face(s.width / 2, s.height)), pageW: px(face(0, s.height / 2), face(s.width, s.height / 2)) };
  if (fontM) {
    const z = padTitleSizes(fontM.mainEm, fontM.subEm), T = PAD_TITLE, cap = fontM.capEm;
    const mb = T.mainBaselineIn, sb = mb + T.subGapEm * z.mainIn + cap * z.subIn;
    out.titleIn = z;
    out.subBaselineIn = sb;
    out.mainCapPx = px(face(s.width / 2, mb), face(s.width / 2, mb - cap * z.mainIn));
    out.subCapPx = px(face(s.width / 2, sb), face(s.width / 2, sb - cap * z.subIn));
    out.titleTopIn = mb - cap * z.mainIn;
  }
  return out;
}
