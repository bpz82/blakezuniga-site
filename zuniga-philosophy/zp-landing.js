/*
 * Zuniga Philosophy landing page (Blake t560u, preview only).
 * Home background (zp-scene.js) + a 3D yellow legal pad with ZUNIGA / PHILOSOPHY printed on its page (t619u), entrance =
 * entranceState() (zp-entrance.js). One screen (t619u): fitLayout() (zp-fit.js) sizes copy + Apply as CSS vars, #zp-hero
 * takes the rest and the camera fits the pad into it (padFitPoints + fitDistance, proven by checks/t619u-zp-one-screen.mjs).
 * The title is drawn into the paper texture only after document.fonts.load + check (never a stand-in font).
 * No static three import: on WebGL / CDN failure the CSS pad fallback is built. Marks: zp-scene-ready, zp-entrance-done.
 */
import { ENTRANCE_END_MS, entranceState, floatOffset, padSpec, PAD_SCALE, spinStep, dragYaw, dampK } from './zp-entrance.js';
import { fitLayout, layoutVars, padFitPoints, fitDistance, PAD_TITLE, FOV, ELEV } from './zp-fit.js';

const LOAD_TIMEOUT_MS = 12000;
const FONT_WAIT_MS = 2500; // how long the first frame waits for the title font (the pad starts invisible anyway)

const hero = document.getElementById('zp-hero');

/* ---------------- one-screen layout ---------------- */
function applyLayout() {
  const vars = layoutVars(fitLayout({ w: window.innerWidth, h: window.innerHeight }));
  for (const k in vars) document.documentElement.style.setProperty(k, vars[k]);
}
applyLayout();
window.addEventListener('resize', applyLayout);

/* ---------------- title font (started right away, in parallel with three.js) ---------------- */
const fontSpec = '400 100px ' + PAD_TITLE.family;
const titleFont = (document.fonts && document.fonts.load
  ? document.fonts.load(fontSpec).then(() => document.fonts.check(fontSpec), () => false)
  : Promise.resolve(false));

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
    pad.append(h1); // t619u: the title is printed on the CSS pad too
    wrap.append(pad);
    hero.append(wrap);
    hero.dataset.state = 'fallback';
  } catch (err) {
    console.warn('[zp] CSS fallback failed too', err);
  }
}

