// t1017u-phone-post-pipeline (Blake t1017u, Dec 14 2026, speed round item 2): "Phones: glow off, and fold grain and vignette into the final pass. Blake approved this look change."
// Browser check (software GL), the REAL page, on a phone profile and a desktop profile.
//   a. phone: the composer chain is exactly [RenderPass, OutputPass] (no glow = no UnrealBloomPass, and no separate grain / vignette pass: they are inside the output pass), STAGE.bloom is null
//   b. desktop is untouched: [RenderPass, UnrealBloomPass, OutputPass, ShaderPass (FXAA), ShaderPass (grain / vignette)]
//   c. the fold is lossless: the phone frame (guitar + floor, the page's home camera held, grain clock pinned, ?nomerge so only the fold differs) from this tree equals the frame the BASE tree (the tree this round started from) draws with its
//      glow strength set to 0, to within 1/255 on every pixel (the half-float rounding between two passes); the page's unseeded Math.random (brushed-metal hardware texture) is seeded in every capture and BASE-vs-BASE must be exactly 0, so tone mapping, vignette and grain are exactly as before
//   d. the look change Blake approved is small and one-directional: against the BASE tree WITH its glow, no pixel moves by more than 4/255 on this view
//   e. grain and vignette still work on the phone: the grain moves with the clock (frames at two clock values differ in > 1% of lit pixels), and the folded pass's vignette responds to its uniform
//      (the lit floor glow is >= 1.1x brighter with uVig 1 than with the shipped 0.35)
// CHECK_ROOT=<dir> runs against another tree (the fail-before run points at the previous commit: (a) fails, it still has the glow and the separate grade pass).
// Exit 0 = PASS, 1 = FAIL, 3 = ENV.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { TREE, HOME, BASE_REV, serve, launch, bootedPage, exportRev, PHONE, DESKTOP, stillCamera } from './t1017u-browser.mjs';

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const baseDir = exportRev(BASE_REV, 't1017u-base');
// RE-BASELINE (Blake's t1017 review, Dec 14 2026: "crisp close-ups"): cfd14c2 removed the baked ghost screws from the top photo (assets/phone/top-1024-v2.jpg, which the phone frame samples), so BASE's own old photo differs from this tree's by design
// (max 109/255 at the screws, FAIL c). The BASE tree here carries THIS tree's phone top photo; every other file stays BASE's, and the 1/255 limit (c) and 4/255 limit (d) are unchanged, so the fold itself is still compared exactly.
fs.copyFileSync(path.join(TREE, 'assets/phone/top-1024-v2.jpg'), path.join(baseDir, 'assets/phone/top-1024-v2.jpg'));
// RE-BASELINE approved by Blake on Dec 18 2026 (806196e close-up pickguard fix): apply its index.html diff to the exported BASE only.
execSync(`git -C ${JSON.stringify(HOME)} show --format= 806196e -- index.html | patch -d ${JSON.stringify(baseDir)} -p1 --no-backup-if-mismatch`, { stdio: 'pipe' });
const srv = await serve(TREE), srvBase = await serve(baseDir); const browser = await launch();

