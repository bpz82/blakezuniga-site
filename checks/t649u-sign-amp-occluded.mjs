#!/usr/bin/env node
// t649u-sign-amp-occluded (WB-41; Blake t649u/t651u: the Precious Memories plaque "floats" over the amp on a real iPhone;
// approved look change Blake 7:58 PM ET Dec 1 2026: "let the amp cover the sign"; notes slowload-notes/t649u-sign/FINDINGS.md).
// Protects: wherever the amp is in front of the plaque, the amp covers it, on phones exactly as on desktop. The plaque is drawn in
// the photo panel's own pass (opaque list, its desktop renderOrder < 0, transparent false), so every scene mesh drawn after it
// (the amp) covers it. No phone-only on-top bump (renderOrder 50 + ro with transparent true = drawn after every opaque mesh with
// depthTest off = always over the amp, 2409bf5). Placement is NOT this check's business (t457u-sign-centered pins inlaySign).
//
// (A) Node source pins on photo-tv/photo-tv.js mountPhotoTV(): the bake loop over neonParts sets renderOrder = ro and
//     transparent = false for every viewport (no `ph ? 50 + ro`, no `transparent = ph`), and no renderOrder >= 50 / Infinity is
//     assigned to a plaque part anywhere in the file.
// (B) Browser (Playwright chromium, software GL, local static server), home page / at 393x852 (phone emulation: isMobile +
//     hasTouch, DPR 3) and 1280x800, once the photo panel is baked and the amp is shown. All renders are synchronous inside one
//     page task with renderer.render (the page's own wrapped render, so the panel place() hook runs), read back with readPixels:
//       live state  the three plaque parts (sign-plaque, sign-lettering, sign-neon-glow) have renderOrder < 0, transparent false
//                   (what the bake left, on this viewport)
//       amp-front   a camera on the line plaque -> amp centre, beyond the amp, looking at the amp (the amp straight between the
//                   eye and the plaque). Four renders: all / sign hidden / amp hidden / both hidden.
//                     sign mask  = (amp hidden) vs (both hidden): where the plaque draws with no amp
//                     amp mask   = (sign hidden) vs (both hidden): where the amp draws
//                     overlap    = sign mask AND amp mask  (must be >= 200 px, else the view proves nothing -> FAIL)
//                     leak       = overlap pixels where (all) differs from (sign hidden): the plaque shows through the amp
//                   PASS needs leak == 0 (the amp covers the plaque everywhere it is in front of it).
//       guitar-front  (t967u) the same four renders with dbg.G (the guitar group) as the occluder and the amp hidden; overlap >= 200 px and
//                   leak == 0 required (the guitar covers the plaque; the 2409bf5 phone bump drew it over the guitar too).
//       home spin   24 home-orbit cameras (every 15 deg of yaw from the hold yaw, hold pitch, the live home orbit centre and
//                   radius): leak == 0 at every yaw (overlap / leak / old-state leak are printed per yaw where they overlap).
//       home hold   the reference hold pose photo-tv.js bakes the panel against (refCamPose maths: layout.json camera yaw / pitch
//                   or HOME_CAMERA): plaque drawn, amp/plaque overlap reported, and the full frame with the live (new) state must
//                   equal the frame with the old state set in the same task (phones: renderOrder 50 + ro, transparent true;
//                   desktop: ro / false as before), i.e. the home-hold look is unchanged by the fix. State is restored after.
//     No uncaught page errors.
// Plants (each FAILs; checks/logs/t649u-sign-amp-occluded-wb41-plants.log; --plant <n> rewrites the SERVED + pinned photo-tv.js
// in memory, the working tree is not edited):
//   (1) the old phone bump restored (`ph ? 50 + ro : ro` / transparent = ph);  (2) renderOrder 50 + ro on every viewport;
//   (3) transparent = true on every viewport with renderOrder ro (transparent list = after the amp, depthTest off).
// Usage: node checks/t649u-sign-amp-occluded.mjs [--root <siteRoot>] [--no-browser] [--rev <sha>] [--plant 1|2|3]
// Exit 0 PASS, 1 FAIL. Node part < 1 s; browser ~6 min (software GL: the amp is shown ~330 s after load; 900 s watchdog = ENV).
// t967u (Dec 10 2026, live hotfix on main 1fb18eb): ported to the main line (no shared/orbit.js: HOME_CAMERA constants inlined) + guitar-front view.
//           Evidence t967u: checks/logs/t649u-sign-amp-occluded-t967u-before.log (1fb18eb, FAIL) / -t967u-after.log (PASS).
// Evidence (ZP line, WB-41): before (--rev 3748826: photo-tv.js served from HEAD; the only other diff vs HEAD is this new file):
//           checks/logs/t649u-sign-amp-occluded-wb41-before.log -> FAIL (exit 1)
//           after (WB-41 fix):         checks/logs/t649u-sign-amp-occluded-wb41-after.log  -> PASS (exit 0)
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const root = path.resolve(opt('--root') || path.join(HERE, '..'));
const NO_BROWSER = argv.includes('--no-browser');
const REV = opt('--rev'), PLANT = opt('--plant');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'} ${msg}${extra ? '  [' + extra + ']' : ''}`); return c; };
const info = (msg) => console.log(`info ${msg}`);
console.log('root: ' + root + (REV ? `  photo-tv/photo-tv.js from git ${REV}` : '') + (PLANT ? `  PLANT ${PLANT}` : ''));

