/*
 * shared/highlight.js (t1017u, Blake-approved pixel highlight tool). TEST-LINK ONLY, retire after launch.
 * The ONE owner of "Blake taps a spot, the tap is saved with WHICH PART he hit and WHICH VIEW he was in".
 * Loaded only by the dynamic import in index.html, and only when shared/test-return.js isTestHost(location.hostname):
 * the live site never fetches this file. No window globals. Saves to localStorage (this test origin only).
 *
 *   pickPart(THREE, dbg, x, y)   pure-ish: what the tap hit in 3D (nearest visible mesh) -> part record or null
 *   describeEl(el)               what the tap hit in the page (button / tile / panel) -> short string
 *   makeRecord(...)              the saved JSON row (screen px + part + view + camera)
 *   start(doc)                   adds the small "Highlight" pill (bottom-left); ON = taps are captured and saved, OFF = site works as usual
 */
import * as THREE from '../vendor/three/build/three.module.min.js';

const KEY = 'zg-highlights-v1';
const r2 = (n) => Math.round(n * 100) / 100;
const v3 = (v) => [r2(v.x), r2(v.y), r2(v.z)];

export function describeEl(el) {
  if (!el || !el.tagName) return '';
  const out = [];
  for (let e = el, i = 0; e && e.tagName && i < 4; e = e.parentElement, i++) {
    const t = e.tagName.toLowerCase();
    out.push(t + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''));
  }
  const txt = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  return out.join(' < ') + (txt && el.tagName !== 'CANVAS' ? ' "' + txt + '"' : '');
}

// Nearest mesh the camera sees at (x, y) CSS px. Skips invisible colliders and meshes under a hidden group.
// A mesh hidden by the guitar merge (originals stay in the tree, hidden) is still the real named part: flagged mergedOriginal.
export function pickPart(T, dbg, x, y) {
  const cv = dbg.renderer.domElement, rc = cv.getBoundingClientRect();
  if (x < rc.left || x > rc.right || y < rc.top || y > rc.bottom) return null;
  const ndc = new T.Vector2(((x - rc.left) / rc.width) * 2 - 1, -((y - rc.top) / rc.height) * 2 + 1);
  dbg.camera.updateMatrixWorld(true);
  const rcst = new T.Raycaster(); rcst.setFromCamera(ndc, dbg.camera);
  const hits = rcst.intersectObjects(dbg.scene.children, true);
  for (const h of hits) {
    const o = h.object, mat = Array.isArray(o.material) ? o.material[h.face ? h.face.materialIndex : 0] : o.material;
    if (!mat || mat.visible === false || mat.colorWrite === false) continue;
    let up = true; for (let p = o.parent; p; p = p.parent) if (p.visible === false) { up = false; break; }
    if (!up) continue;
    const names = [], path = [];
    for (let p = o; p && p !== dbg.scene; p = p.parent) { if (p.name) names.unshift(p.name); path.unshift(p.parent ? p.parent.children.indexOf(p) : 0); }
    const gl = dbg.G ? dbg.G.worldToLocal(h.point.clone()) : null;
    let owner = 'other';
    for (let p = o; p; p = p.parent) { if (p === dbg.G) { owner = 'guitar'; break; } }
    return {
      owner,                                        // guitar | other (amp, floor, props)
      name: o.name || '',
      chain: names,                                 // named ancestors, outermost first (hardware, neck, tuners, merged:<material>:n ...)
      path: path.join('/'),                         // child indices from the scene root: stable for one build
      material: (mat.name || '') + (mat.color ? ' #' + mat.color.getHexString() : ''),
      geometry: o.geometry ? o.geometry.type : '',
      mergedOriginal: o.visible === false,
      distance: r2(h.distance),
      worldPoint: v3(h.point),
      guitarLocalIn: gl ? v3(gl) : null,            // inches in the guitar's own frame: the same spot in every camera view
    };
  }
  return null;
}

