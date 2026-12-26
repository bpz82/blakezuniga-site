// zp-member/notes/zp-master-editor.js — loaded ONLY after /api/zp-session says master:true.
// Owns every editor control. The notebook supplies a root / library / refresh contract; no globals and no data duplication.
import { PATHS } from '../../shared/zp-pay-config.js';
import { sessionLineCarrierId, sessionLineText } from '../../shared/zp-session-lines.js';
import { joinQuoteLines } from '../../shared/zp-quote-lines.js';

const CSS = `
.zpe-control{font-family:'Zuniga Mission',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
.zpe-books-controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px;width:100%;margin:0 0 14px}
.zpe-books-controls .zp-btn,.zpe-highlightbar .zp-btn,.zpe-popover .zp-btn{min-height:44px;touch-action:manipulation}
.zpe-books-controls .zp-btn:disabled,.zpe-highlightbar .zp-btn:disabled,.zpe-popover .zp-btn:disabled{opacity:.45;cursor:default}
.zp-book .zp-item[data-zpe-quote]{cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;outline:2px solid transparent;outline-offset:3px;transition:background-color .15s ease,outline-color .15s ease}
.zp-book .zp-item[data-zpe-quote]:hover{background:rgba(184,58,40,.09);outline-color:rgba(184,58,40,.35)}
.zp-book .zp-item[data-zpe-quote]:focus-visible{outline-color:var(--zp-accent)}
.zp-book .zp-item.zpe-selected{background:rgba(184,58,40,.15);outline-color:var(--zp-accent);box-shadow:inset 4px 0 0 var(--zp-accent)}
.zpe-book--highlighting{padding-bottom:100px}
.zpe-highlightbar{position:fixed;z-index:30;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;align-items:center;justify-content:center;gap:14px;width:min(420px,calc(100vw - 24px));padding:10px 12px;box-sizing:border-box;background:rgba(255,250,240,.98);border:1px solid var(--zp-line);border-radius:16px;box-shadow:0 8px 28px rgba(42,34,29,.2)}
.zpe-count{flex:1;text-align:center;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--zp-dim)}
.zpe-status{flex:1 1 100%;margin:2px 4px;min-height:1.4em;font-size:13px;color:var(--zp-dim)}
.zpe-popover{position:fixed;z-index:70;display:grid;grid-template-columns:1fr 1fr;gap:8px;width:min(300px,calc(100vw - 24px));padding:10px;box-sizing:border-box;background:var(--zp-paper);border:1px solid var(--zp-line);border-radius:14px;box-shadow:0 12px 42px rgba(42,34,29,.25)}
.zpe-popover .zp-btn{padding:10px 16px}
.zpe-popover .zpe-delete{grid-column:1/-1;color:var(--zp-oxblood-deep);border-color:rgba(184,58,40,.42);background:rgba(184,58,40,.06)}
.zpe-popover .zpe-delete:hover{background:rgba(184,58,40,.13)}
.zpe-popover .zpe-delete[data-confirm="true"]{color:var(--zp-paper);background:var(--zp-oxblood-deep);border-color:var(--zp-oxblood-deep)}
.zpe-modal{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;background:rgba(42,34,29,.42)}
.zpe-form{width:100%;max-width:560px;max-height:calc(100dvh - 36px);overflow:auto;padding:22px;box-sizing:border-box;background:var(--zp-paper);color:var(--zp-ink);border:1px solid var(--zp-line);border-radius:14px;box-shadow:0 20px 70px rgba(42,34,29,.25)}
.zpe-form h2{margin:0 0 16px;font-size:22px;font-weight:400;letter-spacing:.06em;text-transform:uppercase}
.zpe-form label{display:block;margin:12px 0 6px;font-size:13px;letter-spacing:.06em;color:var(--zp-dim)}
.zpe-form input:not([type=checkbox]),.zpe-form textarea,.zpe-inline-form textarea{display:block;width:100%;min-height:46px;padding:10px 12px;box-sizing:border-box;border:1px solid var(--zp-line);border-radius:8px;background:var(--zp-bg);color:var(--zp-ink-hi);font:16px 'Times New Roman',Times,serif}
.zpe-form textarea{min-height:220px;resize:vertical;line-height:1.45;white-space:pre-wrap}
.zpe-hint{margin:0 0 6px;font-size:13px;color:var(--zp-dim)}
.zpe-batch-count{margin:8px 0;font-size:13px;letter-spacing:.06em;color:var(--zp-accent)}
.zpe-check{display:flex!important;align-items:center;gap:10px;min-height:44px}
.zpe-check input{width:24px;height:24px;margin:0}
.zpe-form-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:18px}
.zpe-form-actions .zp-btn{min-height:44px}
.zpe-error{min-height:1.4em;color:var(--zp-oxblood-deep);font-size:14px}
.zpe-inline-form{width:100%;padding:4px 0}
.zpe-inline-form textarea{min-height:240px;resize:vertical;line-height:1.5;white-space:pre-wrap}
.zp-item.zpe-inline-editing>:not(.zpe-inline-form){display:none}
.zpe-modal--format{padding:0;align-items:stretch;background:var(--zp-paper)}
.zpe-format{max-width:none;max-height:none;height:100dvh;display:flex;flex-direction:column;overflow:auto;border:0;border-radius:0;box-shadow:none}
.zpe-format textarea{flex:1 1 auto;min-height:0;resize:none;font-size:19px;line-height:1.5}
@media (max-width:520px){.zpe-form{padding:18px}.zpe-format{padding:14px}.zpe-popover{gap:6px;padding:8px}.zpe-highlightbar{padding:8px 10px}}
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

function splitQuotes(value) {
  return String(value || '').replace(/\r\n?/g, '\n').split(/\n[\t ]*\n+/).map((text) => text.trim()).filter(Boolean);
}

export function mountMasterEditor(initialContext) {
  let context = initialContext;
  let root = null;
  let highlighting = false;
  let selected = new Set();
  let canUndo = false;
  let busy = false;
  let message = '';
  let modal = null;
  let popup = null;
  let inlineId = '';
  let locationKey = '';
  let clickSequenceId = '';
  let clickSequenceSelected = false;
  let dead = false;
  const style = node('style');
  style.dataset.zpMasterEditor = '';
  style.textContent = CSS;
  document.head.appendChild(style);

  const closeModal = () => { if (modal) modal.remove(); modal = null; };
  const closePopup = () => { if (popup) popup.remove(); popup = null; };
  const currentBook = () => context.library && context.library.books.find((item) => item.id === context.bookId);
  const quoteById = (id) => root && [...root.querySelectorAll('[data-zpe-quote]')].find((card) => card.dataset.zpeQuote === id);
  const itemForCard = (card) => {
    const book = currentBook();
    const id = card && card.dataset.zpeQuote;
    if (!book || !id) return null;
    const exact = book.notes.find((note) => note.id === id);
    const note = exact || book.notes.find((note) => note.id === sessionLineCarrierId(id));
    if (!note) return null;
    return { id, note, text: exact ? note.text : sessionLineText(note), sessionLine: !exact };
  };
  const orderedSelection = () => {
    if (!root) return [];
    return [...root.querySelectorAll('.zp-notes > li.zp-item[data-zpe-quote]')]
      .filter((card) => selected.has(card.dataset.zpeQuote)).map(itemForCard).filter(Boolean);
  };

  function closeInline() {
    if (root) root.querySelectorAll('.zpe-inline-form').forEach((form) => {
      const card = form.closest('[data-zpe-quote]');
      if (card) card.classList.remove('zpe-inline-editing');
      form.remove();
    });
    inlineId = '';
  }

  function decorate() {
    if (!root || dead) return;
    root.querySelectorAll('.zpe-control').forEach((element) => element.remove());
    root.querySelectorAll('[data-zpe-quote]').forEach((card) => {
      card.removeAttribute('data-zpe-quote');
      card.removeAttribute('tabindex');
      card.removeAttribute('role');
      card.removeAttribute('aria-pressed');
      card.removeAttribute('aria-haspopup');
      card.classList.remove('zpe-selected');
    });
    root.querySelectorAll('.zpe-book--highlighting').forEach((book) => book.classList.remove('zpe-book--highlighting'));

    if (context.view === 'books') {
      const books = root.querySelector('.zp-books');
      const bar = books && books.querySelector('.zp-bar');
      if (books && bar) {
        const controls = node('div', 'zpe-control zpe-books-controls');
        const add = actionButton('Add Book', 'add-book');
        add.disabled = busy;
        const undo = actionButton('Undo last', 'undo');
        undo.disabled = busy || !canUndo;
        controls.append(add, undo);
        if (message) {
          const status = node('span', 'zpe-status', message);
          status.setAttribute('role', 'status');
          controls.appendChild(status);
        }
        bar.appendChild(controls);
      }
      return;
    }

    if (context.view !== 'book') return;
    const article = root.querySelector('.zp-book');
    const book = currentBook();
    if (!article || !book) return;
    const controls = node('div', 'zpe-control zpe-books-controls');
    const add = actionButton('Add Quotes', 'add-quote');
    add.disabled = busy;
    const undo = actionButton('Undo last', 'undo');
    undo.disabled = busy || !canUndo;
    controls.append(add, undo);
    if (message) {
      const status = node('span', 'zpe-status', message);
      status.setAttribute('role', 'status');
      controls.appendChild(status);
    }
    const back = article.querySelector('.zp-back');
    if (back) back.after(controls); else article.prepend(controls);

    const cards = [...article.querySelectorAll('.zp-notes > li.zp-item[data-note-id]')];
    const visible = new Set(cards.map((card) => card.dataset.noteId));
    selected = new Set([...selected].filter((id) => visible.has(id)));
    cards.forEach((card) => {
      const id = card.dataset.noteId;
      card.dataset.zpeQuote = id;
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-haspopup', 'dialog');
      if (highlighting) card.setAttribute('aria-pressed', String(selected.has(id)));
      card.classList.toggle('zpe-selected', highlighting && selected.has(id));
    });

    article.classList.toggle('zpe-book--highlighting', highlighting);
    if (highlighting) {
      const bar = node('div', 'zpe-control zpe-highlightbar');
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', 'Highlighted quotes');
      const count = node('span', 'zpe-count', `${selected.size} highlighted`);
      count.dataset.zpeCount = '';
      count.setAttribute('aria-live', 'polite');
      const cancel = actionButton('Cancel', 'cancel-highlight');
      cancel.disabled = busy;
      bar.append(count, cancel);
      root.appendChild(bar);
    }
  }

  function positionPopup(card, event) {
    if (!popup) return;
    const rect = card.getBoundingClientRect();
    const keyboard = !event || (!event.clientX && !event.clientY);
    const x = keyboard ? rect.left + rect.width / 2 : event.clientX;
    const y = keyboard ? rect.bottom : event.clientY;
    const width = popup.offsetWidth;
    const height = popup.offsetHeight;
    const left = Math.max(12, Math.min(x - width / 2, window.innerWidth - width - 12));
    let top = y + 12;
    if (top + height > window.innerHeight - 12) top = y - height - 12;
    popup.style.left = `${Math.round(left)}px`;
    popup.style.top = `${Math.round(Math.max(12, top))}px`;
  }

  function openPopup(card, kind, event) {
    closePopup();
    popup = node('div', 'zpe-popover');
    popup.dataset.quoteId = card.dataset.zpeQuote;
    popup.setAttribute('role', 'dialog');
    popup.setAttribute('aria-label', kind === 'edit' ? 'Quote actions' : 'Highlighted quote actions');
    if (kind === 'edit') {
      const remove = actionButton('Delete', 'delete-quote');
      remove.classList.add('zpe-delete');
      popup.append(actionButton('Edit', 'edit-quote'), actionButton('Highlight', 'highlight'), remove);
    } else {
      const combine = actionButton('Combine', 'combine');
      combine.disabled = busy || selected.size < 2;
      popup.append(combine, actionButton('Format', 'format'));
    }
    root.appendChild(popup);
    positionPopup(card, event);
  }

  function exitHighlight() {
    highlighting = false;
    selected.clear();
    closePopup();
    decorate();
  }

  function activateQuote(card, event) {
    if (busy || inlineId) return;
    const id = card.dataset.zpeQuote;
    if (!highlighting) { openPopup(card, 'edit', event); return; }
    const detail = Number(event && event.detail) || 0;
    if (detail <= 1 || clickSequenceId !== id) {
      clickSequenceId = id;
      clickSequenceSelected = selected.has(id);
    }
    // Only a quote already selected on click one unhighlights on click three; a new quote stays selected.
    if (detail >= 3 && clickSequenceSelected && selected.has(id)) {
      selected.delete(id);
      if (!selected.size) { exitHighlight(); return; }
      closePopup();
      decorate();
      return;
    }
    if (selected.has(id)) { openPopup(card, 'combine', event); return; }
    selected.add(id);
    closePopup();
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

  function formActions(form, saveLabel = 'Publish') {
    const error = node('p', 'zpe-error');
    error.setAttribute('role', 'alert');
    const actions = node('div', 'zpe-form-actions');
    const cancel = actionButton('Cancel', form.dataset.zpeForm === 'inline-edit' ? 'cancel-inline' : 'cancel');
    const save = node('button', 'zp-btn', saveLabel);
    save.type = 'submit';
    actions.append(cancel, save);
    form.append(error, actions);
  }

  function openForm(kind) {
    closePopup();
    closeModal();
    modal = node('div', 'zpe-modal');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', kind === 'book' ? 'Add Book' : 'Add Quotes');
    const form = node('form', 'zpe-form');
    form.dataset.zpeForm = kind;
    form.appendChild(node('h2', '', kind === 'book' ? 'Add Book' : 'Add Quotes'));
    if (kind === 'book') {
      field(form, 'Title', 'title', { required: true });
      field(form, 'Author', 'author', { required: true });
      field(form, 'Blurb (optional)', 'blurb', { textarea: true });
      field(form, 'Cover URL (optional)', 'cover', { type: 'url' });
      field(form, 'Amazon link (optional)', 'amazon', { type: 'url' });
    } else {
      const text = field(form, 'Quotes', 'text', { textarea: true, required: true });
      text.placeholder = 'Paste quotes separated by a blank line…';
      form.appendChild(node('p', 'zpe-hint', 'Separate quotes with a blank line.'));
      const count = node('p', 'zpe-batch-count', '0 quotes');
      count.dataset.zpeQuoteCount = '';
      count.setAttribute('aria-live', 'polite');
      form.appendChild(count);
      const check = node('label', 'zpe-check');
      const box = node('input');
      box.type = 'checkbox';
      box.name = 'starred';
      check.append(box, document.createTextNode('Starred'));
      form.appendChild(check);
    }
    formActions(form, kind === 'book' ? 'Publish' : 'Publish Quotes');
    modal.appendChild(form);
    root.appendChild(modal);
    const first = form.querySelector('input, textarea');
    if (first) first.focus();
  }

  function openInline(card) {
    const id = card && card.dataset.zpeQuote;
    const item = itemForCard(card);
    if (!card || !item) return;
    closePopup();
    closeInline();
    inlineId = id;
    card.classList.add('zpe-inline-editing');
    const form = node('form', 'zpe-inline-form');
    form.dataset.zpeForm = 'inline-edit';
    const textarea = node('textarea');
    textarea.name = 'text';
    textarea.required = !item.sessionLine;
    textarea.value = item.text;
    textarea.setAttribute('aria-label', item.sessionLine ? 'Edit session line' : 'Edit quote');
    form.appendChild(textarea);
    formActions(form, 'Save');
    card.appendChild(form);
    textarea.focus();
  }

  function openFormat() {
    const items = orderedSelection();
    if (!items.length) return;
    closePopup();
    closeModal();
    modal = node('div', 'zpe-modal zpe-modal--format');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Format Quotes');
    const form = node('form', 'zpe-form zpe-format');
    form.dataset.zpeForm = 'format';
    form.appendChild(node('h2', '', items.length === 1 ? 'Format Quote' : 'Format Quotes'));
    const textarea = node('textarea');
    textarea.name = 'text';
    textarea.required = !(items.length === 1 && items[0].sessionLine);
    textarea.value = items.length === 1 ? items[0].text : joinQuoteLines(items.map((item) => item.text));
    textarea.setAttribute('aria-label', 'Formatted quote text');
    form.appendChild(textarea);
    formActions(form, 'Save & Publish');
    modal.appendChild(form);
    root.appendChild(modal);
    textarea.focus();
  }

  const editItemAction = (item, text) => ({
    action: item.sessionLine ? 'edit_session_line' : 'edit_quote', bookId: context.bookId, noteId: item.note.id, text,
  });
  const combineAction = (items, text) => ({
    action: 'combine_quotes', bookId: context.bookId,
    noteIds: items.filter((item) => !item.sessionLine).map((item) => item.note.id),
    ...(items.some((item) => item.sessionLine) ? { sessionLineIds: items.filter((item) => item.sessionLine).map((item) => item.id) } : {}),
    ...(text === undefined ? {} : { text }),
  });

  async function save(action, form = null) {
    if (busy) return;
    busy = true;
    message = '';
    closePopup();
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
      highlighting = false;
      closeInline();
      closeModal();
      message = action.action === 'undo' ? 'Last edit undone.'
        : action.action === 'add-book' ? 'Book published.'
          : action.action === 'add_quotes' ? 'Quotes published. Undo is available.'
            : action.action === 'add-quote' ? 'Quote published. Undo is available.'
              : action.action === 'edit_quote' ? 'Quote updated. Undo is available.'
                : action.action === 'edit_session_line' ? 'Session line updated. Undo is available.'
                  : action.action === 'delete_quote' ? `${action.sessionLine === true ? 'Session line' : 'Quote'} deleted. Undo is available.`
                    : 'Quotes combined and published. Undo is available.';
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
    const kind = form.dataset.zpeForm;
    if (kind === 'book') {
      await save({ action: 'add-book', title: text('title'), author: text('author'), blurb: text('blurb'), cover: text('cover'), amazon: text('amazon') }, form);
    } else if (kind === 'quote') {
      const texts = splitQuotes(text('text'));
      if (!texts.length) return;
      await save({ action: 'add_quotes', bookId: context.bookId, texts, starred: values.get('starred') === 'on' }, form);
    } else if (kind === 'inline-edit') {
      const item = itemForCard(quoteById(inlineId));
      if (item) await save(editItemAction(item, text('text')), form);
    } else if (kind === 'format') {
      const items = orderedSelection();
      if (!items.length) return;
      if (items.length === 1) await save(editItemAction(items[0], text('text')), form);
      else await save(combineAction(items, text('text')), form);
    }
  }

  const onClick = (event) => {
    const button = event.target.closest && event.target.closest('[data-zpe-act]');
    if (button && !busy) {
      event.preventDefault();
      const action = button.dataset.zpeAct;
      if (action === 'add-book') openForm('book');
      else if (action === 'add-quote') openForm('quote');
      else if (action === 'edit-quote') openInline(quoteById(popup && popup.dataset.quoteId));
      else if (action === 'delete-quote') {
        const item = itemForCard(quoteById(popup && popup.dataset.quoteId));
        if (!item) return;
        if (button.dataset.confirm !== 'true') {
          button.dataset.confirm = 'true';
          button.textContent = 'Confirm delete';
          button.setAttribute('aria-label', item.sessionLine ? 'Confirm delete session line' : 'Confirm delete quote');
        } else {
          save({ action: 'delete_quote', bookId: context.bookId, noteId: item.note.id, ...(item.sessionLine ? { sessionLine: true } : {}) });
        }
      } else if (action === 'highlight') {
        const id = popup && popup.dataset.quoteId;
        closePopup();
        closeInline();
        highlighting = true;
        selected = new Set(id ? [id] : []);
        message = '';
        decorate();
      } else if (action === 'combine' && selected.size >= 2) save(combineAction(orderedSelection()));
      else if (action === 'format') openFormat();
      else if (action === 'undo' && canUndo) save({ action: 'undo' });
      else if (action === 'cancel-highlight') exitHighlight();
      else if (action === 'cancel-inline') closeInline();
      else if (action === 'cancel') closeModal();
      return;
    }
    const quote = event.target.closest && event.target.closest('[data-zpe-quote]');
    if (quote) {
      const ownControl = event.target.closest && event.target.closest('a,button,input,textarea,select,[data-act]');
      if (ownControl && ownControl !== quote) return; // existing links / controls keep their own action
      event.preventDefault();
      activateQuote(quote, event);
      return;
    }
    if (modal && event.target === modal) { closeModal(); return; }
    if (!event.target.closest || !event.target.closest('.zpe-popover, .zpe-modal')) {
      closePopup();
      if (highlighting) exitHighlight();
    }
  };
  const onKeydown = (event) => {
    const quote = event.target.closest && event.target.closest('[data-zpe-quote]');
    if (quote && (event.key === 'Enter' || event.key === ' ') && !event.target.closest('textarea, input, button')) {
      event.preventDefault();
      activateQuote(quote, event);
    }
    if (event.key !== 'Escape') return;
    if (popup) closePopup();
    else if (modal) closeModal();
    else if (inlineId) closeInline();
    else if (highlighting) exitHighlight();
  };
  const onInput = (event) => {
    if (!modal || !event.target.matches('form[data-zpe-form="quote"] [name="text"]')) return;
    const count = splitQuotes(event.target.value).length;
    const preview = modal.querySelector('[data-zpe-quote-count]');
    if (preview) preview.textContent = `${count} quote${count === 1 ? '' : 's'}`;
  };
  const onSubmit = (event) => {
    const form = event.target.closest && event.target.closest('form[data-zpe-form]');
    if (form) { event.preventDefault(); submit(form); }
  };
  let cleanRoot = () => {};

  function update(next) {
    if (dead) return;
    const nextKey = `${next.view}/${next.bookId || ''}`;
    if (nextKey !== locationKey) { highlighting = false; selected.clear(); message = ''; locationKey = nextKey; }
    cleanRoot();
    closePopup();
    closeModal();
    inlineId = '';
    context = next;
    root = next.root;
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onKeydown);
    root.addEventListener('input', onInput);
    root.addEventListener('submit', onSubmit);
    cleanRoot = () => {
      root && root.removeEventListener('click', onClick);
      root && root.removeEventListener('keydown', onKeydown);
      root && root.removeEventListener('input', onInput);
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
      closePopup();
      closeModal();
      style.remove();
    },
  };
}
