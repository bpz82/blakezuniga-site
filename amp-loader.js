
import { coarseNow, reducedMotion } from './shared/device.js';   // t965u
import { afterWorkFrame } from './shared/frame-gate.js';   // t1177: second inline module uses the same queue instance as boot + photo-tv
import { digest as placeDigest, createPlaceCache } from './shared/place-cache.js';   // t1017: remembers a finished amp placement search (one owner)
/* Lazy-load the amp after the guitar's first frame. A failure leaves the guitar running. */
window.__ampFail = 0;
/* amp11 (Blake t206u) 11a: the widget squares are ONE straight row at the bottom-left (harness.js layout()), not a ring.
   amp11WidgetRow(W, H) mirrors that layout (tile size, margins, bottom pad, safe-area insets from the row container's padding) and
   returns { x0, y0, x1, y1 } plus circles [cx, cy, r] along the row (centre line, spacing size/2, r = size/2) that stand in for the
   old 48 ring samples in the amp placement overlap tests (ringFrac = the share of those circles the amp's screen box touches). */
function amp11WidgetRow(W, H) {
  const n = Math.max(1, document.querySelectorAll('.zg-tile').length || 2), GAP = 16;
  let size = Math.round(Math.min(129, Math.max(106, W * 0.168)));
  let sl = 0, sb = 0;
  try { const r = document.querySelector('.zg-ring'); if (r) { const cs = getComputedStyle(r); sl = parseFloat(cs.paddingLeft) || 0; sb = parseFloat(cs.paddingBottom) || 0; } } catch (_) { }
  const margin = W < 600 ? 16 : 24;
  { const fit = Math.floor((W - 2 * Math.max(margin, sl + margin) - (n - 1) * GAP) / n); if (size > fit) size = Math.max(72, fit); }   // Vinyl Vault: mirrors harness.js layout() shrink-to-fit
  const pad = H > W ? 110 : 88, y1 = H - (sb + pad), y0 = y1 - size;   // home-v2: mirrors harness.js layout() (row centered, above Explore)
  const total = n * size + (n - 1) * GAP, x0 = Math.max(Math.max(margin, sl + margin), (W - total) / 2), x1 = x0 + Math.min(total, W - 2 * x0), circles = [];
  for (let x = x0 + size / 2; x <= x1 - size / 2 + 0.5; x += size / 2) circles.push([x, (y0 + y1) / 2, size / 2]);
  return { x0, y0, x1, y1, size, circles };
}
/* amp6 placement: on the floor the guitar's shadow falls on, just beyond the headstock end (the neck points at it),
   turned to face the home camera. Searched against the real home cameras (desktop 1280x800, phone 393x852 portrait,
   and this window): fully on screen above the bottom buttons, clear of the ZUNIGA title rest pose and the guitar,
   as little of the widget-ring band as possible, as close to the neck axis and the headstock as possible.
   ?ampPlace=x,z,yawDeg overrides. Result in window.__ampPlace. */
/* amp6 place v2: re-place the amp when the viewport orientation (or aspect, a lot) changes. Never while walking on the
   amp (body[data-mode]='amp' / handle.exploring): queued, applied once the mode leaves 'amp'. Own failure domain. */
function amp6PlaceWatch(h, THREE, box, qs) {
  try {
    if (!h || !h.object3d) return;
    if (window.__ampPlace && window.__ampPlace.override) return;
    let timer = 0, pending = false;
    const stale = () => {
      const p = window.__ampPlace, v = p && p.view;
      if (!v) return true;
      const w = window.innerWidth || 1, hh = window.innerHeight || 1;
      return (w >= hh ? 'landscape' : 'portrait') !== v.orientation || Math.abs(Math.log((w / hh) / (v.w / v.h))) > 0.22;
    };
    const apply = (why, force) => {
      timer = 0;
      try {
        if (!h.object3d) return false;
        if (document.body.dataset.mode === 'amp' || h.exploring) { pending = true; return false; }
        pending = false;
        if (!force && !stale()) return false;
        const moves = (window.__ampPlace && window.__ampPlace.moves) || 0;
        const a7 = amp9Place(THREE, box, qs, why), r = a7.r;   // amp9 (Blake t188u) 9d: place v9 + whole-orbit home pull-back
        const o = h.object3d;
        o.position.set(r.position.x, r.position.y, r.position.z);
        o.rotation.y = r.rotation.y;
        o.updateMatrixWorld(true);
        const k9 = amp9HomeFromModel(THREE, o);   // amp9 (Blake t188u) 9d
        try { window.__amp7SetHome(k9 || a7.k, false, a7.ox, a7.oz); } catch (_) { }
        amp7FloorPool(THREE, r.position.x, r.position.z, r.rotation.y);   // amp7
        window.__ampPlace.moves = moves + 1;
        return true;
      } catch (e) { console.warn('[amp] re-placement skipped:', e); return false; }
    };
    const kick = (why) => { if (timer) clearTimeout(timer); timer = setTimeout(() => apply(why, false), 250); };
    window.addEventListener('resize', () => kick('resize'));
    window.addEventListener('orientationchange', () => kick('orientationchange'));
    document.addEventListener('zg:mode', (e) => { if (pending && e.detail !== 'amp') kick('mode'); });
    window.__ampPlaceApply = (force) => apply('manual', force !== false);   // test/debug hook (refuses in amp mode)
    if (stale()) kick('late');   // the viewport turned while the amp was loading
  } catch (e) { console.warn('[amp] placement watch disabled:', e); }
}
/* ---------- amp7 place v4 (WEBSITE, Grok, Nov 16 2026, Blake t163u/t164u: "the amp needs to be on the ground, not
   floating" + desktop fit). v1-v3 searched only past the headstock, which on a 1280x800 home frame is up under the
   ZUNIGA title, so the amp hung in the black above the guitar. v4 searches the whole floor round the guitar for THIS
   viewport's real home camera (start pose), amp on the floor plane (y = floor), turned to face the camera (+/- a little
   so it reads 3D). Hard rules: fully inside the frame (5% margin, bottom clear of the Explore button), clear of the
   ZUNIGA title rest box (+ gap), its floor footprint clear of the guitar's, and not covering the guitar on screen.
   Then: on-screen height near 26%, near the headstock end (the Explore Amp pop-up is there), off the widget ring.
   ?ampPlace=x,z,yawDeg still overrides. The floor under the amp gets a soft warm light pool (baked into the floor's
   own glow map: one surface, no z-fighting) so its feet visibly stand on the floor. Result in window.__ampPlace. */
/* amp8 (Blake t174u): the search is a generator so the boot can run it in idle slices DURING the intro (it was one
   synchronous ~0.5-3 s block, x7 for the auto pull-back bisection). It yields every few candidates; amp7Place() /
   amp7PlaceAuto() below drain it synchronously (same results and API as amp7, used by the resize watch and tests). */
