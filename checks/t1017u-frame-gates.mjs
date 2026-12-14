// t1017u-frame-gates (Blake t1017u, Dec 14 2026, speed round items 1 and 3): "Draw the idle home view at 30 fps; keep 60 for transitions, walking and Explore" and
// "run fitGroupToFrustum only when the camera or screen changes, or every 4th frame."
// Behaviour check, Node only: the REAL shared/frame-gate.js (the one owner of both gates) is driven with simulated display timelines and the answers are counted.
// Idle gate (createIdleGate):
//   a. 60 Hz idle for 2 s renders 60 +-2 frames (30 fps), never skips two frames in a row, never leaves a gap over 40 ms
//   b. 120 Hz and 90 Hz idle give 30 fps too; a 30 Hz or slower display renders EVERY frame (the gate never drops a frame it cannot afford)
//   c. not idle (transition, walking, Explore, drag): every frame renders at 60 Hz (120 of 120)
//   d. the first frame after idle ends renders at once; so does the first frame after a size / pixel-ratio change (a resized canvas is blank until redrawn)
//   e. a clock that jumps backwards never freezes the canvas
// Fit gate (createFitGate, eps per key slot, every = 4):
//   f. an unchanged key recomputes on exactly 1 call in 4 (the first call always recomputes)
//   g. a key change larger than eps recomputes THAT call (camera moving fast: every frame, as before); a change within eps waits for the 4th call
//   h. a screen change (eps 0) recomputes at once; NaN in the key recomputes
//   i. reset() makes the next call recompute
// CHECK_ROOT=<dir> runs against another tree (the fail-before run points at the previous commit, which has no shared/frame-gate.js: the import fails, exit 1).
// Exit 0 = PASS, 1 = FAIL.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.env.CHECK_ROOT || path.join(here, '..'));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

let G;
try { G = await import(pathToFileURL(path.join(root, 'shared', 'frame-gate.js')).href); }
catch (e) { console.log('FAIL shared/frame-gate.js cannot be imported: ' + (e && e.message)); process.exit(1); }
ok(typeof G.createIdleGate === 'function' && typeof G.createFitGate === 'function', 'frame-gate.js exports createIdleGate and createFitGate');

// simulate a display: frames every `ms` for `secs`; idleAt(i, t) says if frame i is idle; sigAt(i) the size signature
function run(ms, secs, idleAt, sigAt = () => 'a') {
  const g = G.createIdleGate(); const out = []; let t = 1000;
  for (let i = 0; i < Math.round(secs * 1000 / ms); i++, t += ms) out.push({ t, render: !g.skip(t, idleAt(i, t), sigAt(i)) });
  return out;
}
const count = (o) => o.filter((x) => x.render).length;
const maxGap = (o) => { let last = null, m = 0; for (const x of o) if (x.render) { if (last !== null) m = Math.max(m, x.t - last); last = x.t; } return m; };
const maxSkipRun = (o) => { let r = 0, m = 0; for (const x of o) { r = x.render ? 0 : r + 1; m = Math.max(m, r); } return m; };

