// shared/frame-gate.js: the ONE owner of "which frames do the expensive work" (t1017 speed round, Blake). The gates are pure;
// imports nothing, no import-time work. afterWorkFrame touches the browser only when called. Two gates plus the shared post-frame work queue:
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

export const IDLE_FRAME_MS = 1000 / 30;

// t1177: ONE FIFO for independent modules' expensive post-reveal slices. Each continuation runs after that frame's render and at most one runs
// per animation frame, so the amp build/placement and the photo panel cannot pile into one task. Requesting the next slice rejoins the queue.
// An upload slice also waits for a frame with no level-0 image/canvas upload reported by the page's existing counter.
const WORK_FRAMES = [];
let workFramePending = false, workFrameUploaded = false;
export function resetWorkFrameUpload() { workFrameUploaded = false; }   // called by the page's one existing upload-frame reset
export function noteWorkFrameUpload() { workFrameUploaded = true; }   // called by its WebGL upload wrapper; no second counter
function pumpWorkFrame() {
  if (workFramePending || !WORK_FRAMES.length) return;
  workFramePending = true;
  requestAnimationFrame((t) => {
    setTimeout(() => {
      workFramePending = false;
      const next = WORK_FRAMES[0];
      if (next && !(next.upload && workFrameUploaded)) { WORK_FRAMES.shift(); next.resolve(t); }
      pumpWorkFrame();
    }, 0);
  });
}
export function afterWorkFrame(upload = false) {
  return new Promise((resolve) => { WORK_FRAMES.push({ resolve, upload }); pumpWorkFrame(); });
}

// Time-based: renders sit on a 33.3 ms grid (`next`); a frame renders when it is the display frame NEAREST the grid point (now >= next - half the last frame interval), so a frame that lands a little
// early, by jitter or because 33.3 is not a whole number of frames, is not pushed a whole frame late, and the gap never exceeds 33.3 + one frame. Average = 30 fps at ANY refresh rate (60 -> every 2nd frame, 75 -> 2-3 frames,
// 90 -> every 3rd, 120 -> every 4th, 144 / 165 -> 4-6 frames); a display at or below 30 Hz renders every frame.
export function createIdleGate(periodMs = IDLE_FRAME_MS) {
  let next = -Infinity, lastSig = null, last = -Infinity, prev = -Infinity;
  return {
    // true = skip this frame's render. `idle` false (or a new `sig`) always renders and restarts the 30 fps clock.
    skip(now, idle, sig) {
      const dt = Math.min(Math.max(now - prev, 0), periodMs); prev = now; const earlyMs = dt / 2;
      if (!idle || sig !== lastSig || now < last || now >= next - earlyMs) {
        const forced = !idle || sig !== lastSig || now < last || next === -Infinity || now - next > periodMs;
        // not forced: the grid advances by exactly one period (full phase carry), so the average is 30 fps at any rate from 30 to 240 Hz (36 Hz: 5 of 6 frames)
        next = forced ? now + periodMs : next + periodMs;
        last = now; lastSig = sig; return false;
      }
      return true;
    },
    reset() { next = -Infinity; prev = -Infinity; lastSig = null; last = -Infinity; },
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