function amp8Drain(gen) { for (;;) { const r = gen.next(); if (r.done) return r.value; } }
function amp7Place(THREE, box, qs, why, opt) { return amp8Drain(amp7PlaceGen(THREE, box, qs, why, opt)); }
function* amp7PlaceGen(THREE, box, qs, why, opt) {
  const dbg = window.__dbg, G = dbg.G, GT = dbg.GT, scene = dbg.scene, V = THREE.Vector3, S = (opt && opt.scale) || 3, RK = (opt && opt.rk) || 1;
  const W = Math.max(1, window.innerWidth || 1), H = Math.max(1, window.innerHeight || 1);
  let touch = false;
  touch = coarseNow();   // t965u
  const view = { w: W, h: H, orientation: W >= H ? 'landscape' : 'portrait', touch, why: why || 'boot' };
  const prev = window.__ampPlace;
  const moves = prev && prev.version === 'amp7 place v4' && prev.moves ? prev.moves : 0;
  let floorY = 0;
  for (const c of scene.children) if (c.isMesh && c.geometry && c.geometry.type === 'CircleGeometry') { floorY = c.position.y; break; }
  const ov = (qs.get('ampPlace') || '').split(',').map(Number);
  if (ov.length === 3 && ov.every(Number.isFinite)) {
    const r = { position: { x: ov[0], y: floorY, z: ov[1] }, rotation: { x: 0, y: ov[2] * Math.PI / 180, z: 0 }, scale: S };
    window.__ampPlace = { override: true, version: 'amp7 place v4', view, floorY, moves, ...r };
    return r;
  }
  const B = box && ['xMin', 'xMax', 'yMin', 'yMax', 'zMin', 'zMax'].every(k => Number.isFinite(box[k])) ? box
    : { xMin: -9.94, xMax: 9.94, yMin: 0.55, yMax: 19.55, zMin: -5, zMax: 5 };
  const hTop = B.handle && Number.isFinite(B.handle.topY) ? B.handle.topY : 0;
  const ax0 = B.xMin - 0.35, ax1 = B.xMax + 0.35, az0 = B.zMin - 0.35, az1 = B.zMax + 1.0;
  const aTop = Math.max(B.yMax + 1.75, hTop + 0.3);
  G.updateMatrixWorld(true);
  const pts = [].concat(...GT.footprint);
  let endZ = Infinity; for (const p of pts) endZ = Math.min(endZ, p[1]);
  let hx = 0, hn = 0; for (const p of pts) if (p[1] < endZ + 0.25) { hx += p[0]; hn++; } hx /= Math.max(1, hn);
  const head = G.localToWorld(new V(hx, 0, endZ)); head.y = floorY;
  const bb = new THREE.Box3().setFromObject(G), bc = bb.getCenter(new V()), bs = bb.getSize(new V());
  const L = Math.max(bs.x, bs.z, 1);
  // home camera, starting pose, this viewport (index.html tick(), show branch)
  const asp = W / H, R = L * 0.95 * Math.max(1, 1.1 / asp) * RK, ccx = bc.x, ccz = bc.z + 6, YAW = 0.6, PITCH = 0.55;
  const cam = new THREE.PerspectiveCamera(38, asp, 2, 2000);
  cam.position.set(ccx + Math.sin(YAW) * Math.cos(PITCH) * R, bc.y + Math.sin(PITCH) * R, ccz + Math.cos(YAW) * Math.cos(PITCH) * R);
  cam.lookAt(ccx, bc.y, ccz); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  const tmp = new V();
  const px = (x, y, z) => { tmp.set(x, y, z).project(cam); return [(tmp.x + 1) / 2 * W, (1 - tmp.y) / 2 * H, tmp.z > -1 && tmp.z < 1]; };
  const fx0 = W * 0.05, fx1 = W * 0.95, fy0 = H * 0.05, fy1 = H - Math.max(H * 0.05, 92);
  // ZUNIGA title rest box (same model as amp6 place v2)
  let title = null, titleSrc = 'conservative';
  try {
    let tw = L * 0.16 * 4.6, th = L * 0.16 * 1.05, td = L * 0.16 * 0.3;
    const tm = scene.children.find(c => c.isMesh && c.geometry && c.geometry.type === 'TextGeometry');
    if (tm) { tm.geometry.computeBoundingBox(); const b = tm.geometry.boundingBox; tw = b.max.x - b.min.x; th = b.max.y - b.min.y; td = b.max.z - b.min.z; titleSrc = 'mesh'; }
    else titleSrc = 'model';
    const cp = cam.position, d = new V(bc.x - cp.x, 0, bc.z - cp.z);
    if (d.lengthSq() < 1e-8) d.set(0, 0, -1); d.normalize();
    const D = Math.max(L * 0.5, cp.distanceTo(bc)), sc = Math.min(1.2, Math.max(0.55, D / (L * 2.3)));
    const t = new V(bc.x + d.x * D * 0.2, bc.y + D * 0.17, bc.z + d.z * D * 0.2);
    const ty = Math.atan2(cp.x - t.x, cp.z - t.z), ex = [Math.cos(ty), -Math.sin(ty)], ez = [Math.sin(ty), Math.cos(ty)];
    const hx2 = tw * sc / 2 * 1.02, hy2 = th * sc / 2 + L * 0.012 + hx2 * 0.02, hz2 = td * sc / 2;
    let q0 = Infinity, q1 = Infinity, q2 = -Infinity, q3 = -Infinity;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const q = px(t.x + ex[0] * sx * hx2 + ez[0] * sz * hz2, t.y + sy * hy2, t.z + ex[1] * sx * hx2 + ez[1] * sz * hz2);
      q0 = Math.min(q0, q[0]); q1 = Math.min(q1, q[1]); q2 = Math.max(q2, q[0]); q3 = Math.max(q3, q[1]);
    }
    title = [q0, q1, q2, q3];
  } catch (_) { title = null; }
  if (!title || !title.every(Number.isFinite)) { title = [W * 0.22, 0, W * 0.78, H * 0.24]; titleSrc = 'conservative'; }
  const tgap = Math.max(18, Math.round(Math.min(W, H) * 0.035));
  const tz = [title[0] - tgap, title[1] - tgap, title[2] + tgap, title[3] + tgap];
  // amp11 (Blake t206u) 11a: widget row (harness.js layout()), circles along the row (was 48 samples round the ellipse)
  const ring = amp11WidgetRow(W, H).circles;
  // guitar: floor footprint (world xz) and on-screen silhouette (projected mesh bounds, sampled)
  const gw = []; { const st = Math.max(1, Math.ceil(pts.length / 200)); for (let i = 0; i < pts.length; i += st) { const w = G.localToWorld(new V(pts[i][0], 0, pts[i][1])); gw.push([w.x, w.z]); } }
  const gp = [];
  { const stride = Math.max(1, Math.ceil(pts.length / 240));
    for (let i = 0; i < pts.length; i += stride) for (const ly of [0.4, 2.5]) { const w = G.localToWorld(new V(pts[i][0], ly, pts[i][1])); gp.push(px(w.x, w.y, w.z)); } }
  const CLEAR = L * 0.05;   // floor gap between the amp and the guitar's footprint
  // amp8 (Blake t174u item 2; Grok per Blake t176u): the amp sits LEFT of the guitar on screen and further back
  let gcx = 0; for (const p of gp) gcx += p[0]; gcx /= Math.max(1, gp.length);
  const LEFT_MAX = 0.45;   // amp screen-rect centre x must be < 45% of the width (and left of the guitar's centre)
  function evalAt(x, z, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, behind = false;
    const P = (lx, ly, lz) => {
      const q = px(x + (lx * c + lz * s) * S, floorY + ly * S, z + (-lx * s + lz * c) * S);
      if (!q[2]) behind = true;
      x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]);
    };
    for (const lx of [ax0, ax1]) for (const lz of [az0, az1]) for (const ly of [0, aTop]) P(lx, ly, lz);
    P(0, aTop, 0);
    if (behind) return null;
    const out = Math.max(0, fx0 - x0) + Math.max(0, x1 - fx1) + Math.max(0, fy0 - y0) + Math.max(0, y1 - fy1);
    const tov = Math.max(0, Math.min(x1, tz[2]) - Math.max(x0, tz[0])) * Math.max(0, Math.min(y1, tz[3]) - Math.max(y0, tz[1]));
    if (out > 0 || tov > 0) return { rect: [x0, y0, x1, y1], ok: false, out, tov, floorHit: 0, gi: 0, giFeet: 0, rf: 0, hf: (y1 - y0) / H, cheap: true };
    // floor footprint clearance (amp-local rect, inflated)
    let floorHit = 0;
    const m = CLEAR / S;
    for (const g of gw) {
      const dx = g[0] - x, dz = g[1] - z, lx = (dx * c - dz * s) / S, lz = (dx * s + dz * c) / S;
      if (lx > ax0 - m && lx < ax1 + m && lz > az0 - m && lz < az1 + m) floorHit++;
    }
    // guitar over the amp on screen: allowed only when the amp stands BEHIND the guitar (the guitar is nearer the
    // camera) and never over the amp's lower quarter, so where its feet meet the floor always shows
    let gi = 0, giFeet = 0; const yFeet = y1 - (y1 - y0) * 0.25;
    for (const p of gp) if (p[0] > x0 - 4 && p[0] < x1 + 4 && p[1] > y0 - 4 && p[1] < y1 + 4) { gi++; if (p[1] > yFeet - 4) giFeet++; }
    const behindGuitar = Math.hypot(x - cam.position.x, z - cam.position.z) > Math.hypot(bc.x - cam.position.x, bc.z - cam.position.z);
    let rh = 0; for (const p of ring) if (p[0] + p[2] > x0 && p[0] - p[2] < x1 && p[1] + p[2] > y0 && p[1] - p[2] < y1) rh++;
    const acx = (x0 + x1) / 2, left = acx < W * LEFT_MAX && acx < gcx;   // amp8 item 2
    return { rect: [x0, y0, x1, y1], ok: floorHit === 0 && giFeet === 0 && (gi === 0 || behindGuitar) && left && behindGuitar, out, tov, floorHit, gi, giFeet, behindGuitar,
      rf: rh / ring.length, hf: (y1 - y0) / H, acx, left };
  }
  const T = 0.26, t0 = performance.now();
  let best = null, n = 0, nOk = 0, ySlice = 0;   // amp8: ySlice counts candidates between idle-slice yields
  yield;
  const tryAt = (x, z, dy) => {
    const yaw = Math.atan2(cam.position.x - x, cam.position.z - z) + dy, e = evalAt(x, z, yaw); n++;
    if (!e) return;
    const dh = Math.hypot(x - head.x, z - head.z) / L;
    let cost = (e.hf < T ? (T - e.hf) / T * 100 : (e.hf - T) / T * 150) + dh * 40 + e.rf * 60 + Math.abs(dy) * 10 + e.gi / Math.max(1, gp.length) * 300;
    if (e.acx !== undefined) cost += Math.max(0, e.acx / W - 0.3) * 120;   // amp8 item 2: prefer well left (<= 30% width)
    if (e.ok) nOk++;
    else cost += 1e5 + e.out * 50 + Math.sqrt(e.tov) * 200 + e.floorHit * 500 + e.giFeet * 40;
    if (!best || cost < best.cost) best = { cost, x, z, yaw, dy, dh, e };
  };
  const coarse = L / 12;   // coarse pass over the floor round the guitar, then a fine pass round the best spot
  for (let x = bc.x - 2.4 * L; x <= bc.x + 2.4 * L + 1e-6; x += coarse)
    for (let z = bc.z - 2.4 * L; z <= bc.z + 2.4 * L + 1e-6; z += coarse)
      for (const dy of [0]) { tryAt(x, z, dy); if (++ySlice % 24 === 0) yield; }   // amp8 item 2: always squarely facing the home camera (no turned/tilted amp)
  if (best) {
    const b0 = best, fine = coarse / 4;
    for (let x = b0.x - coarse; x <= b0.x + coarse + 1e-6; x += fine)
      for (let z = b0.z - coarse; z <= b0.z + coarse + 1e-6; z += fine)
        for (const dy of [0]) { tryAt(x, z, dy); if (++ySlice % 24 === 0) yield; }   // amp8 item 2: facing the camera
  }
  const searchMs = performance.now() - t0;   // amp8: wall time; when sliced this includes the idle gaps
  if (!best) throw new Error('no amp placement candidate in front of the home camera');
  const rr = a => a.map(v => Math.round(v));
  const r = { position: { x: best.x, y: floorY, z: best.z }, rotation: { x: 0, y: best.yaw, z: 0 }, scale: S };
  window.__ampPlace = { ...r, version: 'amp7 place v4', used: 'v4', view, feasible: best.e.ok, cost: best.cost,
    sizeFrac: best.e.hf, ringFrac: best.e.rf, guitarHits: best.e.gi, guitarHitsFeet: best.e.giFeet, behindGuitar: best.e.behindGuitar, floorHits: best.e.floorHit, headDist: best.dh,
    box: rr(best.e.rect), title: rr(title), titleGap: tgap, titleSrc, frame: rr([fx0, fy0, fx1, fy1]), floorY, endZ,
    screenCx: best.e.acx !== undefined ? +(best.e.acx / W).toFixed(3) : null, guitarCx: +(gcx / W).toFixed(3), left: !!best.e.left,
    depthVsGuitar: +(Math.hypot(best.x - cam.position.x, best.z - cam.position.z) - Math.hypot(bc.x - cam.position.x, bc.z - cam.position.z)).toFixed(2),
    facingErrDeg: +Math.abs((((best.yaw - Math.atan2(cam.position.x - best.x, cam.position.z - best.z)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) * 180 / Math.PI).toFixed(2),
    head: head.toArray(), L, candidates: n, feasibleCandidates: nOk, searchMs: Math.round(searchMs), moves };
  if (!best.e.ok && !(opt && opt.quiet)) console.warn('[amp] place v4: no spot fully clear for ' + W + 'x' + H + '; using the closest');
  return r;
}
/* amp7: warm light pool on the floor under the amp, baked into the floor's own glow map (emissiveMap canvas). The
   original canvas is kept in a copy so a re-placement redraws from it (nothing accumulates). Own failure domain. */
function amp7FloorPool(THREE, x, z, yaw) {
  try {
    const scene = window.__dbg.scene;
    const floor = scene.children.find(c => c.isMesh && c.geometry && c.geometry.type === 'CircleGeometry');
    const tex = floor && floor.material && floor.material.emissiveMap, cv = tex && tex.image;
    if (!cv || !cv.getContext) return false;
    const FR = floor.geometry.parameters.radius, S = cv.width;
    if (!window.__amp7FloorBase) { const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height; c2.getContext('2d').drawImage(cv, 0, 0); window.__amp7FloorBase = c2; }
    const g = cv.getContext('2d');
    g.globalCompositeOperation = 'copy'; g.drawImage(window.__amp7FloorBase, 0, 0); g.globalCompositeOperation = 'lighter';
    const cx = S / 2 + (x - floor.position.x) / FR * S / 2, cy = S / 2 + (z - floor.position.z) / FR * S / 2;
    const rpx = 80 / FR * S / 2;   // ~80 world units round the amp (it is ~60 wide)
    g.save(); g.translate(cx, cy); g.rotate(-(yaw || 0)); g.scale(1.25, 1);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rpx);
    gr.addColorStop(0, 'rgb(96,60,40)'); gr.addColorStop(0.35, 'rgb(70,43,28)'); gr.addColorStop(0.7, 'rgb(22,13,8)'); gr.addColorStop(1, 'rgb(0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rpx, 0, Math.PI * 2); g.fill(); g.restore();
    g.globalCompositeOperation = 'source-over';
    tex.needsUpdate = true;
    window.__amp7Pool = { x, z, cx, cy, rpx, S };
    return true;
  } catch (e) { console.warn('[amp] floor pool skipped:', e); return false; }
}
window.__amp7PlaceFn = amp7Place;   // test/debug
/* amp7 place auto: the smallest home pull-back (1.0 .. 2.2) for which v4 finds a spot that fully fits this viewport,
   by bisection (~7 searches). The amp is placed for that camera and the home camera eases back to it. */
function* amp7PlaceAutoGen(THREE, box, qs, why) {   // amp8: generator form (same logic as amp7)
  const t0 = performance.now();
  function* at(rk) { const r = yield* amp7PlaceGen(THREE, box, qs, why, { rk, quiet: true }); return { r, p: window.__ampPlace }; }
  let k = 1, hit = yield* at(1);
  if (!hit.p.override && !hit.p.feasible) {
    let lo = 1, hi = 2.2, best = yield* at(hi);
    if (best.p.feasible) {
      for (let i = 0; i < 6; i++) { const mid = (lo + hi) / 2, m = yield* at(mid); if (m.p.feasible) { hi = mid; best = m; } else lo = mid; }
      k = hi; hit = best;
    } else { k = hi; hit = best; }
  }
  window.__ampPlace = hit.p;
  if (!hit.p.override && !hit.p.feasible) console.warn('[amp] place v4: no spot fully clear even pulled back x' + k + '; using the closest');
  hit.p.homeK = k; hit.p.autoMs = Math.round(performance.now() - t0);
  return { r: hit.r, k };
}
/* ---------- amp9 place v9 (Blake t188u 9d: "the whole amp needs to move closer to the guitar, its okay if the squares
   touch it"). amp8 placed the amp for the START home pose only, far back-left (~0.95 L from the orbit centre, with a
   1.8x camera pull-back), so as the home camera orbits it swung right up to the amp (Blake's 1470x860 shot: the amp
   fills half the screen). v9: the amp stands beside/behind the guitar, its nearest cabinet point within 0.35 L of the
   guitar's bounding box, so it is well inside the orbit; then the smallest home pull-back k is picked for which EVERY
   orbit yaw (N = 36, analytic projection of the boxes, no renders) keeps the amp's screen rect <= 35% of the viewport,
   cut off <= 1/3, and the camera >= 1.5x the amp's size away from it. Start-pose rules kept from amp8: facing the home
   camera, left of the guitar and deeper than it, on the floor, not covering the guitar's feet; ring overlap is fine.
   The amp box is read at runtime (ampWalkBox + an allowance for the 9b back-tilt; __amp9Home is recomputed from the
   mounted model's real box). Generator: runs in idle slices like amp8. ?amp9Place=0 keeps the amp8 search. */
// centreF: the home orbit centre moves this far from the guitar's centre toward the amp (0 = amp8, guitar-centred)
// heroK: amp8's measured home pull-back (landscape 1.75-1.79, portrait 1.36): the guitar's start width must stay >= hero x
// its width in that amp8 framing (guitar-centred); centreFs: orbit-centre shifts tried per candidate
// guitarCutMax: how much of the guitar's bbox may leave the frame at the worst yaw (portrait: its neck already left a
// 393 px wide frame at some yaws in amp8, 7%, so a little more is allowed there to keep it big)
const AMP9_RULE = { gapMaxL: 0.35, areaMax: 0.35, cutMax: 1 / 3, distMin: 1.5, guitarCutMax: 0.08, guitarCutMaxPortrait: 0.2, N: 36, startCut: 0.02, centreF: 0.35,
  centreFs: [0.15, 0.3, 0.45, 0.6], hero: 0.85, heroK: { landscape: 1.75, portrait: 1.35 },
  K: [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2, 2.1, 2.2, 2.35, 2.5] };
// home-orbit poses (start yaw first) for pull-back k round centre (cx, bcY, cz), same camera as tick(): viewProj + cam xyz
function amp9Poses(THREE, cx, bcY, cz, L, W, H, k, n) {
  const asp = W / H, R = L * 0.95 * Math.max(1, 1.1 / asp) * k, PITCH = 0.55, out = [], N = n || AMP9_RULE.N;
  // The old path built a Three camera, quaternion and inverse world matrix for every orbit sample. The fixed camera
  // (38 deg, near 2, far 2000, up +Y) lets us write P * inverse(V) directly. Its orientation depends only on yaw, so
  // all candidates share the trigonometry and basis vectors; only the three translation dots change per candidate.
  const tables = amp9Poses.tables || (amp9Poses.tables = new Map()), tk = N + '/' + AMP9_RULE.N;
  let ts = tables.get(tk);
  if (!ts) {
    const cp = Math.cos(PITCH), sp = Math.sin(PITCH); ts = new Float64Array(N * 11);
    for (let i = 0; i < N; i++) {
      const yaw = 0.6 + i / AMP9_RULE.N * Math.PI * 2, sy = Math.sin(yaw), cy = Math.cos(yaw), j = i * 11;
      let zx = sy * cp, zy = sp, zz = cy * cp;
      const zl = Math.sqrt(zx * zx + zy * zy + zz * zz); zx /= zl; zy /= zl; zz /= zl;
      let xx = zz, xy = 0, xz = -zx;
      const xl = Math.sqrt(xx * xx + xz * xz); xx /= xl; xz /= xl;
      ts.set([sy, cy, zx, zy, zz, xx, xy, xz, zy * xz - zz * xy, zz * xx - zx * xz, zx * xy - zy * xx], j);
    }
    tables.set(tk, ts);
  }
  const cp = Math.cos(PITCH), sp = Math.sin(PITCH), near = 2, far = 2000;
  const f = 1 / Math.tan(38 * Math.PI / 360), p0 = f / asp, p10 = (far + near) / (near - far), p14 = 2 * far * near / (near - far);
  for (let i = 0; i < N; i++) {
    const j = i * 11, sy = ts[j], cy = ts[j + 1], zx = ts[j + 2], zy = ts[j + 3], zz = ts[j + 4];
    const xx = ts[j + 5], xy = ts[j + 6], xz = ts[j + 7], yx = ts[j + 8], yy = ts[j + 9], yz = ts[j + 10];
    const x = cx + sy * cp * R, y = bcY + sp * R, z = cz + cy * cp * R;
    const xd = xx * x + xy * y + xz * z, yd = yx * x + yy * y + yz * z, zd = zx * x + zy * y + zz * z;
    const e = [p0 * xx, f * yx, p10 * zx, -zx, p0 * xy, f * yy, p10 * zy, -zy,
      p0 * xz, f * yz, p10 * zz, -zz, -p0 * xd, -f * yd, -p10 * zd + p14, zd];
    out.push({ e, x, y, z, yaw: 0.6 + i / AMP9_RULE.N * Math.PI * 2 });
  }
  return out;
}
// amp box (world units, amp-local axes, origin at the feet centre) placed at x,z / yaw -> 8 world corners (into out[24])
function amp9Corners(lb, x, y, z, yaw, out) {
  const c = Math.cos(yaw), s = Math.sin(yaw); let i = 0;
  if (lb.pts) {   // amp10 (Blake t196u) 10f: the amp's real support points (tilted cabinet + legs) instead of the 8 corners of the axis-aligned box
    const p = lb.pts;
    for (let j = 0; j < p.length; j += 3) { out[i++] = x + p[j] * c + p[j + 2] * s; out[i++] = y + p[j + 1]; out[i++] = z - p[j] * s + p[j + 2] * c; }
    return out;
  }
  for (const lx of [lb.x0, lb.x1]) for (const ly of [lb.y0, lb.y1]) for (const lz of [lb.z0, lb.z1]) {
    out[i++] = x + lx * c + lz * s; out[i++] = y + ly; out[i++] = z - lx * s + lz * c;
  }
  return out;
}
// screen rect of world points (flat xyz array) for one pose; null when a point is behind the near plane
function amp9Rect(ps, pose, W, H, r) {
  const e = pose.e; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < ps.length; i += 3) {
    const x = ps[i], y = ps[i + 1], z = ps[i + 2], w = e[3] * x + e[7] * y + e[11] * z + e[15];
    if (w < 2) return null;
    const sx = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w + 1) / 2 * W, sy = (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w) / 2 * H;
    if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
  }
  r[0] = x0; r[1] = y0; r[2] = x1; r[3] = y1; return r;
}
// worst-case orbit metrics of the amp (local box lb at x,z,yaw) over the poses
function amp9Orbit(poses, lb, x, y, z, yaw, W, H, cs, rc, gcs) {   // gcs: the guitar's 8 bbox corners (cut check)
  amp9Corners(lb, x, y, z, yaw, cs);
  const c = Math.cos(yaw), s = Math.sin(yaw), size = Math.max(lb.x1 - lb.x0, lb.y1 - lb.y0, lb.z1 - lb.z0);
  let area = 0, cut = 0, dist2 = Infinity, startCut = 0, gCut = 0;
  for (let i = 0; i < poses.length; i++) {
    const p = poses[i], dx = p.x - x, dz = p.z - z, lx = dx * c - dz * s, lz = dx * s + dz * c, ly = p.y - y;
    const qx = lx - Math.min(lb.x1, Math.max(lb.x0, lx)), qy = ly - Math.min(lb.y1, Math.max(lb.y0, ly)), qz = lz - Math.min(lb.z1, Math.max(lb.z0, lz));
    const d2 = qx * qx + qy * qy + qz * qz; if (d2 < dist2) dist2 = d2;
    const r = amp9Rect(cs, p, W, H, rc);
    let a = 1, k = 1;
    if (r) {
      const full = Math.max(1e-6, (r[2] - r[0]) * (r[3] - r[1]));
      const vis = Math.max(0, Math.min(W, r[2]) - Math.max(0, r[0])) * Math.max(0, Math.min(H, r[3]) - Math.max(0, r[1]));
      a = vis / (W * H); k = 1 - vis / full;
    }
    area = Math.max(area, a); cut = Math.max(cut, k); if (i === 0) startCut = k;
    if (gcs) {   // the guitar (hero) must stay in frame too
      const g = amp9Rect(gcs, p, W, H, rc);
      if (!g) gCut = 1;
      else { const full = Math.max(1e-6, (g[2] - g[0]) * (g[3] - g[1])), vis = Math.max(0, Math.min(W, g[2]) - Math.max(0, g[0])) * Math.max(0, Math.min(H, g[3]) - Math.max(0, g[1])); gCut = Math.max(gCut, 1 - vis / full); }
    }
  }
  const dist = Math.sqrt(dist2) / size, gMax = W >= H ? AMP9_RULE.guitarCutMax : AMP9_RULE.guitarCutMaxPortrait;
  const ok = area <= AMP9_RULE.areaMax && cut <= AMP9_RULE.cutMax && dist >= AMP9_RULE.distMin && startCut <= AMP9_RULE.startCut && gCut <= gMax;
  return { ok, areaFrac: area, cutFrac: cut, camDistOverAmpSize: dist, startCut, guitarCut: gCut,
    bad: Math.max(0, area - AMP9_RULE.areaMax) * 4 + Math.max(0, cut - AMP9_RULE.cutMax) * 3 + Math.max(0, AMP9_RULE.distMin - dist) + Math.max(0, startCut - AMP9_RULE.startCut) + Math.max(0, gCut - gMax) * 3 };
}
function amp9GuitarCorners(bb) { const o = []; for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) o.push(x, y, z); return new Float64Array(o); }
// 2D distance between the guitar's bbox (xz rect) and the amp's rotated footprint (4 corners, xz)
function amp9Gap(gb, q) {
  const segD = (px, pz, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(px - ax - vx * t, pz - az - vz * t); };
  const g = [[gb.x0, gb.z0], [gb.x1, gb.z0], [gb.x1, gb.z1], [gb.x0, gb.z1]];
  let inside = false;   // any amp corner inside the guitar rect, or vice versa (overlap)
  for (const p of q) if (p[0] > gb.x0 && p[0] < gb.x1 && p[1] > gb.z0 && p[1] < gb.z1) inside = true;
  const inQ = (px, pz) => { let sgn = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], cr = (b[0] - a[0]) * (pz - a[1]) - (b[1] - a[1]) * (px - a[0]); if (cr !== 0) { if (sgn && Math.sign(cr) !== sgn) return false; sgn = Math.sign(cr); } } return true; };
  for (const p of g) if (inQ(p[0], p[1])) inside = true;
  if (inside) return 0;
  let d = Infinity;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    d = Math.min(d, segD(q[i][0], q[i][1], g[j][0], g[j][1], g[(j + 1) % 4][0], g[(j + 1) % 4][1]),
      segD(g[j][0], g[j][1], q[i][0], q[i][1], q[(i + 1) % 4][0], q[(i + 1) % 4][1]));
  }
  return d;
}
function amp9LocalBoxFromWalk(box, S) {   // amp-local box (world units) from ampWalkBox(), with the amp7 margins + 9b tilt allowance
  const B = box && ['xMin', 'xMax', 'yMin', 'yMax', 'zMin', 'zMax'].every(k => Number.isFinite(box[k])) ? box
    : { xMin: -9.94, xMax: 9.94, yMin: 0.55, yMax: 19.55, zMin: -5, zMax: 5 };
  const hTop = B.handle && Number.isFinite(B.handle.topY) ? B.handle.topY : 0, aTop = Math.max(B.yMax + 1.75, hTop + 0.3);
  return { x0: (B.xMin - 0.35) * S, x1: (B.xMax + 0.35) * S, y0: 0, y1: aTop * S, z0: (B.zMin - 0.35 - aTop * 0.22) * S, z1: (B.zMax + 1.0) * S };
}
function amp9LocalBoxFromObject(THREE, o) {   // the mounted amp's real box in its own (yaw-free) frame, world units
  const p = o.position.clone(), ry = o.rotation.y;
  o.position.set(0, 0, 0); o.rotation.y = 0; o.updateMatrixWorld(true);
  // amp9 (Blake t188u) 9d2: visible meshes only: the invisible pick proxy (material.visible false) tilts with the 9b
  // cabinet and reached 1.1 below the floor / past the real silhouette, which inflated the framing box
  // amp9 (Blake t188u) 9d2: the cabinet group only ('amp-cabinet', 9b): the root's other child is the soft floor-shadow
  // decal (1.25 W x 1.35 D), which set the box width (+-37.3 vs the cabinet's +-30) - a shadow is not the amp
  const b = new THREE.Box3(), mb = new THREE.Box3(), cab = o.getObjectByName('amp-cabinet') || o;
  const pc = [], cv = new THREE.Vector3();   // amp10 (Blake t196u) 10f: the 8 corners of every mesh's own (tilted-frame) box, in the amp's yaw-free frame
  // amp10 (Blake t196u) 10h: the harness's real-render framing rule measures the ORIENTED cabinet box (every cabinet mesh's local box carried
  // into the cabinet's own frame and unioned, 8 corners placed by the cabinet matrix; 0.358 > 0.35 at 1470x860 yaw +270 after the 10f hull
  // shrank the silhouette). Its 8 corners join the support points, so the search keeps that box <= the unchanged 0.35 too.
  const cinv = cab.matrixWorld.clone().invert(), crel = new THREE.Matrix4(), omn = new THREE.Vector3(Infinity, Infinity, Infinity), omx = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  cab.traverse((m) => { if (!m.isMesh || !m.visible || !m.geometry || (m.material && m.material.visible === false)) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); b.union(mb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld));
    const g = m.geometry.boundingBox;
    crel.multiplyMatrices(cinv, m.matrixWorld);
    for (let i = 0; i < 8; i++) { cv.set(i & 1 ? g.max.x : g.min.x, i & 2 ? g.max.y : g.min.y, i & 4 ? g.max.z : g.min.z).applyMatrix4(m.matrixWorld); pc.push(cv.x, cv.y, cv.z);
      if (!m.isInstancedMesh && m.name !== 'amp-proxy') { cv.set(i & 1 ? g.max.x : g.min.x, i & 2 ? g.max.y : g.min.y, i & 4 ? g.max.z : g.min.z).applyMatrix4(crel); omn.min(cv); omx.max(cv); } } });
  if (omn.x <= omx.x) for (let i = 0; i < 8; i++) { cv.set(i & 1 ? omx.x : omn.x, i & 2 ? omx.y : omn.y, i & 4 ? omx.z : omn.z).applyMatrix4(cab.matrixWorld); pc.push(cv.x, cv.y, cv.z); }   // amp10 (Blake t196u) 10h
  if (b.isEmpty()) b.setFromObject(o);
  o.position.copy(p); o.rotation.y = ry; o.updateMatrixWorld(true);
  const lb = { x0: b.min.x, x1: b.max.x, y0: b.min.y, y1: b.max.y, z0: b.min.z, z1: b.max.z };
  // amp10 (Blake t196u) 10f: PLACEMENT REGRESSION. With the 9b tilt (27 deg) + the Fender legs (7" behind) the axis-aligned box is
  // x -30.7..30.7, z -57..11, y 0..65: its rear-top and rear-bottom corners are empty air (the cabinet leans back, the legs are low), so
  // the box's screen rect (area / cut-off checks) was far bigger than the amp (393x852: box cut 0.337 vs the real meshes' 0.188), and the
  // search had to pull the camera back (k 1.7, guitar 0.81 of amp8). The amp's silhouette is the hull of its parts: keep the SUPPORT
  // POINTS of the parts' box corners over 98 directions (<= ~40 points). Thresholds are unchanged; the independent mesh check
  // (home-probe) is the cross-check. The footprint gap / camera-distance rules still use the box.
  if (pc.length) {
    const best = new Map(), dirs = [];
    for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) for (let d = -2; d <= 2; d++) { if (!a && !c && !d) continue; const g = (n, m) => m ? g(m, n % m) : n; if (g(g(Math.abs(a), Math.abs(c)), Math.abs(d)) !== 1) continue; const l = Math.hypot(a, c, d); dirs.push([a / l, c / l, d / l]); }
    for (const dv of dirs) { let bi = 0, bv = -Infinity; for (let i = 0; i < pc.length; i += 3) { const v = pc[i] * dv[0] + pc[i + 1] * dv[1] + pc[i + 2] * dv[2]; if (v > bv) { bv = v; bi = i; } } best.set(bi, dv); }
    const pts = []; for (const [i, dv] of best) pts.push(pc[i] + dv[0] * 0.5, pc[i + 1] + dv[1] * 0.5, pc[i + 2] + dv[2] * 0.5);   // + 0.5 world unit (the same pad the box got)
    lb.pts = new Float64Array(pts);
  }
  return lb;
}
let AMP9_LB = null;   // amp9 (Blake t188u): the mounted amp's real local box (world units), set once after the build
function amp9Place(THREE, box, qs, why) { return amp8Drain(amp9PlaceGen(THREE, box, qs, why)); }
/* t1017: the search is ~0.2 s of CPU per load / resize; its answer depends only on the numbers in `ck` below (screen, the guitar's FULL world box + matrix + transformed footprint points, amp box, title box, floor, rules, search code): a hit skips the `search:` block (shared/place-cache.js) */
const AMP9_PCACHE = createPlaceCache({ storage: (() => { try { return window.localStorage; } catch (_) { return null; } })(), name: 'zg-amp-place-v1', max: 8 });
const AMP9_CODE = (() => { try { return placeDigest([amp9PlaceGen, amp9Poses, amp9Corners, amp9Rect, amp9Orbit, amp9GuitarCorners, amp9Gap, amp9LocalBoxFromWalk].map((f) => f.toString())); } catch (_) { return null; } })();
function* amp9PlaceGen(THREE, box, qs, why) {
  if (qs.get('amp9Place') === '0' || (qs.get('ampPlace') || '').split(',').length === 3) return yield* amp7PlaceAutoGen(THREE, box, qs, why);
  const t0 = performance.now(), dbg = window.__dbg, G = dbg.G, GT = dbg.GT, scene = dbg.scene, V = THREE.Vector3, S = 3;
  const W = Math.max(1, window.innerWidth || 1), H = Math.max(1, window.innerHeight || 1);
  let touch = false;
  touch = coarseNow();   // t965u
  const view = { w: W, h: H, orientation: W >= H ? 'landscape' : 'portrait', touch, why: why || 'boot' };
  const prev = window.__ampPlace, moves = prev && prev.moves ? prev.moves : 0;
  let floorY = 0;
  for (const c of scene.children) if (c.isMesh && c.geometry && c.geometry.type === 'CircleGeometry') { floorY = c.position.y; break; }
  G.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(G), bc = bb.getCenter(new V()), bs = bb.getSize(new V()), L = Math.max(bs.x, bs.z, 1);
  const gb = { x0: bb.min.x, x1: bb.max.x, z0: bb.min.z, z1: bb.max.z };
  const lb = AMP9_LB ? { x0: AMP9_LB.x0 - 0.5, x1: AMP9_LB.x1 + 0.5, y0: AMP9_LB.y0, y1: AMP9_LB.y1 + 0.5, z0: AMP9_LB.z0 - 0.5, z1: AMP9_LB.z1 + 0.5, pts: AMP9_LB.pts }   /* amp10 (Blake t196u) 10f: support points */
    : amp9LocalBoxFromWalk(box, S);   // the mounted model's real box once known, else the walk box + allowances
  // guitar: body point (the tail end, opposite the headstock) and on-screen samples (feet check)
  const pts = [].concat(...GT.footprint);
  let endZ = Infinity, tailZ = -Infinity; for (const p of pts) { endZ = Math.min(endZ, p[1]); tailZ = Math.max(tailZ, p[1]); }
  const body = G.localToWorld(new V(0, 0, tailZ - 0.18 * (tailZ - endZ)));
  const gws = []; { const st = Math.max(1, Math.ceil(pts.length / 240)); for (let i = 0; i < pts.length; i += st) for (const ly of [0.4, 2.5]) { const w = G.localToWorld(new V(pts[i][0], ly, pts[i][1])); gws.push(w.x, w.y, w.z); } }
  const gcs = amp9GuitarCorners(bb);
  const ctrOf = (x, z, F) => [bc.x + F * (x - bc.x), bc.z + 6 + F * (z - bc.z - 6)];   // home orbit centre for an amp at x,z
  const rc = [0, 0, 0, 0], cs = new Float64Array(lb.pts ? lb.pts.length : 24) /* amp10 (Blake t196u) 10f */, g4 = [0, 0, 0, 0];
  const startOf = (x, z, k, F) => { const c0 = ctrOf(x, z, F === undefined ? AMP9_RULE.centreF : F); return amp9Poses(THREE, c0[0], bc.y, c0[1], L, W, H, k, 1)[0]; };
  // hero reference: the guitar's start width in the amp8 framing (guitar-centred, amp8's pull-back)
  const gW = (pose) => { const g = amp9Rect(gcs, pose, W, H, g4); return g ? g[2] - g[0] : 0; };
  const heroRef = gW(amp9Poses(THREE, bc.x, bc.y, bc.z + 6, L, W, H, AMP9_RULE.heroK[W >= H ? 'landscape' : 'portrait'], 1)[0]);
  // ZUNIGA word rest box (zuniga3d.js restOf(): it rests 0.2 D beyond the guitar, 0.17 D above, facing the camera),
  // same model as amp7 place v4; the amp keeps clear of it (+ gap) at the start pose
  let tw = L * 0.16 * 4.6, th = L * 0.16 * 1.05, td = L * 0.16 * 0.3;
  try { const tm = scene.children.find(c => c.isMesh && c.geometry && c.geometry.type === 'TextGeometry');
    if (tm) { tm.geometry.computeBoundingBox(); const tb = tm.geometry.boundingBox; tw = tb.max.x - tb.min.x; th = tb.max.y - tb.min.y; td = tb.max.z - tb.min.z; } } catch (_) { }
  const tgap = Math.max(18, Math.round(Math.min(W, H) * 0.035)), tcs = new Float64Array(24), tr = [0, 0, 0, 0];
  const titleRect = (p1) => {
    let dx = bc.x - p1.x, dz = bc.z - p1.z; const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
    const D = Math.max(L * 0.5, Math.hypot(p1.x - bc.x, p1.y - bc.y, p1.z - bc.z)), sc = Math.min(1.2, Math.max(0.55, D / (L * 2.3)));
    const tx = bc.x + dx * D * 0.2, ty = bc.y + D * 0.17, tzz = bc.z + dz * D * 0.2, a = Math.atan2(p1.x - tx, p1.z - tzz);
    const hx = tw * sc / 2 * 1.02, hy = th * sc / 2 + L * 0.012 + hx * 0.02, hz = td * sc / 2, ca = Math.cos(a), sa = Math.sin(a);
    let i = 0;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { tcs[i++] = tx + ca * sx * hx + sa * sz * hz; tcs[i++] = ty + sy * hy; tcs[i++] = tzz - sa * sx * hx + ca * sz * hz; }
    const r = amp9Rect(tcs, p1, W, H, tr);
    return r ? [r[0] - tgap, r[1] - tgap, r[2] + tgap, r[3] + tgap] : null;
  };
  // start-pose screen facts for an amp at x,z (yaw) seen from pose p1
  const startStats = (x, z, yaw, p1) => {
    const r = amp9Rect(amp9Corners(lb, x, floorY, z, yaw, cs), p1, W, H, rc);
    if (!r) return null;
    const t = titleRect(p1);
    const tov = t ? Math.max(0, Math.min(r[2], t[2]) - Math.max(r[0], t[0])) * Math.max(0, Math.min(r[3], t[3]) - Math.max(r[1], t[1])) : 0;
    let gcx = 0, gn = 0, gi = 0, giFeet = 0; const yFeet = r[3] - (r[3] - r[1]) * 0.25, e = p1.e;
    for (let i = 0; i < gws.length; i += 3) {
      // These are single points, not rectangles: project directly instead of making a one-point rectangle call per sample.
      const x = gws[i], y = gws[i + 1], z = gws[i + 2], w = e[3] * x + e[7] * y + e[11] * z + e[15]; if (w < 2) continue;
      const gx = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w + 1) / 2 * W, gy = (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w) / 2 * H;
      gcx += gx; gn++;
      // the guitar may pass in front of the amp (it is nearer the camera) but never over the amp's lower quarter (feet)
      if (gx > r[0] - 4 && gx < r[2] + 4 && gy > r[1] - 4 && gy < r[3] + 4) { gi++; if (gy > yFeet - 4) giFeet++; }
    }
    return { rect: r.slice(), acx: (r[0] + r[2]) / 2, gcx: gcx / Math.max(1, gn), gi, giFeet, tov, title: t,
      depth: Math.hypot(x - p1.x, z - p1.z) - Math.hypot(bc.x - p1.x, bc.z - p1.z) };
  };
  const ck = (why === 'dbg' || qs.get('nocache') !== null || !AMP9_CODE) ? null : placeDigest({ code: AMP9_CODE, W, H, touch, floorY, gb, bb: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z], gm: G.matrixWorld.elements, gws, fp: pts, lb, tw, th, td, rule: { ...AMP9_RULE, refined: 0, refined2: 0, refined3: 0, refined4: 0 }, src: AMP9_LB ? 'model' : 'walk' });
  const hit = ck ? AMP9_PCACHE.get(ck) : undefined;
  const cands = hit ? new Array(hit.nc) : []; let n = hit ? hit.n : 0, best = null, fb = null;
  if (!hit) yield;
  search: {   // skipped on a cache hit
  if (hit) { best = hit.feasible ? hit.pick : null; fb = hit.feasible ? null : hit.pick; break search; }
  // 1) candidates on the floor round the guitar, within the gap limit; start-pose rules + cost
  const ext = AMP9_RULE.gapMaxL * L + Math.hypot(lb.x1 - lb.x0, lb.z1 - lb.z0) / 2, step = L / 30, CLEAR = L * 0.04;
  const q =[[0, 0], [0, 0], [0, 0], [0, 0]];
  // amp10 (Blake t196u) 10k: the per-spot candidate test as a function (the grid below and the fine position refinement share it)
  const mkCand = (x, z) => {
    const p1 = startOf(x, z, 1), yaw = Math.atan2(p1.x - x, p1.z - z), c = Math.cos(yaw), s = Math.sin(yaw);
    q[0][0] = x + lb.x0 * c + lb.z0 * s; q[0][1] = z - lb.x0 * s + lb.z0 * c; q[1][0] = x + lb.x1 * c + lb.z0 * s; q[1][1] = z - lb.x1 * s + lb.z0 * c;
    q[2][0] = x + lb.x1 * c + lb.z1 * s; q[2][1] = z - lb.x1 * s + lb.z1 * c; q[3][0] = x + lb.x0 * c + lb.z1 * s; q[3][1] = z - lb.x0 * s + lb.z1 * c;
    const gap = amp9Gap(gb, q);
    if (gap < CLEAR || gap > AMP9_RULE.gapMaxL * L) return null;
    if (Math.hypot(x - p1.x, z - p1.z) <= Math.hypot(bc.x - p1.x, bc.z - p1.z)) return null;   // amp8 rule kept: deeper than the guitar
    const st = startStats(x, z, yaw, p1);
    if (!st || !(st.acx < st.gcx && st.acx < W * 0.45) || st.giFeet || st.tov > 0) return null;   // amp8 rules kept: left of the guitar; feet + ZUNIGA word clear
    // near the guitar's middle (the orbit centre: keeps the orbiting camera away) and its body, small gap
    const cost = gap / L * 40 + Math.hypot(x - bc.x, z - bc.z) / L * 40 + Math.hypot(x - body.x, z - body.z) / L * 10 + st.gi / Math.max(1, gws.length / 3) * 60;
    return { x, z, gap, cost };
  };
  for (let x = gb.x0 - ext; x <= gb.x1 + ext + 1e-6; x += step) for (let z = gb.z0 - ext; z <= gb.z1 + ext + 1e-6; z += step) {
    n++; if (n % 48 === 0) yield;
    const cd = mkCand(x, z); if (cd) cands.push(cd);
  }
  cands.sort((a, b) => a.cost - b.cost);
  // 2) best few: smallest pull-back k that passes the whole orbit (amp re-aimed at that k's start camera)
  let ySlice = 0;
  // amp9 (Blake t188u) 9g2: one (candidate, centre shift F, pull-back k) trial, shared by the coarse grid and the
  // refinement below. Returns 'ok' | 'small' (guitar below the hero size: larger k only shrinks it more) | 'skip' | 'no'
  const near = new Map();   // 9g2: per candidate, its closest miss { bad, F, k } (refinement seeds)
  const trial = (cd, F, k, dy) => {   // amp10 (Blake t196u) 10k: dy = yaw offset from squarely facing the start camera (rad, |dy| <= 8 deg < the 12 deg rule), 0 in the normal search
    const c0 = ctrOf(cd.x, cd.z, F);
    const ps = amp9Poses(THREE, c0[0], bc.y, c0[1], L, W, H, k), yaw = Math.atan2(ps[0].x - cd.x, ps[0].z - cd.z) + (dy || 0);
    const hero = gW(ps[0]) / Math.max(1, heroRef);   // guitar start width vs the amp8 framing (shrinks as k grows)
    const total = cd.cost + Math.max(0, 1.15 - hero) * 120 + F * 10;
    if (best && total >= best.total && hero < 1.15) return 'skip';
    const o = amp9Orbit(ps, lb, cd.x, floorY, cd.z, yaw, W, H, cs, rc, gcs);
    o.hero = hero;
    if (hero < AMP9_RULE.hero) { o.ok = false; o.bad += (AMP9_RULE.hero - hero) * 4; }
    if (o.ok) { const s2 = startStats(cd.x, cd.z, yaw, ps[0]); if (!s2 || s2.tov > 0 || s2.giFeet || !(s2.acx < s2.gcx && s2.acx < W * 0.45)) o.ok = false; }   // start rules at this k too
    const tr9 = window.__amp9PlaceDbg && window.__amp9PlaceDbg.trace;   // amp9 (Blake t188u) 9g2: probe-only trace (off unless a probe sets it)
    if (tr9 && tr9.length < 40000) tr9.push([+cd.x.toFixed(1), +cd.z.toFixed(1), F, k, +hero.toFixed(3), +o.areaFrac.toFixed(3), +o.cutFrac.toFixed(3), +o.camDistOverAmpSize.toFixed(2), +o.startCut.toFixed(3), +o.guitarCut.toFixed(3), o.ok ? 1 : 0]);
    if (o.ok) { if (!best || total < best.total) best = { ...cd, k, F, o, yaw, dy: dy || 0, total }; return 'ok'; }
    if (!fb || o.bad < fb.o.bad) fb = { ...cd, k, F, o, yaw, dy: dy || 0, total: Infinity };
    const nb = near.get(cd); if (!nb || o.bad < nb.bad) near.set(cd, { bad: o.bad, F, k });
    return hero < AMP9_RULE.hero ? 'small' : 'no';
  };
  for (const cd of cands.slice(0, 64)) for (const F of AMP9_RULE.centreFs) {
    for (const k of AMP9_RULE.K) {
      const t = trial(cd, F, k);
      if (++ySlice % 3 === 0) yield;
      if (t !== 'no') break;   // ok / skip / guitar too small (pulling back further only shrinks it more)
    }
  }
  // amp9 (Blake t188u) 9g2: refinement when the coarse grid has no feasible spot (portrait phones: the amp's cut-off and
  // the guitar's pull in opposite directions as the orbit centre moves - centre 0.45: amp 0.342 / guitar 0.179 cut,
  // 0.6: guitar > 0.2 - and the passing band lies between grid steps). Same rules, same thresholds, finer steps
  // (F +-0.05 by 0.01, k +-0.06 by 0.02) round the 6 closest misses. ~0.5k extra orbit samples, only when infeasible.
  // amp10 (Blake t196u) 10k: the refinement is a local generator so it can run twice; the same rules/thresholds throughout
  const refine = function* () {
    const seeds = [...near.entries()].sort((a, b) => a[1].bad - b[1].bad).slice(0, 6);
    for (const [cd, nb] of seeds) for (let i = -5; i <= 5; i++) {
      const F = Math.round((nb.F + i * 0.01) * 100) / 100; if (F < 0) continue;
      for (let j = -3; j <= 3; j++) {
        const k = Math.round((nb.k + j * 0.02) * 100) / 100; if (k < 1) continue;
        const t = trial(cd, F, k);
        if (++ySlice % 3 === 0) yield;
        if (t !== 'no') break;
      }
    }
    AMP9_RULE.refined = (AMP9_RULE.refined || 0) + 1;   // test/debug count
  };
  if (!best && near.size) yield* refine();
  // amp10 (Blake t196u) 10k: still nothing (portrait phone, tilted cabinet + legs hull: the amp's cut-off and the guitar's cut pull
  // in opposite directions and the 64 cheapest candidates all miss by ~0.04). Same rules and thresholds: the rest of the candidate
  // list on the coarse grid (another spot can pass), then the refinement again round the closest misses.
  if (!best && cands.length > 64) {
    for (const cd of cands.slice(64, 400)) for (const F of AMP9_RULE.centreFs) {
      for (const k of AMP9_RULE.K) {
        const t = trial(cd, F, k);
        if (++ySlice % 3 === 0) yield;
        if (t !== 'no') break;
      }
    }
    if (!best && near.size) yield* refine();
    AMP9_RULE.refined2 = (AMP9_RULE.refined2 || 0) + 1;   // test/debug count
  }
  // amp10 (Blake t196u) 10k: last resort, finer SPOT: the closest misses' floor position +/- step/2 by step/8 (each new spot passes
  // the same candidate rules via mkCand), with the centre shift / pull-back refined again round that miss. Only when infeasible.
  if (!best && near.size) {
    const seeds = [...near.entries()].sort((a, b) => a[1].bad - b[1].bad).slice(0, 4);
    for (const [cd0, nb] of seeds) for (let di = -4; di <= 4; di++) for (let dj = -4; dj <= 4; dj++) {
      if (!di && !dj) continue;
      const cd = mkCand(cd0.x + di * step / 8, cd0.z + dj * step / 8); if (!cd) continue;
      for (let i = -3; i <= 3; i++) {
        const F = Math.round((nb.F + i * 0.02) * 100) / 100; if (F < 0) continue;
        for (let j = -2; j <= 2; j++) {
          const k = Math.round((nb.k + j * 0.02) * 100) / 100; if (k < 1) continue;
          const t = trial(cd, F, k);
          if (++ySlice % 3 === 0) yield;
          if (t !== 'no') break;
        }
      }
    }
    AMP9_RULE.refined3 = (AMP9_RULE.refined3 || 0) + 1;   // test/debug count
  }
  // amp10 (Blake t196u) 10k: very last resort: the amp may turn up to 10 deg off squarely facing the start camera (the rule allows 12)
  if (!best && near.size) {
    const seeds = [...near.entries()].sort((a, b) => a[1].bad - b[1].bad).slice(0, 3);
    for (const [cd, nb] of seeds) for (let dd = -11; dd <= 11; dd += 0.5) {
      if (!dd) continue;
      for (let i = -8; i <= 8; i++) {
        const F = Math.round((nb.F + i * 0.005) * 1000) / 1000; if (F < 0) continue;
        for (let j = -8; j <= 8; j++) {
          const k = Math.round((nb.k + j * 0.005) * 1000) / 1000; if (k < 1) continue;
          const t = trial(cd, F, k, dd * Math.PI / 180);
          if (++ySlice % 3 === 0) yield;
          if (t !== 'no') break;
        }
      }
    }
    AMP9_RULE.refined4 = (AMP9_RULE.refined4 || 0) + 1;   // test/debug count
  }
  }
  const pick = best || fb;
  if (ck && !hit && pick) AMP9_PCACHE.put(ck, { pick: { x: pick.x, z: pick.z, yaw: pick.yaw, dy: pick.dy, k: pick.k, F: pick.F, gap: pick.gap, cost: pick.cost, o: pick.o }, feasible: !!best, n, nc: cands.length });
  if (!pick) {   // nothing within the gap limit (very unusual viewport): the amp8 search
    console.warn('[amp] place v9: no candidate near the guitar for ' + W + 'x' + H + '; using place v4');
    return yield* amp7PlaceAutoGen(THREE, box, qs, why);
  }
  if (!best) console.warn('[amp] place v9: no spot passes the whole orbit for ' + W + 'x' + H + '; using the closest');
  const c0 = ctrOf(pick.x, pick.z, pick.F), ox = c0[0] - bc.x, oz = c0[1] - bc.z - 6;
  const st = startStats(pick.x, pick.z, pick.yaw, startOf(pick.x, pick.z, pick.k, pick.F)) || { rect: [0, 0, 0, 0], acx: 0, gcx: 0, gi: 0, giFeet: 0, depth: 0 };
  const r = { position: { x: pick.x, y: floorY, z: pick.z }, rotation: { x: 0, y: pick.yaw, z: 0 }, scale: S };
  const r3 = v => +(+v).toFixed(3);
  window.__ampPlace = { ...r, version: 'amp9 place v9', used: 'v9', view, feasible: !!best, cost: r3(pick.cost), homeK: pick.k, ox: r3(ox), oz: r3(oz),
    screenCx: r3(st.acx / W), guitarCx: r3(st.gcx / W), left: st.acx < st.gcx, right: st.acx > st.gcx, behindGuitar: st.depth > 0, floorHits: 0, guitarHits: st.gi, guitarHitsFeet: st.giFeet,
    depthVsGuitar: r3(st.depth), facingErrDeg: +(Math.abs(pick.dy || 0) * 180 / Math.PI).toFixed(2), sizeFrac: r3((st.rect[3] - st.rect[1]) / H),
    box: st.rect.map(Math.round), floorY, L: r3(L), gap: r3(pick.gap), endZ, candidates: n, nearCandidates: cands.length, cached: !!hit,
    searchMs: Math.round(performance.now() - t0), autoMs: Math.round(performance.now() - t0), moves };
  window.__amp9Home = { ampGuitarGap: r3(pick.gap), L: r3(L), orbitR: r3(L * 0.95 * Math.max(1, 1.1 / (W / H)) * pick.k), homeK: pick.k, centre: [r3(c0[0]), r3(c0[1])],
    worst: { areaFrac: r3(pick.o.areaFrac), cutFrac: r3(pick.o.cutFrac), camDistOverAmpSize: r3(pick.o.camDistOverAmpSize) }, startCut: r3(pick.o.startCut), guitarCut: r3(pick.o.guitarCut),
    heroVsAmp8: r3(pick.o.hero), centreF: pick.F, ok: pick.o.ok, src: AMP9_LB ? 'model-box' : 'walk-box', view: W + 'x' + H };
  return { r, k: pick.k, ox, oz };
}
/* amp9 (Blake t188u 9d): once the model is mounted, recompute __amp9Home from its REAL box (includes the 9b tilt), same
   analytic orbit sample; one-time, no renders. Report only: the placement itself was already redone on the real box. */
