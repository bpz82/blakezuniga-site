// zp-member/notes/zp-notebook-lightbox.js — full-screen, gesture-driven scanned-page viewer.
// The caller owns item URLs; lazy src functions may return a URL or a Promise for one.
// Optional masterMenu = { holdMs, moveTolerance, actions({ item, items, index }) }, explorer = { title }; the returned handle also has replaceItems(items, index).

const CSS = `
.znl{position:fixed;inset:0;z-index:9999;overflow:hidden;background:#000;color:#fff;touch-action:none;overscroll-behavior:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.znl,.znl *{-webkit-tap-highlight-color:transparent}
.znl [hidden]{display:none!important}
.znl-stage{position:absolute;inset:0;overflow:hidden;touch-action:none}
.znl-image{position:absolute;left:50%;top:50%;display:block;max-width:none;opacity:0;transform-origin:center center;will-change:transform;pointer-events:none;-webkit-user-drag:none;transition:opacity .15s ease}
.znl-image[data-ready]{opacity:1}
.znl-image[data-animate]{transition:transform .22s ease,opacity .15s ease}
.znl-highlight{position:absolute;left:50%;top:50%;box-sizing:border-box;background:rgba(255, 224, 60, 0.38);border:1.5px solid rgba(255, 200, 0, 0.78);box-shadow:0 0 18px rgba(255, 214, 10, 0.55);border-radius:6px;pointer-events:none;transform-origin:center center;will-change:transform;opacity:1;transition:opacity 0.6s ease}
.znl-highlight[data-animate]{transition:transform .22s ease,opacity 0.6s ease}
.znl-thumbs{position:absolute;z-index:2;display:flex;gap:8px;box-sizing:border-box;padding:8px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.35) transparent;-webkit-overflow-scrolling:touch}
.znl-thumb{flex:none;box-sizing:border-box;width:64px;padding:3px;border:2px solid transparent;border-radius:9px;background:rgba(28,28,30,.82);color:#fff;cursor:pointer;touch-action:manipulation}
.znl-thumb[aria-current=page]{outline:2px solid #0a84ff;outline-offset:2px}
.znl-thumb img{display:block;width:100%;aspect-ratio:3/4;border-radius:5px;background:rgba(255,255,255,.08);object-fit:cover;object-position:top center;pointer-events:none}
.znl-arrow{display:none;position:absolute;z-index:2;top:50%;width:48px;height:64px;margin-top:-32px;padding:0 0 4px;border:1px solid rgba(255,255,255,.25);border-radius:12px;background:rgba(28,28,30,.72);color:#fff;font:40px/1 sans-serif;cursor:pointer;touch-action:manipulation;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.znl-prev{left:108px}
.znl-next{right:16px}
.znl-arrow:disabled{opacity:.3;cursor:default}
.znl-close,.znl-menu,.znl-explore{position:absolute;z-index:2;top:max(10px,env(safe-area-inset-top));width:48px;height:48px;padding:0;border:0;border-radius:50%;background:rgba(28,28,30,.72);color:#fff;font:32px/1 sans-serif;cursor:pointer;touch-action:manipulation;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.znl-close{right:12px}
.znl-menu{left:12px;font-size:27px;line-height:20px}
.znl-explore{left:12px;display:grid;place-items:center}
.znl-explore svg{display:block;pointer-events:none}
.znl[data-explorer] .znl-menu{left:auto;right:68px}
.znl-count{position:absolute;z-index:1;top:max(24px,calc(env(safe-area-inset-top) + 14px));left:50%;transform:translateX(-50%);padding:5px 10px;border-radius:999px;background:rgba(28,28,30,.55);color:#fff;font:13px/1.2 sans-serif;pointer-events:none}
.znl-actions{position:absolute;z-index:2;left:0;right:0;bottom:0;display:flex;justify-content:center;gap:10px;padding:18px 16px max(18px,env(safe-area-inset-bottom));background:linear-gradient(transparent,rgba(0,0,0,.72))}
.znl-action{min-height:46px;padding:9px 18px;border:1px solid rgba(255,255,255,.5);border-radius:999px;background:rgba(28,28,30,.82);color:#fff;font:15px/1.2 sans-serif;cursor:pointer;touch-action:manipulation}
.znl-close:focus-visible,.znl-menu:focus-visible,.znl-explore:focus-visible,.znl-action:focus-visible,.znl-thumb:focus-visible,.znl-arrow:focus-visible,.znl-sheet button:focus-visible,.znl-explorer button:focus-visible,.znl-explorer input:focus-visible{outline:2px solid #fff;outline-offset:3px}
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
.znl-explorer-layer{position:absolute;inset:0;z-index:5;display:flex;align-items:flex-end;justify-content:center}
.znl-explorer-backdrop{position:absolute;inset:0;width:100%;height:100%;padding:0;border:0;background:rgba(0,0,0,.58);opacity:0;cursor:default;transition:opacity .25s ease}
.znl-explorer{position:relative;display:flex;flex-direction:column;box-sizing:border-box;width:100%;max-width:640px;max-height:72vh;max-height:72dvh;padding:0 12px max(12px,env(safe-area-inset-bottom));overflow:hidden;border-radius:18px 18px 0 0;background:rgba(28,28,30,.94);box-shadow:0 -8px 30px rgba(0,0,0,.3);color:#fff;transform:translateY(100%);transition:transform .25s ease;-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px)}
.znl-explorer-layer[data-open] .znl-explorer-backdrop{opacity:1}
.znl-explorer-layer[data-open] .znl-explorer{transform:translateY(0)}
.znl-explorer-header{position:relative;flex:none;padding:9px 48px 12px;text-align:center;touch-action:none;cursor:grab}
.znl-explorer-header:active{cursor:grabbing}
.znl-explorer-handle{width:36px;height:4px;margin:0 auto 12px;border-radius:999px;background:rgba(255,255,255,.38)}
.znl-explorer-title{margin:0;overflow-wrap:anywhere;font:600 16px/1.35 sans-serif}
.znl-explorer-close{position:absolute;right:0;bottom:4px;width:40px;height:40px;padding:0;border:0;border-radius:999px;background:rgba(255,255,255,.1);color:#fff;font:26px/1 sans-serif;cursor:pointer;touch-action:manipulation}
.znl-explorer-grid{position:relative;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));flex:1 1 auto;gap:12px;min-height:0;padding:3px;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch}
.znl-explorer-item{display:flex;flex-direction:column;gap:6px;min-width:0;padding:4px;border:2px solid transparent;border-radius:10px;background:transparent;color:#fff;font:12px/1.3 sans-serif;cursor:pointer;touch-action:manipulation}
.znl-explorer-item[aria-current=page]{border-color:#0a84ff;background:rgba(10,132,255,.12)}
.znl-explorer-thumb{display:block;width:100%;aspect-ratio:3/4;overflow:hidden;border-radius:6px;background:rgba(255,255,255,.08)}
.znl-explorer-thumb img{display:block;width:100%;height:100%;object-fit:cover;object-position:top center}
.znl-explorer-scrubber{flex:none;display:grid;gap:7px;padding:12px 4px 2px;color:#fff;font:13px/1.3 sans-serif;touch-action:pan-x}
.znl-explorer-scrubber input{display:block;width:100%;margin:0;accent-color:#0a84ff;cursor:pointer;touch-action:pan-x}
@media (min-width:600px){.znl-explorer-grid{grid-template-columns:repeat(auto-fill,minmax(112px,1fr))}}
@media (min-width:701px){.znl-thumbs{top:76px;bottom:16px;left:12px;width:88px;flex-direction:column;overflow-x:hidden;overflow-y:auto;touch-action:pan-y}.znl-arrow{display:block}}
@media (max-width:700px){.znl-thumbs{left:0;right:0;bottom:0;height:calc(100px + env(safe-area-inset-bottom));padding:8px 12px max(8px,env(safe-area-inset-bottom));flex-direction:row;overflow-x:auto;overflow-y:hidden;touch-action:pan-x}.znl[data-zoomed] .znl-thumbs{display:none}}
@media (prefers-reduced-motion:reduce){.znl-image,.znl-image[data-animate],.znl-highlight,.znl-highlight[data-animate],.znl-explorer,.znl-explorer-backdrop{transition:none}}
`;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const spread = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function openLightbox({ items, index = 0, actions = [], onClose, mount = document.body, closeLabel = 'Close', masterMenu = null, explorer = null, highlight = null }) {
  if (!items.length) throw new Error('The lightbox needs at least one item.');
  const previousFocus = document.activeElement;
  const root = document.createElement('div');
  root.className = 'znl';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Image viewer');
  if (explorer) root.setAttribute('data-explorer', '');
  root.innerHTML = `<style>${CSS}</style><div class="znl-stage"><img class="znl-image" alt=""></div><nav class="znl-thumbs" aria-label="Notebook pages"></nav><button type="button" class="znl-arrow znl-prev" aria-label="Previous page">‹</button><button type="button" class="znl-arrow znl-next" aria-label="Next page">›</button>${explorer ? '<button type="button" class="znl-explore" aria-label="Explore notebook" aria-haspopup="dialog" aria-expanded="false"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true" focusable="false"><rect x="3" y="4" width="7" height="6" rx="1"></rect><rect x="14" y="4" width="7" height="6" rx="1"></rect><rect x="3" y="14" width="7" height="6" rx="1"></rect><rect x="14" y="14" width="7" height="6" rx="1"></rect></svg></button>' : ''}${masterMenu ? '<button type="button" class="znl-menu" aria-label="Page actions">⋯</button>' : ''}<span class="znl-count" aria-live="polite"></span><button type="button" class="znl-close">×</button><p class="znl-error" role="status" hidden>This page could not be opened.</p><div class="znl-actions" hidden></div>`;
  mount.appendChild(root);

  const stage = root.querySelector('.znl-stage'), image = root.querySelector('.znl-image');
  const count = root.querySelector('.znl-count'), error = root.querySelector('.znl-error');
  const closeButton = root.querySelector('.znl-close'), menuButton = root.querySelector('.znl-menu'), exploreButton = root.querySelector('.znl-explore'), actionRow = root.querySelector('.znl-actions');
  const thumbnailStrip = root.querySelector('.znl-thumbs'), previousButton = root.querySelector('.znl-prev'), nextButton = root.querySelector('.znl-next');
  closeButton.setAttribute('aria-label', closeLabel);
  const ctl = new AbortController();
  const pointers = new Map();
  let current = clamp(index, 0, items.length - 1), scale = 1, x = 0, y = 0, baseWidth = 0, baseHeight = 0;
  let gesture = null, lastTap = null, version = 0, closed = false, holdTimer = 0, menu = null, explorerView = null, thumbnailVersion = 0;
  let initialHighlight = highlight, highlightBox = null, highlightEl = null, highlightTimer = 0, highlightRemoveTimer = 0;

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
  function clearHighlight() {
    if (highlightTimer) clearTimeout(highlightTimer);
    if (highlightRemoveTimer) clearTimeout(highlightRemoveTimer);
    highlightTimer = highlightRemoveTimer = 0;
    highlightBox = null;
    if (highlightEl) highlightEl.remove();
    highlightEl = null;
  }
  function validHighlightBox(box) {
    return !!box && ['x', 'y', 'w', 'h'].every((key) => Number.isFinite(box[key])) &&
      box.x >= 0 && box.y >= 0 && box.w > 0 && box.h > 0 &&
      box.x + box.w <= 1 && box.y + box.h <= 1;
  }
  function fadeHighlight() {
    if (!highlightEl) return;
    const el = highlightEl;
    highlightTimer = 0;
    el.style.opacity = '0';
    el.addEventListener('transitionend', (event) => {
      if (event.target === el && event.propertyName === 'opacity' && highlightEl === el) clearHighlight();
    });
    highlightRemoveTimer = setTimeout(() => { if (highlightEl === el) clearHighlight(); }, 650);
  }
  function showHighlight(config) {
    if (!config || !validHighlightBox(config.box) || !baseWidth || !baseHeight) return;
    const box = config.box, vw = stage.clientWidth, vh = stage.clientHeight;
    if (!vw || !vh) return;
    clearHighlight();
    highlightBox = { x: box.x, y: box.y, w: box.w, h: box.h };
    highlightEl = document.createElement('div');
    highlightEl.className = 'znl-highlight';
    highlightEl.setAttribute('aria-hidden', 'true');
    stage.appendChild(highlightEl);
    render();
    render(true);
    const duration = Number.isFinite(config.durationMs) ? Math.max(0, config.durationMs) : 3000;
    highlightTimer = setTimeout(fadeHighlight, duration);
  }
  function render(animate = false) {
    root.toggleAttribute('data-zoomed', scale > 1);
    image.toggleAttribute('data-animate', animate);
    image.style.transform = `translate(-50%,-50%) translate3d(${x}px,${y}px,0) scale(${scale})`;
    if (highlightEl && highlightBox) {
      const box = highlightBox;
      highlightEl.toggleAttribute('data-animate', animate);
      highlightEl.style.width = `${box.w * baseWidth}px`;
      highlightEl.style.height = `${box.h * baseHeight}px`;
      const offsetX = (box.x + box.w / 2 - 0.5) * baseWidth * scale;
      const offsetY = (box.y + box.h / 2 - 0.5) * baseHeight * scale;
      highlightEl.style.transform = `translate(-50%,-50%) translate3d(${x + offsetX}px,${y + offsetY}px,0) scale(${scale})`;
    }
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
    if (!masterMenu || menu || explorerView || closed) return;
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
  function loadThumbnail(thumb, item, isActive) {
    const source = item.src;
    if (typeof source === 'function') {
      Promise.resolve().then(() => source()).then((src) => {
        if (src && !closed && isActive()) thumb.src = src;
      }).catch(() => {});
    } else if (source) thumb.src = source;
  }
  function buildThumbnails() {
    const mine = ++thumbnailVersion;
    thumbnailStrip.replaceChildren();
    items.forEach((item, at) => {
      const button = document.createElement('button'), thumb = document.createElement('img');
      button.type = 'button';
      button.className = 'znl-thumb';
      button.dataset.znlPage = String(at);
      button.setAttribute('aria-label', `Go to page ${at + 1}`);
      thumb.alt = '';
      thumb.setAttribute('loading', 'lazy');
      thumb.setAttribute('decoding', 'async');
      loadThumbnail(thumb, item, () => mine === thumbnailVersion);
      button.appendChild(thumb);
      thumbnailStrip.appendChild(button);
    });
  }
  function updatePageControls() {
    let selected = null;
    for (const button of thumbnailStrip.children) {
      if (Number(button.dataset.znlPage) === current) {
        button.setAttribute('aria-current', 'page');
        selected = button;
      } else button.removeAttribute('aria-current');
    }
    previousButton.disabled = current <= 0;
    nextButton.disabled = current >= items.length - 1;
    if (selected) selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function highlightExplorer(at, scroll = false) {
    const view = explorerView;
    if (!view) return;
    for (const button of view.grid.children) {
      if (Number(button.dataset.znlPage) === at) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    view.range.value = String(at + 1);
    view.rangeLabel.textContent = `Page ${at + 1} of ${items.length}`;
    if (scroll) {
      const selected = view.grid.querySelector(`[data-znl-page="${at}"]`);
      if (selected) selected.scrollIntoView({ block: 'center' });
    }
  }
  function finishExplorer(view, restoreFocus) {
    if (view.finished) return;
    view.finished = true;
    if (view.closeTimer) clearTimeout(view.closeTimer);
    view.layer.remove();
    if (explorerView === view) explorerView = null;
    if (exploreButton) exploreButton.setAttribute('aria-expanded', 'false');
    if (restoreFocus && !closed && exploreButton) exploreButton.focus({ preventScroll: true });
  }
  function closeExplorer(restoreFocus = true, immediate = false) {
    const view = explorerView;
    if (!view) return;
    if (view.closing) {
      if (immediate) finishExplorer(view, restoreFocus);
      return;
    }
    view.closing = true;
    view.layer.removeAttribute('data-open');
    view.sheet.style.transform = 'translateY(100%)';
    view.backdrop.style.opacity = '0';
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (immediate || reduced) { finishExplorer(view, restoreFocus); return; }
    view.layer.addEventListener('transitionend', (event) => {
      if (event.target === view.sheet && event.propertyName === 'transform') finishExplorer(view, restoreFocus);
    });
    view.closeTimer = setTimeout(() => finishExplorer(view, restoreFocus), 280);
  }
  function openExplorer() {
    if (!explorer || explorerView || menu || closed) return;
    cancelHold();
    pointers.clear();
    gesture = null;
    lastTap = null;
    if (scale === 1) { x = 0; y = 0; render(true); }
    const layer = document.createElement('div'), backdrop = document.createElement('button'), sheet = document.createElement('section');
    const header = document.createElement('header'), handle = document.createElement('div'), title = document.createElement('h2'), dismiss = document.createElement('button');
    const grid = document.createElement('div'), scrubber = document.createElement('label'), rangeLabel = document.createElement('span'), range = document.createElement('input');
    layer.className = 'znl-explorer-layer';
    backdrop.type = 'button';
    backdrop.className = 'znl-explorer-backdrop';
    backdrop.setAttribute('aria-label', 'Close notebook explorer');
    sheet.className = 'znl-explorer';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'Notebook page explorer');
    header.className = 'znl-explorer-header';
    handle.className = 'znl-explorer-handle';
    handle.setAttribute('aria-hidden', 'true');
    title.className = 'znl-explorer-title';
    title.textContent = `${explorer.title} · ${items.length} ${items.length === 1 ? 'page' : 'pages'}`;
    dismiss.type = 'button';
    dismiss.className = 'znl-explorer-close';
    dismiss.setAttribute('aria-label', 'Close explorer');
    dismiss.textContent = '×';
    grid.className = 'znl-explorer-grid';
    scrubber.className = 'znl-explorer-scrubber';
    scrubber.hidden = items.length < 2;
    range.type = 'range';
    range.min = '1';
    range.max = String(items.length);
    range.step = '1';
    range.value = String(current + 1);
    header.append(handle, title, dismiss);
    scrubber.append(rangeLabel, range);
    sheet.append(header, grid, scrubber);
    layer.append(backdrop, sheet);
    root.appendChild(layer);
    const view = { layer, backdrop, sheet, grid, scrubber, rangeLabel, range, drag: null, closing: false, finished: false, closeTimer: 0 };
    explorerView = view;
    exploreButton.setAttribute('aria-expanded', 'true');
    items.forEach((item, at) => {
      const button = document.createElement('button'), frame = document.createElement('span'), thumb = document.createElement('img'), number = document.createElement('span');
      button.type = 'button';
      button.className = 'znl-explorer-item';
      button.dataset.znlPage = String(at);
      button.setAttribute('aria-label', `Go to page ${at + 1}`);
      frame.className = 'znl-explorer-thumb';
      thumb.alt = '';
      thumb.setAttribute('loading', 'lazy');
      thumb.setAttribute('decoding', 'async');
      loadThumbnail(thumb, item, () => explorerView === view);
      number.textContent = `Page ${at + 1}`;
      frame.appendChild(thumb);
      button.append(frame, number);
      grid.appendChild(button);
    });
    highlightExplorer(current);
    layer.addEventListener('click', (event) => {
      const control = event.target.closest('button');
      if (!control || !layer.contains(control) || explorerView !== view || view.closing) return;
      event.stopPropagation();
      if (control === backdrop || control === dismiss) { closeExplorer(); return; }
      if (control.dataset.znlPage !== undefined) {
        show(Number(control.dataset.znlPage));
        closeExplorer();
      }
    });
    range.addEventListener('input', () => {
      if (explorerView !== view || view.closing) return;
      highlightExplorer(Number(range.value) - 1, true);
    });
    range.addEventListener('change', () => {
      if (explorerView !== view || view.closing) return;
      show(clamp(Number(range.value) - 1, 0, items.length - 1));
      closeExplorer();
    });
    grid.addEventListener('touchmove', (event) => event.stopPropagation(), { passive: true });
    scrubber.addEventListener('touchmove', (event) => event.stopPropagation(), { passive: true });
    header.addEventListener('pointerdown', (event) => {
      if (explorerView !== view || view.closing || event.target.closest('button') || (event.pointerType === 'mouse' && event.button !== 0)) return;
      event.preventDefault();
      header.setPointerCapture(event.pointerId);
      view.drag = { id: event.pointerId, y: event.clientY, offset: 0 };
    });
    header.addEventListener('pointermove', (event) => {
      if (!view.drag || view.drag.id !== event.pointerId) return;
      event.preventDefault();
      view.drag.offset = Math.max(0, event.clientY - view.drag.y);
      view.sheet.style.transform = `translateY(${view.drag.offset}px)`;
    });
    header.addEventListener('pointerup', (event) => {
      if (!view.drag || view.drag.id !== event.pointerId) return;
      const offset = Math.max(view.drag.offset, event.clientY - view.drag.y);
      view.drag = null;
      if (offset > 70) closeExplorer();
      else view.sheet.style.transform = '';
    });
    header.addEventListener('pointercancel', () => {
      view.drag = null;
      if (!view.closing) view.sheet.style.transform = '';
    });
    requestAnimationFrame(() => {
      if (closed || explorerView !== view || view.closing) return;
      layer.setAttribute('data-open', '');
      highlightExplorer(current, true);
      const selected = grid.querySelector(`[data-znl-page="${current}"]`);
      if (selected) selected.focus({ preventScroll: true });
    });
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
    const pageHighlight = initialHighlight;
    initialHighlight = null;
    clearHighlight();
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
    highlightExplorer(current);
    updatePageControls();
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
      showHighlight(pageHighlight);
    } catch {
      if (!closed && mine === version) { image.removeAttribute('data-ready'); error.hidden = false; }
    }
  }
  function replaceItems(nextItems, nextIndex = current) {
    if (closed) return;
    if (!nextItems.length) { close(); return; }
    items = nextItems;
    closeMenu(false);
    closeExplorer(false, true);
    buildThumbnails();
    show(nextIndex);
  }
  function close() {
    if (closed) return;
    closed = true;
    version++;
    cancelHold();
    clearHighlight();
    if (explorerView) finishExplorer(explorerView, false);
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
  listen(previousButton, 'click', (event) => { event.stopPropagation(); show(current - 1); });
  listen(nextButton, 'click', (event) => { event.stopPropagation(); show(current + 1); });
  listen(thumbnailStrip, 'click', (event) => {
    const button = event.target.closest('.znl-thumb');
    if (!button || !thumbnailStrip.contains(button)) return;
    event.stopPropagation();
    show(Number(button.dataset.znlPage));
  });
  listen(thumbnailStrip, 'touchmove', (event) => event.stopPropagation(), { passive: true });
  listen(closeButton, 'click', (event) => { event.stopPropagation(); close(); });
  if (menuButton) listen(menuButton, 'click', (event) => { event.stopPropagation(); openMenu(); });
  if (exploreButton) listen(exploreButton, 'click', (event) => { event.stopPropagation(); openExplorer(); });
  listen(root, 'click', (event) => event.stopPropagation());
  listen(root, 'dblclick', (event) => event.preventDefault());
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) listen(root, type, (event) => event.preventDefault());
  listen(root, 'touchmove', (event) => event.preventDefault(), { passive: false });
  listen(root, 'keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (explorerView) closeExplorer(); else if (menu) closeMenu(); else close();
      return;
    }
    if (explorerView && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.stopPropagation();
      return;
    }
    if (!menu && !explorerView && items.length > 1 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      event.stopPropagation();
      show(current + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  listen(stage, 'pointerdown', (event) => {
    if (menu || explorerView || (event.pointerType === 'mouse' && event.button !== 0)) return;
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
  buildThumbnails();
  show(current);
  return { close, replaceItems };
}