// ---------- (A) Node source pins ----------
// --rev <sha>: photo-tv/photo-tv.js is read AND served from `git show <sha>:photo-tv/photo-tv.js` (fail-before, no tree copy);
// --plant <n>: a planted regression applied to the served + pinned photo-tv.js (the working tree is not edited).
let src = REV ? execFileSync('git', ['-C', root, 'show', `${REV}:photo-tv/photo-tv.js`], { encoding: 'utf8', maxBuffer: 1 << 26 })
  : fs.readFileSync(path.join(root, 'photo-tv/photo-tv.js'), 'utf8');
const FIXED = 'if (m.renderOrder !== ro || m.material.transparent !== false) { m.renderOrder = ro; m.material.transparent = false; m.material.needsUpdate = true; }';
const PLANTS = {
  1: 'if (m.renderOrder !== (ph ? 50 + ro : ro) || m.material.transparent !== ph) { m.renderOrder = ph ? 50 + ro : ro; m.material.transparent = ph; m.material.needsUpdate = true; }',
  2: 'if (m.renderOrder !== 50 + ro || m.material.transparent !== true) { m.renderOrder = 50 + ro; m.material.transparent = true; m.material.needsUpdate = true; }',
  3: 'if (m.renderOrder !== ro || m.material.transparent !== true) { m.renderOrder = ro; m.material.transparent = true; m.material.needsUpdate = true; }',
};
if (PLANT) {
  if (!PLANTS[PLANT] || !src.includes(FIXED)) { console.log(`FAIL plant ${PLANT} could not be applied`); process.exit(1); }
  src = src.replace(FIXED, PLANTS[PLANT]);
}
const overlay = (REV || PLANT) ? new Map([['/photo-tv/photo-tv.js', src]]) : new Map();
{
  const i = src.indexOf('for (const [m, ro, z] of neonParts)');
  const loop = i >= 0 ? src.slice(i, src.indexOf('S.neon.inset', i)) : '';
  ok(!!loop, 'A. bake loop `for (const [m, ro, z] of neonParts)` found in photo-tv.js');
  const code = loop.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  ok(/m\.renderOrder\s*=\s*ro\s*;/.test(code), 'A. bake loop sets m.renderOrder = ro (the desktop order) on every viewport');
  ok(/m\.material\.transparent\s*=\s*false\s*;/.test(code), 'A. bake loop sets m.material.transparent = false on every viewport');
  ok(!/50\s*\+\s*ro/.test(code), 'A. no phone on-top bump `50 + ro` in the bake loop');
  ok(!/transparent\s*=\s*ph\b/.test(code), 'A. no `transparent = ph` in the bake loop');
  const lines = src.split('\n').filter((l) => !/^\s*\/\//.test(l) && /(neonParts|signBoard|neonMesh|neonGlow|\bm\.renderOrder)/.test(l) && /renderOrder\s*=\s*[^=]/.test(l));
  const hi = lines.filter((l) => /renderOrder\s*=\s*(ph\s*\?\s*)?(\d{2,}|Infinity|5\d\s*\+)/.test(l) || /50\s*\+\s*ro/.test(l));
  ok(hi.length === 0, 'A. no renderOrder >= 50 / Infinity assigned to a plaque part anywhere in photo-tv.js', hi.map((l) => l.trim().slice(0, 90)).join(' | '));
}

// ---------- (B) browser ----------
const loadPlaywright = () => {
  for (const base of ['/workspace/website/node-checks/', root + '/', HERE + '/', process.cwd() + '/']) {
    const req = createRequire(base + 'x.js');
    for (const n of ['playwright', 'playwright-core']) { try { return req(n); } catch (_) { } }
  }
  return null;
};
const chromePath = () => {
  const dir = path.join(os.homedir(), '.cache', 'ms-playwright');
  let c = []; try { c = fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]); } catch (_) { }
  for (const d of c) { const p = path.join(dir, d, 'chrome-linux64/chrome'); if (fs.existsSync(p)) return p; }
  return undefined;
};
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm' };

