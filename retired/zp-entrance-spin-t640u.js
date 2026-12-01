/* RETIRED t640u (Blake: the notebook moves with the guitar via one shared module). The pad used to rotate the OBJECT with these;
   zuniga-philosophy/zp-landing.js now orbits the CAMERA with motion/orbit.js (createOrbit / dragOrbit / stepOrbit / orbitOffset).
   Kept verbatim, nothing imports it. Originally at the end of zuniga-philosophy/zp-entrance.js (t577u). */
// t577u: the pad turns like the home guitar (index.html AMP9_SPIN, SENS_TOUCH / SENS_MOUSE, showYaw -= dx * s * 1.2, damp(12, dt))
export const SPIN = { radPerSec: 0.032, delayS: 3, easeS: 2, sensTouch: 0.0048, sensMouse: 0.0026, dragK: 1.2, damp: 12 };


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
