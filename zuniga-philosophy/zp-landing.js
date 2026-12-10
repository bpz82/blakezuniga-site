/*
 * Zuniga Philosophy landing (t560u, preview only). OWNS: wiring. Builds the pad mesh, runs the render loop, connects the modules:
 * zp-fit.js (layout, camera framing, resize decision), zp-font.js (pad title), zp-scene.js (home stage; the only three importer),
 * zp-entrance.js (pop-in + pad spec), ./zp-orbit.js (mirror of the guitar's orbit: drag / spin / damp; own failure domain,
 * if it fails the pad holds a static pose). The CAMERA orbits the pad like the home camera orbits the guitar; the pad never turns.
 * Resize: ONE path. A box change only sets a flag; frame() does setSize + refit + render in the same callback, so the buffer
 * (cleared by setSize) is never presented blank. The pad title texture is drawn once, never on resize.
 * No static three import: without WebGL / CDN the CSS pad fallback is built. Marks: zp-scene-ready, zp-entrance-done.
 */
import { ENTRANCE_END_MS, entranceState, floatOffset, padSpec, PAD_SCALE } from './zp-entrance.js';
import { fitLayout, layoutVars, padFitPoints, fitDistance, pitchFit, resizePlan, PAD_TITLE, FOV, ELEV } from './zp-fit.js';
import { loadPadFont, printPadTitle } from './zp-font.js';
import { canvasSize } from '../shared/skin.js';
import { hasTouchPoints } from '../shared/device.js';
import NOTEBOOK_SKIN from './notebook.skin.js';
import { installTheme, themeFor } from '../shared/zp-theme.js';

// t728u (Blake: the cover is black as at 425fad4): the ONE theme token style for the landing (dark surface, shared/zp-theme.js) before
// anything else draws. Caught: without it the page still works (the CSS falls back to the browser defaults), it is never a reason to lose the 3D pad.
try { installTheme(document, { surface: 'landing' }); } catch (e) { console.warn('[zp] theme tokens unavailable:', e && e.message ? e.message : e); }

// t715u apply form (shared/zp-apply-form.js): the one mount call. Wires the page's Apply for Access button to the modal. A failed import
// leaves the button doing nothing (as before). Pop out = ZP_APPLY.enabled = false in that file (mount then adds no listener).
import('../shared/zp-apply-form.js').then((A) => A.mount(document)).catch((e) => console.warn('[zp] apply form unavailable:', e && e.message ? e.message : e));

// t791u sign-in (shared/zp-signin-form.js): the one mount line. A small "Sign in" button fixed in the top-right corner (it moves no cover element);
// it opens the email + password form as a pop-in sheet. A failed import just means no button.
import('../shared/zp-signin-form.js').then((S) => S.mountCover(document)).catch((e) => console.warn('[zp] sign-in unavailable:', e && e.message ? e.message : e));

// t952u back button (shared/zp-back-home.js): the one mount line. A small chevron fixed top-left linking to blakezuniga.com; it moves no cover element. A failed import just means no button.
import('../shared/zp-back-home.js').then((B) => B.mount(document)).catch((e) => console.warn('[zp] back button unavailable:', e && e.message ? e.message : e));

const LOAD_TIMEOUT_MS = 12000;
const FONT_WAIT_MS = 2500; // first frame waits this long for the title font

const hero = document.getElementById('zp-hero');
const box = document.querySelector('main'); // 100svh: constant while the iOS toolbar moves (layout never keys off innerHeight)

/* ---------------- one-screen layout ---------------- */
let boxKey = null;
function applyLayout() {
  const next = { w: box.clientWidth, h: box.clientHeight };
  if (!resizePlan(boxKey, next).layout) return;
  boxKey = next;
  const vars = layoutVars(fitLayout(next));
  for (const k in vars) document.documentElement.style.setProperty(k, vars[k]);
}
applyLayout();
if (window.ResizeObserver) new ResizeObserver(applyLayout).observe(box); else window.addEventListener('resize', applyLayout);

