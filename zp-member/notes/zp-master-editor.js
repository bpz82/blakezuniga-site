// zp-member/notes/zp-master-editor.js — loaded ONLY after /api/zp-session says master:true.
// Owns every editor control. The notebook supplies a root / library / refresh contract; no globals and no data duplication.
import { PATHS } from '../../shared/zp-pay-config.js';

const CSS = `
.zpe-control{font-family:'Zuniga Mission',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
.zpe-toggle{display:block;margin:0 0 14px;min-height:44px}
.zpe-books-controls{display:flex;flex-wrap:wrap;gap:8px;width:100%}
.zpe-books-controls .zp-btn,.zpe-actionbar .zp-btn{min-height:44px;touch-action:manipulation}
.zpe-actionbar{position:fixed;z-index:30;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;width:min(760px,calc(100vw - 24px));padding:10px;box-sizing:border-box;background:rgba(255,250,240,.98);border:1px solid var(--zp-line);border-radius:16px;box-shadow:0 8px 28px rgba(42,34,29,.2)}
.zpe-actionbar .zp-btn{padding:8px 13px}
.zpe-actionbar .zp-btn:disabled,.zpe-books-controls .zp-btn:disabled{opacity:.45;cursor:default}
.zpe-count{flex:1 0 100%;text-align:center;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--zp-dim)}
.zpe-book--editing{padding-bottom:150px}
.zp-book .zp-item[data-zpe-quote]{cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;outline:2px solid transparent;outline-offset:3px}
.zp-book .zp-item[data-zpe-quote]:focus-visible{outline-color:var(--zp-accent)}
.zp-book .zp-item.zpe-selected{background:rgba(184,58,40,.15);outline-color:var(--zp-accent);box-shadow:inset 4px 0 0 var(--zp-accent)}
.zpe-status{margin:10px 4px;min-height:1.4em;font-size:13px;color:var(--zp-dim)}
.zpe-modal{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;background:rgba(42,34,29,.42)}
.zpe-form{width:100%;max-width:560px;max-height:calc(100dvh - 36px);overflow:auto;padding:22px;box-sizing:border-box;background:var(--zp-paper);color:var(--zp-ink);border:1px solid var(--zp-line);border-radius:14px;box-shadow:0 20px 70px rgba(42,34,29,.25)}
.zpe-form h2{margin:0 0 16px;font-size:22px;font-weight:400;letter-spacing:.06em;text-transform:uppercase}
.zpe-form label{display:block;margin:12px 0 6px;font-size:13px;letter-spacing:.06em;color:var(--zp-dim)}
.zpe-form input:not([type=checkbox]),.zpe-form textarea{display:block;width:100%;min-height:46px;padding:10px 12px;box-sizing:border-box;border:1px solid var(--zp-line);border-radius:8px;background:var(--zp-bg);color:var(--zp-ink-hi);font:16px 'Times New Roman',Times,serif}
.zpe-form textarea{min-height:150px;resize:vertical;line-height:1.45}
.zpe-check{display:flex!important;align-items:center;gap:10px;min-height:44px}
.zpe-check input{width:24px;height:24px;margin:0}
.zpe-form-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:18px}
.zpe-form-actions .zp-btn{min-height:44px}
.zpe-error{min-height:1.4em;color:var(--zp-oxblood-deep);font-size:14px}
@media (max-width:520px){.zpe-actionbar{gap:6px;padding:8px}.zpe-actionbar .zp-btn{flex:1 1 42%;padding:8px}.zpe-form{padding:18px}}
`;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function actionButton(label, action) {
  const button = node('button', 'zp-btn', label);
  button.type = 'button';
  button.dataset.zpeAct = action;
  return button;
}

