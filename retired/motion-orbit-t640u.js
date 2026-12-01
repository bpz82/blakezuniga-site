/*
 * Shared motion module (Blake t640u): the home guitar's "show" orbit, extracted so every page that orbits an object moves
 * identically. PURE: no three, no DOM, no globals. Owns ONLY: drag -> yaw / pitch, idle spin, damped follow, camera offset.
 * It does not own the camera, the target, the radius or the render loop; the page does (so a throw in here is caught by the
 * page, which falls back to a static pose). Consumers: index.html (home guitar) and zuniga-philosophy/zp-landing.js (pad).
 * Numbers are the home's, unchanged: AMP9_SPIN 0.032 rad/s after a 3 s delay eased in over 2 s, SENS .0048 / .0026 x 1.2,
 * pitch clamp -1.35..1.45, damp(12). Camera ORBITS the object (yaw / pitch are the camera's), the object is never rotated.
 */
export const SENS_TOUCH = 0.0048, SENS_MOUSE = 0.0026;
export const DRAG_GAIN = 1.2;
export const PITCH_MIN = -1.35, PITCH_MAX = 1.45;
export const SPIN_DELAY_S = 3, DAMP_K = 12;
// home spin (window.__amp9Spin on the home: layout/camera.js mutates homeRadPerSec, so this object is shared, not copied)
export const SPIN = { homeRadPerSec: 0.032, amp8RadPerSec: 0.08, easeS: 2 };

const damp = (k, dt) => 1 - Math.exp(-k * dt);

// o.yaw / o.pitch = target angles, o.sYaw / o.sPitch = smoothed (rendered) angles, o.t = seconds since the last drag
export function createOrbit({ yaw = 0, pitch = 0 } = {}) {
  return { yaw, pitch, sYaw: yaw, sPitch: pitch, t: 0 };
}

// drag of (dx, dy) px: right turns the camera the guitar's way (yaw -= dx), restarts the spin clock
export function dragOrbit(o, dx, dy, touch) {
  const s = touch ? SENS_TOUCH : SENS_MOUSE;
  o.yaw -= dx * s * DRAG_GAIN;
  o.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, o.pitch + dy * s * DRAG_GAIN));
  o.t = 0;
  return o;
}

// one frame: idle spin (unless spinning === false: reduced motion / intro), then the smoothed angles follow the targets
export function stepOrbit(o, dt, opts) {
  const spinning = !opts || opts.spinning !== false;
  const rps = opts && opts.radPerSec != null ? opts.radPerSec : SPIN.homeRadPerSec;
  if (spinning) {
    o.t += dt;
    if (o.t > SPIN_DELAY_S) {
      const u = Math.min(1, (o.t - SPIN_DELAY_S) / SPIN.easeS);
      o.yaw += dt * rps * u * u * (3 - 2 * u);
    }
  }
  o.sYaw += (o.yaw - o.sYaw) * damp(DAMP_K, dt);
  o.sPitch += (o.pitch - o.sPitch) * damp(DAMP_K, dt);
  return o;
}

// camera position relative to the orbit centre at radius R
export function orbitOffset(o, R) {
  return { x: Math.sin(o.sYaw) * Math.cos(o.sPitch) * R, y: Math.sin(o.sPitch) * R, z: Math.cos(o.sYaw) * Math.cos(o.sPitch) * R };
}

// true once the smoothed angles have caught up with the targets (a page may stop its loop then)
export const orbitSettled = (o) => Math.abs(o.yaw - o.sYaw) < 1e-4 && Math.abs(o.pitch - o.sPitch) < 1e-4;
