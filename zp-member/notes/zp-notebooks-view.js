// zp-member/notes/zp-notebooks-view.js — the NOTEBOOKS tab: shelf of scanned notebooks and the page reader (Blake t1311u / t1312u).
//   mountNotebooks(host, { api, navigate }) -> { update(route), unmount() }
//   route    { view: 'notebooks' } | { view: 'notebook', notebookId }. navigate(route) asks the notebook app to change the address.
//   api      PATHS.notebooks. The server decides who is the master; every scan / edit control exists only when it answers isMaster: true, and
//            zp-notebook-scanner.js is imported only on a master's tap, so a customer never downloads it.
// Own failure domain: a failed load shows one line and a Try again button. unmount() removes the listeners, styles and nodes.
import { NOTEBOOK_LIMITS, escapeNotebookText as esc, isNotebookId, pageCountLabel } from '../../shared/zp-notebooks.js';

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
.znb-card{display:block;width:100%;margin:0;padding:0;background:none;border:0;text-align:left;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.znb-card:focus-visible,.znb-stage:focus-visible,.znb-thumb:focus-visible{outline:2px solid var(--zp-accent);outline-offset:3px}
.znb-cover{position:relative;display:block;aspect-ratio:3/4;overflow:hidden;background:var(--zp-paper);border:1px solid rgba(42,34,29,.18);border-radius:4px 10px 10px 4px;
  box-shadow:0 7px 18px rgba(42,34,29,.22);transition:transform .2s ease}
.znb-cover::after{content:"";position:absolute;inset:0 auto 0 0;width:12px;background:linear-gradient(90deg,rgba(42,34,29,.22),rgba(42,34,29,0));pointer-events:none}
.znb-cover img{display:block;width:100%;height:100%;object-fit:cover;object-position:top center}
.znb-cover-empty{display:flex;height:100%;align-items:center;justify-content:center;padding:16px;text-align:center;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--zp-dim)}
.znb-card:hover .znb-cover{transform:translateY(-3px)}
.znb-item{min-width:0}
.znb-delete{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.znb-delete .zp-btn{flex:1 1 auto;padding:6px 10px}
.znb-danger.zp-btn{background:var(--zp-oxblood);border-color:var(--zp-oxblood);color:var(--zp-on-oxblood)}
.znb-danger.zp-btn:hover{background:var(--zp-oxblood-deep)}
.znb-reader-bar{align-items:flex-start}
.znb-reader-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}
.znb-reader-actions .znb-delete{margin-top:0}
.znb-name,.znb-note,.znb-count{display:block;overflow-wrap:anywhere}
.znb-name{margin-top:11px;font-size:15px;letter-spacing:.05em;color:var(--zp-ink-hi)}
.znb-note{font-size:13px;color:var(--zp-dim)}
.znb-count{margin-top:3px;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:rgba(42,34,29,.62)}
.znb-empty{max-width:30rem;margin:44px auto;text-align:center}
.znb-empty p{margin:0 0 20px;font-family:'Times New Roman',Times,serif;font-size:20px;line-height:1.5;letter-spacing:0;color:var(--zp-ink-hi)}
.znb-reader{max-width:820px;margin:0 auto}
.znb-title{margin:16px 0 0;font-weight:400;font-size:26px;line-height:1.2;letter-spacing:.06em;text-transform:uppercase;color:var(--zp-ink-hi);overflow-wrap:anywhere}
.znb-sub{margin:5px 0 0;font-size:15px;color:var(--zp-dim);overflow-wrap:anywhere}
.znb-turn{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;align-items:center;gap:8px;margin:16px 0 12px;scroll-margin-top:140px}
.znb-turn p{margin:0;text-align:center;font-size:13px;letter-spacing:.06em;color:var(--zp-dim);overflow-wrap:anywhere}
.znb-stage{position:relative;overflow:hidden;background:var(--zp-paper);border:1px solid rgba(42,34,29,.18);border-radius:6px;box-shadow:0 8px 24px rgba(42,34,29,.16);cursor:zoom-in;
  touch-action:pan-y pinch-zoom;-webkit-tap-highlight-color:transparent}