function amp9HomeFromModel(THREE, o) {
  try {
    const d = window.__dbg, G = d.G, W = Math.max(1, innerWidth), H = Math.max(1, innerHeight);
    const pl = window.__ampPlace; if (!o || !pl || pl.version !== 'amp9 place v9') return null;
    const bb = new THREE.Box3().setFromObject(G), bc = bb.getCenter(new THREE.Vector3()), bs = bb.getSize(new THREE.Vector3()), L = Math.max(bs.x, bs.z, 1);
    const lb = amp9LocalBoxFromObject(THREE, o), x = o.position.x, y = o.position.y, z = o.position.z, yaw = o.rotation.y;
    const c = Math.cos(yaw), s = Math.sin(yaw), q = [[lb.x0, lb.z0], [lb.x1, lb.z0], [lb.x1, lb.z1], [lb.x0, lb.z1]].map(([lx, lz]) => [x + lx * c + lz * s, z - lx * s + lz * c]);
    const gap = amp9Gap({ x0: bb.min.x, x1: bb.max.x, z0: bb.min.z, z1: bb.max.z }, q);
    const cs = new Float64Array(lb.pts ? lb.pts.length : 24) /* amp10 (Blake t196u) 10f */, rc = [0, 0, 0, 0], gcs = amp9GuitarCorners(bb), cx = bc.x + (pl.ox || 0), cz = bc.z + 6 + (pl.oz || 0);
    // the search already ran on this real box (AMP9_LB): report at its k (no step-up: that only shrank the guitar)
    const k = pl.homeK, o9 = amp9Orbit(amp9Poses(THREE, cx, bc.y, cz, L, W, H, k), lb, x, y, z, yaw, W, H, cs, rc, gcs);
    const r3 = v => +(+v).toFixed(3), prev = window.__amp9Home;
    window.__amp9Home = { ampGuitarGap: r3(gap), L: r3(L), orbitR: r3(L * 0.95 * Math.max(1, 1.1 / (W / H)) * k), homeK: k, centre: [r3(cx), r3(cz)],
      worst: { areaFrac: r3(o9.areaFrac), cutFrac: r3(o9.cutFrac), camDistOverAmpSize: r3(o9.camDistOverAmpSize) }, startCut: r3(o9.startCut), guitarCut: r3(o9.guitarCut),
      ok: o9.ok, src: 'model', view: W + 'x' + H, ampBox: [lb.x0, lb.y0, lb.z0, lb.x1, lb.y1, lb.z1].map(v => +v.toFixed(1)),
      heroVsAmp8: prev && (prev.heroVsAmp8 !== undefined ? prev.heroVsAmp8 : prev.search && prev.search.heroVsAmp8), centreF: prev && (prev.centreF !== undefined ? prev.centreF : prev.search && prev.search.centreF),
      search: prev && prev.src !== 'model' ? prev : (prev && prev.search) };
    pl.homeK = k;
    return k;
  } catch (e) { console.warn('[amp] amp9 home stats skipped:', e); return null; }
}
/* amp7 perf (Blake t166u): the amp loads only after the ZUNIGA load-in AND the ring's opening loops are over (or 6 s
   after the reveal), in idle time, so nothing heavy (downloads decode, geometry build, shader compiles, texture uploads)
   lands during the intro. ?ampEager=1 restores the old timing for before/after measurements. */