export function mountMasterEditor(initialContext) {
  let context = initialContext;
  let root = null;
  let editing = false;
  let selected = new Set();
  let canUndo = false;
  let busy = false;
  let message = '';
  let modal = null;
  let locationKey = '';
  let dead = false;
  const style = node('style');
  style.dataset.zpMasterEditor = '';
  style.textContent = CSS;
  document.head.appendChild(style);

  const closeModal = () => { if (modal) modal.remove(); modal = null; };

  function decorate() {
    if (!root || dead) return;
    root.querySelectorAll('.zpe-control').forEach((element) => element.remove());
    root.querySelectorAll('[data-zpe-quote]').forEach((card) => {
      card.removeAttribute('data-zpe-quote');
      card.removeAttribute('tabindex');
      card.removeAttribute('role');
      card.removeAttribute('aria-pressed');
      card.classList.remove('zpe-selected');
    });
    root.querySelectorAll('.zpe-book--editing').forEach((book) => book.classList.remove('zpe-book--editing'));

    if (context.view === 'books') {
      const books = root.querySelector('.zp-books');
      const bar = books && books.querySelector('.zp-bar');
      if (books && bar) {
        const controls = node('div', 'zpe-control zpe-books-controls');
        const add = actionButton('Add Book', 'add-book');
        add.disabled = busy;
        controls.appendChild(add);
        if (canUndo) {
          const undo = actionButton('Undo last', 'undo');
          undo.disabled = busy;
          controls.appendChild(undo);
        }
        bar.appendChild(controls);
        if (message) {
          const status = node('p', 'zpe-control zpe-status', message);
          status.setAttribute('role', 'status');
          books.appendChild(status);
        }
      }
      return;
    }

    if (context.view !== 'book') return;
    const article = root.querySelector('.zp-book');
    const book = context.library && context.library.books.find((item) => item.id === context.bookId);
    if (!article || !book) return;
    const toggle = actionButton(editing ? 'Done' : 'Edit', editing ? 'done' : 'edit');
    toggle.classList.add('zpe-control', 'zpe-toggle');
    toggle.disabled = busy;
    const back = article.querySelector('.zp-back');
    if (back) back.after(toggle); else article.prepend(toggle);
    if (!editing) return;

    article.classList.add('zpe-book--editing');
    const valid = new Set(book.notes.map((note) => note.id));
    selected = new Set([...selected].filter((id) => valid.has(id)));
    article.querySelectorAll('.zp-notes > li.zp-item[data-note-id]').forEach((card) => {
      const id = card.dataset.noteId;
      if (!valid.has(id)) return; // generated session-label cards are not quotes
      card.dataset.zpeQuote = id;
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-pressed', String(selected.has(id)));
      card.classList.toggle('zpe-selected', selected.has(id));
    });

    const bar = node('div', 'zpe-control zpe-actionbar');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Quote editor');
    const count = node('span', 'zpe-count', `${selected.size} selected${message ? ' · ' + message : ''}`);
    count.setAttribute('aria-live', 'polite');
    const combine = actionButton('Combine selected', 'combine');
    combine.disabled = busy || selected.size < 2;
    const add = actionButton('Add Quote', 'add-quote');
    add.disabled = busy;
    const undo = actionButton('Undo last', 'undo');
    undo.disabled = busy || !canUndo;
    const done = actionButton('Done', 'done');
    done.disabled = busy;
    bar.append(count, combine, add, undo, done);
    root.appendChild(bar);
  }

  function toggleQuote(card) {
    if (!editing || busy) return;
    const id = card.dataset.zpeQuote;
    if (selected.has(id)) selected.delete(id); else selected.add(id);
    decorate();
  }

  function field(form, labelText, name, { textarea = false, type = 'text', required = false } = {}) {
    const label = node('label', '', labelText);
    const input = node(textarea ? 'textarea' : 'input');
    input.name = name;
    input.required = required;
    if (!textarea) input.type = type;
    input.id = `zpe-${name}`;
    label.htmlFor = input.id;
    form.append(label, input);
    return input;
  }

  function openForm(kind) {
    closeModal();
    modal = node('div', 'zpe-modal');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', kind === 'book' ? 'Add Book' : 'Add Quote');
    const form = node('form', 'zpe-form');
    form.dataset.zpeForm = kind;
    form.appendChild(node('h2', '', kind === 'book' ? 'Add Book' : 'Add Quote'));
    if (kind === 'book') {
      field(form, 'Title', 'title', { required: true });
      field(form, 'Author', 'author', { required: true });
      field(form, 'Blurb (optional)', 'blurb', { textarea: true });
      field(form, 'Cover URL (optional)', 'cover', { type: 'url' });
      field(form, 'Amazon link (optional)', 'amazon', { type: 'url' });
    } else {
      field(form, 'Quote', 'text', { textarea: true, required: true }).focus();
      field(form, 'Attribution (optional)', 'attribution');
      field(form, 'Aside (optional)', 'aside', { textarea: true });
      const check = node('label', 'zpe-check');
      const box = node('input');
      box.type = 'checkbox';
      box.name = 'starred';
      check.append(box, document.createTextNode('Starred'));
      form.appendChild(check);
    }
    const error = node('p', 'zpe-error');
    error.setAttribute('role', 'alert');
    const actions = node('div', 'zpe-form-actions');
    const cancel = actionButton('Cancel', 'cancel');
    const save = node('button', 'zp-btn', 'Publish');
    save.type = 'submit';
    actions.append(cancel, save);
    form.append(error, actions);
    modal.appendChild(form);
    root.appendChild(modal);
    const first = form.querySelector('input, textarea');
    if (first) first.focus();
  }

  async function save(action, form = null) {
    if (busy) return;
    busy = true;
    message = '';
    decorate();
    try {
      const response = await fetch(PATHS.libraryEdit, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(action),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result || result.ok !== true) throw new Error(response.status === 403 ? 'Your master session has expired. Sign in again.' : 'That edit could not be published. Try again.');
      canUndo = action.action !== 'undo';
      selected.clear();
      closeModal();
      message = action.action === 'undo' ? 'Last edit undone.' : action.action === 'combine' ? 'Quotes combined and published. Undo is available.' : action.action === 'add-book' ? 'Book published.' : 'Quote published.';
      const refreshed = await context.refresh();
      if (!refreshed) message += ' Reload to see the published library.';
    } catch (error) {
      message = error && error.message ? error.message : 'That edit could not be published. Try again.';
      if (form && form.isConnected) {
        const errorNode = form.querySelector('.zpe-error');
        if (errorNode) errorNode.textContent = message;
      }
    } finally {
      busy = false;
      decorate();
    }
  }

  async function submit(form) {
    const values = new FormData(form);
    const text = (name) => String(values.get(name) || '');
    if (form.dataset.zpeForm === 'book') {
      await save({ action: 'add-book', title: text('title'), author: text('author'), blurb: text('blurb'), cover: text('cover'), amazon: text('amazon') }, form);
    } else {
      await save({ action: 'add-quote', bookId: context.bookId, text: text('text'), attribution: text('attribution'), aside: text('aside'), starred: values.get('starred') === 'on' }, form);
    }
  }

  const onClick = (event) => {
    const quote = event.target.closest && event.target.closest('[data-zpe-quote]');
    if (quote) { event.preventDefault(); toggleQuote(quote); return; }
    const button = event.target.closest && event.target.closest('[data-zpe-act]');
    if (!button || busy) return;
    const action = button.dataset.zpeAct;
    if (action === 'edit') { editing = true; message = ''; decorate(); }
    else if (action === 'done' || action === 'cancel') { if (action === 'done') { editing = false; selected.clear(); message = ''; } closeModal(); decorate(); }
    else if (action === 'add-book') openForm('book');
    else if (action === 'add-quote') openForm('quote');
    else if (action === 'combine' && selected.size >= 2) save({ action: 'combine', bookId: context.bookId, noteIds: [...selected] });
    else if (action === 'undo' && canUndo) save({ action: 'undo' });
  };
  const onKeydown = (event) => {
    const quote = event.target.closest && event.target.closest('[data-zpe-quote]');
    if (quote && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); toggleQuote(quote); }
    if (event.key === 'Escape' && modal) { closeModal(); decorate(); }
  };
  const onSubmit = (event) => {
    const form = event.target.closest && event.target.closest('form[data-zpe-form]');
    if (form) { event.preventDefault(); submit(form); }
  };
  let cleanRoot = () => {};

  function update(next) {
    if (dead) return;
    const nextKey = `${next.view}/${next.bookId || ''}`;
    if (nextKey !== locationKey) { editing = false; selected.clear(); message = ''; locationKey = nextKey; }
    cleanRoot();
    closeModal();
    context = next;
    root = next.root;
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onKeydown);
    root.addEventListener('submit', onSubmit);
    cleanRoot = () => {
      root && root.removeEventListener('click', onClick);
      root && root.removeEventListener('keydown', onKeydown);
      root && root.removeEventListener('submit', onSubmit);
    };
    decorate();
  }

  update(initialContext);
  return {
    update,
    unmount() {
      if (dead) return;
      dead = true;
      cleanRoot();
      closeModal();
      style.remove();
    },
  };
}