/* ---------------- title font (explicit FontFace, started right away, parallel to three.js) ---------------- */
const padFont = (typeof FontFace === 'function' && document.fonts)
  ? loadPadFont({ FontFace, fonts: document.fonts, url: new URL('../assets/fonts/ZunigaMission-Regular-v3.woff2', import.meta.url).href })
  : Promise.resolve(null);

function prefersReduced() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; }
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (_) {
    return false;
  }
}

function mark(name, flag) {
  try { performance.mark(name); } catch (_) { /* ignore */ }
  document.documentElement.dataset[flag] = '1';
}

/* ---------------- CSS fallback ---------------- */
function showFallback(reason) {
  console.warn('[zp] 3D hero unavailable, showing the CSS version:', reason && reason.message ? reason.message : reason);
  try {
    if (!hero || hero.querySelector('.zp-fallback')) return;
    const old = hero.querySelector('canvas');
    if (old) old.remove();
    const spec = padSpec();
    const wrap = document.createElement('div');
    wrap.className = 'zp-fallback';
    const h1 = document.createElement('h1');
    h1.className = 'zp-title-fallback';
    const main = document.createElement('span');
    main.className = 'zp-title-main';
    main.textContent = PAD_TITLE.main;
    const sub = document.createElement('span');
    sub.className = 'zp-title-sub';
    sub.textContent = PAD_TITLE.sub;
    h1.append(main, sub);
    const pad = document.createElement('div');
    pad.className = 'zp-pad-css';
    const ofW = (inches) => (inches / spec.width).toFixed(5); // CSS lengths are fractions of the pad width
    const vars = {
      '--pad-paper': spec.paper.color,
      '--pad-line': spec.ruled.color,
      '--pad-margin': spec.margin.color,
      '--pad-binding': spec.binding.color,
      '--pad-edge': spec.edge.color,
      '--pad-aspect': spec.width + ' / ' + spec.height,
      '--pad-rule-top': ofW(spec.ruled.top),
      '--pad-rule-step': ofW(spec.ruled.spacing),
      '--pad-margin-x': ofW(spec.margin.x),
      '--pad-margin-gap': ofW(spec.margin.gap),
      '--pad-binding-h': ofW(spec.binding.height),
    };
    for (const k in vars) pad.style.setProperty(k, vars[k]);
    pad.append(h1);
    wrap.append(pad);
    hero.append(wrap);
    hero.dataset.state = 'fallback';
  } catch (err) {
    console.warn('[zp] CSS fallback failed too', err);
  }
}