const AMP7_LOAD = window.__amp7Load = { t: {} };
const amp7Mark = (k) => { AMP7_LOAD.t[k] = Math.round(performance.now()); };
window.__amp7Shown = false;
/* ---------- amp8 (Blake t174u, item 1 "the amp loads in too late"): staged amp boot ----------
   amp7 waited for the reveal to END before even downloading the amp, then placed (one long sync search), built,
   compiled, uploaded and only then showed it (19 s phone / 42 s desktop on the test GPU). amp8:
     1. as soon as the guitar is up: import amp.js + start the texture downloads/decodes (network, off the main thread);
     2. while the intro plays: run the placement search in idle-time slices (amp7PlaceAutoGen);
     3. heavy main-thread steps (build, shader compiles, texture uploads) run one per frame and ONLY in "safe" frames:
        the ZUNIGA hold (word static, everything else veiled, so a long task just holds the word a little longer) or
        after the reveal is done. Never during the word's fade-in or the float-down;
     4. the model fades in the moment the reveal is done (or as soon as step 3 finishes after it);
     5. then amp-walk.js is imported and attached in the background; the neck-end Explore Amp pop-up waits for it.
   Timings in window.__amp8 (ms since navigation); the amp7 marks in window.__amp7Load are kept. */
const AMP8 = window.__amp8 = { modelShownT: null, walkReadyT: null, revealDoneT: null, prefetchT: null, texturesT: null, placedT: null,
  mountedT: null, preparedT: null, fadedT: null, walkOk: null, placeSlices: 0, placeBusyMs: 0, buildMs: null, safe: [] };
