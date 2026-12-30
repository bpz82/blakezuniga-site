// zp-member/notes/zp-notebooks-view.js — the NOTEBOOKS tab: a shelf, master notebook sheets, and routing into the full-screen viewer.
//   mountNotebooks(host, { api, navigate }) -> { update(route), unmount() }
//   route    { view: 'notebooks' } | { view: 'notebook', notebookId }. A notebook route keeps the shelf underneath its lightbox.
//   api      PATHS.notebooks. The server decides who is the master; every scan / edit control exists only when it answers isMaster: true, and
//            zp-notebook-scanner.js is imported only on a master's tap, so a customer never downloads it.
// Own failure domain: a failed load shows one line and a Try again button. unmount() removes the listeners, styles and nodes.
import { NOTEBOOK_LIMITS, escapeNotebookText as esc, isNotebookId, pageCountLabel } from '../../shared/zp-notebooks.js';

const HOLD_MS = 450, HOLD_MOVE_PX = 10;
const CSS = `
.znb{max-width:1080px;margin:0 auto}
.znb img{-webkit-user-drag:none;user-select:none;-webkit-user-select:none}
.znb-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin:0 0 18px}
.znb .zp-btn{min-height:44px}
.znb-main.zp-btn{background:var(--zp-oxblood);border-color:var(--zp-oxblood);color:var(--zp-on-oxblood)}
.znb-main.zp-btn:hover{background:var(--zp-oxblood-deep)}
.znb .zp-btn:disabled{opacity:.4;cursor:default}
.znb-shelf{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:30px 20px}
@media (min-width:700px){.znb-shelf{grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}}
.znb-card{display:block;width:100%;margin:0;padding:0;background:none;border:0;text-align:left;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}
.znb-card:focus-visible{outline:2px solid var(--zp-accent);outline-offset:3px}
.znb-cover{position:relative;display:block;aspect-ratio:3/4;overflow:hidden;background:var(--zp-paper);border:1px solid rgba(42,34,29,.18);border-radius:4px 10px 10px 4px;
  box-shadow:0 7px 18px rgba(42,34,29,.22);transition:transform .2s ease}
.znb-cover::after{content:"";position:absolute;inset:0 auto 0 0;width:12px;background:linear-gradient(90deg,rgba(42,34,29,.22),rgba(42,34,29,0));pointer-events:none}
.znb-cover img{display:block;width:100%;height:100%;object-fit:cover;object-position:top center}
.znb-cover-empty{display:flex;height:100%;align-items:center;justify-content:center;padding:16px;text-align:center;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--zp-dim)}
.znb-card:hover .znb-cover{transform:translateY(-3px)}
.znb-item{min-width:0}
.znb-name,.znb-note,.znb-count{display:block;overflow-wrap:anywhere}
.znb-name{margin-top:11px;font-size:15px;letter-spacing:.05em;color:var(--zp-ink-hi)}
.znb-note{font-size:13px;color:var(--zp-dim)}
.znb-count{margin-top:3px;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:rgba(42,34,29,.62)}
.znb-empty{max-width:30rem;margin:44px auto;text-align:center}
.znb-empty p{margin:0;font-family:'Times New Roman',Times,serif;font-size:20px;line-height:1.5;letter-spacing:0;color:var(--zp-ink-hi)}
.znb-scan{display:flex;justify-content:center;padding:32px 0 max(34px,env(safe-area-inset-bottom))}
.znb-scan .zp-btn{min-width:120px;padding:11px 26px}
.znb-msg{min-height:1.4em;margin:14px 0 0;text-align:center;font-size:14px;color:var(--zp-oxblood-deep)}
.znb-danger.zp-btn{background:var(--zp-oxblood);border-color:var(--zp-oxblood);color:var(--zp-on-oxblood)}
.znb-danger.zp-btn:hover{background:var(--zp-oxblood-deep)}
.znb-form{display:grid;gap:12px;width:100%;margin:8px 0 0}
.znb-form label{display:grid;gap:5px;font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:var(--zp-dim)}
.znb-form input{width:100%;min-height:46px;padding:9px 14px;font-size:16px;letter-spacing:.02em;color:var(--zp-ink-hi);background:var(--zp-paper);border:1px solid rgba(42,34,29,.28);border-radius:10px}
.znb-form-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px}
.znb-sheet-layer{position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-end;justify-content:center}
.znb-sheet-backdrop{position:absolute;inset:0;width:100%;height:100%;padding:0;border:0;background:rgba(0,0,0,.48);cursor:default}
.znb-sheet{position:relative;width:min(100%,480px);max-height:85vh;max-height:85dvh;padding:14px 14px max(14px,env(safe-area-inset-bottom));overflow-y:auto;background:var(--zp-paper);border-radius:18px 18px 0 0;box-shadow:0 -8px 30px rgba(0,0,0,.24)}
.znb-sheet-title{margin:2px 8px 16px;text-align:center;font-size:17px;font-weight:400;line-height:1.35;letter-spacing:.05em;color:var(--zp-ink-hi);overflow-wrap:anywhere}
.znb-sheet-actions{display:grid;gap:7px}
.znb-sheet-actions>.zp-btn{width:100%}
.znb-sheet-confirm{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.znb-sheet-cancel{width:100%;margin-top:10px}
.znb-sheet-msg{min-height:1.35em;margin:9px 8px 0;text-align:center;font-size:13px;line-height:1.35;color:var(--zp-oxblood-deep)}
.znb-sheet-msg:empty{display:none}
@media (prefers-reduced-motion:reduce){.znb-cover{transition:none}}
`;