/* ---------------- title printed on the pad's top page ---------------- */
// Draws ZUNIGA (mainWidthFrac of the page width) with PHILOSOPHY beneath (subScale x), centred under the binding, in dark
// slightly transparent ink multiplied onto the paper so the blue rules show through. Returns false (draws nothing) until
// the page font is really available, so the texture never gets a stand-in font.
function drawPadTitle(g, cv, pxIn) {
  const T = PAD_TITLE;
  if (!document.fonts || !document.fonts.check('400 100px ' + PAD_TITLE.family)) return false;
  g.save();
  g.font = '400 100px ' + T.family;
  const mainPx = (100 * cv.width * T.mainWidthFrac) / g.measureText(T.main).width;
  const subPx = mainPx * T.subScale;
  g.font = '400 ' + mainPx.toFixed(2) + 'px ' + T.family;
  const capEm = (g.measureText('Z').actualBoundingBoxAscent || mainPx * 0.7) / mainPx;
  const mainBase = T.mainBaselineIn * pxIn;
  const subBase = mainBase + T.subGapEm * mainPx + capEm * subPx;
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = T.inkAlpha;
  g.fillStyle = T.ink;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(T.main, cv.width / 2, mainBase);
  g.font = '400 ' + subPx.toFixed(2) + 'px ' + T.family;
  g.fillText(T.sub, cv.width / 2, subBase);
  g.restore();
  return true;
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

/* ---------------- 3D hero ---------------- */
async function start3D(reduced) {
  if (!hero) throw new Error('#zp-hero missing');
  if (!hasWebGL()) throw new Error('WebGL not available');
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('3D load timed out')), LOAD_TIMEOUT_MS));
  const S = await Promise.race([import('./zp-scene.js'), timeout]);
  const THREE = S.THREE;

  const touch = (navigator.maxTouchPoints || 0) > 0;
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
    const pad = buildPad(THREE, k, maxAniso, mobile ? 1024 : 1536);
    const padBottom = 14;
    const padY = padBottom + pad.H / 2;
    pad.group.position.set(0, padY, 0);
    pad.group.rotation.set(pad.spec.pose.tiltX, pad.spec.pose.tiltY, pad.spec.pose.tiltZ);
    scene.add(pad.group);

    const padBlob = S.buildBlob();
    padBlob.scale.set(pad.W * 1.3, pad.W * 0.42, 1);
    padBlob.position.set(0, 0.06, 2);
    scene.add(padBlob);

    const focusC = new THREE.Vector3(0, padY, 0);
    const stage = S.setupStage(renderer, scene, camera, { center: focusC, radius: L * 0.55 }, mobile);
    stage.catcher.material.opacity = 0;
    let raf = 0; // animation frame id (0 = loop idle)

    // camera framing (t619u): fit the pad at every idle-spin yaw (+ overshoot / float) into the hero size it gets
    const fitPts = padFitPoints(k, padY);
    function frameCamera(w, h) {
      const { target, dist } = fitDistance(fitPts, w / h);
      camera.position.set(target[0], target[1] + Math.sin(ELEV) * dist, target[2] + Math.cos(ELEV) * dist);
      camera.lookAt(target[0], target[1], target[2]);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
    }
    function resize() {
      const w = Math.max(1, hero.clientWidth), h = Math.max(1, hero.clientHeight);
      stage.resize(w, h);
      frameCamera(w, h);
    }
    resize();
    let rq = 0, rkey = hero.clientWidth + 'x' + hero.clientHeight;
    // after a resize, draw once if the loop is idle (reduced motion stops it once everything has appeared)
    const onResize = () => { const key = hero.clientWidth + 'x' + hero.clientHeight; if (key === rkey) return; rkey = key; if (!rq) rq = requestAnimationFrame(() => { rq = 0; resize(); if (!raf) stage.render(); }); };
    if (window.ResizeObserver) new ResizeObserver(onResize).observe(hero); else window.addEventListener('resize', onResize);

    // print the title once the font is in (the first frame waits up to FONT_WAIT_MS; a late font prints it on arrival)
    titleFont.then((ok) => {
      if (ok && drawPadTitle(pad.g, pad.cv, pad.pxIn)) { pad.paperTex.needsUpdate = true; if (!raf) stage.render(); }
      else console.warn('[zp] title font unavailable: the pad stays plain');
    });
    await Promise.race([titleFont, new Promise((r) => setTimeout(r, FONT_WAIT_MS))]);

    // compile every program before the clock starts so the pop-in has no first-use stall (parallel where supported)
    try { if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera); } catch (_) { /* compiled lazily instead */ }

    const PAD_RISE = size * 0.3, FLOAT_Y = size * 0.025, FLOAT_RX = 0.012;
    const setOp = (mats, o) => {
      for (const m of mats) m.opacity = o;
    };
    let finalized = false;
    const sp = { t: 0, yaw: 0 }; // t577u: spin clock + target yaw (the home guitar's showT / showYaw); `shown` follows with damp(12)
    let shown = 0;
    function apply(t) {
      const st = entranceState(t, { reduced });
      const f = floatOffset(t, { reduced });
      pad.group.visible = st.pad.opacity > 0.001;
      pad.group.scale.setScalar(st.pad.scale);
      pad.group.position.y = padY + st.pad.y * PAD_RISE + f.y * FLOAT_Y;
      pad.group.rotation.x = pad.spec.pose.tiltX + f.rx * FLOAT_RX;
      pad.group.rotation.y = pad.spec.pose.tiltY + shown;
      setOp(pad.mats, st.pad.opacity);
      padBlob.material.opacity = 0.85 * st.pad.opacity;
      stage.catcher.material.opacity = 0.5 * st.pad.opacity;
      // materials stay transparent at opacity 1 after landing: flipping them opaque would recompile programs mid-motion
      if (st.done && !finalized) {
        finalized = true;
        mark('zp-entrance-done', 'zpDone');
        if (reduced) { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; }
      }
      return st.done;
    }

    // clock runs only while the hero is on screen and the tab is visible, so the entrance is never skipped
    let elapsed = 0, last = 0, onScreen = true;
    const stopAfterDone = reduced;
    function frame(now) {
      raf = 0;
      const dt = last ? Math.min(50, now - last) : 0;
      last = now;
      elapsed += dt;
      const sec = dt / 1000;
      if (elapsed >= ENTRANCE_END_MS) spinStep(sp, sec, { reduced });
      shown += (sp.yaw - shown) * dampK(sec);
      const done = apply(elapsed);
      stage.render();
      if (done && stopAfterDone && Math.abs(sp.yaw - shown) < 1e-4) return; // reduced motion: idle once it has appeared + a drag has settled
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
    // t577u: drag to rotate the pad about its vertical axis (yaw only, like the home guitar); vertical pans stay with the page
    let drag = null;
    canvas.style.touchAction = 'pan-y';
    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', (e) => { drag = { id: e.pointerId, x: e.clientX }; try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x; drag.x = e.clientX;
      sp.yaw += dragYaw(dx, e.pointerType); sp.t = 0;
      schedule();
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(ev, (e) => { if (drag && e.pointerId === drag.id) drag = null; });
    hero.dataset.state = '3d';
    // first frame right away (entrance t = 0: the stage + floor glow), then the entrance runs on the rAF clock
    apply(0);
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
