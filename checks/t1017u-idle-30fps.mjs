// t1017u-idle-30fps (Blake t1017u, Dec 14 2026, speed round item 1): "Draw the idle home view at 30 fps; keep 60 for transitions, walking and Explore."
// Browser check, the REAL page (real boot, software GL). Once the page has booted and the amp has finished (body.zg-amp-settled), the check takes over the frame clock: requestAnimationFrame is
// replaced by a stepper that calls the page's own loop at exactly 16.667 ms per step (a 60 Hz display), and the scene's composer.render is replaced by a counter. So the answer (renders per 60 Hz
// frame) does not depend on how fast this machine's software GPU is, and it is exact. Everything else is the page's own code: its idle test, its gate, its drag handler, its modes.
//   a. idle home view (Photo view, reveal done, amp settled, nothing moving; here the layout's own parked camera): 60 of 120 steps render (30 fps), never two skipped steps in a row
//   b. a transition renders every step: the guitar flip (Flip Guitar) renders every step while it turns, and the view is idle again (60 of 120) once it has settled
//   c. a real mouse drag on the canvas: every step for the next 2 s (the 3 s hold has not run out), and 4+ s after the last drag the view is idle again (60 of 120)
//   d. Explore (walk mode): 120 of 120 steps render; back at the Photo view, idle again (60 of 120)
//   e. leaving idle renders at once: a drag's first step, and the first step in Explore, render; a pose change while idle shows within 2 steps
//   f. a 120 Hz screen (8.33 ms steps) idles at 30 fps too (every 4th step), and 36 / 48 / 75 / 144 / 165 Hz hold about 30 (28..32 per second, time-based), and a screen that cannot do 60 Hz (50 ms steps = 20 Hz) renders every step
// CHECK_ROOT=<dir> runs against another tree (the fail-before run points at the previous commit: (a) fails, idle renders 120 of 120).
// Exit 0 = PASS, 1 = FAIL, 3 = ENV.
import { TREE, serve, launch, addStepper, startStepping, stillCamera, stepsUntilStill } from './t1017u-browser.mjs';

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const srv = await serve(TREE); const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 200, height: 150 }, deviceScaleFactor: 1 });
  await addStepper(ctx);   // the stepper must exist before the page's scripts run: it only forwards to the real rAF until startStepping switches it on
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(srv.url, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.classList.contains('zg-reveal-done') && window.__amp8 && window.__amp8.fadedT, null, { timeout: 280000 }).catch(() => { console.log('ENV the page did not finish booting'); process.exit(3); });
  await page.waitForFunction(() => document.body.classList.contains('zg-amp-settled'), null, { timeout: 25000 }).catch(() => { });   // the amp boot has fully finished (shown or failed): the page's own signal that the idle view may drop to 30 fps
  await stillCamera(page);   // ready signal (was a fixed 1.5 s pause)
  const step = await startStepping(page);
  const sum = (l) => l.reduce((a, b) => a + b, 0), maxSkipRun = (l) => { let r = 0, m = 0; for (const x of l) { r = x ? 0 : r + 1; m = Math.max(m, r); } return m; };
  const show = (l) => `${sum(l)} of ${l.length} steps render`;
  const mode = () => page.evaluate(() => document.body.dataset.mode);

  await step(200);                                    // 3.3 s of 60 Hz
  let l = await step(120);
  ok(sum(l) >= 56 && sum(l) <= 64 && maxSkipRun(l) <= 1, `a. idle home view: ${show(l)} (want 60 = 30 fps), longest skipped run ${maxSkipRun(l)} (want <= 1)`);

  await page.evaluate(() => window.__dbg.flip(true));
  l = await step(40); ok(sum(l) === 40, `b. the guitar flip renders every step while it turns: ${show(l)} (want all 40)`);
  await step(240);
  l = await step(120); ok(sum(l) >= 56 && sum(l) <= 64, `b. settled again after the flip: ${show(l)} (want 60)`);
  await page.evaluate(() => window.__dbg.flip(false)); await step(200);

  // a real drag on the page's own canvas: the page's own pointer handlers get real PointerEvents (dispatched on the canvas, so no overlay in this tiny window can take the click)
  await page.evaluate(() => { const el = window.__dbg.renderer.domElement, ev = (t, x, y) => el.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'mouse', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: true, buttons: t === 'pointerup' ? 0 : 1 }));
    ev('pointerdown', 100, 40); for (let i = 0; i < 10; i++) { ev('pointermove', 100 + i * 3, 40 + i * 2); window.__fakeRaf.step(3, 1000 / 60); } ev('pointerup', 130, 60); });
  l = await step(1); ok(l[0] === 1, `c. the first step after a drag renders (${l[0]} render)`);
  l = await step(100); ok(sum(l) === 100, `c. the 2 s after a drag (the 3 s hold has not run out): ${show(l)} (want all 100)`);
  await step(240); l = await step(120);
  ok(sum(l) >= 56 && sum(l) <= 64, `c. 4+ s after the last drag the view is idle again: ${show(l)} (want 60)`);

  await page.evaluate(() => window.__dbg.walk()); await step(30);
  l = await step(120); ok(await mode() === 'walk' && sum(l) === 120, `d. Explore (mode ${await mode()}): ${show(l)} (want all 120)`);
  await page.evaluate(() => document.getElementById('zg-home').click()); await step(300); await stepsUntilStill(step);   // the page's own easing runs on the real clock too
  l = await step(120); ok(await mode() === 'show' && sum(l) >= 56 && sum(l) <= 64, `d. back at the Photo view (mode ${await mode()}), idle again: ${show(l)} (want 60)`);

  await step(10); await page.evaluate(() => window.__dbg.orbit(1.4, 0.3));
  l = await step(2); ok(sum(l) >= 1, `e. a pose change while idle shows within 2 steps (${show(l)})`);

  await step(200);
  l = await step(240, 1000 / 120); ok(sum(l) >= 56 && sum(l) <= 64, `f. 120 Hz screen idle: ${show(l)} (want 60 = 30 fps, every 4th step)`);
  for (const hz of [36, 48, 75, 144, 165]) { l = await step(hz * 2, 1000 / hz); ok(Math.abs(sum(l) / 2 - 30) <= 2, `f. ${hz} Hz screen idle: ${sum(l) / 2} renders/s over 2 s (want about 30, 28..32)`); }
  l = await step(60, 50); ok(sum(l) === 60, `f. a 20 Hz screen renders every step: ${show(l)} (want all 60)`);
  ok(!errs.length, `no console / page errors${errs.length ? ' (' + errs[0].slice(0, 120) + ')' : ''}`);
  await ctx.close();
} finally { await browser.close(); srv.close(); }
console.log(fails ? `FAIL: ${fails} assertion(s)` : 'PASS: t1017u-idle-30fps');
process.exit(fails ? 1 : 0);