const NETWORK = 'That did not save. Check your connection and try again.';
const imageUrl = (api, notebook, id) => api + '?nb=' + encodeURIComponent(notebook.id) + '&page=' + encodeURIComponent(id);
const lightboxItems = (api, notebook) => notebook.pages.map((page) => ({ src: imageUrl(api, notebook, page.id), pageId: page.id }));
const notebookIndexCache = new Map();

function cachedNotebookIndex(api) {
  if (!notebookIndexCache.has(api)) {
    const request = (async () => {
      const response = await fetch(api, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    })();
    notebookIndexCache.set(api, request);
    request.catch(() => {
      if (notebookIndexCache.get(api) === request) notebookIndexCache.delete(api);
    });
  }
  return notebookIndexCache.get(api);
}

export async function openNotebookAnchor(anchor, { api } = {}) {
  try {
    if (!anchor || !api) return null;
    const data = await cachedNotebookIndex(api);
    const notebook = data && Array.isArray(data.notebooks) ? data.notebooks.find((item) => item.id === anchor.notebookId) : null;
    const pageIndex = notebook && Array.isArray(notebook.pages) ? notebook.pages.findIndex((page) => page.id === anchor.pageId) : -1;
    if (!notebook || pageIndex < 0) return null;
    const { openLightbox } = await import('./zp-notebook-lightbox.js');
    return openLightbox({
      items: lightboxItems(api, notebook), index: pageIndex, mount: document.body,
      explorer: { title: notebook.title },
      highlight: { box: anchor.box, durationMs: 3000 },
    });
  } catch (error) {
    console.warn('[zp-notebooks] anchor failed', error);
    return null;
  }
}

export function mountNotebooks(host, { api, navigate }) {
  let route = { view: 'notebooks' };
  let data = null;            // { version, notebooks, isMaster } from the server
  let failed = false;
  let busy = false;
  let message = '';
  let sheet = null;           // { notebookId, mode: 'actions' | 'edit', confirmDelete, title, subtitle }
  let press = null;
  let suppressCardClick = '';
  let lightbox = null;
  let openingLightbox = '';
  let dismissedRoute = '';
  let changingRoute = false;
  let scannerOpening = false;
  let dead = false;
  const ctl = new AbortController();

  const style = document.createElement('style');
  style.dataset.zpNotebooks = '';
  style.textContent = CSS;
  document.head.appendChild(style);

  const notebookById = (id) => data ? data.notebooks.find((item) => item.id === id) : null;
  const current = () => notebookById(route.notebookId);
  const routeKey = () => route.view === 'notebook' ? 'notebook:' + route.notebookId : '';

  function accept(reply) {
    if (!data || reply.version >= data.version) data = { version: reply.version, notebooks: reply.notebooks, isMaster: reply.isMaster === true };
  }

  async function load() {
    try {
      const response = await fetch(api, { credentials: 'same-origin', headers: { Accept: 'application/json' }, signal: ctl.signal });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      accept(await response.json());
      failed = false;
    } catch (error) {
      if (dead) return;
      console.warn('[zp-notebooks] could not load', error && error.message);
      failed = true;
    }
    if (dead) return;
    render();
    if (lightbox) {
      const notebook = current();
      if (!notebook || !notebook.pages.length) lightbox.close();
      else lightbox.replaceItems(lightboxItems(api, notebook));
    }
    maybeOpenLightbox();
  }

  /** One master write. Throws an Error with .status (0 = no connection). Shared with the scanner so both follow one version. */
  async function post(body) {
    let response;
    try {
      response = await fetch(api, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, baseVersion: data ? data.version : 0 }) });
    } catch { throw Object.assign(new Error('offline'), { status: 0 }); }
    if (!response.ok) throw Object.assign(new Error('HTTP ' + response.status), { status: response.status });
    const reply = await response.json();
    accept(reply);
    return reply;
  }

  async function save(body) {
    if (busy) return false;
    busy = true;
    message = 'Saving…';
    render();
    try {
      await post(body);
      message = '';
      return true;
    } catch (error) {
      message = error.status === 403 ? 'Sign in again to edit notebooks.' : NETWORK;
      return false;
    } finally {
      busy = false;
      render();
    }
  }

  function shelfHtml() {
    const scan = data.isMaster ? `<div class="znb-scan"><button type="button" class="zp-btn znb-main" data-nb="scan"${busy ? ' disabled' : ''}>Scan</button></div>` : '';
    const body = !data.notebooks.length ?
      '<div class="znb-empty"><p>' + (data.isMaster ? 'No notebooks yet. Scan your first page and it appears here for your readers.' : 'The handwritten notebooks will open here soon.') + '</p></div>' :
      '<div class="znb-shelf">' + data.notebooks.map((notebook) =>
        `<div class="znb-item"><button type="button" class="znb-card" data-nb="open" data-id="${esc(notebook.id)}"${data.isMaster ? ' aria-haspopup="dialog"' : ''}><span class="znb-cover">` +
        (notebook.coverPageId ? `<img src="${esc(imageUrl(api, notebook, notebook.coverPageId))}" alt="" loading="lazy" decoding="async">` : '<span class="znb-cover-empty">No pages yet</span>') +
        `</span><span class="znb-name">${esc(notebook.title)}</span>${notebook.subtitle ? `<span class="znb-note">${esc(notebook.subtitle)}</span>` : ''}` +
        `<span class="znb-count">${pageCountLabel(notebook.pages.length)}</span></button></div>`).join('') + '</div>';
    const routeMessage = route.view === 'notebook' && !current() ? 'That notebook is not here.' : '';
    const status = message || routeMessage;
    return `<section class="znb"><div class="znb-bar"><h2 class="zp-sub" style="margin:0">Notebooks</h2></div>${body}${scan}${status ? `<p class="znb-msg" role="status">${esc(status)}</p>` : ''}</section>`;
  }

  function sheetHtml() {
    if (!sheet) return '';
    const notebook = notebookById(sheet.notebookId);
    if (!notebook) return '';
    const off = busy ? ' disabled' : '';
    const title = sheet.mode === 'edit' ? 'Edit Details' : notebook.title;
    let content = '';
    if (sheet.mode === 'edit') {
      content = `<form class="znb-form"><label>Title<input name="title" value="${esc(sheet.title)}" maxlength="${NOTEBOOK_LIMITS.titleChars}" autocomplete="off" required${off}></label>` +
        `<label>Subtitle or description<input name="subtitle" value="${esc(sheet.subtitle)}" maxlength="${NOTEBOOK_LIMITS.subtitleChars}" autocomplete="off"${off}></label>` +
        `<p class="znb-sheet-msg" role="status">${esc(message)}</p><div class="znb-form-actions"><button type="submit" class="zp-btn znb-main"${off}>Save</button><button type="button" class="zp-btn" data-nb="cancel-sheet"${off}>Cancel</button></div></form>`;
    } else {
      content = '<div class="znb-sheet-actions">' +
        `<button type="button" class="zp-btn znb-main" data-nb="scan-notebook"${off}>Scan Pages</button>` +
        `<button type="button" class="zp-btn" data-nb="edit-notebook"${off}>Edit Details</button>` +
        (sheet.confirmDelete ?
          `<div class="znb-sheet-confirm"><button type="button" class="zp-btn znb-danger" data-nb="confirm-delete-notebook"${off}>Confirm Delete</button><button type="button" class="zp-btn" data-nb="cancel-notebook-delete"${off}>Cancel</button></div>` :
          `<button type="button" class="zp-btn" data-nb="delete-notebook"${off}>Delete Notebook</button>`) +
        `</div><p class="znb-sheet-msg" role="status">${esc(message)}</p><button type="button" class="zp-btn znb-sheet-cancel" data-nb="cancel-sheet"${off}>Cancel</button>`;
    }
    return `<div class="znb-sheet-layer"><button type="button" class="znb-sheet-backdrop" data-nb="cancel-sheet" aria-label="Cancel notebook actions"${off}></button><section class="znb-sheet" role="dialog" aria-modal="true" aria-label="Notebook actions"><h2 class="znb-sheet-title">${esc(title)}</h2>${content}</section></div>`;
  }

  function render() {
    if (dead) return;
    if (!data) host.innerHTML = failed ? '<p class="zp-empty">The notebooks could not be opened right now.</p><p class="zp-msg"><button type="button" class="zp-btn" data-nb="retry">Try again</button></p>' : '<p class="zp-msg">Opening the notebooks…</p>';
    else host.innerHTML = shelfHtml() + sheetHtml();
  }

  function pageActions(notebookId) {
    return ({ item, index }) => {
      const notebook = notebookById(notebookId);
      if (!notebook) return [];
      const page = notebook.pages.find((entry) => entry.id === item.pageId) || notebook.pages[index];
      if (!page) return [];
      const at = notebook.pages.findIndex((entry) => entry.id === page.id);
      return [
        { label: 'Scan Pages', onClick: () => { if (lightbox) lightbox.close(); return scan(notebookId); } },
        { label: 'Move Page Left', disabled: at === 0, onClick: () => movePage(notebookId, page.id, 'up') },
        { label: 'Move Page Right', disabled: at === notebook.pages.length - 1, onClick: () => movePage(notebookId, page.id, 'down') },
        { label: 'Set as Cover Page', disabled: page.id === notebook.coverPageId, onClick: () => setCover(notebookId, page.id) },
        { label: 'Delete Page', confirmLabel: 'Confirm Delete', danger: true, onClick: () => deletePage(notebookId, page.id) },
      ];
    };
  }

  async function maybeOpenLightbox() {
    const key = routeKey();
    if (dead || !data || route.view !== 'notebook' || lightbox || openingLightbox || dismissedRoute === key) return;
    const notebook = current();
    if (!notebook) return;
    if (!notebook.pages.length) {
      if (!message) { message = 'No pages in this notebook yet.'; render(); }
      return;
    }
    openingLightbox = key;
    try {
      const { openLightbox } = await import('./zp-notebook-lightbox.js');
      const latest = current();
      if (dead || lightbox || openingLightbox !== key || routeKey() !== key || dismissedRoute === key || !latest || !latest.pages.length) return;
      const cover = Math.max(0, latest.pages.findIndex((page) => page.id === latest.coverPageId));
      lightbox = openLightbox({
        items: lightboxItems(api, latest), index: cover, mount: document.body,
        explorer: { title: latest.title },
        masterMenu: latest && data.isMaster ? { holdMs: HOLD_MS, moveTolerance: HOLD_MOVE_PX, actions: pageActions(latest.id) } : null,
        onClose: () => {
          lightbox = null;
          if (dead || changingRoute || routeKey() !== key) return;
          dismissedRoute = key;
          navigate({ view: 'notebooks' });
        },
      });
    } catch (error) {
      if (!dead && routeKey() === key) {
        console.warn('[zp-notebooks] lightbox failed', error);
        message = 'The viewer could not open. Refresh and try again.';
        render();
      }
    } finally {
      if (openingLightbox === key) openingLightbox = '';
    }
  }

  async function movePage(notebookId, pageId, direction) {
    if (!await save({ action: 'reorder-page', notebookId, pageId, direction })) throw new Error(message || NETWORK);
    const notebook = notebookById(notebookId);
    if (!notebook || !lightbox) return;
    lightbox.replaceItems(lightboxItems(api, notebook), Math.max(0, notebook.pages.findIndex((page) => page.id === pageId)));
  }

  async function setCover(notebookId, coverPageId) {
    if (!await save({ action: 'update-notebook', notebookId, coverPageId })) throw new Error(message || NETWORK);
  }

  async function deletePage(notebookId, pageId) {
    const before = notebookById(notebookId), at = before ? before.pages.findIndex((page) => page.id === pageId) : -1;
    if (at < 0) return;
    if (!await save({ action: 'delete-page', notebookId, pageId })) throw new Error(message || NETWORK);
    const notebook = notebookById(notebookId);
    if (!notebook || !notebook.pages.length) { if (lightbox) lightbox.close(); return; }
    if (lightbox) lightbox.replaceItems(lightboxItems(api, notebook), Math.min(at, notebook.pages.length - 1));
  }

  async function scan(notebookId = '') {
    if (dead || !data || !data.isMaster || busy || scannerOpening) return;
    scannerOpening = true;
    sheet = null;
    message = '';
    render();
    try {
      const { openNotebookScanner } = await import('./zp-notebook-scanner.js');
      if (dead) return;
      openNotebookScanner({
        notebooks: data.notebooks, notebookId, post,
        onClose: () => { if (!dead) { render(); maybeOpenLightbox(); } },
        onView: (id) => {
          dismissedRoute = '';
          message = '';
          navigate({ view: 'notebook', notebookId: id });
          if (route.view === 'notebook' && route.notebookId === id) { render(); maybeOpenLightbox(); }
        },
      });
    } catch (error) {
      if (!dead) {
        console.warn('[zp-notebooks] scanner failed', error);
        message = 'The scanner could not open. Refresh and try again.';
        render();
      }
    } finally { scannerOpening = false; }
  }

  function cancelPress() {
    if (press) clearTimeout(press.timer);
    press = null;
  }

  function openNotebookSheet(notebookId) {
    const notebook = notebookById(notebookId);
    if (!notebook || !data.isMaster || busy) return;
    sheet = { notebookId, mode: 'actions', confirmDelete: false, title: notebook.title, subtitle: notebook.subtitle };
    message = '';
    render();
    const first = host.querySelector('.znb-sheet-actions button:not(:disabled)');
    if (first) first.focus({ preventScroll: true });
  }

  function closeSheet() {
    if (!sheet || busy) return;
    const notebookId = sheet.notebookId;
    sheet = null;
    message = '';
    render();
    const card = host.querySelector('.znb-card[data-id="' + notebookId + '"]');
    if (card) card.focus({ preventScroll: true });
  }

  async function onClick(event) {
    const target = event.target.closest('[data-nb]');
    if (!target) return;
    const act = target.dataset.nb;
    if (act === 'retry') { failed = false; render(); load(); return; }
    if (act === 'open') {
      const notebookId = target.dataset.id;
      const suppressed = suppressCardClick === notebookId;
      suppressCardClick = '';
      if (suppressed) { event.preventDefault(); return; }
      const notebook = notebookById(notebookId);
      if (!notebook) return;
      if (!notebook.pages.length) {
        if (data.isMaster) await scan(notebookId);
        else { message = 'No pages in this notebook yet.'; render(); }
        return;
      }
      message = '';
      dismissedRoute = '';
      navigate({ view: 'notebook', notebookId });
      return;
    }
    if (!data || !data.isMaster || busy) return;
    if (act === 'scan') { await scan(); return; }
    if (act === 'cancel-sheet') { closeSheet(); return; }
    if (!sheet) return;
    const notebookId = sheet.notebookId;
    if (act === 'scan-notebook') { await scan(notebookId); return; }
    if (act === 'edit-notebook') {
      sheet.mode = 'edit';
      sheet.confirmDelete = false;
      message = '';
      render();
      const input = host.querySelector('.znb-form input');
      if (input) input.focus();
      return;
    }
    if (act === 'delete-notebook') {
      sheet.confirmDelete = true;
      message = '';
      render();
      const confirm = host.querySelector('[data-nb="confirm-delete-notebook"]');
      if (confirm) confirm.focus({ preventScroll: true });
      return;
    }
    if (act === 'cancel-notebook-delete') { sheet.confirmDelete = false; message = ''; render(); return; }
    if (act === 'confirm-delete-notebook' && sheet.confirmDelete) {
      if (!await save({ action: 'delete-notebook', notebookId })) return;
      sheet = null;
      message = '';
      if (route.view === 'notebook' && route.notebookId === notebookId) navigate({ view: 'notebooks' }, { replace: true });
      else render();
    }
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (!sheet || sheet.mode !== 'edit' || busy || !data.isMaster) return;
    const form = new FormData(event.target);
    sheet.title = String(form.get('title') || '');
    sheet.subtitle = String(form.get('subtitle') || '');
    if (!await save({ action: 'update-notebook', notebookId: sheet.notebookId, title: sheet.title, subtitle: sheet.subtitle })) return;
    sheet = null;
    render();
  }

  function onPointerDown(event) {
    suppressCardClick = '';
    if (!data || !data.isMaster || sheet || busy || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const card = event.target.closest('.znb-card');
    if (!card) return;
    cancelPress();
    const notebookId = card.dataset.id, pointerId = event.pointerId;
    press = { pointerId, x: event.clientX, y: event.clientY, notebookId, long: false, timer: 0 };
    press.timer = setTimeout(() => {
      if (!press || press.pointerId !== pointerId || press.notebookId !== notebookId) return;
      press.long = true;
      suppressCardClick = notebookId;
      openNotebookSheet(notebookId);
    }, HOLD_MS);
  }
  function onPointerMove(event) {
    if (!press || press.long || press.pointerId !== event.pointerId || !event.isPrimary) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > HOLD_MOVE_PX) cancelPress();
  }
  function onPointerUp(event) {
    if (press && press.pointerId === event.pointerId) cancelPress();
  }
  function onContextMenu(event) {
    if (!data || !data.isMaster || busy) return;
    const card = event.target.closest('.znb-card');
    if (!card) return;
    event.preventDefault();
    cancelPress();
    openNotebookSheet(card.dataset.id);
  }

  const listen = (target, type, fn) => target.addEventListener(type, fn, { signal: ctl.signal });
  listen(host, 'click', onClick);
  listen(host, 'submit', onSubmit);
  listen(host, 'pointerdown', onPointerDown);
  listen(host, 'pointermove', onPointerMove);
  listen(host, 'pointerup', onPointerUp);
  listen(host, 'pointercancel', cancelPress);
  listen(host, 'contextmenu', onContextMenu);
  listen(host, 'dragstart', (event) => event.preventDefault());

  return {
    update(next) {
      const normalized = { view: next.view, notebookId: isNotebookId(next.notebookId) ? next.notebookId : '' };
      const moved = normalized.view !== route.view || normalized.notebookId !== route.notebookId;
      route = normalized;
      if (moved) {
        sheet = null;
        message = '';
        dismissedRoute = '';
        openingLightbox = '';
        suppressCardClick = '';
        cancelPress();
        if (lightbox) {
          changingRoute = true;
          lightbox.close();
          changingRoute = false;
        }
      }
      if (!host.firstChild || moved) render();
      if (!data || moved) load();
      maybeOpenLightbox();
    },
    unmount() {
      dead = true;
      cancelPress();
      if (lightbox) lightbox.close();
      ctl.abort();
      style.remove();
      host.textContent = '';
    },
  };
}
