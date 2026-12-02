/* ZP notebook orbit (t640u step 12): an ADAPTER over shared/orbit.js, the guitar's home orbit. The CAMERA orbits the notebook with
   createOrbit(GUITAR_ORBIT) (frame 'camera', pitch -1.35..1.45: the numbers, signs and direction ZP had at af8164b, bit for bit) and
   orbitPosition for the camera offset. Step 12 does NOT flip any screen-shift sign (that is step 13). zp-landing.js keeps its call
   shape (createOrbit / dragOrbit / stepOrbit / orbitOffset / orbitSettled / PITCH_MIN / PITCH_MAX) and its caught dynamic import.
   Pure (no three, no DOM). o.yaw/pitch = targets, o.sYaw/sPitch = smoothed, o.t = s since the last drag. */
import { GUITAR_ORBIT, createOrbit as sharedOrbit, orbitPosition } from '../shared/orbit.js';

export const PITCH_MIN = GUITAR_ORBIT.pitch.min, PITCH_MAX = GUITAR_ORBIT.pitch.max;
const ORIGIN = Object.freeze({ x: 0, y: 0, z: 0 });

export const createOrbit = ({ yaw = 0, pitch = 0 } = {}) => sharedOrbit(GUITAR_ORBIT, { yaw, pitch });

// touch: anything but a mouse uses the touch sensitivity (zp-landing.js passes pointerType !== 'mouse')
export function dragOrbit(o, dx, dy, touch) { o.drag(dx, dy, touch ? 'touch' : 'mouse'); }

// spinning false = the idle clock and spin hold (entrance / reduced motion); damping always runs
export function stepOrbit(o, dt, spinning) { o.step(dt, { paused: !spinning }); }

export const orbitOffset = (o, R) => orbitPosition(ORIGIN, o.sYaw, o.sPitch, R);
export const orbitSettled = (o) => Math.abs(o.yaw - o.sYaw) < 1e-4 && Math.abs(o.pitch - o.sPitch) < 1e-4;
