// zp-member/notes/zp-notebook-lightbox.js — full-screen, gesture-driven scanned-page viewer.
// The caller owns item URLs; lazy src functions may return a URL or a Promise for one.

const CSS = `
.znl{position:fixed;inset:0;z-index:9999;overflow:hidden;background:#000;color:#fff;touch-action:none;overscroll-behavior:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.znl,.znl *{-webkit-tap-highlight-color:transparent}
.znl [hidden]{display:none!important}
.znl-stage{position:absolute;inset:0;overflow:hidden;touch-action:none}
.znl-image{position:absolute;left:50%;top:50%;display:block;max-width:none;opacity:0;transform-origin:center center;will-change:transform;pointer-events:none;-webkit-user-drag:none;transition:opacity .15s ease}
.znl-image[data-ready]{opacity:1}
.znl-image[data-animate]{transition:transform .22s ease,opacity .15s ease}
.znl-close{position:absolute;z-index:2;top:max(10px,env(safe-area-inset-top));right:12px;width:48px;height:48px;padding:0;border:0;border-radius:50%;background:rgba(28,28,30,.72);color:#fff;font:32px/1 sans-serif;cursor:pointer;touch-action:manipulation;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.znl-count{position:absolute;z-index:1;top:max(24px,calc(env(safe-area-inset-top) + 14px));left:50%;transform:translateX(-50%);padding:5px 10px;border-radius:999px;background:rgba(28,28,30,.55);color:#fff;font:13px/1.2 sans-serif;pointer-events:none}
.znl-actions{position:absolute;z-index:2;left:0;right:0;bottom:0;display:flex;justify-content:center;gap:10px;padding:18px 16px max(18px,env(safe-area-inset-bottom));background:linear-gradient(transparent,rgba(0,0,0,.72))}
.znl-action{min-height:46px;padding:9px 18px;border:1px solid rgba(255,255,255,.5);border-radius:999px;background:rgba(28,28,30,.82);color:#fff;font:15px/1.2 sans-serif;cursor:pointer;touch-action:manipulation}
.znl-close:focus-visible,.znl-action:focus-visible{outline:2px solid #fff;outline-offset:3px}
.znl-error{position:absolute;left:20px;right:20px;top:50%;transform:translateY(-50%);margin:0;text-align:center;color:#fff;font:15px/1.4 sans-serif;pointer-events:none}
@media (prefers-reduced-motion:reduce){.znl-image,.znl-image[data-animate]{transition:none}}
`;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const spread = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function openLightbox({ items, index = 0, actions = [], onClose, mount = document.body, closeLabel = 'Close' }) {
  if (!items.length) throw new Error('The lightbox needs at least one item.');
  const previousFocus = document.activeElement;
  const root = document.createElement('div');
  root.className = 'znl';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Image viewer');
  root.innerHTML = `<style>${CSS}</style><div class="znl-stage"><img class="znl-image" alt=""></div><span class="znl-count" aria-live="polite"></span><button type="button" class="znl-close">×</button><p class="znl-error" role="status" hidden>This page could not be opened.</p><div class="znl-actions" hidden></div>`;
  mount.appendChild(root);

  const stage = root.querySelector('.znl-stage'), image = root.querySelector('.znl-image');
  const count = root.querySelector('.znl-count'), error = root.querySelector('.znl-error');
  const closeButton = root.querySelector('.znl-close'), actionRow = root.querySelector('.znl-actions');
  closeButton.setAttribute('aria-label', closeLabel);
  const ctl = new AbortController();
  const pointers = new Map();
  let current = clamp(index, 0, items.length - 1), scale = 1, x = 0, y = 0, baseWidth = 0, baseHeight = 0;
  let gesture = null, lastTap = null, version = 0, closed = false;

  const listen = (target, type, fn, options = {}) => target.addEventListener(type, fn, { ...options, signal: ctl.signal });
  const centrePoint = (point) => {
    const box = stage.getBoundingClientRect();
    return { x: point.x - box.left - box.width / 2, y: point.y - box.top - box.height / 2 };
  };
  function clampPan() {
    const maxX = Math.max(0, (baseWidth * scale - stage.clientWidth) / 2);
    const maxY = Math.max(0, (baseHeight * scale - stage.clientHeight) / 2);
    x = clamp(x, -maxX, maxX);
    y = clamp(y, -maxY, maxY);
  }
  function render(animate = false) {
    image.toggleAttribute('data-animate', animate);
    image.style.transform = `translate(-50%,-50%) translate3d(${x}px,${y}px,0) scale(${scale})`;
  }
  function fitImage() {
    if (!image.naturalWidth || !stage.clientWidth || !stage.clientHeight) return;
    const fit = Math.min(stage.clientWidth / image.naturalWidth, stage.clientHeight / image.naturalHeight);
    baseWidth = image.naturalWidth * fit;
    baseHeight = image.naturalHeight * fit;
    image.style.width = baseWidth + 'px';
    image.style.height = baseHeight + 'px';
    clampPan();
    render();
  }
  function zoomAt(nextScale, point, animate = true) {
    const anchor = centrePoint(point), ratio = nextScale / scale;
    x = anchor.x - (anchor.x - x) * ratio;
    y = anchor.y - (anchor.y - y) * ratio;
    scale = nextScale;
    if (scale === 1) { x = 0; y = 0; }
    clampPan();
    render(animate);
  }
  function beginSingle(allowTap = true) {
    const [id, point] = [...pointers.entries()][0];
    gesture = { type: scale > 1 ? 'pan' : 'swipe', id, start: point, startX: x, startY: y, moved: 0, axis: '', allowTap, at: performance.now() };
  }
  function beginPinch() {
    const entries = [...pointers.entries()].slice(0, 2), a = entries[0][1], b = entries[1][1];
    gesture = { type: 'pinch', ids: entries.map(([id]) => id), at: middle(a, b), distance: Math.max(1, spread(a, b)), scale, x, y };
    lastTap = null;
  }
  function movePinch() {
    let a = pointers.get(gesture.ids[0]), b = pointers.get(gesture.ids[1]);
    if (!a || !b) { if (pointers.size >= 2) beginPinch(); return; }
    const nowAt = middle(a, b), from = centrePoint(gesture.at), to = centrePoint(nowAt);
    const nextScale = clamp(gesture.scale * spread(a, b) / gesture.distance, 1, 5), ratio = nextScale / gesture.scale;
    x = to.x - (from.x - gesture.x) * ratio;
    y = to.y - (from.y - gesture.y) * ratio;
    scale = nextScale;
    if (scale === 1) { x = 0; y = 0; }
    clampPan();
    render();
  }
  function tap(point) {
    const now = performance.now();
    if (lastTap && now - lastTap.at < 300 && spread(lastTap, point) < 30) {
      zoomAt(scale > 1 ? 1 : 2.5, point);
      lastTap = null;
    } else lastTap = { ...point, at: now };
  }
  async function show(next) {
    current = clamp(next, 0, items.length - 1);
    const mine = ++version;
    pointers.clear();
    gesture = null;
    lastTap = null;
    scale = 1; x = 0; y = 0; baseWidth = 0; baseHeight = 0;
    image.removeAttribute('data-ready');
    image.removeAttribute('src');
    image.alt = `Page ${current + 1}`;
    error.hidden = true;
    count.hidden = items.length < 2;
    count.textContent = `${current + 1} / ${items.length}`;
    render();
    try {
      const source = items[current].src;
      const src = typeof source === 'function' ? await source() : source;
      if (closed || mine !== version) return;
      if (!src) throw new Error('empty image');
      image.src = src;
      await image.decode();
      if (closed || mine !== version) return;
      fitImage();
      image.setAttribute('data-ready', '');
    } catch {
      if (!closed && mine === version) { image.removeAttribute('data-ready'); error.hidden = false; }
    }
  }
  function close() {
    if (closed) return;
    closed = true;
    version++;
    pointers.clear();
    sizes.disconnect();
    ctl.abort();
    image.removeAttribute('src');
    root.remove();
    if (previousFocus && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    if (onClose) onClose(current);
  }

  for (const action of actions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'znl-action';
    button.textContent = action.label;
    listen(button, 'click', (event) => { event.stopPropagation(); action.onClick(); });
    actionRow.appendChild(button);
  }
  actionRow.hidden = !actions.length;
  listen(closeButton, 'click', (event) => { event.stopPropagation(); close(); });
  listen(root, 'click', (event) => event.stopPropagation());
  listen(root, 'dblclick', (event) => event.preventDefault());
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) listen(root, type, (event) => event.preventDefault());
  listen(root, 'touchmove', (event) => event.preventDefault(), { passive: false });
  listen(root, 'keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
    if (items.length > 1 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      event.stopPropagation();
      show(current + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  listen(stage, 'pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) beginSingle();
    else if (pointers.size === 2) beginPinch();
  });
  listen(stage, 'pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    event.preventDefault();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (gesture.type === 'pinch') { if (pointers.size >= 2) movePinch(); return; }
    if (gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.start.x, dy = event.clientY - gesture.start.y;
    gesture.moved = Math.max(gesture.moved, Math.hypot(dx, dy));
    if (gesture.type === 'pan') {
      x = gesture.startX + dx; y = gesture.startY + dy;
      clampPan(); render();
      return;
    }
    if (!gesture.axis && gesture.moved > 8) gesture.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : dy > 0 ? 'y' : 'none';
    if (gesture.axis === 'x' && items.length > 1) { x = dx; y = 0; render(); }
    if (gesture.axis === 'y') { x = 0; y = Math.max(0, dy); render(); }
  });
  listen(stage, 'pointerup', (event) => {
    if (!pointers.has(event.pointerId)) return;
    const finished = gesture, single = pointers.size === 1 && finished.id === event.pointerId;
    const point = { x: event.clientX, y: event.clientY };
    pointers.delete(event.pointerId);
    if (finished.type === 'pinch') {
      if (pointers.size === 1) beginSingle(false);
      else if (!pointers.size) gesture = null;
      return;
    }
    if (!single) return;
    gesture = null;
    const dx = point.x - finished.start.x, dy = point.y - finished.start.y;
    if (finished.allowTap && finished.moved < 10 && performance.now() - finished.at < 350) { tap(point); return; }
    if (finished.type === 'swipe' && finished.axis === 'x' && Math.abs(dx) > 55 && items.length > 1) {
      const next = current + (dx < 0 ? 1 : -1);
      if (next >= 0 && next < items.length) { show(next); return; }
    }
    if (finished.type === 'swipe' && finished.axis === 'y' && dy > 90) { close(); return; }
    if (scale === 1) { x = 0; y = 0; render(true); }
    else { clampPan(); render(); }
  });
  listen(stage, 'pointercancel', (event) => {
    pointers.delete(event.pointerId);
    lastTap = null;
    if (!pointers.size) {
      gesture = null;
      if (scale === 1) { x = 0; y = 0; render(true); }
    } else if (pointers.size === 1) beginSingle(false);
  });

  const sizes = new ResizeObserver(() => { if (image.hasAttribute('data-ready')) fitImage(); });
  sizes.observe(stage);
  closeButton.focus({ preventScroll: true });
  show(current);
  return { close };
}
