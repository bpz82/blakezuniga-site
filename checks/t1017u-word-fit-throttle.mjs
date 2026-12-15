// t1017u-word-fit-throttle (Blake t1017u, Dec 14 2026, speed round item 3b): "run fitGroupToFrustum only when the camera or screen changes, or every 4th frame."
// Browser check, the REAL page: fitGroupToFrustum fits the ZUNIGA + Folk Blues word to the camera frustum (~0.4 ms per call, once per frame). The page counts real fits in
// window.__zgIntroPath.fit = { frames, calls } (frames = rest-pose frames, calls = fits actually run). Like t1017u-idle-30fps the frame clock is a stepper (exact 60 Hz, counted render).
//   a. camera parked (the layout's hold): fits run on exactly 1 frame in 4 (25-30%)
//   b. camera drifting like the site's own idle spin (0.0005 rad per 60 Hz step = 0.03 rad/s): fits run on at most 50% of the frames (measured 41%), never every frame
//   c. a screen change fits on the very next step
//   d. a fast camera move (0.05 rad per step) fits every step, exactly as before
//   e. no visible lag: the word's fitted anchor is compared step by step, over the same 240 drifting steps, with the BASE tree (the tree this round started from) which fits every frame:
//      the anchor is within 1.5 screen px of the every-frame answer on every step, except for up to 3 steps after the every-frame answer itself snaps by more than 2 px (the fit has
//      discontinuities: the base snaps by up to 14 px at some poses; the throttle takes such a snap at most 3 steps = 50 ms later, never differently)
// CHECK_ROOT=<dir> runs against another tree (the fail-before run points at the previous commit: it has no fit counter, which is a FAIL).
// Exit 0 = PASS, 1 = FAIL, 3 = ENV.
import { TREE, BASE_REV, serve, launch, addStepper, startStepping, exportRev, stillCamera, stillScene } from './t1017u-browser.mjs';

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const baseDir = exportRev(BASE_REV, 't1017u-base');
const srv = await serve(TREE), srvBase = await serve(baseDir); const browser = await launch();
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' };