.znb-stage img{display:block;width:100%;height:auto}
.znb-stage[data-zoom]{overflow:auto;max-height:calc(100vh - 150px);max-height:calc(100dvh - 150px);cursor:zoom-out;touch-action:pan-x pan-y;overscroll-behavior:contain}
.znb-stage[data-zoom] img{width:200%;max-width:none}
.znb-thumbs{display:flex;gap:9px;margin:16px 0 0;padding:4px 4px 12px;overflow-x:auto;-webkit-overflow-scrolling:touch}
.znb-thumb{flex:0 0 58px;height:78px;margin:0;padding:0;overflow:hidden;background:var(--zp-paper);border:1px solid rgba(42,34,29,.2);border-radius:4px;cursor:pointer;touch-action:manipulation}
.znb-thumb img{display:block;width:100%;height:100%;object-fit:cover;object-position:top center}
.znb-thumb[aria-current]{border-color:var(--zp-accent);box-shadow:0 0 0 2px var(--zp-accent)}
.znb-tools{margin:22px 0 0;padding:16px 0 0;border-top:1px solid var(--zp-line);display:flex;flex-wrap:wrap;gap:8px}
.znb-form{display:grid;gap:12px;width:100%;margin:8px 0 0}
.znb-form label{display:grid;gap:5px;font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:var(--zp-dim)}
.znb-form input{width:100%;min-height:46px;padding:9px 14px;font-size:16px;letter-spacing:.02em;color:var(--zp-ink-hi);background:var(--zp-paper);border:1px solid rgba(42,34,29,.28);border-radius:10px}
.znb-msg{min-height:1.4em;margin:12px 0 0;text-align:center;font-size:14px;color:var(--zp-oxblood-deep)}
@media (max-width:520px){
  .znb-reader{padding-top:12px}
  .znb-title{font-size:21px}
  .znb-turn{margin-top:22px;padding-top:10px;scroll-margin-top:calc(150px + env(safe-area-inset-top))}
  .znb-turn .zp-btn{padding:6px 11px;letter-spacing:.04em}
  .znb-reader .znb-stage{margin-left:-10px;margin-right:-10px}
}
@media (prefers-reduced-motion:reduce){.znb-cover{transition:none}}
`;

const NETWORK = 'That did not save. Check your connection and try again.';
const dateLabel = (iso) => { const at = new Date(iso); return Number.isFinite(at.getTime()) ? at.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : ''; };

export function mountNotebooks(host, { api, navigate }) {
  let route = { view: 'notebooks' };
  let data = null;            // { version, notebooks, isMaster } from the server
  let failed = false;
  let pageId = '';            // the page the reader shows
  let shownNotebook = '';
  let editing = false;
  let confirmDelete = null;
  let busy = false;
  let message = '';
  let swiped = false;
  let press = null;
  let dead = false;
  const ctl = new AbortController();

  const style = document.createElement('style');
  style.dataset.zpNotebooks = '';
  style.textContent = CSS;
  document.head.appendChild(style);

  const imageUrl = (notebook, id) => api + '?nb=' + encodeURIComponent(notebook.id) + '&page=' + encodeURIComponent(id);
  const current = () => (data ? data.notebooks.find((item) => item.id === route.notebookId) : null);
  const pageIndex = (notebook) => Math.max(0, notebook.pages.findIndex((item) => item.id === pageId));
  const button = (act, label, extra = '') => `<button type="button" class="zp-btn" data-nb="${act}"${extra}>${label}</button>`;

  function deleteControl(kind, notebookId, pageId = '') {
    const armed = confirmDelete && confirmDelete.kind === kind && confirmDelete.notebookId === notebookId && confirmDelete.pageId === pageId;
    const ids = ` data-id="${esc(notebookId)}"${pageId ? ` data-page-id="${esc(pageId)}"` : ''}`;
    const label = kind === 'page' ? 'Delete Page' : 'Delete Notebook';
    const controls = armed ?
      `<button type="button" class="zp-btn znb-danger" data-nb="confirm-delete-${kind}"${ids}>Confirm Delete</button>` + button('cancel-delete', 'Cancel') :
      button('delete-' + kind, label, ids);
    return '<div class="znb-delete">' + controls + '</div>';
  }

  function accept(reply) {
    if (!data || reply.version >= data.version) data = { version: reply.version, notebooks: reply.notebooks, isMaster: reply.isMaster === true };
  }

  async function load() {
    const before = data && data.version;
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
    if (!busy && !editing && (!data || data.version !== before)) render(); // an unchanged shelf is not repainted under the reader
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

  function shelfHtml() {
    const scan = data.isMaster ? '<button type="button" class="zp-btn znb-main" data-nb="scan">Scan Notebook</button>' : '';
    if (!data.notebooks.length) {
      return '<section class="znb"><div class="znb-empty"><p>' + (data.isMaster ? 'No notebooks yet. Scan your first page and it appears here for your readers.' : 'The handwritten notebooks will open here soon.') + '</p>' + scan + '</div></section>';
    }
    return `<section class="znb"><div class="znb-bar"><h2 class="zp-sub" style="margin:0">Notebooks</h2>${scan}</div><div class="znb-shelf">` + data.notebooks.map((notebook) =>
      `<div class="znb-item"><button type="button" class="znb-card" data-nb="open" data-id="${esc(notebook.id)}"><span class="znb-cover">` +
      (notebook.coverPageId ? `<img src="${esc(imageUrl(notebook, notebook.coverPageId))}" alt="" loading="lazy" decoding="async">` : '<span class="znb-cover-empty">No pages yet</span>') +
      `</span><span class="znb-name">${esc(notebook.title)}</span>${notebook.subtitle ? `<span class="znb-note">${esc(notebook.subtitle)}</span>` : ''}` +
      `<span class="znb-count">${[pageCountLabel(notebook.pages.length), dateLabel(notebook.createdAt)].filter(Boolean).join(' · ')}</span></button>` +
      (data.isMaster ? deleteControl('notebook', notebook.id) : '') + '</div>').join('') + '</div></section>';
  }

  function readerHtml() {
    const notebook = current();
    const back = button('shelf', '← Notebooks');
    if (!notebook) return `<section class="znb"><div class="znb-reader">${back}<p class="zp-empty">That notebook is not here.</p></div></section>`;
    const at = pageIndex(notebook), page = notebook.pages[at], last = notebook.pages.length - 1;
    const off = (yes) => (yes ? ' disabled' : '');
    const actions = data.isMaster ? '<div class="znb-reader-actions"><button type="button" class="zp-btn znb-main" data-nb="scan">Scan Pages</button>' +
      (page ? deleteControl('page', notebook.id, page.id) : '') + deleteControl('notebook', notebook.id) + '</div>' : '';
    let html = `<section class="znb"><article class="znb-reader"><div class="znb-bar znb-reader-bar">${back}${actions}</div><h2 class="znb-title">${esc(notebook.title)}</h2>${notebook.subtitle ? `<p class="znb-sub">${esc(notebook.subtitle)}</p>` : ''}`;
    if (page) {
      html += '<div class="znb-turn">' + button('prev', '← Prev', ' aria-label="Previous page"' + off(at === 0)) +
        `<p aria-live="polite">Page ${at + 1} of ${last + 1}${page.label ? ' · ' + esc(page.label) : ''}</p>` + button('zoom', 'Zoom', ' aria-pressed="false"') + button('next', 'Next →', ' aria-label="Next page"' + off(at === last)) + '</div>' +
        `<div class="znb-stage" tabindex="0" aria-label="Scanned page"><img src="${esc(imageUrl(notebook, page.id))}" alt="${esc(notebook.title)}, handwritten page ${at + 1}"${page.width && page.height ? ` width="${page.width}" height="${page.height}"` : ''} decoding="async"></div>`;
      if (last > 0) {
        html += '<nav class="znb-thumbs" aria-label="Pages">' + notebook.pages.map((item, i) =>
          `<button type="button" class="znb-thumb" data-nb="page" data-id="${esc(item.id)}" aria-label="Page ${i + 1}"${i === at ? ' aria-current="true"' : ''}><img src="${esc(imageUrl(notebook, item.id))}" alt="" loading="lazy" decoding="async"></button>`).join('') + '</nav>';
      }
    } else html += '<p class="zp-empty">No pages in this notebook yet.</p>';
    if (data.isMaster) {
      html += '<div class="znb-tools">';
      if (editing) {
        const field = (name, label, value, max, more = '') => `<label>${label}<input name="${name}" value="${esc(value)}" maxlength="${max}" autocomplete="off"${more}></label>`;
        html += '<form class="znb-form">' + field('title', 'Title', notebook.title, NOTEBOOK_LIMITS.titleChars, ' required') + field('subtitle', 'Subtitle or date', notebook.subtitle, NOTEBOOK_LIMITS.subtitleChars) +
          (page ? field('label', 'Label for page ' + (at + 1), page.label, NOTEBOOK_LIMITS.labelChars) : '') +
          '<div class="znb-bar"><button type="submit" class="zp-btn znb-main">Save</button>' + button('cancel', 'Cancel') + '</div></form>';
      } else {
        html += '<button type="button" class="zp-btn znb-main" data-nb="scan">Scan Pages</button>' + button('edit', 'Edit Details');
        if (page) {
          html += button('left', 'Move Page Left', off(at === 0)) + button('right', 'Move Page Right', off(at === last)) +
            button('cover', page.id === notebook.coverPageId ? 'Cover Page' : 'Set as Cover', off(page.id === notebook.coverPageId));
        }
      }
      html += '</div>';
    }
    return html + '</article></section>';
  }

  function render() {
    if (dead) return;
    const strip = host.querySelector('.znb-thumbs');
    const left = strip ? strip.scrollLeft : 0;
    if (!data) host.innerHTML = failed ? '<p class="zp-empty">The notebooks could not be opened right now.</p><p class="zp-msg">' + button('retry', 'Try again') + '</p>' : '<p class="zp-msg">Opening the notebooks…</p>';
    else host.innerHTML = (route.view === 'notebook' ? readerHtml() : shelfHtml()) + (data.isMaster ? '<p class="znb-msg" role="status">' + esc(message) + '</p>' : '');
    const next = host.querySelector('.znb-thumbs');
    if (next) {
      next.scrollLeft = left;
      const on = next.querySelector('[aria-current]');
      if (on.offsetLeft < next.scrollLeft || on.offsetLeft + on.offsetWidth > next.scrollLeft + next.clientWidth) next.scrollLeft = on.offsetLeft - next.clientWidth / 2;
    }
    if (busy) for (const control of host.querySelectorAll('.znb-tools button')) control.disabled = true;
  }

  function show(id, { focus = '' } = {}) {
    const notebook = current();
    if (!notebook || !notebook.pages.some((item) => item.id === id)) return;
    pageId = id;
    editing = false;
    confirmDelete = null;
    message = '';
    render();
    const stage = host.querySelector('.znb-stage');
    if (stage && stage.getBoundingClientRect().top < 140) host.querySelector('.znb-turn').scrollIntoView({ block: 'start' });
    const again = focus && host.querySelector('[data-nb="' + focus + '"]');
    if (again && !again.disabled) again.focus({ preventScroll: true });
    else if (focus && stage) stage.focus({ preventScroll: true });
    const beside = notebook.pages[pageIndex(notebook) + 1];
    if (beside) new Image().src = imageUrl(notebook, beside.id); // the next page is ready before the tap
  }
  function turn(step, options) {
    const notebook = current();
    const page = notebook && notebook.pages[pageIndex(notebook) + step];
    if (page) show(page.id, options);
  }

  function zoom(point) {
    const stage = host.querySelector('.znb-stage');
    if (!stage) return;
    const on = !stage.hasAttribute('data-zoom');
    const box = stage.getBoundingClientRect();
    const fx = point ? (point.clientX - box.left) / box.width : 0.5, fy = point ? (point.clientY - box.top) / box.height : 0;
    stage.toggleAttribute('data-zoom', on);
    if (on) {
      stage.scrollLeft = fx * stage.scrollWidth - stage.clientWidth / 2;
      stage.scrollTop = fy * stage.scrollHeight - stage.clientHeight / 2;
    }
    host.querySelector('[data-nb="zoom"]').setAttribute('aria-pressed', String(on));
  }

  async function edit(bodies) {
    if (busy) return false;
    busy = true;
    message = 'Saving…';
    render();
    let ok = true;
    try { for (const body of bodies) await post(body); message = ''; }
    catch (error) { ok = false; message = error.status === 403 ? 'Sign in again to edit notebooks.' : NETWORK; }
    busy = false;
    render();
    return ok;
  }

  async function scan() {
    try {
      const { openNotebookScanner } = await import('./zp-notebook-scanner.js');
      openNotebookScanner({
        notebooks: data.notebooks, notebookId: route.view === 'notebook' ? route.notebookId : '', post,
        onClose: () => { if (!dead) render(); },
        onView: (notebookId, id) => { shownNotebook = notebookId; pageId = id; navigate({ view: 'notebook', notebookId }); if (route.notebookId === notebookId) render(); },
      });
    } catch (error) {
      console.warn('[zp-notebooks] scanner failed', error);
      message = 'The scanner could not open. Refresh and try again.';
      render();
    }
  }

  function armDelete(kind, target) {
    const notebookId = target.dataset.id || '', pageId = kind === 'page' ? target.dataset.pageId || '' : '';
    const notebook = data.notebooks.find((item) => item.id === notebookId);
    if (!notebook || (kind === 'page' && !notebook.pages.some((item) => item.id === pageId))) return;
    confirmDelete = { kind, notebookId, pageId };
    message = '';
    render();
  }

  async function confirmNotebookDelete() {
    if (!confirmDelete || confirmDelete.kind !== 'notebook') return;
    const { notebookId } = confirmDelete;
    confirmDelete = null;
    if (await edit([{ action: 'delete-notebook', notebookId }]) && route.view === 'notebook' && route.notebookId === notebookId) {
      navigate({ view: 'notebooks' }, { replace: true });
    }
  }

  async function confirmPageDelete() {
    if (!confirmDelete || confirmDelete.kind !== 'page') return;
    const { notebookId, pageId: deletedId } = confirmDelete, notebook = data.notebooks.find((item) => item.id === notebookId);
    if (!notebook) return;
    const at = notebook.pages.findIndex((item) => item.id === deletedId);
    if (at < 0) return;
    const beside = notebook.pages[at + 1] || notebook.pages[at - 1];
    confirmDelete = null;
    if (await edit([{ action: 'delete-page', notebookId, pageId: deletedId }]) && beside && route.notebookId === notebookId) show(beside.id);
  }

  async function onClick(event) {
    const target = event.target.closest('[data-nb]');
    if (!target) {
      if (event.target.closest('.znb-stage') && !swiped) zoom(event);
      return;
    }
    const act = target.dataset.nb, notebook = current();
    if (act === 'retry') { failed = false; render(); load(); return; }
    if (act === 'open') { confirmDelete = null; navigate({ view: 'notebook', notebookId: target.dataset.id }); return; }
    if (act === 'shelf') { confirmDelete = null; navigate({ view: 'notebooks' }); return; }
    if (act === 'page') { show(target.dataset.id); return; }
    if (act === 'prev') { turn(-1, { focus: 'prev' }); return; }
    if (act === 'next') { turn(1, { focus: 'next' }); return; }
    if (act === 'zoom') { zoom(); return; }
    if (!data || !data.isMaster || busy) return;
    if (act === 'scan') { confirmDelete = null; scan(); return; }
    if (act === 'cancel-delete') { confirmDelete = null; render(); return; }
    if (act === 'delete-notebook') { armDelete('notebook', target); return; }
    if (act === 'delete-page') { armDelete('page', target); return; }
    if (act === 'confirm-delete-notebook') { await confirmNotebookDelete(); return; }
    if (act === 'confirm-delete-page') { await confirmPageDelete(); return; }
    if (!notebook) return;
    confirmDelete = null;
    const page = notebook.pages[pageIndex(notebook)], ids = { notebookId: notebook.id, pageId: page && page.id };
    if (page) pageId = page.id; // keep looking at the same page while it moves
    if (act === 'edit' || act === 'cancel') {
      editing = act === 'edit';
      render();
      if (editing) host.querySelector('.znb-form input').focus();
    } else if (act === 'left' || act === 'right') await edit([{ action: 'reorder-page', ...ids, direction: act === 'left' ? 'up' : 'down' }]);
    else if (act === 'cover') await edit([{ action: 'update-notebook', notebookId: notebook.id, coverPageId: page.id }]);
  }

  async function onSubmit(event) {
    event.preventDefault();
    const notebook = current(), page = notebook.pages[pageIndex(notebook)], form = new FormData(event.target);
    const bodies = [{ action: 'update-notebook', notebookId: notebook.id, title: form.get('title'), subtitle: form.get('subtitle') }];
    if (page && form.get('label') !== page.label) bodies.push({ action: 'update-page', notebookId: notebook.id, pageId: page.id, label: form.get('label') });
    editing = false;
    if (page) pageId = page.id;
    await edit(bodies);
  }

  // Swipe turns the page at normal size; when zoomed, a mouse drag pans (a finger pans natively).
  function onPointerDown(event) {
    swiped = false;
    const stage = event.target.closest('.znb-stage');
    press = stage && event.isPrimary && event.button === 0 ? { stage, x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop } : null;
  }
  function onPointerMove(event) {
    if (!press || !event.isPrimary) return;
    const across = event.clientX - press.x, down = event.clientY - press.y;
    if (Math.abs(across) + Math.abs(down) > 8) swiped = true;
    if (press.stage.hasAttribute('data-zoom') && event.pointerType === 'mouse') { press.stage.scrollLeft = press.left - across; press.stage.scrollTop = press.top - down; }
  }
  function onPointerUp(event) {
    if (!press || !event.isPrimary) return;
    const across = event.clientX - press.x, down = event.clientY - press.y, { stage } = press;
    press = null;
    if (!stage.hasAttribute('data-zoom') && Math.abs(across) > 45 && Math.abs(across) > Math.abs(down) * 1.5) turn(across < 0 ? 1 : -1);
  }
  function onKey(event) {
    if (!host.isConnected || route.view !== 'notebook' || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || event.target.isContentEditable) return;
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const stage = host.querySelector('.znb-stage');
    if (!step || !stage || stage.hasAttribute('data-zoom')) return; // zoomed: the arrows scroll the page
    event.preventDefault();
    turn(step);
  }

  const listen = (target, type, fn) => target.addEventListener(type, fn, { signal: ctl.signal });
  listen(host, 'click', onClick);
  listen(host, 'submit', onSubmit);
  listen(host, 'pointerdown', onPointerDown);
  listen(host, 'pointermove', onPointerMove);
  listen(host, 'pointerup', onPointerUp);
  listen(host, 'pointercancel', () => { press = null; });
  listen(host, 'dragstart', (event) => event.preventDefault());
  listen(window, 'keydown', onKey);

  return {
    update(next) {
      const moved = next.view !== route.view || next.notebookId !== route.notebookId;
      route = { view: next.view, notebookId: isNotebookId(next.notebookId) ? next.notebookId : '' };
      if (moved) { editing = false; confirmDelete = null; message = ''; }
      if (route.notebookId && route.notebookId !== shownNotebook) { shownNotebook = route.notebookId; pageId = ''; }
      if (!host.firstChild || moved) render();
      if (!data || moved) load();
    },
    unmount() {
      dead = true;
      ctl.abort();
      style.remove();
      host.textContent = '';
    },
  };
}
