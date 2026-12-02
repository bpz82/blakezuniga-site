/* ZP notebook orbit (t640u step 12 adapter; step 13 = Decision 10, Blake 7:58 PM ET Dec 1 2026): an ADAPTER over shared/orbit.js, the
   guitar's home orbit. The CAMERA orbits the notebook with createOrbit({ ...GUITAR_ORBIT, frame: 'object' }) (CONFIG ONLY: the guitar's
   numbers, sensitivities, delay / ease, damping and pitch -1.35..1.45 unchanged) and orbitPosition for the camera offset.
   Why frame 'object': the home pivot sits 6 units in front of the guitar (index.html cz = bc.z + 6), so the guitar shifts on screen like
   a far object; the notebook sits ON its pivot, so with the plain camera-frame yaw it turned the other way on screen. frame 'object'
   mirrors the yaw sign of both drag and idle spin (shared/orbit.js :29, :34, :38, :45) so the notebook's drag and spin shift the
   screen the same way as the guitar's (checks/t640u-orbit-direction.mjs). Pitch is NOT nulled (pitch: null would drop vertical drag,
   shared/orbit.js :30, :39): the notebook keeps the guitar's vertical drag.
   zp-landing.js keeps its call shape (createOrbit / dragOrbit / stepOrbit / orbitOffset / orbitSettled / PITCH_MIN / PITCH_MAX) and its
   caught dynamic import. Pure (no three, no DOM). o.yaw/pitch = targets, o.sYaw/sPitch = smoothed, o.t = s since the last drag. */
import { GUITAR_ORBIT, createOrbit as sharedOrbit, orbitPosition } from '../shared/orbit.js';

export const PITCH_MIN = GUITAR_ORBIT.pitch.min, PITCH_MAX = GUITAR_ORBIT.pitch.max;
const ORIGIN = Object.freeze({ x: 0, y: 0, z: 0 });
const NOTEBOOK_ORBIT = Object.freeze({ ...GUITAR_ORBIT, frame: 'object' });   // config only (Decision 10)

export const createOrbit = ({ yaw = 0, pitch = 0 } = {}) => sharedOrbit(NOTEBOOK_ORBIT, { yaw, pitch });

// touch: anything but a mouse uses the touch sensitivity (zp-landing.js passes pointerType !== 'mouse')
export function dragOrbit(o, dx, dy, touch) { o.drag(dx, dy, touch ? 'touch' : 'mouse'); }

// spinning false = the idle clock and spin hold (entrance / reduced motion); damping always runs
export function stepOrbit(o, dt, spinning) { o.step(dt, { paused: !spinning }); }

export const orbitOffset = (o, R) => orbitPosition(ORIGIN, o.sYaw, o.sPitch, R);
export const orbitSettled = (o) => Math.abs(o.yaw - o.sYaw) < 1e-4 && Math.abs(o.pitch - o.sPitch) < 1e-4;
