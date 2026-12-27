// zp-member/notes/zp-notebook-lightbox.js — full-screen, gesture-driven scanned-page viewer.
// The caller owns item URLs; lazy src functions may return a URL or a Promise for one.
// Optional masterMenu = { holdMs, moveTolerance, actions({ item, items, index }) }; the returned handle also has replaceItems(items, index).

const CSS = `
.znl{position:fixed;inset:0;z-index:9999;overflow:hidden;background:#000;color:#fff;touch-action:none;overscroll-behavior:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.znl,.znl *{-webkit-tap-highlight-color:transparent}
.znl [hidden]{display:none!important}
.znl-stage{position:absolute;inset:0;overflow:hidden;touch-action:none}
.znl-image{position:absolute;left:50%;top:50%;display:block;max-width:none;opacity:0;transform-origin:center center;will-change:transform;pointer-events:none;-webkit-user-drag:none;transition:opacity .15s ease}
.znl-image[data-ready]{opacity:1}
.znl-image[data-animate]{transition:transform .22s ease,opacity .15s ease}
.znl-close,.znl-menu{position:absolute;z-index:2;top:max(10px,env(safe-area-inset-top));width:48px;height:48px;padding:0;border:0;border-radius:50%;background:rgba(28,28,30,.72);color:#fff;font:32px/1 sans-serif;cursor:pointer;touch-action:manipulation;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.znl-close{right:12px}
.znl-menu{left:12px;font-size:27px;line-height:20px}
.znl-count{position:absolute;z-index:1;top:max(24px,calc(env(safe-area-inset-top) + 14px));left:50%;transform:translateX(-50%);padding:5px 10px;border-radius:999px;background:rgba(28,28,30,.55);color:#fff;font:13px/1.2 sans-serif;pointer-events:none}
.znl-actions{position:absolute;z-index:2;left:0;right:0;bottom:0;display:flex;justify-content:center;gap:10px;padding:18px 16px max(18px,env(safe-area-inset-bottom));background:linear-gradient(transparent,rgba(0,0,0,.72))}
.znl-action{min-height:46px;padding:9px 18px;border:1px solid rgba(255,255,255,.5);border-radius:999px;background:rgba(28,28,30,.82);color:#fff;font:15px/1.2 sans-serif;cursor:pointer;touch-action:manipulation}
.znl-close:focus-visible,.znl-menu:focus-visible,.znl-action:focus-visible,.znl-sheet button:focus-visible{outline:2px solid #fff;outline-offset:3px}
.znl-error{position:absolute;left:20px;right:20px;top:50%;transform:translateY(-50%);margin:0;text-align:center;color:#fff;font:15px/1.4 sans-serif;pointer-events:none}
.znl-sheet-layer{position:absolute;inset:0;z-index:4;display:flex;align-items:flex-end}
.znl-sheet-backdrop{position:absolute;inset:0;width:100%;height:100%;padding:0;border:0;background:rgba(0,0,0,.48);cursor:default}
.znl-sheet{position:relative;width:100%;max-height:85%;padding:10px 12px max(12px,env(safe-area-inset-bottom));overflow-y:auto;border-radius:18px 18px 0 0;background:#1c1c1e;box-shadow:0 -8px 30px rgba(0,0,0,.3)}
.znl-sheet-action,.znl-sheet-cancel,.znl-sheet-confirm button{width:100%;min-height:50px;padding:12px 16px;border:0;border-radius:10px;background:transparent;color:#fff;text-align:center;font:16px/1.25 sans-serif;cursor:pointer;touch-action:manipulation}
.znl-sheet-action{background:rgba(255,255,255,.07)}
.znl-sheet-action + .znl-sheet-action{margin-top:6px}
.znl-sheet-action:disabled{opacity:.35;cursor:default}
.znl-sheet-danger{color:#ff6961}
.znl-sheet-confirm{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}
.znl-sheet-confirm button{background:rgba(255,255,255,.1)}
.znl-sheet-cancel{width:100%;margin-top:10px;background:rgba(255,255,255,.12);font-weight:600}
.znl-sheet-status{min-height:1.3em;margin:8px 8px 0;text-align:center;color:#ffb4ae;font:13px/1.35 sans-serif}
.znl-sheet-status:empty{display:none}
@media (prefers-reduced-motion:reduce){.znl-image,.znl-image[data-animate]{transition:none}}
`;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const spread = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function openLightbox({ items, index = 0, actions = [], onClose, mount = document.body, closeLabel = 'Close', masterMenu = null }) {
  if (!items.length) throw new Error('The lightbox needs at least one item.');
  const previousFocus = document.activeElement;
  const root = document.createElement('div');
  root.className = 'znl';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Image viewer');
  root.innerHTML = `<style>${CSS}</style><div class="znl-stage"><img class="znl-image" alt=""></div>${masterMenu ? '<button type="button" class="znl-menu" aria-label="Page actions">⋯</button>' : ''}<span class="znl-count" aria-live="polite"></span><button type="button" class="znl-close">×</button><p class="znl-error" role="status" hidden>This page could not be opened.</p><div class="znl-actions" hidden></div>`;
  mount.appendChild(root);

  const stage = root.querySelector('.znl-stage'), image = root.querySelector('.znl-image');
  const count = root.querySelector('.znl-count'), error = root.querySelector('.znl-error');
  const closeButton = root.querySelector('.znl-close'), menuButton = root.querySelector('.znl-menu'), actionRow = root.querySelector('.znl-actions');
  closeButton.setAttribute('aria-label', closeLabel);
  const ctl = new AbortController();
  const pointers = new Map();
  let current = clamp(index, 0, items.length - 1), scale = 1, x = 0, y = 0, baseWidth = 0, baseHeight = 0;
  let gesture = null, lastTap = null, version = 0, closed = false, holdTimer = 0, menu = null;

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
  function cancelHold() {
    if (holdTimer) clearTimeout(holdTimer);
    holdTimer = 0;
  }
  function closeMenu(restoreFocus = true) {
    if (!menu) return;
    menu.layer.remove();
    menu = null;
    if (restoreFocus && !closed && menuButton) menuButton.focus({ preventScroll: true });
  }
  function paintMenu() {
    if (!menu) return;
    menu.sheet.replaceChildren();
    menu.actions.forEach((action, at) => {
      if (menu.confirming === at) {
        const row = document.createElement('div');
        row.className = 'znl-sheet-confirm';
        const confirm = document.createElement('button'), cancel = document.createElement('button');
        confirm.type = cancel.type = 'button';
        confirm.textContent = action.confirmLabel;
        confirm.className = action.danger ? 'znl-sheet-danger' : '';
        confirm.dataset.znlConfirm = String(at);
        cancel.textContent = 'Cancel';
        cancel.dataset.znlMenu = 'cancel-confirm';
        confirm.disabled = cancel.disabled = menu.busy;
        row.append(confirm, cancel);
        menu.sheet.appendChild(row);
        return;
      }
      const control = document.createElement('button');
      control.type = 'button';
      control.className = 'znl-sheet-action' + (action.danger ? ' znl-sheet-danger' : '');
      control.textContent = action.label;
      control.dataset.znlAction = String(at);
      control.disabled = menu.busy || action.disabled === true;
      menu.sheet.appendChild(control);
    });
    const status = document.createElement('p');
    status.className = 'znl-sheet-status';
    status.setAttribute('role', 'status');
    status.textContent = menu.status;
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'znl-sheet-cancel';
    cancel.textContent = 'Cancel';
    cancel.dataset.znlMenu = 'cancel';
    cancel.disabled = menu.busy;
    menu.sheet.append(status, cancel);
  }
  async function runMenuAction(at, confirmed = false) {
    if (!menu || menu.busy) return;
    const action = menu.actions[at];
    if (!action || action.disabled) return;
    if (action.confirmLabel && !confirmed) {
      menu.confirming = at;
      menu.status = '';
      paintMenu();
      const control = menu.sheet.querySelector('[data-znl-confirm]');
      if (control) control.focus({ preventScroll: true });
      return;
    }
    menu.busy = true;
    menu.status = action.busyLabel || 'Saving…';
    paintMenu();
    try {
      await action.onClick(menu.context);
      if (!closed && menu) closeMenu();
    } catch (error) {
      if (closed || !menu) return;
      menu.busy = false;
      menu.status = error && error.message ? error.message : 'That did not save. Check your connection and try again.';
      paintMenu();
    }
  }
  function openMenu() {
    if (!masterMenu || menu || closed) return;
    cancelHold();
    pointers.clear();
    gesture = null;
    lastTap = null;
    if (scale === 1) { x = 0; y = 0; render(true); }
    const context = { item: items[current], items: items.slice(), index: current };
    const available = masterMenu.actions(context);
    if (!Array.isArray(available)) return;
    const layer = document.createElement('div'), backdrop = document.createElement('button'), sheet = document.createElement('section');
    layer.className = 'znl-sheet-layer';
    backdrop.type = 'button';
    backdrop.className = 'znl-sheet-backdrop';
    backdrop.setAttribute('aria-label', 'Cancel page actions');
    backdrop.dataset.znlMenu = 'cancel';
    sheet.className = 'znl-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'Page actions');
    layer.append(backdrop, sheet);
    root.appendChild(layer);
    menu = { layer, sheet, actions: available, context, confirming: null, busy: false, status: '' };
    layer.addEventListener('click', (event) => {
      const control = event.target.closest('button');
      if (!control || !layer.contains(control) || !menu || menu.layer !== layer) return;
      event.stopPropagation();
      if (control.dataset.znlMenu === 'cancel') { if (!menu.busy) closeMenu(); return; }
      if (control.dataset.znlMenu === 'cancel-confirm') {
        if (menu.busy) return;
        menu.confirming = null;
        paintMenu();
        return;
      }
      if (control.dataset.znlAction !== undefined) runMenuAction(Number(control.dataset.znlAction));
      if (control.dataset.znlConfirm !== undefined) runMenuAction(Number(control.dataset.znlConfirm), true);
    });
    paintMenu();
    const first = sheet.querySelector('button:not(:disabled)');
    if (first) first.focus({ preventScroll: true });
  }
  function beginSingle(allowTap = true) {
    const [id, point] = [...pointers.entries()][0];
    gesture = { type: scale > 1 ? 'pan' : 'swipe', id, start: point, startX: x, startY: y, moved: 0, axis: '', allowTap, at: performance.now() };
  }
  function beginPinch() {
    cancelHold();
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
    cancelHold();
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
  function replaceItems(nextItems, nextIndex = current) {
    if (closed) return;
    if (!nextItems.length) { close(); return; }
    items = nextItems;
    closeMenu(false);
    show(nextIndex);
  }
  function close() {
    if (closed) return;
    closed = true;
    version++;
    cancelHold();
    menu = null;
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
  if (menuButton) listen(menuButton, 'click', (event) => { event.stopPropagation(); openMenu(); });
  listen(root, 'click', (event) => event.stopPropagation());
  listen(root, 'dblclick', (event) => event.preventDefault());
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) listen(root, type, (event) => event.preventDefault());
  listen(root, 'touchmove', (event) => event.preventDefault(), { passive: false });
  listen(root, 'keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (menu) closeMenu(); else close();
      return;
    }
    if (!menu && items.length > 1 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      event.stopPropagation();
      show(current + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  listen(stage, 'pointerdown', (event) => {
    if (menu || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      beginSingle();
      if (masterMenu) {
        const id = event.pointerId;
        cancelHold();
        holdTimer = setTimeout(() => {
          holdTimer = 0;
          if (!gesture || gesture.id !== id || pointers.size !== 1 || gesture.moved > masterMenu.moveTolerance) return;
          gesture.allowTap = false;
          openMenu();
        }, masterMenu.holdMs);
      }
    } else if (pointers.size === 2) beginPinch();
  });
  listen(stage, 'pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    event.preventDefault();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (gesture.type === 'pinch') { if (pointers.size >= 2) movePinch(); return; }
    if (gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.start.x, dy = event.clientY - gesture.start.y;
    gesture.moved = Math.max(gesture.moved, Math.hypot(dx, dy));
    if (gesture.moved > (masterMenu ? masterMenu.moveTolerance : 10)) cancelHold();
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
    cancelHold();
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
    cancelHold();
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
  return { close, replaceItems };
}