export function makeRecord(T, dbg, doc, win, x, y, targetEl) {
  const cam = dbg && dbg.camera, cv = dbg && dbg.renderer && dbg.renderer.domElement;
  let part = null; try { part = dbg && cv && targetEl === cv ? pickPart(T, dbg, x, y) : null; } catch (e) { part = { error: String(e && e.message || e) }; }
  const q = cam ? cam.quaternion : null;
  const dir = cam ? cam.getWorldDirection(new T.Vector3()) : null;
  return {
    t: new Date().toISOString(),
    px: { x: Math.round(x), y: Math.round(y), nx: r2(x / win.innerWidth), ny: r2(y / win.innerHeight) },
    viewport: { w: win.innerWidth, h: win.innerHeight, dpr: win.devicePixelRatio || 1 },
    view: {
      mode: doc.body.dataset.mode || '',            // show (home) | walk | amp
      side: dbg && typeof dbg.side === 'function' ? dbg.side() : null,   // 0 guitar top up, 1 flipped
      cameraPos: cam ? v3(cam.position) : null,
      cameraDir: dir ? v3(dir) : null,
      fov: cam ? r2(cam.fov) : null,
      walker: dbg && dbg.P ? v3(dbg.P.pos) : null,
      url: win.location.pathname + win.location.search + win.location.hash,
    },
    hit: targetEl === cv ? 'canvas' : describeEl(targetEl),
    part,
  };
}

const load = (ls) => { try { const a = JSON.parse(ls.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (_) { return []; } };
const save = (ls, a) => { try { ls.setItem(KEY, JSON.stringify(a)); } catch (_) { } };

export function start(win = window) {
  const doc = win.document, ls = win.localStorage;
  if (doc.getElementById('zg-hl-pill')) return;
  const css = doc.createElement('style');
  css.textContent = '#zg-hl-pill{position:fixed;left:8px;bottom:8px;z-index:2147483000;display:flex;gap:6px;align-items:center;font:600 13px/1 system-ui,sans-serif}' +
    '#zg-hl-pill button{font:inherit;color:#fff;background:rgba(20,20,20,.82);border:1px solid rgba(255,255,255,.55);border-radius:14px;padding:8px 12px;min-height:36px}' +
    '#zg-hl-pill button.on{background:#c1121f;border-color:#fff}' +
    '#zg-hl-cap{position:fixed;inset:0;z-index:2147482999;cursor:crosshair;touch-action:none;background:rgba(255,0,0,.04)}' +
    '#zg-hl-cap i{position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:3px solid #ff2d2d;background:rgba(255,45,45,.25);pointer-events:none}';
  doc.head.appendChild(css);
  const pill = doc.createElement('div'); pill.id = 'zg-hl-pill';
  const bOn = doc.createElement('button'), bCopy = doc.createElement('button'), bClr = doc.createElement('button');
  pill.append(bOn, bCopy, bClr); doc.body.appendChild(pill);
  let cap = null, down = null;
  const count = () => load(ls).length;
  const label = () => { bOn.textContent = cap ? 'Highlighting: tap a spot (' + count() + ')' : 'Highlight (' + count() + ')'; bOn.classList.toggle('on', !!cap); bCopy.textContent = 'Copy'; bClr.textContent = 'Clear'; };
  const dots = () => {
    if (!cap) return; cap.querySelectorAll('i').forEach(n => n.remove());
    for (const h of load(ls)) if (h.viewport && h.viewport.w === win.innerWidth && h.viewport.h === win.innerHeight && h.view.mode === (doc.body.dataset.mode || '')) {
      const d = doc.createElement('i'); d.style.left = h.px.x + 'px'; d.style.top = h.px.y + 'px'; cap.appendChild(d);
    }
  };
  const toggle = () => {
    if (cap) { cap.remove(); cap = null; label(); return; }
    cap = doc.createElement('div'); cap.id = 'zg-hl-cap'; doc.body.insertBefore(cap, pill);
    cap.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, id: e.pointerId }; e.preventDefault(); });
    cap.addEventListener('pointerup', e => {
      e.preventDefault(); if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
      if (moved > 12) return;
      cap.style.pointerEvents = 'none';
      const el = doc.elementFromPoint(e.clientX, e.clientY);
      cap.style.pointerEvents = '';
      const a = load(ls); a.push(makeRecord(THREE, win.__dbg, doc, win, e.clientX, e.clientY, el)); save(ls, a);
      label(); dots();
    });
    label(); dots();
  };
  bOn.addEventListener('click', toggle);
  bCopy.addEventListener('click', async () => {
    const txt = JSON.stringify({ site: win.location.host, highlights: load(ls) }, null, 1);
    try { await win.navigator.clipboard.writeText(txt); bCopy.textContent = 'Copied ' + count(); }
    catch (_) { const t = doc.createElement('textarea'); t.value = txt; t.style.cssText = 'position:fixed;inset:20% 5%;z-index:2147483001;width:90%;height:50%'; doc.body.appendChild(t); t.select(); t.addEventListener('blur', () => t.remove()); }
    win.setTimeout(label, 1500);
  });
  bClr.addEventListener('click', () => { if (win.confirm('Delete all ' + count() + ' saved highlights?')) { save(ls, []); label(); dots(); } });
  label();
}
