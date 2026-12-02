// shared/orbit.js (t640u step 8; PLAN F2, H5). Pure maths: no DOM, no THREE, no globals.
// Owner of: the guitar's home orbit numbers (GUITAR_ORBIT), the home camera (HOME_CAMERA), the orbit-position formula
// (orbitPosition) and the orbit state machine (createOrbit: drag, idle spin, damping, hold / release).
// The maths is the old index.html inline code (f13fb07 :2733-2738, :2837, :2897, :2905-2909, :3224-3228, :3288-3290) moved
// here with the same operations in the same order, so the camera is bit-for-bit where it was (checks/t640u-orbit-shared.mjs).
import { damp } from './math.js';

// sensTouch / sensMouse: Blake t689u (12:31 PM ET Dec 2) "turn down the sensitivity 2 or 3 notches ... the actual look around":
// 0.6x the old .0048 / .0026. The home orbit drag, the walker look (index.html SENS_TOUCH / SENS_MOUSE) and ZP read these.
export const GUITAR_ORBIT = Object.freeze({ radPerSec: .032, delayS: 3, easeS: 2, sensTouch: .00288, sensMouse: .00156,
  dragK: 1.2, damp: 12, pitch: Object.freeze({ min: -1.35, max: 1.45 }), frame: 'camera' });
export const HOME_CAMERA = Object.freeze({ fov: 38, near: 2, far: 2000, yaw: 0.6, pitch: 0.55 });

// Camera position on a sphere of radius R round centre c ({x, y, z}): yaw about +y from +z, pitch up from the horizon.
export function orbitPosition(c, yaw, pitch, R) {
  return { x: c.x + Math.sin(yaw) * Math.cos(pitch) * R, y: c.y + Math.sin(pitch) * R, z: c.z + Math.cos(yaw) * Math.cos(pitch) * R };
}

// createOrbit(cfg, { yaw, pitch }): one orbit's state.
//   cfg is read on every call (not copied), so a caller may hand in getters (index.html: radPerSec / easeS read its AMP9_SPIN object live).
//   drag(dx, dy, pointerType)  pointerType 'mouse' uses sensMouse; anything else ('touch', 'pen') uses sensTouch. Yaw goes
//                              against dx, pitch with dy (clamped to cfg.pitch), and the idle timer restarts (t = 0).
//   step(dt, { reduced, paused })  paused: the idle timer and spin do not advance (damping still runs). Otherwise t += dt and,
//                              after delayS, the spin eases in over easeS (smoothstep) up to radPerSec. reduced: no spin (t still
//                              counts). Then the view angles (sYaw / sPitch) damp toward the targets (yaw / pitch) at cfg.damp.
//   hold()   parks the idle timer (t = -1e9): no spin until release() or a drag.
//   release()  t = delayS: the spin starts its ease-in now.
//   wake()   t = 0 (the idle delay starts again); snap(): view angles jump to the targets.
//   set(yaw, pitch)  targets AND view angles jump there.
//   get t / yaw / pitch (targets) / sYaw / sPitch (damped view angles).
// frame: 'object' flips the yaw sign (drag and spin) so a rotated OBJECT turns the way the camera-orbited guitar appears to.
// pitch: null = left / right only (drag ignores dy; pitch stays where it was set).
export function createOrbit(cfg, init = {}) {
  let yaw = init.yaw != null ? init.yaw : 0, pitch = init.pitch != null ? init.pitch : 0;
  let sYaw = yaw, sPitch = pitch, t = 0;
  const sign = () => (cfg.frame === 'object' ? -1 : 1);
  return {
    drag(dx, dy, pointerType) {
      const s = pointerType === 'mouse' ? cfg.sensMouse : cfg.sensTouch;
      yaw -= sign() * dx * s * cfg.dragK;
      if (cfg.pitch) pitch = Math.max(cfg.pitch.min, Math.min(cfg.pitch.max, pitch + dy * s * cfg.dragK));
      t = 0;
    },
    step(dt, { reduced = false, paused = false } = {}) {
      if (!paused) {
        t += dt;
        if (t > cfg.delayS) { const u = Math.min(1, (t - cfg.delayS) / cfg.easeS); if (!reduced) yaw += sign() * dt * cfg.radPerSec * u * u * (3 - 2 * u); }
      }
      const a = damp(cfg.damp, dt);
      sYaw += (yaw - sYaw) * a; sPitch += (pitch - sPitch) * a;
    },
    hold() { t = -1e9; },
    release() { t = cfg.delayS; },
    wake() { t = 0; },
    snap() { sYaw = yaw; sPitch = pitch; },
    set(y, p) { yaw = sYaw = y; pitch = sPitch = p; },
    get t() { return t; },
    get yaw() { return yaw; },
    get pitch() { return pitch; },
    get sYaw() { return sYaw; },
    get sPitch() { return sPitch; },
  };
}