// in-page probe (one task: no frame can run between the renders)
async function probe(phone) {
  const HC = { fov: 38, near: 2, far: 2000, yaw: 0.6, pitch: 0.55 };   // main line: index.html camera fov 38 / near 2 / far 2000 and BOOT_HOME yaw 0.6 pitch 0.55 (no shared/orbit.js on main)
  const dbg = window.__dbg, S = window.__photoTV, h = window.__ampHandle, amp = h && h.object3d, G = dbg.G;
  const { renderer, scene } = dbg;
  const parts = ['sign-plaque', 'sign-lettering', 'sign-neon-glow'].map((n) => S.panel.getObjectByName(n)).filter(Boolean);
  const live = parts.map((m) => ({ name: m.name, ro: m.renderOrder, transparent: m.material.transparent, depthTest: m.material.depthTest, visible: m.visible }));
  const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const shot = (cam) => { renderer.setRenderTarget(null); renderer.render(scene, cam); const b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
  let occ = amp;   // the occluder under test (amp or guitar group); four()/measure() hide and show it
  const ampVis = amp.visible, gVis = G.visible, signVis = parts.map((m) => m.visible);
  const setSign = (v) => parts.forEach((m, i) => { m.visible = v ? signVis[i] : false; });
  const four = (cam) => {
    const r = {};
    const oV = occ.visible, other = amp, otherV = other.visible;
    if (occ === G) other.visible = false;   // guitar-front: the amp is out of the scene; amp and home views keep the guitar as the live page has it
    setSign(true); occ.visible = true; r.all = shot(cam);
    setSign(false); r.noSign = shot(cam);
    setSign(true); occ.visible = false; r.noAmp = shot(cam);
    setSign(false); r.none = shot(cam);
    setSign(true); occ.visible = oV; other.visible = otherV;
    return r;
  };
  const diff = (a, b, i) => a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2];
  const measure = (r) => {
    let sign = 0, ampN = 0, overlap = 0, leak = 0, signVisible = 0;
    for (let i = 0; i < r.all.length; i += 4) {
      const s = diff(r.noAmp, r.none, i), a = diff(r.noSign, r.none, i);
      if (s) sign++; if (a) ampN++;
      if (diff(r.all, r.noSign, i)) signVisible++;
      if (s && a) { overlap++; if (diff(r.all, r.noSign, i)) leak++; }
    }
    return { sign, amp: ampN, overlap, leak, signVisible };
  };
  // occluder-front camera: on the line plaque -> occluder centre, beyond the occluder, looking at it (the occluder straight between eye and plaque)
  const V = parts[0].position.constructor;
  const P = new V(); parts[0].getWorldPosition(P);
  const frontCam = (obj) => {
    const A = new V(), tmp = new V(); let n = 0, rad = 0;
    obj.updateMatrixWorld(true);
    obj.traverse((o) => { if (o.isMesh && o.geometry) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); tmp.copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld); A.add(tmp); n++; } });
    A.multiplyScalar(1 / Math.max(1, n));
    obj.traverse((o) => { if (o.isMesh && o.geometry) { tmp.copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld); const s = o.matrixWorld.getMaxScaleOnAxis(); rad = Math.max(rad, tmp.distanceTo(A) + o.geometry.boundingSphere.radius * s); } });
    const cam = dbg.camera.clone();
    const dir = A.clone().sub(P).normalize();
    cam.position.copy(A).addScaledVector(dir, rad * 3.2); cam.near = 0.01; cam.far = Math.max(5000, P.distanceTo(cam.position) * 2); cam.fov = 40;
    cam.lookAt(A); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    return { cam, dist: +P.distanceTo(A).toFixed(3), rad: +rad.toFixed(3) };
  };
  const ampV = frontCam(amp), gV = frontCam(G);
  const cam = ampV.cam;
  const front = measure(four(cam)); front.dist = ampV.dist; front.ampRad = ampV.rad;
  occ = G;   // guitar-front: same four renders with the guitar as the occluder (the amp hidden)
  const gfront = measure(four(gV.cam)); gfront.dist = gV.dist; gfront.ampRad = gV.rad;
  occ = amp;
  // old state = what HEAD 3748826's bake left: phones 50 + ro / transparent true; desktop ro / transparent false (unchanged)
  const saved = parts.map((m) => [m.renderOrder, m.material.transparent]);
  const desk = parts.map((m) => m.renderOrder < 50 ? m.renderOrder : m.renderOrder - 50);
  const withOld = (fn) => {
    parts.forEach((m, i) => { m.renderOrder = phone ? 50 + desk[i] : desk[i]; m.material.transparent = !!phone; m.material.needsUpdate = true; });
    try { return fn(); } finally { parts.forEach((m, i) => { m.renderOrder = saved[i][0]; m.material.transparent = saved[i][1]; m.material.needsUpdate = true; }); }
  };
  const oldFront = withOld(() => measure(four(cam)));
  occ = G; const oldGFront = withOld(() => measure(four(gV.cam))); occ = amp;
  // home orbit cameras: the reference hold pose photo-tv.js bakes the panel against (refCamPose: layout.json camera yaw / pitch
  // or HOME_CAMERA, on the live home orbit centre + radius), then the whole home spin (yaw sweep at the hold pitch)
  const O = dbg.homeOrbit, Lc = (window.__homeLayout || {}).camera || {};
  const y0 = Lc.yaw != null ? +Lc.yaw : HC.yaw, p0 = Lc.pitch != null ? +Lc.pitch : HC.pitch;
  const orbitCam = (yaw) => {
    const c = dbg.camera.clone(); c.fov = HC.fov; c.near = HC.near; c.far = HC.far; c.aspect = dbg.camera.aspect;
    c.position.set(O.cx + Math.sin(yaw) * Math.cos(p0) * O.R, O.cy + Math.sin(p0) * O.R, O.cz + Math.cos(yaw) * Math.cos(p0) * O.R);
    c.lookAt(O.cx, O.cy, O.cz); c.updateProjectionMatrix(); c.updateMatrixWorld(true); return c;
  };
  const holdCam = orbitCam(y0);
  const homeLive = four(holdCam), hl = measure(homeLive);
  const old = withOld(() => shot(holdCam));
  let homeDiff = 0; for (let i = 0; i < old.length; i += 4) if (diff(old, homeLive.all, i)) homeDiff++;
  const sweep = [];
  for (let k = 0; k < 24; k++) {
    const yaw = y0 + k * Math.PI / 12, c = orbitCam(yaw), r = four(c), mm = measure(r);
    let oldLeak = 0; if (mm.overlap) { const o = withOld(() => shot(c)); for (let i = 0; i < o.length; i += 4) if (diff(r.noAmp, r.none, i) && diff(r.noSign, r.none, i) && diff(o, r.noSign, i)) oldLeak++; }
    sweep.push({ deg: k * 15, overlap: mm.overlap, leak: mm.leak, oldLeak, sign: mm.sign });
  }
  return { live, W, H, front, gfront, oldGFront, home: hl, homeDiff, oldFront, sweep, hold: { yaw: y0, pitch: p0, R: O.R },
    mode: document.body.dataset.mode || '', panelVisible: S.panel.visible, inset: S.neon && S.neon.inset ? { x: S.neon.inset.x, y: S.neon.inset.y, side: S.neon.inset.side } : null };
}