/* ---------------- 3D legal pad ---------------- */
function buildPad(THREE, k, maxAniso, texW) {
  const spec = padSpec();
  const W = spec.width * k, H = spec.height * k, T = spec.thickness * k;

  // paper face: canary yellow, pale blue rules, red double margin, faint paper tooth (texW px wide: 1024 phone)
  const pxIn = texW / spec.width;
  const cv = document.createElement('canvas');
  cv.width = texW; cv.height = Math.round(spec.height * pxIn);
  const g = cv.getContext('2d');
  g.fillStyle = spec.paper.color;
  g.fillRect(0, 0, cv.width, cv.height);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.globalAlpha = 0.05;
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rnd() < 0.5 ? '#fff6b8' : '#c9b443';
    g.fillRect(rnd() * cv.width, rnd() * cv.height, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  g.globalAlpha = 1;
  const lw = Math.max(1.5, spec.ruled.widthIn * pxIn);
  g.fillStyle = spec.ruled.color;
  for (let i = 0; i < spec.ruled.count; i++) {
    const y = (spec.ruled.top + i * spec.ruled.spacing) * pxIn;
    g.fillRect(0, Math.round(y - lw / 2), cv.width, lw);
  }
  const mw = Math.max(1.5, spec.margin.widthIn * pxIn);
  g.fillStyle = spec.margin.color;
  for (const x of [spec.margin.x, spec.margin.x + spec.margin.gap]) g.fillRect(Math.round(x * pxIn - mw / 2), 0, mw, cv.height);
  const paperTex = new THREE.CanvasTexture(cv);
  paperTex.colorSpace = THREE.SRGBColorSpace;
  paperTex.anisotropy = maxAniso;

  // stacked-pages edge: thin stripes across the pad's thickness
  const edgeTex = (vertical) => {
    const c = document.createElement('canvas');
    c.width = vertical ? 128 : 16; c.height = vertical ? 16 : 128;
    const e = c.getContext('2d');
    e.fillStyle = spec.edge.color;
    e.fillRect(0, 0, c.width, c.height);
    e.fillStyle = spec.edge.lineColor;
    const n = spec.edge.pages, len = 128;
    for (let i = 0; i < n; i++) {
      const p = Math.round((i + 0.5) * len / n);
      if (vertical) e.fillRect(p, 0, 1, c.height); else e.fillRect(0, p, c.width, 1);
    }
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    return tx;
  };
  const sideMat = new THREE.MeshStandardMaterial({ map: edgeTex(true), roughness: 0.95, metalness: 0 });
  const topMat = new THREE.MeshStandardMaterial({ map: edgeTex(false), roughness: 0.95, metalness: 0 });
  const paperMat = new THREE.MeshStandardMaterial({ map: paperTex, roughness: spec.paper.roughness, metalness: spec.paper.metalness });
  const backMat = new THREE.MeshStandardMaterial({ color: spec.back.color, roughness: spec.back.roughness, metalness: 0 });
  // BoxGeometry groups: +x, -x, +y, -y, +z (front, paper), -z (back board, stays plain)
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, T), [sideMat, sideMat, topMat, topMat, paperMat, backMat]);
  body.castShadow = true;

  // glued header: maroon strip with a slight bevel (core ExtrudeGeometry, no RoundedBox addon), wrapping the top of the pages
  const b = spec.binding;
  const bindMat = new THREE.MeshStandardMaterial({ color: b.color, roughness: b.roughness, metalness: 0 });
  const bh = b.height * k, bt = b.thickness * k, bev = b.bevel * k;
  const bw = W + 2 * b.overhang * k;
  const shape = new THREE.Shape();
  shape.moveTo(-bw / 2 + bev, -bh / 2 + bev);
  shape.lineTo(bw / 2 - bev, -bh / 2 + bev);
  shape.lineTo(bw / 2 - bev, bh / 2 - bev);
  shape.lineTo(-bw / 2 + bev, bh / 2 - bev);
  shape.closePath();
  const bindGeo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, bt - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 1,
  });
  bindGeo.center();
  const binding = new THREE.Mesh(bindGeo, bindMat);
  binding.position.set(0, H / 2 - bh / 2 + 0.02 * k, 0);
  binding.castShadow = true;

  const group = new THREE.Group();
  group.add(body, binding);
  const mats = [sideMat, topMat, paperMat, backMat, bindMat];
  for (const m of mats) { m.transparent = true; m.opacity = 0; }
  return { group, mats, W, H, T, spec, g, cv, pxIn, paperTex };
}

/* Soft blob shadow plane under the notebook (index.html ~1889-1925): dark core inside a faint warm pool. t640u step 12: moved here
   from zp-scene.js unchanged (zp-scene.js is now a thin wrapper over shared/stage.js; this file owns the notebook in shared/models.js). */
function buildBlob(THREE) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const cx = cv.getContext('2d');
  cx.translate(128, 32);
  cx.scale(1, 0.25);
  const grd = cx.createRadialGradient(0, 0, 0, 0, 0, 128);
  for (const [stop, colour] of themeFor('landing').blob) grd.addColorStop(stop, colour);   // t728u: the ramp lives in shared/zp-theme.js
  cx.fillStyle = grd;
  cx.fillRect(-128, -128, 256, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 });
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.05;
  blob.renderOrder = 1;
  return blob;
}

