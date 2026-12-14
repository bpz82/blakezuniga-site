// shared/frame-gate.js: the ONE owner of "which frames do the expensive work" (t1017 speed round, Blake). Pure functions, no DOM, no THREE, no globals,
// imports nothing, no import-time work. Two gates:
//
//  createIdleGate()  the idle home view is drawn at 30 fps. The caller says whether the scene is idle (nothing but the slow home orbit moves)
//                    and passes a signature of the output size; the gate answers "skip this frame's render?". Anything not idle (transition,
//                    walking, Explore, a drag, a resize) renders EVERY frame, and the first frame after idle ends always renders. The gate is
//                    time-based (see below): about 30 fps on any refresh rate.
//
//  createFitGate()   fitGroupToFrustum (the ZUNIGA word's frame fit, ~0.4 ms) runs only when its inputs changed more than `eps` (the camera, the
//                    screen, the word's pose and scale), and at least every `every`-th call (default 4), which also picks up inputs the key does
//                    not carry (the amp's rect, the guitar's screen top). A fast move changes the key by more than eps every frame, so it
//                    recomputes every frame exactly as before.

export const IDLE_FRAME_MS = 1000 / 30, IDLE_EARLY_MS = 4;

// Time-based: renders sit on a 33.3 ms grid (`next`); a frame renders when it reaches the grid point less IDLE_EARLY_MS (so a display frame that lands a little early, by
// jitter or because 33.3 is not a whole number of frames, is not pushed a whole frame late). Average = 30 fps at ANY refresh rate (60 -> every 2nd frame, 75 -> 2-3 frames,
// 90 -> every 3rd, 120 -> every 4th, 144 / 165 -> 4-6 frames); a display at or below 30 Hz renders every frame.
export function createIdleGate(periodMs = IDLE_FRAME_MS, earlyMs = IDLE_EARLY_MS) {
  let next = -Infinity, lastSig = null, last = -Infinity;
  return {
    // true = skip this frame's render. `idle` false (or a new `sig`) always renders and restarts the 30 fps clock.
    skip(now, idle, sig) {
      if (!idle || sig !== lastSig || now < last || now >= next - earlyMs) {
        const forced = !idle || sig !== lastSig || now < last || next === -Infinity || now - next > periodMs;
        next = forced ? now + periodMs : next + periodMs; last = now; lastSig = sig; return false;
      }
      return true;
    },
    reset() { next = -Infinity; lastSig = null; last = -Infinity; },
  };
}

export function createFitGate(eps, every = 4) {
  let last = null, since = every;
  return {
    // key: array of numbers (same length every call). true = recompute now. Calling due() counts as one frame.
    due(key) {
      let d = last === null || since >= every || key.length !== last.length;
      if (!d) for (let i = 0; i < key.length; i++) { if (!(Math.abs(key[i] - last[i]) <= eps[i])) { d = true; break; } }   // NaN counts as changed
      if (d) { last = key.slice(); since = 1; } else since++;
      return d;
    },
    reset() { last = null; since = every; },
  };
}