const PW = NO_BROWSER ? null : loadPlaywright();
if (!NO_BROWSER && ok(!!PW, 'B. Playwright available')) {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const type = MIME[path.extname(p)] || 'application/octet-stream';
    if (overlay.has(p)) { res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }); return res.end(overlay.get(p)); }
    const fp = path.join(root, p);
    if (!fp.startsWith(root) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await PW.chromium.launch({ executablePath: chromePath(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const watchdog = setTimeout(() => { console.log('FAIL watchdog 900 s (ENV)'); process.exit(1); }, 900000);
  await Promise.all([[393, 852, true], [1280, 800, false]].map(async ([w, hgt, phone]) => {
    const tag = `${w}x${hgt}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: phone ? 3 : 1, hasTouch: phone, isMobile: phone });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    const t0 = Date.now();
    let m = null;
    try {
      await page.goto(base + '/');
      await page.waitForFunction(() => {
        const S = window.__photoTV, h = window.__ampHandle;
        return S && S.panel && S.neon && S.neon.inset && S.panel.visible && window.__amp7Shown === true && h && h.object3d
          && ['sign-plaque', 'sign-lettering', 'sign-neon-glow'].every((n) => S.panel.getObjectByName(n));
      }, null, { timeout: 780000, polling: 500 });
      // t1017u r3 (A3, root cause of the failure under two side-by-side browser jobs): __amp7Shown only says the amp has STARTED to appear. While it fades in its materials are TRANSPARENT (drawn after the plaque: the plaque
      // "leaks" through it) and its placement is still moving (measured: amp at [-121,0,-22] at that moment, [-53,-2.3,-66] when settled; desktop [-86,0,-39] -> [-87,-0.2,-29]). On a quiet box the fade is over before the
      // probe; under load it is not, so the probe measured a half-faded, half-placed amp. READY SIGNAL = the page's own end-of-boot flags, then the amp and the plaque hold still for 30 frames.
      await page.waitForFunction(() => document.body.classList.contains('zg-amp-settled') && !!(window.__amp8 && window.__amp8.fadedT), null, { timeout: 780000, polling: 500 });
      await page.waitForFunction(() => new Promise((res) => {
        const a = window.__ampHandle.object3d, q = window.__photoTV.panel.getObjectByName('sign-plaque'), snap = () => { a.updateMatrixWorld(true); q.updateMatrixWorld(true); return a.matrixWorld.elements.concat(q.matrixWorld.elements).map((x) => x.toFixed(4)).join(','); };
        let prev = snap(), n = 0; const tick = () => { const cur = snap(); if (cur !== prev) { prev = cur; n = 0; } else n++; if (n >= 30) return res(true); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }), null, { timeout: 300000 });
      const st = () => page.evaluate(() => { const a = window.__ampHandle.object3d, p = new a.position.constructor(); a.getWorldPosition(p); const q = new p.constructor(); window.__photoTV.panel.getObjectByName('sign-plaque').getWorldPosition(q); return { cls: document.body.className, amp: [p.x, p.y, p.z].map((x) => +x.toFixed(3)), plaque: [q.x, q.y, q.z].map((x) => +x.toFixed(3)), fadedT: !!(window.__amp8 && window.__amp8.fadedT) }; });
      info(`${tag} state at ready ${JSON.stringify(await st())}`);
      m = await page.evaluate(probe, phone);
      info(`${tag} state after probe ${JSON.stringify(await st())}`);
    } catch (e) { info(`${tag} ERROR ${e.message.split('\n')[0]}`); }
    const s = Math.round((Date.now() - t0) / 1000);
    if (!ok(!!m, `B. ${tag} panel baked + amp shown + probe ran`, `${s} s, mode '${m ? m.mode : '?'}'`)) { await ctx.close(); return; }
    const out = [];
    const rep = (c, msg, extra) => out.push([c, msg, extra]);
    rep(m.live.length === 3, `B. ${tag} three plaque parts found`, m.live.map((p) => p.name).join(', '));
    for (const p of m.live) rep(p.ro < 0 && p.transparent === false, `B. ${tag} live ${p.name}: renderOrder ${p.ro} (< 0), transparent ${p.transparent} (false), depthTest ${p.depthTest}`);
    const f = m.front;
    rep(f.sign > 0 && f.amp > 0 && f.overlap >= 200, `B. ${tag} amp-front view really puts the amp in front of the plaque`, `sign ${f.sign} px, amp ${f.amp} px, overlap ${f.overlap} px, plaque-amp ${f.dist}, amp radius ${f.ampRad}`);
    const g = m.gfront;
    rep(g.sign > 0 && g.amp > 0 && g.overlap >= 200, `B. ${tag} guitar-front view really puts the guitar in front of the plaque`, `sign ${g.sign} px, guitar ${g.amp} px, overlap ${g.overlap} px, plaque-guitar ${g.dist}, guitar radius ${g.ampRad}`);
    rep(g.leak === 0, `B. ${tag} guitar-front: the guitar covers the plaque (leak through the guitar == 0 px)`, `leak ${g.leak} / overlap ${g.overlap} px; old on-top state in the same view: leak ${m.oldGFront.leak} / ${m.oldGFront.overlap}`);
    rep(f.leak === 0, `B. ${tag} amp-front: the amp covers the plaque (leak through the amp == 0 px)`, `leak ${f.leak} / overlap ${f.overlap} px; old on-top state in the same view: leak ${m.oldFront.leak} / ${m.oldFront.overlap}`);
    const hm = m.home;
    const sw = m.sweep, swOv = sw.filter((x) => x.overlap > 0);
    // the panel is baked once in the world, so on part of the spin it is behind the camera / off screen: the sweep must still see it often
    const drawn = sw.filter((x) => x.sign > 0).length;
    // (measured on the fix: phone 393x852 3 / 24 = the hold yaw and its two neighbours; desktop 1280x800 8 / 24)
    rep(sw.length === 24 && sw[0].sign > 0 && drawn >= 3, `B. ${tag} home spin sweep: 24 orbit yaws (15 deg) at the hold pitch, plaque drawn at the hold yaw and >= 3 yaws`, `drawn at ${drawn} / ${sw.length}`);
    rep(sw.every((x) => x.leak === 0), `B. ${tag} home spin sweep: the amp covers the plaque at every yaw where it is in front (leak 0 px)`,
      swOv.length ? swOv.map((x) => `${x.deg}deg overlap ${x.overlap} leak ${x.leak} (old ${x.oldLeak})`).join('; ') : 'amp never in front of the plaque on this spin');
    info(`${tag} hold pose yaw ${m.hold.yaw} pitch ${m.hold.pitch} R ${(+m.hold.R).toFixed(2)}`);
    rep(hm.sign > 0, `B. ${tag} home hold: plaque drawn`,`sign ${hm.sign} px, visible ${hm.signVisible} px, amp ${hm.amp} px, amp/plaque overlap ${hm.overlap} px, leak ${hm.leak}`);
    rep(m.homeDiff === 0, `B. ${tag} home hold: frame with the live state == frame with the old phone on-top state (look unchanged at the hold)`, `${m.homeDiff} px differ`);
    rep(errs.length === 0, `B. ${tag} no uncaught page errors`, errs.slice(0, 2).join(' | '));
    info(`${tag} inset ${JSON.stringify(m.inset)}  buffer ${m.W}x${m.H}`);
    for (const [c, msg, extra] of out) ok(c, msg, extra);
    await ctx.close();
  }));
  clearTimeout(watchdog);
  await browser.close();
  server.close();
}
console.log(fails ? `FAIL t649u-sign-amp-occluded (${fails} failing)` : 'PASS t649u-sign-amp-occluded');
process.exit(fails ? 1 : 0);