const amp8Now = () => Math.round(performance.now());
function amp8Phase() {   // '' (before the word) | in | hold | down | done
  const ph = document.body.dataset.reveal || '';
  if (ph === 'done' || (!ph && document.body.classList.contains('zg-reveal-done'))) return 'done';   // no-word fallback
  return ph === 'widgets' ? 'down' : ph;
}
document.addEventListener('zg:reveal', (e) => { if (e.detail && e.detail.phase === 'done' && AMP8.revealDoneT === null) AMP8.revealDoneT = amp8Now(); });
// right after the next frame has been handed to the compositor (gives the most slack before the following frame)
// It also keeps a rough frame time, so the per-frame work budgets scale with the device (8 ms at 60 fps, ~10% of a
// slow frame on a software GPU).
let amp8LastRaf = 0, amp8FrameMs = 16.7;
function amp8Frame(t) {
  const d = t - amp8LastRaf; amp8LastRaf = t;
  if (d > 0 && d < 3000) amp8FrameMs += (d - amp8FrameMs) * 0.3;
}
const amp8AfterFrame = () => new Promise((r) => requestAnimationFrame((t) => { amp8Frame(t); setTimeout(r, 0); }));
const amp8WorkFrame = () => afterWorkFrame().then((t) => { amp8Frame(t); });   // exclusive with the other modules' post-reveal work slices
// amp9 (Blake t188u) 9g: every frame's gap while the warm draws run (amp8AfterFrame only sees the frames someone awaits,
// so its gaps can span several frames), its median over the last 15 frames, and the last gap. Preallocated; the
// recorder only runs during the warm-up.
const AMP9_GAPS = new Float64Array(15), AMP9_GS = new Float64Array(15); let AMP9_GI = 0, AMP9_REC = 0, AMP9_LAST = 0, AMP9_LASTT = 0;
function amp9Rec(t) { if (AMP9_LASTT) { AMP9_LAST = t - AMP9_LASTT; AMP9_GAPS[AMP9_GI++ % AMP9_GAPS.length] = AMP9_LAST; } AMP9_LASTT = t; if (AMP9_REC > 0) requestAnimationFrame(amp9Rec); else AMP9_LASTT = 0; }
function amp9RecStart() { if (AMP9_REC++ === 0) requestAnimationFrame(amp9Rec); }
function amp9RecStop() { if (AMP9_REC > 0) AMP9_REC--; }
function amp9MedianFrame() {
  const n = Math.min(AMP9_GI, AMP9_GAPS.length); if (!n) return amp8FrameMs;
  AMP9_GS.set(AMP9_GAPS); const s = AMP9_GS.subarray(0, n).sort(); return s[n >> 2];   // lower quartile: the normal frame even when half the recent frames carried warm work
}
// amp9 (Blake t188u) 9d2: placement chunk stats (longest main-thread chunk per reveal phase, ms) for the intro-hitch probe
AMP8.placeChunkMax = { pre: 0, in: 0, hold: 0, down: 0, done: 0 }; AMP8.placeChunks = 0; AMP8.placeStepMax = 0;
// amp10 (Blake t196u) 10h3: slice budget scales with the frame time: ~12% of a frame, 8 ms at 60 fps, at most 30 ms (a 4x-throttled 230 ms frame gets ~28 ms)
const amp10Slice = () => Math.min(30, Math.max(8, 0.12 * amp8FrameMs));
const amp9HoldBudget = () => amp10Slice();   /* amp10 (Blake t196u) 10h2: ~8 ms CPU per frame (adaptive spec; was 6) */
function amp9Chunk(ms, ph) { const k = ph || 'pre'; AMP8.placeChunks++; if (!(AMP8.placeChunkMax[k] >= ms)) AMP8.placeChunkMax[k] = Math.round(ms * 10) / 10; }
// drive a generator in idle-time slices (requestIdleCallback; Safari has none: small after-frame slices instead)
function amp8RunSliced(gen, tok) {   // amp10 (Blake t196u) 10h3: tok.stop ends the run (resolves null)
  return new Promise((resolve, reject) => {
    // during the word's fade-in / float-down: idle time only; in the hold or after the reveal: right after each frame
    // (an idle callback queued during the fade-in can fire late, so a frame watcher takes over once the hold begins)
    const safe = () => { const p = amp8Phase(); return p === 'hold' || p === 'done'; };
    const sched = (f) => {
      let fired = false;
      const go = (dl) => { if (!fired) { fired = true; f(dl); } };
      if (safe()) { amp8WorkFrame().then(() => go({ workFrame: true })); return; }   // one amp/photo slice per frame, FIFO
      if (!window.requestIdleCallback) { amp8AfterFrame().then(() => go(null)); return; }
      requestIdleCallback(go, { timeout: 1000 });
      (async () => { while (!fired) { await amp8AfterFrame(); if (safe()) go(null); } })();
    };
    const step = (dl) => {
      if (tok && tok.stop) { resolve(null); return; }
      const ph = amp8Phase();
      if ((ph === 'hold' || ph === 'done') && !(dl && dl.workFrame)) { sched(step); return; }   // a phase-changing idle callback rejoins the work queue
      const t0 = performance.now();
      // hold: the frame is static, so finishing in one go is invisible (the whole search is ~0.1-0.3 s);
      // after the reveal: ~8 ms after-frame slices; elsewhere stay inside the idle budget
      // amp9 (Blake t188u) 9d2: the hold is no longer one unbounded chunk (v9 search: 70-230 ms). The intro-hitch rule
      // allows a frame gap of 3x the median frame, so each hold chunk stays under half a frame (min 12 ms)
      let budget = ph === 'hold' ? amp9HoldBudget() : ph === 'done' ? amp10Slice() : (dl && typeof dl.timeRemaining === 'function' && !dl.didTimeout ? Math.min(6, dl.timeRemaining() - 1) : 4);   /* amp10 (Blake t196u) 10h2: adaptive ~8-30 ms budget; t1177: only one module's slice per frame */
      if (!(budget > 1)) budget = 1;
      AMP8.placeSlices++;
      try {
        for (;;) {
          const ts = performance.now(), r = gen.next(), dt = performance.now() - ts;   // amp9 (Blake t188u) 9d2: longest single generator step (the slice floor)
          if (dt > AMP8.placeStepMax) AMP8.placeStepMax = Math.round(dt * 10) / 10;
          if (r.done) { AMP8.placeBusyMs += performance.now() - t0; amp9Chunk(performance.now() - t0, ph); resolve(r.value); return; }   // amp9 (Blake t188u) 9d2: + chunk stats
          if (performance.now() - t0 >= budget) break;
        }
      } catch (e) { reject(e); return; }
      AMP8.placeBusyMs += performance.now() - t0;
      amp9Chunk(performance.now() - t0, ph);   // amp9 (Blake t188u) 9d2
      sched(step);
    };
    sched(step);
  });
}
/* amp8: compile + upload, each step in its own safe frame. Compiles with the composer's render target bound: the stage
   renders the scene through EffectComposer into a HalfFloat target, and three picks a DIFFERENT program for a render
   target (no tone mapping, linear output) than for the screen. amp7 compiled with no target bound, so every amp
   program was compiled a second time, synchronously, on the first visible frame (and again for the opaque variants
   when the fade ended). Returns the fade state for amp8Show. */