// boots one tree, then drives the page's own loop: returns the stepper and the page helpers
async function boot(url) {
  const ctx = await browser.newContext(PHONE); await addStepper(ctx);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.classList.contains('zg-reveal-done') && window.__amp8 && window.__amp8.fadedT, null, { timeout: 280000 }).catch(() => { console.log('ENV the page did not finish booting'); process.exit(3); });
  // the layout's camera module parks the home camera (re-applies its pose every tick) once everything on the home screen is up (the photo panel on); wait for that BEFORE the stepper starts, or the park lands mid-measurement and the camera jumps
  await page.waitForFunction(() => { const tv = window.__photoTV; return !!(tv && tv.state === 'on' && tv.shownIds && tv.shownIds.length > 0); }, null, { timeout: 120000 }).catch(() => { console.log('ENV the home photo panel never came on'); process.exit(3); });
  // t1017u r3 (flaky e, root cause): the word's frame fit reads the amp's rect, and the amp's PLACEMENT (a search sliced by an idle time budget) lands at a different moment on a busy box: measured, the base run was
  // still moving the amp (anchor 177 -> 116 px, 7 snaps up to 107 px) while the branch run had finished (the same amp-placement lateness that made t649u fail). READY SIGNAL = the placement result exists + the amp has faded in
  // + guitar, amp and canvas hold still + the camera holds still (works on the base tree too: it only reads __ampPlace / __amp8 / the matrices).
  await page.waitForFunction(() => !!(window.__ampPlace && window.__ampPlace.version) && !!(window.__amp8 && window.__amp8.fadedT), null, { timeout: 280000, polling: 250 }).catch(() => { console.log('ENV the amp placement never finished'); process.exit(3); });
  // t1017u r4 (flaky e, root cause): layout/camera.js HOLDS the home camera (re-applies the layout yaw/pitch with d.orbit() on every real render, camera.js:58) until 17 s of real time after everything loaded, then RELEASES it for good
  // (camera.js:59). Whether a real render slips in during the stepped measurement depends on the box's speed: on a loaded box the hold re-parked the camera (97 -> -112 px, anchor 91 -> 64) in the middle of the base run only, so the base
  // answer moved 78 px (177 -> 98 -> 116 -> 88) while the branch run's did not (worst 86 px). READY SIGNAL = the hold has ended (window.__layoutRuntime.orbit().phase !== 'hold'; real renders still run here, before the stepper): both runs then
  // measure the same, released camera that the test parks itself with __dbg.orbit.
  await page.waitForFunction(() => { const r = window.__layoutRuntime; return !!(r && r.orbit && r.orbit().phase !== 'hold'); }, null, { timeout: 120000, polling: 250 }).catch(() => { console.log('ENV the layout camera hold never ended'); process.exit(3); });
  await stillScene(page, { frames: 30, ms: 1000 });
  const step = await startStepping(page);
  await step(600);   // the word's settle ease (1.2 s) and the amp lift ease (1.6 s) are over: only the rest-pose fit is left
  const fit = () => page.evaluate(() => { const f = window.__zgIntroPath && window.__zgIntroPath.fit; return f ? { frames: f.frames, calls: f.calls } : null; });
  // the word anchor on screen (px): the page's fitted rest position, projected with the page's own camera
  const anchorPx = () => page.evaluate(() => { const d = window.__dbg, e = window.__zgIntroPath.end; const v = new d.camera.position.constructor(e.x, e.y, e.z).project(d.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
  const drift = async (n) => { const pts = []; for (let i = 0; i < n; i++) { await page.evaluate((i) => window.__dbg.orbit(0.6 + 0.0005 * i, 0.55), i); await step(1); pts.push(await anchorPx()); } return pts; };
  return { ctx, page, step, fit, anchorPx, drift, errs };
}
try {
  const t = await boot(srv.url);
  const f00 = await t.fit();
  if (!f00) { ok(false, 'a. the page exposes its fit counter (window.__zgIntroPath.fit): not found'); throw new Error('no counter'); }
  // a. parked camera
  await t.page.evaluate(() => window.__dbg.orbit(0.6, 0.55));   // t1017u r4: the layout hold has ended before the stepper (see boot), so the home spin would drift the camera: park it with the test's own orbit (like b, d, e)
  await t.step(150);   // 2.5 s: the camera is parked and the word's yaw (damped toward the camera) has settled
  // readiness (independent of the fit counter): the measurement starts once the word's anchor (px) AND the camera position have not moved more than 0.02 px / 1e-4 over two 30-step windows in a row (the damped word / amp eases, which run on the page's own clock, are over); at most 20 windows, else it is measured as is
  const pose = (r) => r.page.evaluate(() => { const d = window.__dbg, e = window.__zgIntroPath.end, v = new d.camera.position.constructor(e.x, e.y, e.z).project(d.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, d.camera.position.x, d.camera.position.y, d.camera.position.z]; });
  const settleRun = async (r) => { let still = 0, p0 = await pose(r); for (let w = 0; w < 20 && still < 2; w++) { await r.step(30); const p1 = await pose(r); const moved = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 0.02 || Math.hypot(p1[2] - p0[2], p1[3] - p0[3], p1[4] - p0[4]) > 1e-4; still = moved ? 0 : still + 1; p0 = p1; } };
  await settleRun(t);
  let f0 = await t.fit(); await t.step(240); let f1 = await t.fit(); let frames = f1.frames - f0.frames, calls = f1.calls - f0.calls;
  ok(frames >= 230 && calls / frames >= 0.25 && calls / frames <= 0.3, `a. parked camera: ${calls} fits in ${frames} frames = ${(100 * calls / frames).toFixed(0)}% (want 25-30%: every 4th)`);
  // b. drifting camera (same driver as the base run below)
  await t.page.evaluate(() => window.__dbg.orbit(0.6, 0.55)); await t.step(150);
  f0 = await t.fit(); const pts = await t.drift(240); f1 = await t.fit(); frames = f1.frames - f0.frames; calls = f1.calls - f0.calls;
  ok(frames >= 230 && calls / frames <= 0.5, `b. drifting camera: ${calls} fits in ${frames} frames = ${(100 * calls / frames).toFixed(0)}% (want <= 50%, never every frame)`);
  // c. screen change
  const c1 = (await t.fit()).calls;
  await t.page.setViewportSize({ width: 360, height: 800 }); await t.page.waitForFunction(() => innerWidth === 360, null, { timeout: 20000, polling: 100 });   // polling: playwright's default polling is a rAF, which is the stepper
  await t.step(1); const c2 = (await t.fit()).calls;
  ok(c2 > c1, `c. a screen change fits on the very next step (${c1} -> ${c2})`);
  await t.step(30);
  // d. fast camera move
  await t.page.evaluate(() => window.__dbg.orbit(0.6, 0.55)); await t.step(2);
  const g0 = await t.fit(); for (let i = 0; i < 30; i++) { await t.page.evaluate((i) => window.__dbg.orbit(0.6 + 0.05 * (i + 1), 0.55), i); await t.step(1); }
  const g1 = await t.fit(); ok(g1.calls - g0.calls >= 29 && g1.frames - g0.frames >= 29, `d. fast camera move: ${g1.calls - g0.calls} fits in ${g1.frames - g0.frames} frames (want every frame)`);
  ok(!t.errs.length, `no console / page errors${t.errs.length ? ' (' + t.errs[0].slice(0, 120) + ')' : ''}`);
  await t.ctx.close();

  // e. the same drift on the BASE tree (fits every frame)
  const b = await boot(srvBase.url);
  await b.page.evaluate(() => window.__dbg.orbit(0.6, 0.55)); await b.step(150);
  await settleRun(b);   // t1017u r3 (flaky e): the base run now waits for the same pose stillness as the branch run (before, only the branch run did: under load the base's real-clock eases were still running, it 'snapped' 6 times and the comparison failed)
  const ref = await b.drift(240); await b.ctx.close();
  const dev = pts.map((p, i) => Math.hypot(p[0] - ref[i][0], p[1] - ref[i][1]));
  const snap = ref.map((p, i) => (i ? Math.hypot(p[0] - ref[i - 1][0], p[1] - ref[i - 1][1]) : 0));
  console.log('info base snaps at steps: ' + snap.map((v, i) => (v > 2 ? i + ':' + v.toFixed(1) : null)).filter(Boolean).join(' ') + ' | ref[0..3] ' + JSON.stringify(ref.slice(0, 4).map((p) => p.map((x) => +x.toFixed(1)))) + ' pts[0..3] ' + JSON.stringify(pts.slice(0, 4).map((p) => p.map((x) => +x.toFixed(1)))));
  let bad = 0, worst = 0, snaps = 0;
  for (let i = 0; i < dev.length; i++) {
    const near = snap.slice(Math.max(0, i - 3), i + 1).some((v) => v > 2); if (snap[i] > 2) snaps++; if (!near) { worst = Math.max(worst, dev[i]); if (dev[i] > 1.5) bad++; }
  }
  ok(bad === 0, `e. the word's anchor is within 1.5 px of the every-frame answer on every step outside a 3-step catch-up after a snap (worst ${worst.toFixed(2)} px; the base snapped ${snaps} times, max ${Math.max(...snap).toFixed(1)} px; overall max deviation ${Math.max(...dev).toFixed(1)} px)`);
} catch (e) { if (e.message !== 'no counter') { console.log('FAIL ' + e.message); fails++; } }
finally { await browser.close(); srv.close(); srvBase.close(); }
console.log(fails ? `FAIL: ${fails} assertion(s)` : 'PASS: t1017u-word-fit-throttle');
process.exit(fails ? 1 : 0);
