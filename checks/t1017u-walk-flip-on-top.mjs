// t1017u-walk-flip-on-top (Blake, Dec 16 2026: after Flip Guitar the walk camera ended up stuck under the guitar body).
// Browser check (software GL), desktop, the REAL page driven by its own buttons (#mode = Explore / Photo view, #flip = Flip Guitar):
//   A. Explore, let the guitar settle, Flip; then Flip back
//   B. Flip tapped while the guitar is still easing flat for Explore (300 ms after the Explore tap)
//   C. Flip in Explore, Photo view, Explore again
// After each step, once the guitar and camera have stopped: the walk side matches the flip, the guitar is really turned that way
// (its up axis points up for the top, down for the back), the walker's feet are on the face that is up, and the camera is
// above BOTH faces of the body at the walker's spot (never under or inside it).
// CHECK_ROOT=<dir> runs the check against another tree (the fail-before run points at the previous commit).
// Exit 0 = PASS, 1 = FAIL, 3 = ENV.
import { TREE, serve, launch, bootedPage, DESKTOP, stillCamera, env } from './t1017u-browser.mjs';

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const srv = await serve(TREE); const browser = await launch();
const click = (page, sel) => page.evaluate((sel) => document.querySelector(sel).click(), sel);
// READY SIGNALS: the guitar has finished easing flat (layout k = 1) / a walk flip has finished (fade back out) / the camera holds still
const settled = (page) => page.waitForFunction(() => window.__layoutRuntime && window.__layoutRuntime.walk().k === 1 && !window.__homeWalkHold, null, { timeout: 180000, polling: 100 });
const flipDone = (page, side) => page.waitForFunction((side) => window.__dbg.side() === side && document.getElementById('fade').style.opacity === '0', side, { timeout: 30000, polling: 50 }).catch(() => {});
const state = (page) => page.evaluate(() => {
  const d = window.__dbg, G = d.G, V = G.position.constructor; G.updateMatrixWorld(true); d.camera.updateMatrixWorld(true);
  const o = G.localToWorld(new V(0, 0, 0)), u = G.localToWorld(new V(0, 1, 0)), f = G.worldToLocal(d.P.pos.clone());
  const faceY = Math.max(G.localToWorld(new V(f.x, -1.75, f.z)).y, G.localToWorld(new V(f.x, 0.11, f.z)).y);   // the body's back face (local y -1.75) and top face (0.11) under the walker, world y
  return { mode: document.body.dataset.mode, side: d.side(), upY: +(u.y - o.y).toFixed(3), feetLocalY: +f.y.toFixed(3), camY: +d.camera.position.y.toFixed(3), faceY: +faceY.toFixed(3) };
});
async function expect(page, label, side) {
  await flipDone(page, side); await settled(page); await stillCamera(page, { timeout: 180000 });
  const s = await state(page); console.log('info ' + label + ' ' + JSON.stringify(s));
  ok(s.side === side, `${label}: walking on the ${side ? 'back' : 'top'} (side ${s.side})`);
  ok(side ? s.upY < -2.5 : s.upY > 2.5, `${label}: the guitar is turned ${side ? 'back' : 'top'} up (up axis y ${s.upY})`);
  ok(side ? s.feetLocalY < -1.6 : s.feetLocalY > -0.1, `${label}: feet on the face that is up (guitar-local y ${s.feetLocalY})`);
  ok(s.camY > s.faceY + 0.5, `${label}: camera above the body (camera y ${s.camY} > body face y ${s.faceY} + 0.5)`);
}
try {
  for (const [name, run] of [
    ['A', async (p) => { await click(p, '#mode'); await expect(p, 'A explore', 0); await click(p, '#flip'); await expect(p, 'A flip', 1); await click(p, '#flip'); await expect(p, 'A flip back', 0); }],
    ['B', async (p) => { await click(p, '#mode'); await p.waitForTimeout(300); await click(p, '#flip'); await expect(p, 'B flip during ease-in', 1); }],
    ['C', async (p) => { await click(p, '#mode'); await expect(p, 'C explore', 0); await click(p, '#flip'); await expect(p, 'C flip', 1); await click(p, '#mode');
      await p.waitForFunction(() => window.__layoutRuntime.walk().k === 0, null, { timeout: 180000, polling: 100 }); await click(p, '#mode'); await expect(p, 'C explore again', 1); }],
  ]) {
    let ctx, page, errs;
    try { ({ ctx, page, errs } = await bootedPage(browser, DESKTOP, srv.url)); await run(page); } catch (e) { env(`flow ${name}: ${String(e.message).split('\n')[0]}`); }
    ok(errs.length === 0, `flow ${name}: no page errors${errs.length ? ' (' + errs.slice(0, 2).join(' | ') + ')' : ''}`);
    await ctx.close();
  }
} finally { await browser.close(); srv.close(); }
console.log(fails ? `FAIL t1017u-walk-flip-on-top (${fails})` : 'PASS t1017u-walk-flip-on-top');
process.exit(fails ? 1 : 0);