async function amp8Prepare(h, lights) {
  const d = window.__dbg, renderer = d.renderer, camera = d.camera, scene = d.scene, root = h.object3d;
  const rt = (d.STAGE && d.STAGE.composer && (d.STAGE.composer.readBuffer || d.STAGE.composer.renderTarget1)) || null;
  const mats = new Set(), vis0 = new Map();   // amp10 (Blake t196u) 10m: vis0 = visible flags as built (for the safety net)
  root.traverse(o => { if (o.isMesh || o.isLine || o.isPoints) vis0.set(o, o.visible); const m = o.material; if (!m) return; for (const x of (Array.isArray(m) ? m : [m])) mats.add(x); });
  const orig = new Map(); for (const m of mats) orig.set(m, { tr: m.transparent, op: m.opacity, dw: m.depthWrite,
    // amp9 (Blake t188u) 9g: the fade-in of opaque materials scales these uniforms (see amp8Show), never the program
    c: m.color && m.color.clone(), ei: m.emissiveIntensity, env: m.envMapIntensity, sc: m.specularColor && m.specularColor.clone(),
    sh: m.sheenColor && m.sheenColor.clone(), si: m.specularIntensity, sp: m.specular && m.specular.isColor ? m.specular.clone() : null });
  /* amp9 (Blake t188u) 9g: warm draws replace amp8's two whole-scene compile() steps + texture uploads.
     Linking the programs was not the whole first-draw cost: the GPU (and the SwiftShader test GPU) builds its pipeline
     for each program + blend/depth state + target format on the FIRST DRAW, and that all landed in the first frame
     showing the amp (phone: one 2.0-2.9 s frame gap after the reveal = harness "5 s after the reveal" FAIL) and again
     when the fade ended (opaque variants, ~1.1 s). Now each material is DRAWN once (which compiles its program, uploads
     its textures and builds the pipeline) into a 4x4 viewport of the composer's own target (same format + MSAA as the
     real frame, so the same programs), with the real camera and lights; everything else in the scene is hidden for that
     one synchronous call (lights stay) and the shadow map is not touched. Materials go in groups right after a frame,
     the group size set by the measured frame gap (it doubles while the next frame stays under 1.5x the normal frame,
     halves over 2.2x), so the cost is spread thinly over the hold / float-down / after-reveal frames instead of one
     long frame. All before the show.
     The fade-in no longer switches opaque materials to transparent "fading" variants (and back after the fade): that
     doubled the programs (~12 transparent + ~8 opaque new ones; the opaque ones partly share the guitar's programs) and
     the switch-back was a second ~1.1 s first-draw frame. Opaque materials now fade in from dark instead (colour,
     emissive, environment and specular strength scaled 0 -> 1 with the amp's own lights: uniforms only, same program);
     materials that are transparent anyway still fade by opacity. So the warm draws cover the final state, once. */
  const fadeable = [...mats].filter(m => !orig.get(m).tr);
  const byMat = new Map();
  root.traverse(o => { if ((o.isMesh || o.isLine || o.isPoints) && o.material && !Array.isArray(o.material)) { const l = byMat.get(o.material) || []; l.push(o); byMat.set(o.material, l); } });
  const entries = [...byMat.entries()];
  // biggest on screen first (sum of bounding-sphere radius^2 of its meshes): if the show deadline comes first, only
  // small parts (screws, knobs, legs) are still warming and join a moment later
  const size = new Map();
  for (const [m, list] of entries) { let a = 0; for (const o of list) { const g = o.geometry; if (!g) continue; if (!g.boundingSphere) g.computeBoundingSphere(); const r = g.boundingSphere ? g.boundingSphere.radius : 0; a += r * r * (o.isInstancedMesh ? o.count : 1); } size.set(m, a); }
  // amp10 (Blake t196u) 10m: the parts of the FRONT face (grille, panel, logo, knobs, pilot) are warmed first, then by size. They are small (low bounding
  // radius) so the size order warmed them last: when the show deadline (20 s) came first on a slow GPU (headless SwiftShader at 1280x800: the warm took
  // ~55 s) the amp was shown with only its dark cabinet shell and its front stayed a flat black panel until each part's warm step came round.
  const front = new Map();
  try {
    const cab = h.cabinet || root; root.updateMatrixWorld(true);
    const fe = cab.matrixWorld.elements, fx = fe[8], fy = fe[9], fz = fe[10], fl = Math.hypot(fx, fy, fz) || 1;
    const T3 = await import('./vendor/three/build/three.module.min.js'), bb = new T3.Box3(), c3 = new T3.Vector3(); let hi = -1e9, lo = 1e9; const val = new Map();
    for (const [m, list] of entries) { let mx = -1e9; for (const o of list) { const g = o.geometry; if (!g || o.isInstancedMesh) continue; if (!g.boundingBox) g.computeBoundingBox(); bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld); bb.getCenter(c3); mx = Math.max(mx, (c3.x * fx + c3.y * fy + c3.z * fz) / fl); } val.set(m, mx); if (mx > -1e8) { hi = Math.max(hi, mx); lo = Math.min(lo, mx); } }
    for (const [m] of entries) front.set(m, val.get(m) > hi - 0.22 * (hi - lo) ? 1 : 0);   // centre in the front fifth of the amp's depth
  } catch (e) { console.warn('[amp] front-first warm order skipped:', e); }
  entries.sort((x, y) => ((front.get(y[0]) || 0) - (front.get(x[0]) || 0)) || (size.get(y[0]) - size.get(x[0])));
  const warmCam = camera.clone(); warmCam.layers.disableAll(); warmCam.layers.enable(0); warmCam.layers.enable(2);
  const hasLight = (o) => { let l = false; o.traverse(q => { if (q.isLight) l = true; }); return l; };
  // amp9 (Blake t188u) 9g: the warm target = a 4x4 twin of the composer's target (same type, format, MSAA samples,
  // depth/stencil), so the pipelines built are the ones the real frame uses, while three's MSAA resolve after each
  // render covers 4x4 px (warming straight into the full-size target cost ~150 ms more per draw on the test GPU)
  const keepRT = (rt && window.__zgKeepRT && window.__zgKeepRT.rt.samples === rt.samples && window.__zgKeepRT.rt.texture.type === rt.texture.type && window.__zgKeepRT.rt.texture.format === rt.texture.format) ? window.__zgKeepRT : null;   // call 7 (SM1): created at boot, reused here
  const warmRT = keepRT ? keepRT.warm : rt ? new rt.constructor(4, 4, { type: rt.texture.type, format: rt.texture.format, samples: rt.samples,
    depthBuffer: rt.depthBuffer, stencilBuffer: rt.stencilBuffer, colorSpace: rt.texture.colorSpace }) : null;
  const fc = new Map();
  const warmGroup = (group, opaque) => {
    const others = scene.children.filter(c => c !== root && c.visible && !c.isLight && !hasLight(c));   // per step: the scene can change between frames
    const prevRT = renderer.getRenderTarget(), prevSh = renderer.shadowMap.needsUpdate, prevAC = renderer.autoClear;
    try {
      for (const c of others) c.visible = false;
      for (const [m, list] of group) {
        if (opaque) { m.transparent = orig.get(m).tr; m.needsUpdate = true; }
        for (const o of list) { o.layers.set(2); fc.set(o, o.frustumCulled); o.frustumCulled = false; }   // always issue the draw
      }
      warmCam.position.copy(camera.position); warmCam.quaternion.copy(camera.quaternion); warmCam.updateMatrixWorld();
      renderer.shadowMap.needsUpdate = false; renderer.autoClear = false;
      renderer.setRenderTarget(warmRT);
      renderer.render(scene, warmCam);
    } finally {
      for (const [m, list] of group) {
        for (const o of list) { o.layers.set(1); o.frustumCulled = fc.get(o); }
        if (opaque) { m.transparent = true; m.needsUpdate = true; }   // back to the fading variant until amp8Show switches
      }
      for (const c of others) c.visible = true;
      renderer.setRenderTarget(prevRT);
      renderer.shadowMap.needsUpdate = prevSh; renderer.autoClear = prevAC;
    }
  };
  AMP8.warm = { steps: 0, maxN: 0, maxGapRatio: 0, log: [], mats: [] };
  // GPU sync point: a 1-pixel read from a 1x1 RGBA8 target waits for every GPU command queued before it (gl.finish()
  // does not: measured, the deferred pipeline build still landed in the next frame)
  const one = [null], gl = renderer.getContext(), px = new Uint8Array(4), syncRT = keepRT ? keepRT.sync : rt ? new rt.constructor(1, 1) : null;
  const gpuSync = () => {
    if (!syncRT || !window.__zgTestOn) return;   // amp10 (Blake t196u) 10d: no GPU sync in normal loads (paced by rAF deltas instead)
    const prev = renderer.getRenderTarget();
    try { renderer.setRenderTarget(syncRT); renderer.clear(true, false, false); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
    finally { renderer.setRenderTarget(prev); }
  };
  // per step (right after a frame, any reveal phase): materials one at a time, each followed by a GPU sync so its real
  // cost (program link + pipeline build + texture upload) is measured, while the step stays within ~0.9 of a normal
  // frame (the next material is not started if its expected cost would overrun). normal = lower quartile of the last
  // 15 frames. A frame that came in longer than normal + the last step's measured cost + half a normal frame (GPU
  // spill-over) gets no new work.
  let est = 0, lastStep = 0;
  const st = { root, mats, orig, fadeable, lights, warmed: new Set(), pending: entries.length, shown: false, warmP: null, frontPending: entries.filter(e => front.get(e[0])).length };   // amp10 (Blake t196u) 10m: frontPending
  const hasTexMat = (mm) => { for (const kk in mm) { const v = mm[kk]; if (v && v.isTexture && !v.isRenderTargetTexture) return true; } return false; };   // amp10 (Blake t196u) 10h2
  const warmAll = async (list) => {
    amp9RecStart();   // (normally already running since ZUNIGA started, see bootAmp)
    while (AMP9_GI < 5) await amp8AfterFrame();   // a few frames of baseline if not
    while (amp8Phase() !== 'done') await amp8AfterFrame();   // intro-polish: no texture uploads / shader compiles / new buffers during the visible intro (in / hold / down); warm right after the real 'done'
    for (let n = 0; n < 14; n++) await amp8AfterFrame();   // call 6 (SM1): the amp's first warm step (its 128x128 blob-shadow canvas upload + the 4x4 render targets, ~14 createTexture) must not land on the 'done' frame itself; 14 frames (~230 ms at 60 fps) after the real 'done'
    for (let i = 0; i < list.length;) {
      await amp8AfterFrame();
      const g = AMP9_LAST, base = Math.max(8, amp9MedianFrame()), budget = 0.9 * base;
      if (g > 0) {
        const r = g / base; if (AMP8.warm.steps && r > AMP8.warm.maxGapRatio) AMP8.warm.maxGapRatio = Math.round(r * 100) / 100;
        if (g > 1.5 * base + lastStep) { lastStep = 0; AMP8.warm.skips = (AMP8.warm.skips || 0) + 1; if (AMP8.warm.log.length < 64) AMP8.warm.log.push([Math.round(performance.now()), 'skip', Math.round(g), Math.round(base)]); continue; }
      }
      try { gpuSync(); } catch (_) { }   // the frame just drawn (its GPU work is not ours)
      const t0 = performance.now(); let k = 0;
      do {
        const s0 = performance.now();
        // amp10 (Blake t196u) 10e: gate D, at most ONE texture upload per frame: a material's textures are uploaded one per step
        // (renderer.initTexture), the material itself is drawn in the step after its last texture is up
        { const pend = []; const mm = list[i][0]; for (const kk in mm) { const v = mm[kk]; if (v && v.isTexture && !v.isRenderTargetTexture && v.image && !(renderer.properties.get(v).__webglTexture)) pend.push(v); }
          // amp10 (Blake t196u) 10h3 GATE D: textures held in a ShaderMaterial's uniforms were not pre-initialised (their first draw uploaded them lazily)
          if (mm.uniforms) for (const kk in mm.uniforms) { const v = mm.uniforms[kk] && mm.uniforms[kk].value; if (v && v.isTexture && !v.isRenderTargetTexture && v.image && !(renderer.properties.get(v).__webglTexture)) pend.push(v); }
          if (pend.length && window.__zgUpl && (window.__zgUpl.n > 0 || performance.now() - (window.__zgUpl.lastT || 0) < 1.5 * Math.max(8, amp9MedianFrame()))) {   /* amp10 10h3: >= 1.5 frames between warm uploads (the probe's frame stamps skew by up to a frame) */ window.__zgUpl.deferred++; break; }   // an upload already happened this frame: next frame
          if (pend.length) { try { renderer.initTexture(pend[0]); } catch (_) { } k++; AMP8.texInit = (AMP8.texInit || 0) + 1; break; } }
        if (window.__zgUpl && (window.__zgUpl.n > 0 || performance.now() - (window.__zgUpl.lastT || 0) < 1.5 * Math.max(8, amp9MedianFrame())) && hasTexMat(list[i][0])) { window.__zgUpl.deferred++; break; }   // amp10 (Blake t196u) 10h3: this frame already uploaded: a textured draw (it may upload) waits
        const e = list[i++]; one[0] = e; k++;
        if (warmRT) { try { warmGroup(one, false); gpuSync(); } catch (err) { console.warn('[amp] warm draw skipped:', err); } }
        st.warmed.add(e[0]); st.pending--; if (front.get(e[0])) st.frontPending--;
        if (st.shown) for (const o of e[1]) o.layers.set(0);   // shown early (deadline): this part joins now
        const c = performance.now() - s0; est = est ? est + (c - est) * 0.3 : c;
        if (AMP8.warm.mats.length < 64) AMP8.warm.mats.push([e[0].type, Math.round(c)]);   // test/debug (bounded)
        // amp10 (Blake t196u) 10h2 GATE D: a material that carries any texture ends the step (its draw may upload one: 2 uploads were seen in one frame),
        // untextured materials still go several per step inside the ~8 ms budget
        if (hasTexMat(e[0])) break;
        if (i < list.length && hasTexMat(list[i][0])) break;
      } while (i < list.length && performance.now() - t0 + est < budget);
      lastStep = performance.now() - t0;
      AMP8.warm.steps++; if (k > AMP8.warm.maxN) AMP8.warm.maxN = k;
      if (!(AMP8.warm.maxStepMs >= lastStep)) AMP8.warm.maxStepMs = Math.round(lastStep);
      if (AMP8.warm.log.length < 64) AMP8.warm.log.push([Math.round(t0), k, Math.round(lastStep), Math.round(g), Math.round(base), amp8Phase()]);   // test/debug (bounded)
    }
    amp9RecStop();
  };
  // amp10 (Blake t196u) 10m: post-warm safety net for the AMP (same idea as the guitar's 10j net): once the amp is shown and its warm is done, every amp mesh
  // must be visible (visible flag, on layer 0) and every amp texture must be uploaded and current (__webglTexture present and __version === texture.version);
  // otherwise the texture is flagged needsUpdate (and uploaded) and the mesh shown. Returns what it had to repair (test/debug).
  st.net = () => {
    const fix = { layers: 0, hidden: 0, tex: 0 };
    try {
      root.traverse(o => {
        if (!(o.isMesh || o.isLine || o.isPoints)) return;
        if (st.shown && st.warmed.has(o.material) && o.layers.mask === 2) { o.layers.set(0); fix.layers++; }   // warmed but still parked on layer 1
        if (st.shown && o.visible === false && vis0.get(o) === true) { o.visible = true; fix.hidden++; }      // hidden by something other than the amp itself
      });
      for (const m of mats) for (const kk in m) {
        const v = m[kk]; if (!(v && v.isTexture && v.image && !v.isRenderTargetTexture)) continue;
        const pr = renderer.properties.get(v);
        if (!pr.__webglTexture || pr.__version !== v.version) { v.needsUpdate = true; try { renderer.initTexture(v); } catch (_) { } fix.tex++; }
      }
    } catch (e) { console.warn('[amp] safety net skipped:', e); }
    AMP8.net = fix; return fix;
  };
  amp7Mark('compile0');
  // runs on in the background: bootAmp shows the amp when it is done, or at its deadline with the rest joining as warmed
  st.warmP = warmAll(entries).then(() => {
    try { if (!keepRT) { if (warmRT) warmRT.dispose(); if (syncRT) syncRT.dispose(); } } catch (_) { }   // call 7: kept targets live on (no dispose = no later re-create)
    amp7Mark('compiled'); amp7Mark('uploaded');        // (amp8 mark names kept for the perf probe)
    st.net();   // amp10 (Blake t196u) 10m
    AMP8.preparedT = amp8Now();
  });
  return st;
}
/* amp8: show the prepared amp and fade it (and its own lights, which were mounted dark) in. Called at/after reveal end. */
async function amp8Show(st) {
  const { root, mats, orig, fadeable, lights } = st;
  // amp9 (Blake t188u) 9g: transparent materials fade by opacity (as before); opaque ones fade in from dark through
  // uniforms only (no transparent variant, so no new program / pipeline at the show or at the end of the fade)
  const setK = (k) => {
    for (const m of mats) {
      const o = orig.get(m);
      if (o.tr) { m.opacity = o.op * k; continue; }
      if (o.c) m.color.copy(o.c).multiplyScalar(k);
      if (o.ei !== undefined) m.emissiveIntensity = o.ei * k;
      if (o.env !== undefined) m.envMapIntensity = o.env * k;
      if (o.sc) m.specularColor.copy(o.sc).multiplyScalar(k);
      if (o.sh) m.sheenColor.copy(o.sh).multiplyScalar(k);
      if (o.si !== undefined) m.specularIntensity = o.si * k;
      if (o.sp) m.specular.copy(o.sp).multiplyScalar(k);
    }
    for (const [l, i0] of lights) l.intensity = i0 * k;
  };
  setK(0);
  st.shown = true;   // amp9 (Blake t188u) 9g: parts whose material is not warmed yet stay hidden and join when it is
  root.traverse(o => { if (!st.warmed || !(o.isMesh || o.isLine || o.isPoints) || !o.material || Array.isArray(o.material) || st.warmed.has(o.material)) o.layers.set(0); });
  window.__amp7Shown = true;
  amp7Mark('shown');
  AMP8.modelShownT = amp8Now();
  if (window.__amp) window.__amp.ready = true;      // amp7 semantics: ready = the amp is shown
  const reduced = reducedMotion();   // t965u
  const dur = reduced ? 1 : 700;
  // amp9 (Blake t188u) 9g: u advances with time but holds at 0.3 while parts are still warming (they join dim)
  let u = 0, tl = performance.now(); const tShow = tl;
  await new Promise((res) => {
    const step = () => {
      const now = performance.now(); u = Math.min(st.pending > 0 && now - tShow < 1200 ? 0.3 : 1, u + (now - tl) / dur); tl = now;   // (cap held 1.2 s at most)
      setK(u * u * (3 - 2 * u));
      if (u < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
  setK(1);   // amp9 (Blake t188u) 9g: exact original values; nothing to switch back (no needsUpdate, no recompile)
  amp7Mark('faded');
  AMP8.fadedT = amp8Now();
}
const PLACE1 = { stop: false };   // amp10 (Blake t196u) 10h3
async function bootAmp() {   // amp8 (Blake t174u): staged boot, see the amp8 block above
  amp7Mark('boot');
  const qs = new URLSearchParams(location.search);
  const assetBase = new URL('./amp13/assets/', import.meta.url).href;
  let place, THREE = null, box = null, homeK = 1, am = null, homeO = [0, 0];   // amp9 (Blake t188u): + orbit-centre offset
  // 1. wait for the guitar scene, then split network and GPU work (round 3, Blake t440u / t443u).
  // Guitar textures load before window.__dbg exists, so the amp never competes with them on the network.
  while (!(window.__dbg && window.__dbg.scene)) await amp8AfterFrame();
  // Prefetch (network only) starts once the intro has begun, and does not wait for the guitar's GPU warm
  // (zgBoot.ready). A prefetch failure is ignored; the build below still loads its own textures. The amp
  // *build/show* still waits for zgBoot.ready so the two compiles do not compete.
  let texP = null, hookP = null;
  const startAmpPrefetch = async () => {
    try {
      THREE = await import('./vendor/three/build/three.module.min.js');
      am = await import('./amp13/amp.js');
      if (qs.get('ampFail') !== '1' && typeof am.prefetchAmpTextures === 'function') texP = am.prefetchAmpTextures(assetBase);
      AMP8.prefetchT = amp8Now();
      if (texP) texP.then(() => { AMP8.texturesT = amp8Now(); }, () => { });
      hookP = import('./amp13/amp-hook.js');
      try { const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = new URL('./amp13/amp-walk.js', import.meta.url).href; document.head.appendChild(l); } catch (_) { }   // network only
      if (typeof am.ampWalkBox === 'function') box = am.ampWalkBox();
      // amp9 (Blake t188u) 9g2: test/debug hook (placement probe): the rule object and a synchronous re-run of the search
      // (report only: it rewrites __ampPlace / __amp9Home but never moves the amp)
      window.__amp9PlaceDbg = { RULE: AMP9_RULE, run: () => amp9Place(THREE, box, qs, 'dbg') };
    } catch (e) { console.warn('[amp] amp module unavailable:', e); }
  };
  const prefetchOnceIntro = (async () => {
    while (!amp8Phase() && (performance.now() < 30000 || window.__zgWordPending)) await amp8AfterFrame();   // intro-polish: a live word that is still waiting for BOOT.ready is not a reason to start the amp
    await startAmpPrefetch();
  })();
  while (!(window.__zgBoot && window.__zgBoot.ready) && performance.now() < 60000) await amp8AfterFrame();   // amp10 (Blake t196u) 10e: build after the guitar's boot (compile + warm) so they never compete
  await prefetchOnceIntro;
  // 2. placement in idle slices once the ZUNIGA word exists (the search keeps clear of its rest box)
  // amp9 (Blake t188u) 9g: the search now runs ALONGSIDE the build + warm draws (it never reads the amp object; the
  // built amp is moved to its spot afterwards, as the 9d model-box re-place already did), so the warm draws get the
  // whole intro to spread over instead of starting at the hold
  amp9RecStart();   // amp9 (Blake t188u) 9g: frame-gap baseline for the warm draws (stopped once the amp is ready)
  const placeP = (async () => {
    try {
      if (!THREE) throw new Error('three unavailable');
      while (!amp8Phase() && (performance.now() < 15000 || window.__zgWordPending)) await amp8AfterFrame();   // intro-polish
      const a = await amp8RunSliced(amp9PlaceGen(THREE, box, qs, 'boot'), PLACE1);   // amp10 (Blake t196u) 10h3: stoppable (the model-box search below replaces it)
      if (a) { place = a.r; homeK = a.k; homeO = [a.ox || 0, a.oz || 0]; }   // amp9 (Blake t188u) 9d: place v9 (near the guitar, whole-orbit check)
    } catch (e) { console.warn('[amp] placement fell back to the default:', e); place = undefined; }
    amp7Mark('placed');
    AMP8.placedT = amp8Now();
  })();
  if (texP) { try { await texP; } catch (_) { } }   // so the build below does not wait on the network mid-step
  const slots = () => { for (const l of (window.__amp7Slots || [])) { try { l.removeFromParent(); if (l.target) l.target.removeFromParent(); } catch (_) { } } window.__amp7Slots = []; };
  const lights = [];
  try {
    const m = await (hookP || import('./amp13/amp-hook.js'));
    // 3a. build + add (hidden on layer 1, lights dark) right after a frame. amp9 (Blake t188u) 9g: no longer held for
    // the hold / reveal end (the build is ~45 ms of CPU; it is placed at the default spot and moved once the search is done)
    await amp8WorkFrame(); AMP8.safe.push('build@' + amp8Phase());
    const tb = performance.now();
    const h = await m.bootAmp({
      forceFail: qs.get('ampFail') === '1',
      assetBase,
      place: undefined,   // amp9 (Blake t188u) 9g: default spot until placeP is done (scale is 3 either way)
      deferWalk: true,   // amp8: walk is attached after the model is visible (step 5)
      sliceAfter: amp8WorkFrame, sliceMs: amp10Slice,   /* amp10 adaptive budget + t1177 exclusive work frame */   // amp10 (Blake t196u) 10h: GATE B, buildAmp runs in ~8 ms slices, one per frame (was one 200-270 ms task at 4x)
      // amp7 perf: same frame as the amp is added: swap the light slots out, and keep its meshes on layer 1 (not drawn)
      // until their shaders are compiled and textures uploaded. amp8: its own lights start dark (they used to light
      // the floor for the whole compile/upload time before the model appeared) and fade in with it.
      beforeAdd: (root) => {
        slots();
        root.traverse(o => {
          if (o.isMesh || o.isLine || o.isPoints || o.isSprite) o.layers.set(1);
          if (o.isLight) { lights.push([o, o.intensity]); o.intensity = 0; }
        });
      }
    });
    AMP8.buildMs = Math.round(performance.now() - tb);
    amp7Mark('mounted');
    AMP8.mountedT = amp8Now();
    if (h && h.object3d) {
      // amp9 (Blake t188u) 9g: warm draws start right after the build, alongside the re-place below (they draw each
      // material once with frustum culling off, so the amp's final position does not matter to them). t1177: the final build
      // continuation and this preparation do not share a frame.
      await amp8WorkFrame();
      const prepP = amp8Prepare(h, lights).catch((e) => { console.warn('[amp] precompile/upload skipped:', e); return null; });
      PLACE1.stop = true;   // amp10 (Blake t196u) 10h3: the model is mounted: the model-box search below replaces the boot search, so stop it (it took ~10 s of 8 ms slices at 4x)
      await placeP;   // amp9 (Blake t188u) 9g: then move the amp to the searched spot (default spot if the search failed)
      if (place) { try { const o = h.object3d; o.position.set(place.position.x, place.position.y, place.position.z); o.rotation.set(place.rotation.x || 0, place.rotation.y || 0, place.rotation.z || 0); if (place.scale) o.scale.setScalar(place.scale); o.updateMatrixWorld(true); } catch (e) { console.warn('[amp] move to the searched spot skipped:', e); } }
      // amp9 (Blake t188u) 9d: the model is built but still hidden: redo the (sliced) search with its REAL box (legs,
      // 9b back-tilt) and move it before it is ever shown
      if (THREE) {   // amp10 (Blake t196u) 10i: no longer requires the boot search to have finished (10h3 stops it at mount: on phones __ampPlace was never written, so this model-box search and __amp9Home src 'model' were skipped)
        try {
          await amp8WorkFrame();   // t1177: measuring the real box is its own slice, not the tail of the build / boot placement
          AMP9_LB = amp9LocalBoxFromObject(THREE, h.object3d);
          const a = await amp8RunSliced(amp9PlaceGen(THREE, box, qs, 'model-box'));
          place = a.r; homeK = a.k; homeO = [a.ox || 0, a.oz || 0];
          const o = h.object3d; o.position.set(place.position.x, place.position.y, place.position.z); o.rotation.y = place.rotation.y; o.updateMatrixWorld(true);
        } catch (e) { console.warn('[amp] amp9 re-place with the model box skipped:', e); }
      }
      let st = null;
      st = await prepP;   // amp9 (Blake t188u) 9g: started above (its warm draws run on in the background)
      // 4. show at the end of the reveal. amp9 (Blake t188u) 9g: once every material is warmed, or 1.8 s after the
      // reveal at the latest (any part still warming then joins as it is ready, while the fade holds dim)
      while (amp8Phase() !== 'done') await amp8AfterFrame();
      if (st && st.pending > 0) {
        while (st.pending > 0 && !(AMP8.revealDoneT !== null && amp8Now() - AMP8.revealDoneT >= 20000)) await amp8AfterFrame();   // amp10 (Blake t196u) 10h3: gate E (0 new programs on the first visible frame) needs every program warmed first: 20 s deadline (was 1.8 s; the early show of the first 10h3 run compiled 2 programs on its first frame)
      }
      // amp10 (Blake t196u) 10m ROOT CAUSE FIX: never show the amp while its FRONT (grille, panel, logo, knobs) is still un-warmed: on a slow GPU the 20 s deadline above
      // fired first and the amp appeared as its black cabinet shell, the front joining many seconds later. Front materials only, 90 s at most.
      if (st && st.frontPending > 0) { const t90 = performance.now(); while (st.frontPending > 0 && performance.now() - t90 < 90000) await amp8AfterFrame(); }
      if (THREE && place) amp7FloorPool(THREE, place.position.x, place.position.z, place.rotation.y);
      if (THREE && place) { const k9 = amp9HomeFromModel(THREE, h.object3d); if (k9) homeK = k9; }   // amp9 (Blake t188u) 9d: real (tilted) box
      try { window.__amp7SetHome(homeK, false, homeO[0], homeO[1]); } catch (_) { }   // amp9 (Blake t188u): + centre offset   // the home camera eases back while the amp fades in
      if (THREE && place) amp6PlaceWatch(h, THREE, box, qs);
      const st10 = st;
      if (st) { try { await amp8Show(st); } catch (e) { console.warn('[amp] fade skipped:', e); st = null; } }
      try { if (st10 && st10.pending <= 0) st10.net(); } catch (_) { }   // amp10 (Blake t196u) 10m: safety net after the show too (the warm may have finished before it)
      if (!st) {   // fallback: just show it
        try { h.object3d.traverse(o => o.layers.set(0)); for (const [l, i0] of lights) l.intensity = i0; } catch (_) { }
        window.__amp7Shown = true; if (AMP8.modelShownT === null) AMP8.modelShownT = amp8Now();
      }
      if (window.__amp) window.__amp.ready = true;
      amp7Mark('ready');
      // 5. walk in the background (only needed at the neck end; the Explore Amp pop-up waits for walkReadyT)
      await new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 1500 }) : setTimeout(r, 200)));
      let drv = null;
      try { drv = await m.attachAmpWalk(h, window.__dbg.camera, window.__dbg.renderer); } catch (e) { console.warn('[amp] walk unavailable, orbit kept:', e); }
      AMP8.walkOk = !!drv;   // false = the built-in orbit is used instead (still enterable)
      AMP8.walkReadyT = amp8Now();
    } else {
      if (window.__amp) window.__amp.ready = true;   // failed mount: same as amp7 (page continues, nothing shown)
      amp7Mark('ready');
    }
    return h;
  } catch (e) { console.warn('[amp] load failed, guitar continues:', e); }
  finally { amp9RecStop(); document.body.classList.add('zg-amp-settled'); }   // amp9 (Blake t188u) 9g; t1017: amp boot over
}
// amp8: boot right away (each step gates itself); amp7AfterIntro() above is no longer called (kept for reference)
bootAmp();
