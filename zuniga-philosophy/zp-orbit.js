/* Mirror of the home guitar's inline show-orbit (index.html lookBy ~2891-2896 and the show branch of the render loop ~3210-3214).
   Same numbers, same direction: the CAMERA orbits the object. WB-42 will replace this with one shared module used by both pages.
   Pure (no three, no DOM). o.yaw/pitch = targets, o.sYaw/sPitch = smoothed, o.t = s since the last drag. */
const SENS_TOUCH = .0048, SENS_MOUSE = .0026;
export const PITCH_MIN = -1.35, PITCH_MAX = 1.45;
const HOME_RAD_PER_SEC = 0.032, EASE_S = 2, DELAY_S = 3;
const damp = (k, dt) => 1 - Math.exp(-k * dt);

export const createOrbit = ({ yaw = 0, pitch = 0 } = {}) => ({ yaw, pitch, sYaw: yaw, sPitch: pitch, t: 0 });

export function dragOrbit(o, dx, dy, touch) {
  const s = touch ? SENS_TOUCH : SENS_MOUSE;
  o.yaw -= dx * s * 1.2;
  o.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, o.pitch + dy * s * 1.2));
  o.t = 0;
}

export function stepOrbit(o, dt, spinning) {
  if (spinning) {
    o.t += dt;
    if (o.t > DELAY_S) { const u = Math.min(1, (o.t - DELAY_S) / EASE_S); o.yaw += dt * HOME_RAD_PER_SEC * u * u * (3 - 2 * u); }
  }
  o.sYaw += (o.yaw - o.sYaw) * damp(12, dt);
  o.sPitch += (o.pitch - o.sPitch) * damp(12, dt);
}

export const orbitOffset = (o, R) => ({ x: Math.sin(o.sYaw) * Math.cos(o.sPitch) * R, y: Math.sin(o.sPitch) * R, z: Math.cos(o.sYaw) * Math.cos(o.sPitch) * R });
export const orbitSettled = (o) => Math.abs(o.yaw - o.sYaw) < 1e-4 && Math.abs(o.pitch - o.sPitch) < 1e-4;