/* ---------------- 3D hero ---------------- */
async function start3D(reduced) {
  if (!hero) throw new Error('#zp-hero missing');
  if (!hasWebGL()) throw new Error('WebGL not available');
  const motionP = import('./zp-orbit.js').catch((e) => { console.warn('[zp] motion module unavailable, the pad holds a static pose:', e && e.message ? e.message : e); return null; });
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('3D load timed out')), LOAD_TIMEOUT_MS));
  const S = await Promise.race([import('./zp-scene.js'), timeout]);
  const THREE = S.THREE;
  const M = await motionP;

  const touch = hasTouchPoints();
  const mobile = touch || Math.min(screen.width, screen.height) < 600;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Zuniga Philosophy: a yellow legal pad with Zuniga Philosophy printed on it');
  renderer.setPixelRatio(S.pixelRatioFor(mobile));
  const w0 = Math.max(1, hero.clientWidth), h0 = Math.max(1, hero.clientHeight);
  renderer.setSize(w0, h0, false);
  try {
    hero.appendChild(canvas);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, w0 / h0, 1, 2000);

    // world layout: the home title size is the unit, the pad floats over the floor like the home objects
    const L = S.HOME_L;
    const size = L * 0.16;
    const k = size * 0.27 * PAD_SCALE; // world units per pad inch
    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), mobile ? 4 : 8);
    const pad = buildPad(THREE, k, maxAniso, canvasSize(NOTEBOOK_SKIN, 'paper', mobile)); // t640u step 12: 1536 desktop / 1024 phone from notebook.skin.js (tier = this page's `mobile`, Decision 9 not applied)
    const padBottom = 14;
    const padY = padBottom + pad.H / 2;
    pad.group.position.set(0, padY, 0);
    pad.group.rotation.set(pad.spec.pose.tiltX, pad.spec.pose.tiltY, pad.spec.pose.tiltZ);
    scene.add(pad.group);
    // t710u gold title (shared/gold-title.js): the one mount call; words + layout = PAD_TITLE. Resolves to the handle, or null =
    // print the ink title (disabled via GOLD_TITLE.enabled, or the mount failed). Pop out = GOLD_TITLE.enabled = false there.
    const goldWarn = (e) => { console.warn('[zp] gold title unavailable, printing the ink title:', e && e.message ? e.message : e); return null; };
    const gold = import('../shared/gold-title.js').then((G) => G.mount(THREE, pad, { layout: PAD_TITLE, renderer, reduced }).catch(goldWarn).then((h) => (G.shouldPrintInk(h) ? null : h)), goldWarn);

    const padBlob = buildBlob(THREE);
    padBlob.scale.set(pad.W * 1.3, pad.W * 0.42, 1);
    padBlob.position.set(0, 0.06, 2);
    scene.add(padBlob);

    const focusC = new THREE.Vector3(0, padY, 0);
    const stage = S.setupStage(renderer, scene, camera, { center: focusC, radius: L * 0.55 }, mobile);
    stage.catcher.material.opacity = 0;
    let raf = 0; // animation frame id (0 = loop idle)

    // camera orbits the pad's centre (zp-orbit.js). Radius = zp-fit.js framing for the hero size, grown with the dragged pitch
    // so the pad stays inside the hero at every angle.
    const fitPts = padFitPoints(k, padY);
    const orb = M ? M.createOrbit({ yaw: 0, pitch: ELEV }) : null;
    let motionOk = !!M, fit = null, distAt = null;
    const motionFailed = (e) => { motionOk = false; console.warn('[zp] motion module failed, the pad holds a static pose:', e); };
    function frameCamera(w, h) {
      fit = fitDistance(fitPts, w / h);
      distAt = motionOk ? pitchFit(fitPts, fit.target, w / h, M.PITCH_MIN, M.PITCH_MAX, fit.dist) : null;
    }
    function poseCamera() {
      let off = null;
      if (motionOk) { try { off = M.orbitOffset(orb, distAt(orb.sPitch)); } catch (e) { motionFailed(e); } }
      if (!off) off = { x: 0, y: Math.sin(ELEV) * fit.dist, z: Math.cos(ELEV) * fit.dist };
      const t = fit.target;
      camera.position.set(t[0] + off.x, t[1] + off.y, t[2] + off.z);
      camera.lookAt(t[0], t[1], t[2]);
    }
    let sizeKey = null, needSize = false;
    function resize() { // called from frame() (renders right after) and once at start
      const w = Math.max(1, hero.clientWidth), h = Math.max(1, hero.clientHeight);
      sizeKey = { w, h };
      stage.resize(w, h);
      frameCamera(w, h);
    }
    resize();

    // print the title once the font is in (first frame waits up to FONT_WAIT_MS); t710u: only when the gold title is not mounted
    const titleDrawn = gold.then((h) => h ? true : printPadTitle(padFont, pad.g, pad.cv, pad.pxIn, () => { pad.paperTex.needsUpdate = true; if (!raf) stage.render(); }));
    titleDrawn.then((ok) => { if (!ok) console.warn('[zp] title font unavailable: the pad stays plain'); });
    await Promise.race([titleDrawn, new Promise((r) => setTimeout(r, FONT_WAIT_MS))]);

    // compile every program before the clock starts so the pop-in has no first-use stall (parallel where supported)
    try { if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera); } catch (_) { /* compiled lazily instead */ }

    const PAD_RISE = size * 0.3, FLOAT_Y = size * 0.025, FLOAT_RX = 0.012;
    const setOp = (mats, o) => {
      for (const m of mats) m.opacity = o;
    };
    let finalized = false;
    function apply(t) {
      const st = entranceState(t, { reduced });
      const f = floatOffset(t, { reduced });
      pad.group.visible = st.pad.opacity > 0.001;
      pad.group.scale.setScalar(st.pad.scale);
      pad.group.position.y = padY + st.pad.y * PAD_RISE + f.y * FLOAT_Y;
      pad.group.rotation.x = pad.spec.pose.tiltX + f.rx * FLOAT_RX;
      setOp(pad.mats, st.pad.opacity);
      padBlob.material.opacity = 0.85 * st.pad.opacity;
      stage.catcher.material.opacity = 0.5 * st.pad.opacity;
      // materials stay transparent after landing: flipping them opaque would recompile mid-motion
      if (st.done && !finalized) {
        finalized = true;
        mark('zp-entrance-done', 'zpDone');
        if (reduced) { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; }
      }
      return st.done;
    }

    // the clock runs only while the hero is on screen and the tab visible, so the entrance is never skipped
    let elapsed = 0, last = 0, onScreen = true;
    const stopAfterDone = reduced;
    function frame(now) {
      raf = 0;
      const dt = last ? Math.min(50, now - last) : 0;
      last = now;
      elapsed += dt;
      if (needSize) { needSize = false; if (resizePlan(sizeKey, { w: hero.clientWidth, h: hero.clientHeight }).size) resize(); }
      if (motionOk) { try { M.stepOrbit(orb, dt / 1000, !reduced && elapsed >= ENTRANCE_END_MS); } catch (e) { motionFailed(e); } }
      const done = apply(elapsed);
      poseCamera();
      stage.render();
      if (done && stopAfterDone && !needSize && (!motionOk || M.orbitSettled(orb))) return; // reduced motion: idle once landed and settled
      schedule();
    }
    function schedule() {
      if (!raf && onScreen && !document.hidden) raf = requestAnimationFrame(frame);
    }
    function pause() { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; }
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else schedule(); });
    if (window.IntersectionObserver) {
      new IntersectionObserver((es) => {
        onScreen = es.some((e) => e.isIntersecting);
        if (onScreen) schedule(); else pause();
      }).observe(hero);
    }
    const onBox = () => { needSize = true; schedule(); }; // coalesced: many changes -> one resize() in frame()
    if (window.ResizeObserver) new ResizeObserver(onBox).observe(hero); else window.addEventListener('resize', onBox);
    // drag = orbit the camera (yaw + pitch), the guitar's drag (canvas touch-action none: the page does not scroll)
    let drag = null;
    if (motionOk) canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', (e) => { if (!motionOk) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
      try { M.dragOrbit(orb, dx, dy, e.pointerType !== 'mouse'); } catch (err) { motionFailed(err); }
      schedule();
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(ev, (e) => { if (drag && e.pointerId === drag.id) drag = null; });
    hero.dataset.state = '3d';
    // first frame right away (entrance t = 0: the stage + floor glow), then the entrance runs on the rAF clock
    apply(0);
    poseCamera();
    stage.render();
    mark('zp-scene-ready', 'zpReady');
    schedule();
  } catch (err) {
    try { renderer.dispose(); } catch (_) { /* ignore */ }
    try { canvas.remove(); } catch (_) { /* ignore */ }
    throw err;
  }
}

start3D(prefersReduced()).catch(showFallback);