// one frame of the guitar + floor only, fixed camera, grain clock pinned; returns { passes, bloom, px: base64 RGBA }
async function frame(url, ctxOpts, { noBloom = false, time = 1.0, uVig = null } = {}) {
  const { page, errs } = await bootedPage(browser, ctxOpts, url, { seed: true });
  await page.evaluate(() => window.__dbg.orbit(0.6, 0.55)); await stillCamera(page);   // the page's own home camera, held: the whole guitar is in frame on a phone
  const r = await page.evaluate(({ noBloom, time, uVig }) => {
    const d = window.__dbg, R = d.renderer, S = d.STAGE, cv = R.domElement;
    for (const c of d.scene.children) if (c !== d.G && c !== S.floor && c !== S.catcher && !c.isLight && !c.isCamera) c.visible = false;
    if (noBloom && S.bloom) S.bloom.strength = 0;
    if (uVig !== null) S.finalPass.uniforms.uVig.value = uVig;
    S.setTime(time);
    R.shadowMap.needsUpdate = true; S.render(); R.shadowMap.needsUpdate = true; S.render();
    const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height; const g = c2.getContext('2d', { willReadFrequently: true }); g.drawImage(cv, 0, 0);
    const data = g.getImageData(0, 0, c2.width, c2.height).data; let bin = ''; for (let i = 0; i < data.length; i += 8192) bin += String.fromCharCode.apply(null, data.subarray(i, i + 8192));
    return { passes: S.composer.passes.map((p) => p.constructor.name), bloom: !!S.bloom, w: c2.width, h: c2.height, px: btoa(bin) };
  }, { noBloom, time, uVig });
  await page.context().close();
  return { ...r, px: Buffer.from(r.px, 'base64'), errs };
}
const cmp = (a, b) => { let mx = 0, n1 = 0, n4 = 0; for (let i = 0; i < a.length; i += 4) { const m = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (m > mx) mx = m; if (m > 1) n1++; if (m > 4) n4++; } return { mx, n1, n4 }; };
try {
  const ph = await frame(srv.url, PHONE);
  const phNoMerge = await frame(srv.url + '?nomerge', PHONE);   // the fold compared on its own: the guitar mesh merge (its own check) is switched off here
  ok(ph.passes.join('>') === 'RenderPass>OutputPass' && !ph.bloom, `a. phone chain is [RenderPass, OutputPass] with no bloom (got ${ph.passes.join('>')}, bloom ${ph.bloom})`);
  const de = await frame(srv.url, DESKTOP);
  ok(de.passes.join('>') === 'RenderPass>UnrealBloomPass>OutputPass>ShaderPass>ShaderPass' && de.bloom, `b. desktop chain is unchanged (got ${de.passes.join('>')})`);
  const old0 = await frame(srvBase.url, PHONE, { noBloom: true });
  const old0b = await frame(srvBase.url, PHONE, { noBloom: true });   // the same BASE page loaded again: the software renderer's own page-to-page noise (usually 0, once 3 levels on 2 pixels)
  const floor = cmp(old0.px, old0b.px), c = cmp(phNoMerge.px, old0.px);
  ok(floor.mx === 0, `c0. the capture is deterministic: BASE loaded twice (page Math.random seeded) differs by max ${floor.mx}/255 (want 0)`);
  ok(c.mx <= 1, `c. fold is lossless: phone frame vs BASE with glow 0: max ${c.mx}/255, ${c.n1} pixels differ by > 1 (want max <= 1 on every pixel)`);
  const old1 = await frame(srvBase.url, PHONE);
  const d = cmp(phNoMerge.px, old1.px);
  ok(d.mx <= 4, `d. against BASE with its glow: max ${d.mx}/255 (want <= 4), ${d.n4} pixels differ by > 4`);
  // e. grain moves with the clock, vignette darkens the corners
  const t2 = await frame(srv.url, PHONE, { time: 1.37 });
  let lit = 0, moved = 0; for (let i = 0; i < ph.px.length; i += 4) { const l = ph.px[i] + ph.px[i + 1] + ph.px[i + 2]; if (l > 60) { lit++; if (Math.abs(ph.px[i] - t2.px[i]) + Math.abs(ph.px[i + 1] - t2.px[i + 1]) + Math.abs(ph.px[i + 2] - t2.px[i + 2]) > 0) moved++; } }
  ok(lit > 500 && moved / lit > 0.01, `e. grain moves with the clock on the phone: ${moved} of ${lit} lit pixels differ between two clock values (want > 1%)`);
  const W = ph.w, H = ph.h, noVig = await frame(srv.url, PHONE, { uVig: 1.0 });
  const mean = (f, x0, y0, x1, y1) => { let sum = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * W + x) * 4; sum += f.px[i] + f.px[i + 1] + f.px[i + 2]; n++; } return sum / Math.max(1, n); };
  const reg = [W >> 2, Math.floor(H * 0.72), (W * 3) >> 2, Math.floor(H * 0.95)];   // the lit floor glow in the lower half, away from the centre: the vignette darkens it
  const withV = mean(ph, ...reg), withoutV = mean(noVig, ...reg);
  ok(withoutV > 30 && withoutV / Math.max(1e-9, withV) >= 1.1, `e. the vignette still works inside the folded pass: the lit floor glow is ${(withoutV / Math.max(1e-9, withV)).toFixed(2)}x brighter with the vignette switched off (uVig 1 vs 0.35; want >= 1.1)`);
  for (const f of [ph, phNoMerge, de, old0, noVig]) if (f.errs.length) { ok(false, 'console / page errors: ' + f.errs[0].slice(0, 140)); break; }
} finally { await browser.close(); srv.close(); srvBase.close(); }
console.log(fails ? `FAIL: ${fails} assertion(s)` : 'PASS: t1017u-phone-post-pipeline');
process.exit(fails ? 1 : 0);
