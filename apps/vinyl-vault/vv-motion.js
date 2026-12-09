/**
 * Vinyl Vault grid motion (t921u piece 3, Blake t885u "fluid af"). MOTION ONLY: nothing here changes how anything looks at rest.
 * ONE owner of the open/close movement; vinyl-vault.js calls morph() and keeps every other decision (what is open, history, focus).
 *
 *   morph({ dir: 'open'|'close', src, dst, card, pop, clip, win, doc, change }) -> { cancel() } | null
 *     change()  the caller's DOM change (show or hide the popup). ALWAYS called exactly once, however the movement goes.
 *     src       the tapped grid cell's .vv-cover (null: Discover, no shared element, so no movement here)
 *     dst       the popup's .vv-cover      card  the popup's .vv-card      pop  the .vv-pop      clip  the visible rect of the scroller
 *   Order of choice: reduced motion -> instant. No src -> instant. Off-screen cell -> open instant / close plain fade.
 *   Otherwise: document.startViewTransition (a per-open unique view-transition-name on src and dst, removed after), else a
 *   transform FLIP with the Web Animations API, else instant. Never blocks input: the popup is usable at once on open, and the
 *   View Transition overlay is pointer-events:none.
 * Lazy-safe: no work at import, no globals, no listeners. Pure helpers (prefersReduced, inView, flipKeyframes) are exported for the check.
 */
export const MOTION_MS = 200;
const EASE = 'cubic-bezier(.2,.8,.2,1)';
let seq = 0;

export function prefersReduced(win) {
  try { return !!(win && win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; }
}

// a rect that has size and overlaps the clip rect (a hidden / filtered-out cell has a 0x0 rect)
export function inView(r, clip) {
  if (!r || !clip || !(r.width > 0) || !(r.height > 0)) return false;
  return r.bottom > clip.top && r.top < clip.bottom && r.right > clip.left && r.left < clip.right;
}

// FLIP: the card, scaled/moved about the popup cover's centre so that its cover sits exactly on the grid cover, then to rest.
export function flipKeyframes(src, cov, card) {
  const cx = cov.left + cov.width / 2, cy = cov.top + cov.height / 2;
  const dx = src.left + src.width / 2 - cx, dy = src.top + src.height / 2 - cy;
  const s = cov.width > 0 ? src.width / cov.width : 1;
  const transformOrigin = (cx - card.left) + 'px ' + (cy - card.top) + 'px';
  return [
    { transformOrigin, transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')', opacity: 0 },
    { transformOrigin, transform: 'none', opacity: 1 },
  ];
}

function viaTransition(o, shared) {
  const d = o.doc;
  const name = 'vv-m' + (++seq);
  const open = o.dir === 'open';
  const from = shared ? (open ? o.src : o.dst) : null, to = shared ? (open ? o.dst : o.src) : null;
  const style = d.createElement('style');
  style.textContent = '::view-transition{pointer-events:none}::view-transition-group(root),::view-transition-group(' + name + '),::view-transition-old(' + name
    + '),::view-transition-new(' + name + '){animation-duration:' + MOTION_MS + 'ms}';
  d.head.append(style);
  // a late clear() from an earlier transition must not wipe a newer one's name on the same cover: remove a name only if it is still this transition's own
  const drop = (el) => { if (el && el.style.getPropertyValue('view-transition-name') === name) el.style.removeProperty('view-transition-name'); };
  const clear = () => { try { drop(from); drop(to); style.remove(); } catch (_) { /* ignore */ } };
  let t = null;
  try {
    if (from) from.style.setProperty('view-transition-name', name);
    t = d.startViewTransition(() => {
      if (from) from.style.removeProperty('view-transition-name');
      if (to) to.style.setProperty('view-transition-name', name);
      o.change();
    });
    t.finished.then(clear, clear);
  } catch (_) {
    clear();
    if (!t) o.change();   // startViewTransition threw before it could call us
    return null;
  }
  return { cancel() { try { t.skipTransition(); } catch (_) { /* ignore */ } } };
}

function viaFlip(o) {
  const { card, pop } = o;
  const kf = flipKeyframes(o.src.getBoundingClientRect(), o.dst.getBoundingClientRect(), card.getBoundingClientRect());
  if (o.dir === 'open') {
    o.change();                                   // shown at once: usable immediately, the movement is only a transform on top
    const a = [card.animate(kf, { duration: MOTION_MS, easing: EASE }), pop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MOTION_MS })];
    return { cancel() { for (const x of a) { try { x.cancel(); } catch (_) { /* ignore */ } } } };
  }
  // close: the popup stays up (taps pass through to the grid) until the card is back in its cell, then change() hides it
  pop.style.pointerEvents = 'none';
  const a = [card.animate(kf.slice().reverse(), { duration: MOTION_MS, easing: EASE, fill: 'forwards' }), pop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MOTION_MS, fill: 'forwards' })];
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    for (const x of a) { try { x.cancel(); } catch (_) { /* ignore */ } }
    pop.style.pointerEvents = '';
    o.change();
  };
  a[0].onfinish = end;
  return { cancel: end };
}

function fadeOut(o) {
  const { pop } = o;
  pop.style.pointerEvents = 'none';
  const x = pop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MOTION_MS * 0.6, fill: 'forwards' });
  let done = false;
  const end = () => { if (done) return; done = true; try { x.cancel(); } catch (_) { /* ignore */ } pop.style.pointerEvents = ''; o.change(); };
  x.onfinish = end;
  return { cancel: end };
}

export function morph(o0) {
  let called = false;
  const o = { ...o0, change: () => { if (!called) { called = true; o0.change(); } } };   // exactly once, whatever path throws or cancels
  try {
    if (prefersReduced(o.win) || !o.src) { o.change(); return null; }
    const seen = inView(o.src.getBoundingClientRect(), o.clip);
    const vt = typeof o.doc.startViewTransition === 'function';
    const flip = typeof o.card.animate === 'function' && typeof o.pop.animate === 'function';
    if (!seen && o.dir === 'open') { o.change(); return null; }
    if (vt) { if (o.dir === 'open') o.card.style.animation = 'none'; return viaTransition(o, seen); }
    if (!flip) { o.change(); return null; }
    if (!seen) return fadeOut(o);
    if (o.dir === 'open') o.card.style.animation = 'none';   // the card's own pop-in would fight the cover movement
    return viaFlip(o);
  } catch (_) {
    try { o.change(); } catch (_2) { /* ignore */ }
    return null;
  }
}
