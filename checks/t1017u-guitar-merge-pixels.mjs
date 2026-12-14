// t1017u-guitar-merge-pixels (Blake t1017u, Dec 14 2026, speed round item 3): the REAL guitar in the REAL page, merged vs not merged. "Merge the guitar's static meshes to cut draw calls,
// without visibly changing shading or shadows" and "never change the look to pass a test".
// Browser check (software GL). One page per profile (phone 390x844, desktop 960x600). After the boot, in the SAME page and GL context: the page's own switch
// (window.__zgBoot.merge.setMerged) draws the guitar merged, then unmerged (the old draw), at 11 fixed camera views (the debug views the other render checks use), grain clock pinned, the
// shadow map re-rendered for each; the two canvases are compared pixel by pixel. The scene is drawn twice before each snapshot (first frames settle textures), and a merged-vs-merged
// self-compare measures the noise floor (it must be 0).
//   a. the page reports a merge: guitar meshes drawn (visible) fall from >= 200 to <= 50% of that, and one rendered frame's draw calls fall by >= 40%
//   b. shading and shadows: at the page's own home view (the whole guitar in frame, the view a visitor sees) and 11 close-up / wide debug views, at every view at most 0.06% of the pixels differ by more than 4/255 levels (measured: phone worst view 9 of 329,160 pixels, desktop worst view 217 of 576,000 = 0.038%,
//      single-pixel speckle on small chrome parts where two surfaces share a depth; the phone's other 9 views and the desktop's 5 other views are bit-identical)
//   c. the noise floor is exactly 0 (merged vs merged), so (b) measures the merge and nothing else
// CHECK_ROOT=<dir> runs the check against another tree (the fail-before run points at the previous commit, which has no merge: (a) fails).
// Exit 0 = PASS, 1 = FAIL, 3 = ENV.
import { TREE, serve, launch, bootedPage, PHONE, DESKTOP, stillCamera } from './t1017u-browser.mjs';

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const srv = await serve(TREE); const browser = await launch();
const MAX_FRAC = 0.0006;   // measured: phone worst 0.0027%, desktop worst 0.0377% (a few hundred speckle pixels on small chrome parts where surfaces share a depth); limit 0.06%
try {
  for (const [name, ctxOpts] of [['phone', PHONE], ['desktop', DESKTOP]]) {
    const { page, errs } = await bootedPage(browser, ctxOpts, srv.url);
    await page.evaluate(() => window.__dbg.orbit(0.6, 0.55)); await stillCamera(page);   // hold the page's own home camera (the whole guitar is in frame on a phone: most debug views are close-ups)
    const r = await page.evaluate(() => {
      const d = window.__dbg, R = d.renderer, S = d.STAGE, B = window.__zgBoot, cv = R.domElement;
      const out = { hasMerge: !!(B && B.merge && typeof B.merge.setMerged === 'function'), views: {} };
      if (!out.hasMerge) return out;
      const calls = () => { R.info.autoReset = false; R.info.reset(); S.composer.render(); const n = R.info.render.calls; R.info.autoReset = true; return n; };
      const guitarDraws = () => { let n = 0; d.G.traverse((o) => { if (o.isMesh) { let v = true; for (let p = o; p && p !== d.G.parent; p = p.parent) if (!p.visible) v = false; if (v) n++; } }); return n; };
      for (const c of d.scene.children) if (c !== d.G && c !== S.floor && c !== S.catcher && !c.isLight && !c.isCamera) c.visible = false;   // only the guitar, floor and lights: nothing that animates by the clock
      S.setTime(1.0);   // draw calls are counted at the page's own home camera (the whole guitar in frame: a merged mesh is drawn if any part is in view, so a close-up view counts fewer parts either way)
      B.merge.setMerged(false); out.guitarBefore = guitarDraws(); out.callsBefore = calls();
      B.merge.setMerged(true); out.guitarAfter = guitarDraws(); out.callsAfter = calls();
      const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height; const g2 = c2.getContext('2d', { willReadFrequently: true });
      const snap = () => { R.shadowMap.needsUpdate = true; S.render(); R.shadowMap.needsUpdate = true; S.render(); g2.clearRect(0, 0, c2.width, c2.height); g2.drawImage(cv, 0, 0); return g2.getImageData(0, 0, c2.width, c2.height).data.slice(); };
      const diff = (A, U) => { let n4 = 0, mx = 0; for (let i = 0; i < A.length; i += 4) { const m = Math.max(Math.abs(A[i] - U[i]), Math.abs(A[i + 1] - U[i + 1]), Math.abs(A[i + 2] - U[i + 2])); if (m > 4) n4++; if (m > mx) mx = m; } return { n4, mx }; };
      for (const v of ['home', 'hero', 'heroWide', 'topDown', 'desk', 'bridgeClose', 'knobs', 'back', 'headstockFront', 'headstockBack', 'tunerClip', 'walker']) {
        if (v !== 'home') { if (!d.views[v]) continue; d.cam(...d.views[v]); }
        B.merge.setMerged(true); const A = snap(); const A2 = snap(); B.merge.setMerged(false); const U = snap(); B.merge.setMerged(true);
        out.views[v] = { px: A.length / 4, merged: diff(A, U), floor: diff(A, A2) };
      }
      return out;
    });
    console.log(`-- ${name}: ${JSON.stringify({ guitarBefore: r.guitarBefore, guitarAfter: r.guitarAfter, callsBefore: r.callsBefore, callsAfter: r.callsAfter })}`);
    ok(r.hasMerge, `a. ${name}: the page reports a merge (window.__zgBoot.merge)`);
    if (!r.hasMerge) { fails++; continue; }
    ok(r.guitarBefore >= 200 && r.guitarAfter <= r.guitarBefore * 0.5, `a. ${name}: guitar meshes drawn ${r.guitarBefore} -> ${r.guitarAfter} (<= 50%)`);
    ok(r.callsAfter <= r.callsBefore * 0.6, `a. ${name}: draw calls in one rendered frame ${r.callsBefore} -> ${r.callsAfter} (>= 40% fewer)`);
    let worst = 0, floor = 0, ident = 0, n = 0;
    for (const [v, x] of Object.entries(r.views)) { n++; worst = Math.max(worst, x.merged.n4 / x.px); floor = Math.max(floor, x.floor.n4, x.floor.mx); if (x.merged.n4 === 0) ident++; console.log(`   ${name} ${v}: ${x.merged.n4} px differ by > 4 of ${x.px} (max level ${x.merged.mx}); noise floor ${x.floor.n4}`); }
    ok(n >= 10, `b. ${name}: ${n} views compared`);
    ok(worst <= MAX_FRAC, `b. ${name}: worst view ${(worst * 100).toFixed(4)}% of pixels differ by > 4 levels (limit ${(MAX_FRAC * 100).toFixed(2)}%); ${ident} of ${n} views are identical`);
    ok(floor === 0, `c. ${name}: noise floor (merged vs merged) is exactly 0`);
    ok(!errs.length, `${name}: no console / page errors${errs.length ? ' (' + errs[0].slice(0, 120) + ')' : ''}`);
  }
} finally { await browser.close(); srv.close(); }
console.log(fails ? `FAIL: ${fails} assertion(s)` : 'PASS: t1017u-guitar-merge-pixels');
process.exit(fails ? 1 : 0);
