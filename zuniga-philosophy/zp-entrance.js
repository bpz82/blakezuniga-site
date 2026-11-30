/*
 * Zuniga Philosophy landing (Blake t560u, preview only): PURE entrance timing + legal pad spec.
 * No three.js, no DOM: Node checks (checks/t560u-zp-landing.mjs) import this file directly.
 *
 * Entrance: (a) the 3D ZUNIGA / PHILOSOPHY title pops up (scale 0.85 -> 1 with a gentle easeOutBack overshoot,
 * opacity fade-in, slight rise), then (b) the yellow legal pad pops up the same way, starting PAD_START_MS
 * (0.35 s before the title finishes). prefers-reduced-motion: no pop / overshoot / rise / float, both fade in
 * together within REDUCED_FADE_MS and land on the identical final pose.
 *
 * entranceState(tMs, { reduced }) -> { title: { opacity, scale, y }, pad: { opacity, scale, y }, done }
 *   opacity 0..1, scale (1 = final), y = rise offset as a fraction of the object's rise distance
 *   (-1 = fully lowered, 0 = final). The builder multiplies y by its own world-unit rise.
 * floatOffset(tMs, { reduced }) -> { y, rx } idle float after landing, normalized (-1..1); 0 when reduced.
 */

export const TITLE_START_MS = 0;
export const TITLE_DUR_MS = 900;
export const PAD_START_MS = TITLE_START_MS + TITLE_DUR_MS - 350; // right after: 0.35 s before the title lands
export const PAD_DUR_MS = 900;
export const ENTRANCE_END_MS = PAD_START_MS + PAD_DUR_MS;
export const REDUCED_FADE_MS = 180;
export const SCALE_FROM = 0.85;
export const OVERSHOOT = 1.70158; // standard easeOutBack constant: peak scale ~1.015 with the 0.85 -> 1 range
export const OPACITY_SPAN = 0.7; // opacity reaches 1 at 70% of each pop
export const FLOAT_PERIOD_MS = 5200;
export const FLOAT_RAMP_MS = 900;
// t577u (Blake): smaller title + pad (fractions of the pass-1 sizes: title size L*0.16, pad 0.27 world units / inch)
export const TITLE_SCALE = 0.62;
export const PAD_SCALE = 0.68;
// t577u: the pad turns like the home guitar (index.html AMP9_SPIN, SENS_TOUCH / SENS_MOUSE, showYaw -= dx * s * 1.2, damp(12, dt))
export const SPIN = { radPerSec: 0.032, delayS: 3, easeS: 2, sensTouch: 0.0048, sensMouse: 0.0026, dragK: 1.2, damp: 12 };

const clamp01 = (u) => (u < 0 ? 0 : u > 1 ? 1 : u);
export const easeOutCubic = (u) => 1 - Math.pow(1 - clamp01(u), 3);
export function easeOutBack(u) {
  u = clamp01(u);
  const c1 = OVERSHOOT, c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

function pop(tMs, start, dur) {
  const u = clamp01((tMs - start) / dur);
  return {
    opacity: easeOutCubic(u / OPACITY_SPAN),
    scale: u >= 1 ? 1 : SCALE_FROM + (1 - SCALE_FROM) * easeOutBack(u),
    y: u >= 1 ? 0 : -(1 - easeOutCubic(u)),
  };
}

export function entranceState(tMs, opts) {
  const reduced = !!(opts && opts.reduced);
  const t = Number.isFinite(tMs) ? tMs : 0;
  if (reduced) {
    const o = clamp01(t / REDUCED_FADE_MS);
    const s = { opacity: o, scale: 1, y: 0 };
    return { title: { ...s }, pad: { ...s }, done: t >= REDUCED_FADE_MS };
  }
  return {
    title: pop(t, TITLE_START_MS, TITLE_DUR_MS),
    pad: pop(t, PAD_START_MS, PAD_DUR_MS),
    done: t >= ENTRANCE_END_MS,
  };
}

export function floatOffset(tMs, opts) {
  if (opts && opts.reduced) return { y: 0, rx: 0 };
  const since = tMs - ENTRANCE_END_MS;
  if (!(since > 0)) return { y: 0, rx: 0 };
  const ramp = easeOutCubic(since / FLOAT_RAMP_MS); // starts at 0 so the landing pose flows into the float
  const a = (since / FLOAT_PERIOD_MS) * Math.PI * 2;
  return { y: Math.sin(a) * ramp, rx: Math.sin(a + 1.1) * ramp };
}

/* Yellow legal pad, in inches (the builder scales to world units). Everything the 3D builder and the CSS fallback draw. */
export function padSpec() {
  const width = 8.5, height = 11.75; // paper sheet (letter-size legal pad)
  const ruledTop = 1.3, ruledBottom = 0.45, spacing = 0.34; // wide-ish legal ruling under the glued header
  const count = Math.floor((height - ruledTop - ruledBottom) / spacing) + 1;
  return {
    unit: 'in',
    width,
    height,
    thickness: 0.42, // stacked pages + backing board
    paper: { color: '#f7e36b', roughness: 0.92, metalness: 0 },
    edge: { color: '#efdf8e', lineColor: '#d8c46a', pages: 48 }, // stacked-pages edge stripes
    back: { color: '#8b7d66', roughness: 1 }, // chipboard backing
    ruled: { color: '#86b0dc', top: ruledTop, bottom: ruledBottom, spacing, count, widthIn: 0.018 },
    margin: { color: '#d63c35', x: 1.25, gap: 0.07, widthIn: 0.018 }, // red double vertical margin
    binding: { color: '#5b1e1c', height: 0.9, overhang: 0.06, thickness: 0.62, bevel: 0.07, roughness: 0.6 },
    pose: { tiltX: -0.2, tiltY: 0.14, tiltZ: -0.025 }, // radians: top leans back, turned a touch toward the camera
  };
}

/* Pad spin (pure). state = { t: seconds since the last drag / entrance end, yaw: target yaw in rad }. Mutates + returns state.
   Idle spin starts SPIN.delayS after t = 0, eased in over SPIN.easeS (smoothstep); reduced motion never idle-spins. */
export function spinStep(state, dt, opts) {
  if (opts && opts.reduced) return state;
  state.t += dt;
  if (state.t > SPIN.delayS) {
    const u = Math.min(1, (state.t - SPIN.delayS) / SPIN.easeS);
    state.yaw += dt * SPIN.radPerSec * u * u * (3 - 2 * u);
  }
  return state;
}
/* yaw change for a horizontal drag of dx px (touch / pen use the touch sensitivity) */
export function dragYaw(dx, pointerType) {
  return -dx * (pointerType === 'mouse' ? SPIN.sensMouse : SPIN.sensTouch) * SPIN.dragK;
}
export const dampK = (dt) => 1 - Math.exp(-SPIN.damp * dt);
