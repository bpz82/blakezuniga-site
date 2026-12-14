// t1017u-review-closeups (Blake's review of the speed-fixes-t1017 test link, Dec 14 2026): the Explore close-up spots must be crisp and the home floor must carry no stray slab.
// Browser check (software GL), desktop 1440x900, the REAL page. Debug views are rendered synchronously in the page (the page's own loop cannot move the camera mid-measure), grain pinned.
//   a. the glow (bloom pass) is OFF at every close-up view (bridgeClose, pickupsTop, knobsTop, toggleClose) and ON at the page's home camera: it was the halo round the pickups / bridge and the white glare blob on the body
//   b. pixels: at each close-up view the frame drawn as-is equals the frame drawn with the glow forced off (max 4 levels, <= 0.02% of pixels differ); at the home view the glow is visible (it differs)
//   c. the guitar's photo textures (pickguard tortoise + body) use the desktop's full anisotropy (min(GPU max, 16))
//   e. the top photo has no baked-in screw images beside the 3D pickup screws (each screw showed twice: a pale ghost next to the real one)
//   d. the amp casts no map shadow on the floor (a hard-edged slab left of the amp); the guitar still does, and the amp's own soft contact blob is still there
// CHECK_ROOT=<dir> runs the check against another tree (the fail-before run points at the previous commit).
// Exit 0 = PASS, 1 = FAIL, 3 = ENV.
import { TREE, serve, launch, bootedPage, stillCamera } from './t1017u-browser.mjs';

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const srv = await serve(TREE); const browser = await launch();
try {
  const { page, errs } = await bootedPage(browser, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, srv.url, { until: 'done', seed: true });
  await page.evaluate(() => window.__dbg.orbit(0.6, 0.55)); await stillCamera(page);   // hold the page's own home camera (the idle spin parked)
  const r = await page.evaluate(async () => {
    const d = window.__dbg, R = d.renderer, S = d.STAGE, cv = R.domElement, out = { views: {} };
    for (const c of d.scene.children) if (c !== d.G && c !== S.floor && c !== S.catcher && !c.isLight && !c.isCamera && c.name !== 'amp') c.visible = false;   // nothing that animates by the clock (the amp is checked below)
    S.setTime(1.0);
    const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height; const g2 = c2.getContext('2d', { willReadFrequently: true });
    const snap = () => { R.shadowMap.needsUpdate = true; S.render(); R.shadowMap.needsUpdate = true; S.render(); g2.clearRect(0, 0, c2.width, c2.height); g2.drawImage(cv, 0, 0); return g2.getImageData(0, 0, c2.width, c2.height).data.slice(); };
    const diff = (A, U) => { let n = 0; for (let i = 0; i < A.length; i += 4) if (Math.max(Math.abs(A[i] - U[i]), Math.abs(A[i + 1] - U[i + 1]), Math.abs(A[i + 2] - U[i + 2])) > 4) n++; return n / (A.length / 4); };
    // home camera first (the page's own pose): the glow must be on
    out.home = { strength: (S.render(), S.bloom.strength), enabled: (S.render(), S.bloom.enabled) };
    const withGlowOff = () => { const comp = S.composer; const prev = S.bloom.enabled; S.bloom.enabled = false; const b = comp.render; comp.render = function () { S.bloom.enabled = false; return b.apply(this, arguments); }; const U = snap(); comp.render = b; S.bloom.enabled = prev; return U; };
    { const A = snap(), U = withGlowOff(); out.home.diff = diff(A, U); }
    d.walk(); await new Promise((res) => { let k = '', n = 0; const t = () => { const G = d.G, q = G.quaternion, c = [q.x, q.y, q.z, q.w, G.position.x, G.position.y, G.position.z].map((v) => v.toFixed(4)).join(); if (c === k) n++; else { n = 0; k = c; } if (n > 40) res(); else requestAnimationFrame(t); }; t(); });
    for (const v of ['bridgeClose', 'pickupsTop', 'knobsTop', 'toggleClose']) {
      if (!d.view(v)) { out.views[v] = null; continue; }
      const A = snap(); const k = S.bloom.strength, e = S.bloom.enabled, U = withGlowOff();
      out.views[v] = { strength: k, enabled: e, diff: diff(A, U) };
    }
    // c. anisotropy of the guitar's photo textures
    let aniso = 0, maps = 0; const max = R.capabilities.getMaxAnisotropy();
    d.G.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m && m.map && m.map.image) { maps++; aniso = Math.max(aniso, m.map.anisotropy); } });
    out.aniso = { aniso, maps, max };
    // e. ghost screws baked into the pickguard photo: bright, unsaturated blobs in the 4 windows round the pickup screws
    { let img = null; d.G.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m && m.map && m.map.image && m.map.image.width >= 1024 && m.map.image.height / m.map.image.width > 1.2 && !img) img = m.map.image; });
      let ghost = -1;
      if (img) { const W = img.width, H = img.height, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); ghost = 0; const r = Math.round(W * 70 / 2048);
        for (const [x, y] of [[-1.3, 5.24], [1.4, 5.24], [-1.4, 2.13], [1.5, 2.13]]) { const cx = Math.round((x + 7) / 13.4 * W), cy = Math.round((1 - (y + 7.5) / 16.6) * H), px = g.getImageData(cx - r, cy - r, 2 * r, 2 * r).data;
          for (let i = 0; i < px.length; i += 4) { const mx = Math.max(px[i], px[i + 1], px[i + 2]), mn = Math.min(px[i], px[i + 1], px[i + 2]); if (mx > 200 && (mx - mn) / mx < 0.2) ghost++; } } }
      out.ghost = ghost; }
    // d. shadows
    const amp = d.scene.getObjectByName('amp'); let ampCast = 0, ampMeshes = 0, guitarCast = 0, blob = 0;
    if (amp) amp.traverse((o) => { if (o.isMesh) { ampMeshes++; if (o.castShadow) ampCast++; if (o.geometry.type === 'PlaneGeometry' && o.material.transparent && o.material.map && o.visible) blob++; } });
    d.G.traverse((o) => { if (o.isMesh && o.castShadow) guitarCast++; });
    out.shadow = { hasAmp: !!amp, ampMeshes, ampCast, guitarCast, blob };
    return out;
  });
  console.log(JSON.stringify(r));
  ok(r.home.enabled && r.home.strength > 0.1, `a. home camera: the glow is on (strength ${r.home.strength.toFixed(3)})`);
  ok(r.home.diff > 0.0005, `b. home camera: the glow is visible (${(100 * r.home.diff).toFixed(3)}% of pixels differ with it forced off)`);
  for (const [v, x] of Object.entries(r.views)) {
    ok(!!x, `${v}: the debug view exists`); if (!x) continue;
    ok(!x.enabled && x.strength === 0, `a. ${v}: the glow is off (enabled ${x.enabled}, strength ${x.strength})`);
    ok(x.diff <= 0.0002, `b. ${v}: no glow in the frame (${(100 * x.diff).toFixed(4)}% of pixels differ from the glow-off frame; limit 0.02%)`);
  }
  ok(r.aniso.maps > 0 && r.aniso.aniso >= Math.min(r.aniso.max, 16), `c. guitar photo textures anisotropy ${r.aniso.aniso} (want >= min(GPU max ${r.aniso.max}, 16)) over ${r.aniso.maps} mapped materials`);
  ok(r.ghost >= 0 && r.ghost <= 20, `e. the top photo has no baked screw images beside the 3D screws (${r.ghost} bright unsaturated pixels in the 4 screw windows; was 162 before the fix; limit 20)`);
  ok(r.shadow.hasAmp && r.shadow.ampMeshes > 20, `d. the amp is in the scene (${r.shadow.ampMeshes} meshes)`);
  ok(r.shadow.ampCast === 0, `d. the amp casts no map shadow (${r.shadow.ampCast} of ${r.shadow.ampMeshes} meshes cast)`);
  ok(r.shadow.guitarCast > 20, `d. the guitar still casts its shadow (${r.shadow.guitarCast} meshes)`);
  ok(r.shadow.blob >= 1, `d. the amp's soft contact blob is still there (${r.shadow.blob})`);
  ok(!errs.length, `no console / page errors${errs.length ? ' (' + errs[0].slice(0, 120) + ')' : ''}`);
} finally { await browser.close(); srv.close(); }
console.log(fails ? `FAIL: ${fails} assertion(s)` : 'PASS: t1017u-review-closeups');
process.exit(fails ? 1 : 0);
