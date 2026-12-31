// zp-member/notes/zp-master-editor.js — loaded ONLY after /api/zp-session says master:true.
// Owns every editor control. The notebook supplies a root / library / refresh contract; no globals and no data duplication.
import { PATHS } from '../../shared/zp-pay-config.js';
import { sessionLineCarrierId, sessionLineText } from '../../shared/zp-session-lines.js';
import { joinQuoteLines } from '../../shared/zp-quote-lines.js';
import { cleanComment } from '../../shared/zp-comment-text.js';

const CSS = `
.zpe-control{font-family:'Zuniga Mission',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
.zpe-books-controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px;width:100%;margin:0 0 14px}
.zpe-books-controls .zp-btn,.zpe-highlightbar .zp-btn,.zpe-popover .zp-btn{min-height:44px;touch-action:manipulation}
.zpe-books-controls .zp-btn:disabled,.zpe-highlightbar .zp-btn:disabled,.zpe-popover .zp-btn:disabled{opacity:.45;cursor:default}
.zp-item[data-zpe-quote]{cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;outline:2px solid transparent;outline-offset:3px;transition:background-color .15s ease,outline-color .15s ease}
.zp-item[data-zpe-quote]:hover{background:rgba(184,58,40,.09);outline-color:rgba(184,58,40,.35)}
.zp-item[data-zpe-quote]:focus-visible{outline-color:var(--zp-accent)}
.zp-item.zpe-selected{background:rgba(184,58,40,.15);outline-color:var(--zp-accent);box-shadow:inset 4px 0 0 var(--zp-accent)}
.zpe-book--highlighting{padding-bottom:100px}
.zpe-highlightbar{position:fixed;z-index:30;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;width:min(420px,calc(100vw - 24px));padding:10px 12px;box-sizing:border-box;background:rgba(255,250,240,.98);border:1px solid var(--zp-line);border-radius:16px;box-shadow:0 8px 28px rgba(42,34,29,.2)}
.zpe-count{flex:1;text-align:center;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--zp-dim)}
.zpe-status{flex:1 1 100%;margin:2px 4px;min-height:1.4em;font-size:13px;color:var(--zp-dim)}
.zpe-popover{position:fixed;z-index:70;display:grid;grid-template-columns:1fr 1fr;gap:8px;width:min(300px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;padding:10px;box-sizing:border-box;background:var(--zp-paper);border:1px solid var(--zp-line);border-radius:14px;box-shadow:0 12px 42px rgba(42,34,29,.25)}
.zpe-popover .zp-btn{padding:10px 16px}
.zpe-popover .zpe-delete{grid-column:1/-1;color:var(--zp-oxblood-deep);border-color:rgba(184,58,40,.42);background:rgba(184,58,40,.06)}
.zpe-popover .zpe-delete:hover{background:rgba(184,58,40,.13)}
.zpe-popover .zpe-delete[data-confirm="true"]{color:var(--zp-paper);background:var(--zp-oxblood-deep);border-color:var(--zp-oxblood-deep)}
.zpe-modal{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;width:100%;height:100dvh;overflow:auto;padding:18px;box-sizing:border-box;background:rgba(42,34,29,.42)}
.zpe-form{width:100%;max-width:560px;max-height:calc(100% - 36px);overflow:auto;padding:22px;box-sizing:border-box;background:var(--zp-paper);color:var(--zp-ink);border:1px solid var(--zp-line);border-radius:14px;box-shadow:0 20px 70px rgba(42,34,29,.25)}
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
.zpe-format{max-width:none;max-height:none;height:100%;display:flex;flex-direction:column;overflow:auto;border:0;border-radius:0;box-shadow:none}
.zpe-format textarea{flex:1 1 auto;min-height:0;resize:none;font-size:19px;line-height:1.5}
.zp-privatebtn{position:absolute;z-index:6;top:14px;right:18px;min-width:44px;min-height:44px;padding:8px 13px;touch-action:manipulation}
.zp-privatebtn[aria-pressed="true"]{background:var(--zp-accent);border-color:transparent;color:#fffaf0}
.zp-private-tabs{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:0 0 18px}
.zp-private-tabs .zp-btn{min-height:44px;touch-action:manipulation}
.zp-private-indicator{margin-left:8px;font-family:'Zuniga Mission',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;font-size:10px;font-weight:400;letter-spacing:.12em;text-transform:uppercase;color:var(--zp-dim);white-space:nowrap}
.zp-cap-count .zp-private-indicator,.zp-meta .zp-private-indicator{margin-left:0;font-size:inherit;letter-spacing:inherit}
@media (min-width:521px){.zp-head--master{padding-right:110px}}
@media (max-width:520px){.zpe-form{padding:18px}.zpe-format{padding:14px}.zpe-popover{gap:6px;padding:8px}.zpe-highlightbar{padding:8px 10px}.zp-head--master .zp-brand{min-height:44px;align-items:center}.zp-privatebtn{right:12px;padding:8px 10px;font-size:11px;letter-spacing:.05em}}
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
  let highlightBookId = '';
  let selected = new Set();
  let canUndo = false;
  let undoPrivate = false;
  let busy = false;
  let message = '';
  let modal = null;
  let popup = null;
  let popupCard = null;
  let inlineId = '';
  let locationKey = '';
  let clickSequenceId = '';
  let clickSequenceSelected = false;
  let lastTapId = '';
  let lastTapAt = 0;
  let pendingNavTimer = 0;
  let allowBookNav = null;
  let dead = false;
  const style = node('style');
  style.dataset.zpMasterEditor = '';
  style.textContent = CSS;
  document.head.appendChild(style);

  const closeModal = () => { if (modal) modal.remove(); modal = null; };
  const closePopup = () => { if (popup) popup.remove(); popup = null; popupCard = null; };
  function clearPendingNav() {
    clearTimeout(pendingNavTimer);
    pendingNavTimer = 0;
  }
  const quoteById = (id) => root && [...root.querySelectorAll('li.zp-item[data-zpe-quote]')].find((card) => card.dataset.zpeQuote === id);
  const bookForCard = (card) => {
    if (!card || !context.library) return null;
    const credit = card.querySelector('.zp-credit[data-book]');
    const bookId = context.view === 'book' ? context.bookId : credit && credit.dataset.book;
    return context.library.books.find((item) => item.id === bookId) || null;
  };
  const itemForCard = (card) => {
    const book = bookForCard(card);
    const id = card && card.dataset.zpeQuote;
    if (!book || !id) return null;
    const exact = book.notes.find((note) => note.id === id);
    const note = exact || book.notes.find((note) => note.id === sessionLineCarrierId(id));
    if (!note) return null;
    return { id, bookId: book.id, note, text: exact ? note.text : sessionLineText(note), sessionLine: !exact };
  };
  const orderedSelection = () => {
    if (!root) return [];
    return [...root.querySelectorAll('li.zp-item[data-zpe-quote]')]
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

    const makeControls = ({ addBook = false, addQuotes = false, editBook = false } = {}) => {
      const controls = node('div', 'zpe-control zpe-books-controls');
      if (addBook) {
        const add = actionButton(context.privateScope ? 'Add Private Book' : 'Add Book', 'add-book');
        add.disabled = busy;
        controls.appendChild(add);
      }
      if (addQuotes) {
        const add = actionButton('Add Quotes', 'add-quote');
        add.disabled = busy;
        controls.appendChild(add);
      }
      if (editBook) {
        controls.appendChild(actionButton('Edit Book', 'edit-book'));
        const remove = actionButton('Delete Book', 'delete-book');
        remove.classList.add('zpe-delete');
        controls.appendChild(remove);
      }
      const undo = actionButton('Undo last', 'undo');
      undo.disabled = busy || !canUndo;
      controls.appendChild(undo);
      if (message && !highlighting) {
        const status = node('span', 'zpe-status', message);
        status.setAttribute('role', 'status');
        controls.appendChild(status);
      }
      return controls;
    };

    if (context.view === 'books') {
      const books = root.querySelector('.zp-books');
      const bar = books && books.querySelector('.zp-bar');
      if (bar) bar.appendChild(makeControls({ addBook: true }));
      return;
    }

    let article = null;
    let cards = [];
    if (context.view === 'book') {
      article = root.querySelector('.zp-book');
      const book = context.library && context.library.books.find((item) => item.id === context.bookId);
      if (!article || !book) return;
      const back = article.querySelector('.zp-back');
      const controls = makeControls({ addQuotes: true, editBook: book.private === true });
      if (back) back.after(controls); else article.prepend(controls);
      cards = [...article.querySelectorAll('.zp-notes > li.zp-item[data-note-id]')];
    } else if (context.view === 'feed') {
      article = root.querySelector('.zp-feed');
      if (!article) return;
      const bar = article.querySelector('.zp-feed-bar');
      if (bar) bar.after(makeControls()); else article.prepend(makeControls());
      cards = [...article.querySelectorAll('.zp-feed-list > li.zp-item[data-note-id]')];
    } else return;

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
      if (message) {
        const status = node('span', 'zpe-status', message);
        status.setAttribute('role', 'status');
        bar.appendChild(status);
      }
      root.appendChild(bar);
    }
  }

  function viewportBox() {
    const viewport = window.visualViewport;
    return {
      left: viewport ? viewport.offsetLeft : 0,
      top: viewport ? viewport.offsetTop : 0,
      width: viewport ? viewport.width : window.innerWidth,
      height: viewport ? viewport.height : window.innerHeight,
    };
  }

  function positionModal() {
    if (!modal) return;
    const viewport = viewportBox();
    modal.style.left = `${Math.round(viewport.left)}px`;
    modal.style.top = `${Math.round(viewport.top)}px`;
    modal.style.right = 'auto';
    modal.style.bottom = 'auto';
    modal.style.width = `${Math.round(viewport.width)}px`;
    modal.style.height = `${Math.round(viewport.height)}px`;
  }

  function positionPopup(card, event) {
    if (!popup || !card || !card.isConnected) return;
    const rect = card.getBoundingClientRect();
    const keyboard = !event || (!event.clientX && !event.clientY);
    const x = keyboard ? rect.left + rect.width / 2 : event.clientX;
    const y = keyboard ? rect.bottom : event.clientY;
    const viewport = viewportBox();
    popup.style.maxWidth = `${Math.max(0, viewport.width - 24)}px`;
    popup.style.maxHeight = `${Math.max(0, viewport.height - 24)}px`;
    const width = popup.offsetWidth;
    const height = popup.offsetHeight;
    const minLeft = viewport.left + 12;
    const maxLeft = Math.max(minLeft, viewport.left + viewport.width - width - 12);
    const left = Math.max(minLeft, Math.min(x - width / 2, maxLeft));
    const minTop = viewport.top + 12;
    const maxTop = Math.max(minTop, viewport.top + viewport.height - height - 12);
    let top = y + 12;
    if (top > maxTop) top = y - height - 12;
    popup.style.left = `${Math.round(left)}px`;
    popup.style.top = `${Math.round(Math.max(minTop, Math.min(top, maxTop)))}px`;
  }

  const onViewportChange = () => {
    positionModal();
    if (popup && popupCard) positionPopup(popupCard, null);
  };

  function openPopup(card, kind, event) {
    const item = itemForCard(card);
    if (!item) return;
    closePopup();
    popup = node('div', 'zpe-popover');
    popupCard = card;
    popup.dataset.quoteId = card.dataset.zpeQuote;
    popup.setAttribute('role', 'dialog');
    popup.setAttribute('aria-label', kind === 'edit' ? 'Quote actions' : 'Highlighted quote actions');
    if (kind === 'edit') {
      const remove = actionButton('Delete', 'delete-quote');
      remove.classList.add('zpe-delete');
      const actions = [actionButton('Edit', 'edit-quote')];
      if (!item.sessionLine) {
        actions.push(actionButton('Comment', 'comment'));
        actions.push(actionButton(item.note.starred ? 'Unstar' : 'Star', 'star'));
      }
      actions.push(actionButton('Highlight', 'highlight'));
      popup.append(...actions, remove);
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
    highlightBookId = '';
    selected.clear();
    message = '';
    closePopup();
    decorate();
  }

  function activateQuote(card, event) {
    if (busy || inlineId) return;
    const id = card.dataset.zpeQuote;
    const item = itemForCard(card);
    if (!item) return;
    if (!highlighting) { openPopup(card, 'edit', event); return; }
    if (highlightBookId && item.bookId !== highlightBookId) {
      message = 'Highlight, Combine and Format stay within one book.';
      closePopup();
      decorate();
      return;
    }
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

  function openForm(kind, bookId = context.bookId) {
    closePopup();
    closeModal();
    const editingBook = kind === 'edit-book' ? context.library && context.library.books.find((book) => book.id === bookId) : null;
    if (kind === 'edit-book' && !editingBook) return;
    const editBookLabel = editingBook && editingBook.private === true ? 'Edit Private Book' : 'Edit Book';
    modal = node('div', 'zpe-modal');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', kind === 'book' ? (context.privateScope ? 'Add Private Book' : 'Add Book') : kind === 'edit-book' ? editBookLabel : 'Add Quotes');
    const form = node('form', 'zpe-form');
    form.dataset.zpeForm = kind;
    if (editingBook) form.dataset.bookId = editingBook.id;
    form.appendChild(node('h2', '', kind === 'book' ? (context.privateScope ? 'Add Private Book' : 'Add Book') : kind === 'edit-book' ? editBookLabel : 'Add Quotes'));
    if (kind === 'book' || kind === 'edit-book') {
      const title = field(form, 'Title', 'title', { required: true });
      const author = field(form, 'Author', 'author', { required: true });
      const blurb = field(form, 'Blurb (optional)', 'blurb', { textarea: true });
      const cover = field(form, 'Cover URL (optional)', 'cover', { type: 'url' });
      const amazon = field(form, 'Amazon link (optional)', 'amazon', { type: 'url' });
      if (editingBook) {
        title.value = editingBook.title;
        author.value = editingBook.author;
        blurb.value = editingBook.blurb || '';
        cover.value = editingBook.cover || '';
        amazon.value = editingBook.amazon || '';
      }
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
    formActions(form, kind === 'edit-book' ? 'Save Book' : kind === 'book' ? (context.privateScope ? 'Publish Private Book' : 'Publish') : 'Publish Quotes');
    modal.appendChild(form);
    root.appendChild(modal);
    positionModal();
    const first = form.querySelector('input, textarea');
    if (first) first.focus();
  }

  function openComment(card) {
    const item = itemForCard(card);
    if (!item || item.sessionLine) return;
    closePopup();
    closeModal();
    modal = node('div', 'zpe-modal');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Blake Comment');
    const form = node('form', 'zpe-form');
    form.dataset.zpeForm = 'comment';
    form.dataset.bookId = item.bookId;
    form.dataset.noteId = item.note.id;
    form.appendChild(node('h2', '', 'Blake Comment'));
    const textarea = field(form, 'Comment', 'aside', { textarea: true });
    textarea.value = item.note.aside || '';
    form.appendChild(node('p', 'zpe-hint', 'Leave the comment blank to remove it.'));
    formActions(form, 'Save Comment');
    modal.appendChild(form);
    root.appendChild(modal);
    positionModal();
    textarea.focus();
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
    if (items.some((item) => item.bookId !== items[0].bookId)) {
      message = 'Highlight, Combine and Format stay within one book.';
      closePopup();
      decorate();
      return;
    }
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
    positionModal();
    textarea.focus();
  }

  const editItemAction = (item, text) => ({
    action: item.sessionLine ? 'edit_session_line' : 'edit_quote', bookId: item.bookId, noteId: item.note.id, text,
  });
  const combineAction = (items, text) => ({
    action: 'combine_quotes', bookId: items[0].bookId,
    noteIds: items.filter((item) => !item.sessionLine).map((item) => item.note.id),
    ...(items.some((item) => item.sessionLine) ? { sessionLineIds: items.filter((item) => item.sessionLine).map((item) => item.id) } : {}),
    ...(text === undefined ? {} : { text }),
  });

  const privateAction = (action) => {
    if (action.action === 'undo') return undoPrivate;
    if (action.action === 'add-book') return context.privateScope === true;
    const book = action.bookId && context.library && context.library.books.find((item) => item.id === action.bookId);
    return Boolean(book && book.private === true);
  };

  async function save(action, form = null) {
    if (busy) return;
    const privateTarget = privateAction(action);
    busy = true;
    message = '';
    closePopup();
    decorate();
    try {
      const response = await fetch(privateTarget ? PATHS.libraryPrivate : PATHS.libraryEdit, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(action),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result || result.ok !== true) throw new Error(response.status === 403 ? 'Your master session has expired. Sign in again.' : 'That edit could not be published. Try again.');
      canUndo = action.action !== 'undo';
      undoPrivate = privateTarget;
      selected.clear();
      highlighting = false;
      highlightBookId = '';
      closeInline();
      closeModal();
      message = action.action === 'undo' ? 'Last edit undone.'
        : action.action === 'add-book' ? (privateTarget ? 'Private book published.' : 'Book published.')
          : action.action === 'add_quotes' ? 'Quotes published. Undo is available.'
            : action.action === 'add-quote' ? 'Quote published. Undo is available.'
              : action.action === 'edit_quote' ? 'Quote updated. Undo is available.'
                : action.action === 'edit_quote_aside' ? `${action.aside ? 'Comment updated' : 'Comment cleared'}. Undo is available.`
                  : action.action === 'edit_quote_starred' ? `Quote ${action.starred ? 'starred' : 'unstarred'}. Undo is available.`
                    : action.action === 'edit_session_line' ? 'Session line updated. Undo is available.'
                    : action.action === 'delete_quote' ? `${action.sessionLine === true ? 'Session line' : 'Quote'} deleted. Undo is available.`
                      : action.action === 'edit_book' ? `${privateTarget ? 'Private book' : 'Book'} updated. Undo is available.`
                        : action.action === 'delete_book' ? 'Private book deleted. Undo is available.'
                          : 'Quotes combined and published. Undo is available.';
      const refreshed = await context.refresh(action, result);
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
      await save({ action: 'add-book', title: text('title'), author: text('author'), blurb: cleanComment(text('blurb')), cover: text('cover'), amazon: text('amazon') }, form);
    } else if (kind === 'edit-book') {
      await save({ action: 'edit_book', bookId: form.dataset.bookId, title: text('title'), author: text('author'), blurb: cleanComment(text('blurb')), cover: text('cover'), amazon: text('amazon') }, form);
    } else if (kind === 'quote') {
      const texts = splitQuotes(text('text'));
      if (!texts.length) return;
      await save({ action: 'add_quotes', bookId: context.bookId, texts, starred: values.get('starred') === 'on' }, form);
    } else if (kind === 'inline-edit') {
      const item = itemForCard(quoteById(inlineId));
      if (item) await save(editItemAction(item, text('text')), form);
    } else if (kind === 'comment') {
      await save({ action: 'edit_quote_aside', bookId: form.dataset.bookId, noteId: form.dataset.noteId, aside: cleanComment(text('aside')) }, form);
    } else if (kind === 'format') {
      const items = orderedSelection();
      if (!items.length) return;
      if (items.some((item) => item.bookId !== items[0].bookId)) {
        message = 'Highlight, Combine and Format stay within one book.';
        closeModal();
        decorate();
        return;
      }
      if (items.length === 1) await save(editItemAction(items[0], text('text')), form);
      else await save(combineAction(items, text('text')), form);
    }
  }

  const onBookClick = (event) => {
    if (context.view !== 'books' || busy || modal) return;
    const card = event.target.closest && event.target.closest('.zp-card[data-book]');
    if (!card) return;
    if (allowBookNav === card) { allowBookNav = null; return; }
    const book = context.library && context.library.books.find((item) => item.id === card.dataset.book);
    if (!book) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const now = Date.now();
    const isDouble = lastTapId === book.id && (now - lastTapAt <= 320 || (Number(event.detail) || 0) >= 2);
    if (isDouble) {
      clearPendingNav();
      lastTapId = '';
      lastTapAt = 0;
      allowBookNav = null;
      openForm('edit-book', book.id);
      return;
    }
    clearPendingNav();
    closePopup();
    lastTapId = book.id;
    lastTapAt = now;
    pendingNavTimer = setTimeout(() => {
      pendingNavTimer = 0;
      lastTapId = '';
      lastTapAt = 0;
      if (card.isConnected) {
        allowBookNav = card;
        card.click();
      }
    }, 280);
  };

  const onClick = (event) => {
    const quote = event.target.closest && event.target.closest('[data-zpe-quote]');
    if (!quote) {
      clearPendingNav();
      lastTapId = '';
      lastTapAt = 0;
    }
    const button = event.target.closest && event.target.closest('[data-zpe-act]');
    if (button && !busy) {
      event.preventDefault();
      const action = button.dataset.zpeAct;
      if (action === 'add-book') openForm('book');
      else if (action === 'add-quote') openForm('quote');
      else if (action === 'edit-book') openForm('edit-book');
      else if (action === 'delete-book') {
        const book = context.library && context.library.books.find((item) => item.id === context.bookId && item.private === true);
        if (!book) return;
        if (button.dataset.confirm !== 'true') {
          button.dataset.confirm = 'true';
          button.textContent = 'Confirm Delete Book';
          button.setAttribute('aria-label', 'Confirm delete private book');
        } else save({ action: 'delete_book', bookId: book.id });
      }
      else if (action === 'edit-quote') openInline(quoteById(popup && popup.dataset.quoteId));
      else if (action === 'comment') openComment(quoteById(popup && popup.dataset.quoteId));
      else if (action === 'star') {
        const item = itemForCard(quoteById(popup && popup.dataset.quoteId));
        if (item && !item.sessionLine) save({ action: 'edit_quote_starred', bookId: item.bookId, noteId: item.note.id, starred: !item.note.starred });
      }
      else if (action === 'delete-quote') {
        const item = itemForCard(quoteById(popup && popup.dataset.quoteId));
        if (!item) return;
        if (button.dataset.confirm !== 'true') {
          button.dataset.confirm = 'true';
          button.textContent = 'Confirm delete';
          button.setAttribute('aria-label', item.sessionLine ? 'Confirm delete session line' : 'Confirm delete quote');
        } else {
          save({ action: 'delete_quote', bookId: item.bookId, noteId: item.note.id, ...(item.sessionLine ? { sessionLine: true } : {}) });
        }
      } else if (action === 'highlight') {
        const id = popup && popup.dataset.quoteId;
        const item = itemForCard(quoteById(id));
        closePopup();
        closeInline();
        highlighting = true;
        highlightBookId = item ? item.bookId : '';
        selected = new Set(id ? [id] : []);
        message = '';
        decorate();
      } else if (action === 'combine' && selected.size >= 2) {
        const items = orderedSelection();
        if (items.length >= 2 && items.every((item) => item.bookId === items[0].bookId)) save(combineAction(items));
        else {
          message = 'Highlight, Combine and Format stay within one book.';
          closePopup();
          decorate();
        }
      }
      else if (action === 'format') openFormat();
      else if (action === 'undo' && canUndo) save({ action: 'undo' });
      else if (action === 'cancel-highlight') exitHighlight();
      else if (action === 'cancel-inline') closeInline();
      else if (action === 'cancel') closeModal();
      return;
    }
    if (quote) {
      const ownControl = event.target.closest && event.target.closest('a,button,input,textarea,select,[data-act]');
      if (ownControl && ownControl !== quote) return; // existing links / controls keep their own action
      event.preventDefault();
      if (highlighting) {
        activateQuote(quote, event);
        return;
      }
      if (busy || inlineId) return;
      const id = quote.dataset.zpeQuote;
      const now = Date.now();
      const isDouble = lastTapId === id && (now - lastTapAt <= 320 || (Number(event.detail) || 0) >= 2);
      if (isDouble) {
        clearPendingNav();
        lastTapId = '';
        lastTapAt = 0;
        activateQuote(quote, event);
      } else {
        clearPendingNav();
        closePopup();
        lastTapId = id;
        lastTapAt = now;
        if (quote.querySelector('.zp-credit[data-act="open"]')) {
          pendingNavTimer = setTimeout(() => {
            pendingNavTimer = 0;
            lastTapId = '';
            lastTapAt = 0;
            const credit = quote.querySelector('.zp-credit[data-act="open"]');
            if (credit && credit.isConnected) credit.click();
          }, 280);
        }
      }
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
    clearPendingNav();
    allowBookNav = null;
    lastTapId = '';
    lastTapAt = 0;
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
    clearPendingNav();
    allowBookNav = null;
    lastTapId = '';
    lastTapAt = 0;
    const nextKey = `${next.privateScope === true ? 'private' : 'public'}/${next.view}/${next.bookId || ''}`;
    if (nextKey !== locationKey) { highlighting = false; highlightBookId = ''; selected.clear(); message = ''; locationKey = nextKey; }
    cleanRoot();
    closePopup();
    closeModal();
    closeInline();
    context = next;
    root = next.root;
    root.addEventListener('click', onBookClick, true);
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onKeydown);
    root.addEventListener('input', onInput);
    root.addEventListener('submit', onSubmit);
    cleanRoot = () => {
      root && root.removeEventListener('click', onBookClick, true);
      root && root.removeEventListener('click', onClick);
      root && root.removeEventListener('keydown', onKeydown);
      root && root.removeEventListener('input', onInput);
      root && root.removeEventListener('submit', onSubmit);
    };
    decorate();
  }

  const visualViewport = window.visualViewport;
  window.addEventListener('resize', onViewportChange);
  if (visualViewport) {
    visualViewport.addEventListener('resize', onViewportChange);
    visualViewport.addEventListener('scroll', onViewportChange);
  }

  update(initialContext);
  return {
    update,
    unmount() {
      if (dead) return;
      clearPendingNav();
      allowBookNav = null;
      lastTapId = '';
      lastTapAt = 0;
      dead = true;
      cleanRoot();
      closePopup();
      closeModal();
      window.removeEventListener('resize', onViewportChange);
      if (visualViewport) {
        visualViewport.removeEventListener('resize', onViewportChange);
        visualViewport.removeEventListener('scroll', onViewportChange);
      }
      style.remove();
    },
  };
}