{ const o = run(1000 / 60, 2, () => true);
  ok(Math.abs(count(o) - 60) <= 2, `a. 60 Hz idle, 2 s: ${count(o)} renders (30 fps = 60)`);
  ok(maxSkipRun(o) <= 1 && maxGap(o) <= 40, `a. never two skipped frames in a row (run ${maxSkipRun(o)}), longest gap ${maxGap(o).toFixed(1)} ms (<= 40)`);
  // jittery 60 Hz (frame times 14..19 ms)
  let t = 1000, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const g = G.createIdleGate(); let n = 0, frames = 0, last = null, gap = 0;
  for (let i = 0; i < 240; i++) { t += 14 + rnd() * 5; frames++; if (!g.skip(t, true, 'a')) { n++; if (last !== null) gap = Math.max(gap, t - last); last = t; } }
  const secs = (t - 1000) / 1000;
  ok(n / secs >= 26 && n / secs <= 36 && gap <= 1000 / 30 + 19.5, `a. jittery 60 Hz: ${(n / secs).toFixed(1)} renders/s (26..36), longest gap ${gap.toFixed(1)} ms (<= one 33.3 ms period + the longest frame, 19 ms: a render that lands one frame late after one that landed early)`);
}
{ const o120 = run(1000 / 120, 2, () => true), o90 = run(1000 / 90, 2, () => true), o30 = run(1000 / 30, 2, () => true), o20 = run(50, 2, () => true);
  ok(Math.abs(count(o120) / 2 - 30) <= 2, `b. 120 Hz idle: ${count(o120) / 2} renders/s (30)`);
  ok(Math.abs(count(o90) / 2 - 30) <= 2, `b. 90 Hz idle: ${count(o90) / 2} renders/s (30)`);
  for (const hz of [32, 36, 40, 45, 48, 50, 59.94, 75, 85, 100, 144, 165, 240]) { const o = run(1000 / hz, 4, () => true), r = count(o) / 4;
    ok(r >= 28 && r <= 32 && maxGap(o) <= 1000 / hz + 33.4 + 0.1, `b. ${hz} Hz idle: ${r} renders/s (about 30, 28..32), longest gap ${maxGap(o).toFixed(1)} ms`); }
  { const bad = []; for (let hz = 31; hz <= 240; hz += 0.5) { const o = run(1000 / hz, 6, () => true), r = count(o) / 6; if (!(r >= 28.8 && r <= 31.2 && maxGap(o) <= 1000 / hz + 33.5)) bad.push(`${hz}:${r.toFixed(1)}`); }
    ok(!bad.length, `b. sweep every 0.5 Hz from 31 to 240: about 30 renders/s (28.8..31.2) at all of them${bad.length ? ' - OUT: ' + bad.slice(0, 8).join(' ') : ''}`); }
  ok(count(o30) === o30.length, `b. 30 Hz display: every frame renders (${count(o30)} of ${o30.length})`);
  ok(count(o20) === o20.length, `b. 20 Hz display: every frame renders (${count(o20)} of ${o20.length})`);
}
{ const o = run(1000 / 60, 2, () => false);
  ok(count(o) === o.length, `c. not idle: every frame renders at 60 Hz (${count(o)} of ${o.length})`);
  const mixed = run(1000 / 60, 2, (i) => i >= 60 && i < 90);   // idle only for frames 60..89
  const busy = mixed.filter((x, i) => i < 60 || i >= 90);
  ok(busy.every((x) => x.render), 'c. frames outside the idle window all render (transition / walking / Explore)');
  ok(count(mixed.slice(60, 90)) >= 14 && count(mixed.slice(60, 90)) <= 16, `c. inside the idle window of 30 frames: ${count(mixed.slice(60, 90))} renders (15)`);
}
{ const o = run(1000 / 60, 1, (i) => i < 40);   // idle for 40 frames, then a transition starts at frame 40
  ok(o[40].render && o[41].render && o[42].render, 'd. the first frame after idle ends renders at once (and every one after)');
  const s = run(1000 / 60, 1, () => true, (i) => (i < 30 ? 'a' : 'b'));
  ok(s[30].render, 'd. a size / pixel-ratio change renders that very frame');
}
{ const g = G.createIdleGate();
  g.skip(5000, true, 'a'); g.skip(5016, true, 'a');
  ok(g.skip(1000, true, 'a') === false, 'e. a clock that jumps backwards renders (never freezes the canvas)');
}

// ---- fit gate ----
{ const eps = [0.3, 0.3, 0.3, 0, 0], g0 = G.createFitGate(eps, 4); const key = [1, 2, 3, 800, 600];
  const runs = []; for (let i = 0; i < 40; i++) runs.push(g0.due(key));
  ok(runs[0] === true, 'f. the first call recomputes');
  ok(runs.filter(Boolean).length === 10 && runs.every((r, i) => r === (i % 4 === 0)), `f. an unchanged key recomputes on exactly 1 call in 4 (${runs.filter(Boolean).length} of 40)`);
  const g1 = G.createFitGate(eps, 4); g1.due(key);
  ok(g1.due([1.5, 2, 3, 800, 600]) === true, 'g. a camera move larger than eps recomputes THAT call');
  const fast = []; for (let i = 0; i < 20; i++) fast.push(g1.due([1.5 + 1 * (i + 1), 2, 3, 800, 600]));
  ok(fast.every(Boolean), 'g. a fast camera move (more than eps every call) recomputes every call, as before');
  const g2 = G.createFitGate(eps, 4); g2.due(key);
  const slow = []; for (let i = 1; i <= 8; i++) slow.push(g2.due([1 + 0.05 * i, 2, 3, 800, 600]));   // drifts 0.05 per call, 0.4 over 8: the 4th call recomputes (rebases), the 8th too
  ok(slow.map(Number).join('') === '00010001', `g. a slow drift within eps waits for the 4th call (${slow.map(Number).join('')} = 00010001)`);
  const g3 = G.createFitGate(eps, 4); g3.due(key); g3.due(key);
  ok(g3.due([1, 2, 3, 801, 600]) === true, 'h. a screen change (eps 0) recomputes at once');
  const g4 = G.createFitGate(eps, 4); g4.due(key);
  ok(g4.due([NaN, 2, 3, 800, 600]) === true, 'h. NaN in the key recomputes');
  const g5 = G.createFitGate(eps, 4); g5.due(key); g5.due(key);
  g5.reset();
  ok(g5.due(key) === true, 'i. reset() makes the next call recompute');
}
console.log(fails ? `FAIL: ${fails} assertion(s)` : 'PASS: t1017u-frame-gates');
process.exit(fails ? 1 : 0);
