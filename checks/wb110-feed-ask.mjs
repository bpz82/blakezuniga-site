#!/usr/bin/env node
// wb110-feed-ask: Feed quote -> a fresh Ask thread about that quote. $0, Node only; no network, model or browser.
// Run: node checks/wb110-feed-ask.mjs. The DOM, library and chat responses are local stubs.
// Fail-before on unchanged 585b470: 3 passed / 12 failed (missing helper, button, style and click flow). Pass-after: 21 / 0.
// WB-113 MEASUREMENT CHANGE: five-word labels + hidden response titles. Fail-before: .scratch/wb113/wb110-before.log; pass-after: .scratch/wb113/wb110-after.log.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const rel = (p) => pathToFileURL(path.join(ROOT, p)).href;
let pass = 0;
const failures = [];
function expect(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); }
  else { failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`); }
}
const finish = () => {
  console.log(`\n${failures.length ? 'FAIL' : 'PASS'} wb110-feed-ask: ${pass} passed, ${failures.length} failed`);
  process.exit(failures.length ? 1 : 0);
};

const [H, M, UI, C, L] = await Promise.all([
  import(rel('shared/zp-chat-history.js')),
  import(rel('zp-member/notes/app/zuniga-philosophy.js')),
  import(rel('shared/zp-chat-ui.js')),
  import(rel('shared/zp-chat-contract.js')),
  import(rel('shared/zp-chat-limits.js')),
]);
const build = typeof H.buildQuoteAnalysisQuestion === 'function'
  ? H.buildQuoteAnalysisQuestion
  : () => '';

// ---------------------------------------------------------------- pure question + label rules ---------------------------------
const short = build({ quote: '  The obstacle\n becomes\t the way.  ', book: ' Meditations ', author: ' Marcus Aurelius ' });
const shortExact = 'What does this quote mean, and how does it connect to a few other quotes in these notes? "The obstacle becomes the way." — Meditations, Marcus Aurelius';
expect('question: exact template and collapsed quote/source whitespace', short === shortExact, JSON.stringify(short));
expect('question: missing author leaves only the book title', build({ quote: 'A quote.', book: 'Meditations', author: '' }) === shortExact.replace('The obstacle becomes the way.', 'A quote.').replace(', Marcus Aurelius', ''));
expect('question: missing book leaves only the author, without a dangling comma', build({ quote: 'A quote.', book: '', author: 'Marcus Aurelius' }) === shortExact.replace('The obstacle becomes the way.', 'A quote.').replace('Meditations, ', ''));
expect('question: missing book and author omits the entire source suffix', build({ quote: 'A quote.', book: '', author: '' }) === shortExact.replace('The obstacle becomes the way.', 'A quote.').replace(' — Meditations, Marcus Aurelius', ''));

const longWords = Array.from({ length: 180 }, (_, i) => `word${i}`);
const long = build({ quote: longWords.join('   \n'), book: 'Meditations', author: 'Marcus Aurelius' });
const lastQuotedWord = (/(\w+)…" — Meditations, Marcus Aurelius$/.exec(long) || [])[1] || '';
expect('question: a long quote is truncated at a complete word with an ellipsis before the closing quote', !!lastQuotedWord && longWords.includes(lastQuotedWord) && !long.includes('word179'), `${long.length} chars, tail ${JSON.stringify(long.slice(-90))}`);
expect('question: normalized result is within LIMITS.maxMessageChars', !!long && long.length <= L.LIMITS.maxMessageChars && L.cleanText(long) === long, `${long.length}/${L.LIMITS.maxMessageChars}`);
const labelled = build({ quote: 'one two three four five six seven eight nine ten', book: 'Meditations', author: 'Marcus Aurelius' });
expect('label: quote-analysis chats use the first five quote words, not the generic stem or an ellipsis', H.labelFromQuestion(labelled) === 'One two three four five', H.labelFromQuestion(labelled));
expect('label: ordinary questions use the same five-word rule without an ellipsis', H.labelFromQuestion('What is the nature of true courage and resilience?') === 'What is the nature of');

// WB-113(c)/(d): the same model response carries hidden metadata, never visible marker text.
const extractTitle = typeof C.extractResponseTitle === 'function' ? C.extractResponseTitle : (reply) => ({ reply, title: '' });
const markedReply = 'A connected reading.\n[[TITLE: Obstacle Into Way]]';
const extractedTitle = extractTitle(markedReply);
const shapedTitle = C.shapeResponse({ ok: true, kind: 'notes', reply: markedReply });
expect('WB-113(d): a final marker yields its clean title and is absent from the reply', extractedTitle.title === 'Obstacle Into Way'
  && extractedTitle.reply === 'A connected reading.' && shapedTitle.title === 'Obstacle Into Way'
  && shapedTitle.reply === 'A connected reading.' && !shapedTitle.reply.includes('[[TITLE'));
const malformedTitle = C.shapeResponse({ ok: true, kind: 'notes', reply: 'Before [[TITLE: broken\nAfter' });
const longTitle = C.shapeResponse({ ok: true, kind: 'notes', reply: 'Answer\n[[TITLE: one two three four five six]]' });
const noTitle = C.shapeResponse({ ok: true, kind: 'notes', reply: 'Plain answer' });
const setTitle = C.shapeResponse({ ok: true, kind: 'set', reply: 'Set answer\n[[TITLE: Should Not Surface]]' });
expect('WB-113(c): malformed/long markers are stripped, only clean 1-5 word notes titles survive', !malformedTitle.reply.includes('[[TITLE')
  && malformedTitle.reply.includes('After') && !Object.hasOwn(longTitle, 'title') && !longTitle.reply.includes('[[TITLE')
  && !Object.hasOwn(noTitle, 'title') && !Object.hasOwn(setTitle, 'title') && !setTitle.reply.includes('[[TITLE'));

// ---------------------------------------------------------------- feed-only markup --------------------------------------------
const rawLibrary = { books: [{ id: 'meditations', title: 'Meditations', author: 'Marcus Aurelius', toc_page: 1, notes: [
  { id: 'q1', kind: 'quote', text: 'The obstacle becomes the way.' },
  { id: 'n1', kind: 'note', text: 'Blake’s own note.' },
  ...Array.from({ length: 10 }, (_, i) => ({ id: `n${i + 2}`, kind: 'note', text: `Blake’s own note ${i + 2}.` })),
] }] };
const library = M.normalizeLibrary(rawLibrary);
const book = library.books[0];
const quote = book.notes[0];
const ownNote = book.notes[1];
const feedQuoteHtml = M.renderItem(book, quote, { credit: true, thumb: true });
const feedNoteHtml = M.renderItem(book, ownNote, { credit: true, thumb: true });
const bookQuoteHtml = M.renderItem(book, quote);
const bookPageHtml = M.renderBook(library, book);
const askQuoteHtml = '<button type="button" class="zp-btn zp-quote-ask" data-act="ask-quote" data-book="meditations" data-note="q1">What does this mean?</button>';
const creditHtml = '<button type="button" class="zp-credit" data-act="open" data-book="meditations" data-note="q1"><span class="zp-credit-title">Meditations</span><span class="zp-credit-author">Marcus Aurelius</span></button>';
const expectedWithoutAsk = `<li class="zp-item zp-item--quote zp-item--thumb" data-note-id="q1"><div class="zp-feed-body"><div class="zp-feed-flow"><p class="zp-text">The obstacle becomes the way.</p></div>${M.renderFeedThumb(book)}</div>${creditHtml}</li>`;
expect('markup: a Feed quote has exactly one Ask button with the exact visible label as its accessible name', (feedQuoteHtml.match(/data-act="ask-quote"/g) || []).length === 1
  && feedQuoteHtml.includes(askQuoteHtml) && !feedQuoteHtml.includes('aria-label="Ask what this quote means"'));
expect('markup: body, direct-child credit and direct-child Ask button are the complete Feed card structure', feedQuoteHtml.replace(askQuoteHtml, '') === expectedWithoutAsk
  && feedQuoteHtml === expectedWithoutAsk.replace('</li>', `${askQuoteHtml}</li>`) && !feedQuoteHtml.includes('zp-credit-row'));
expect('markup: Blake’s own notes and session-line-style items have no Ask button; book-page quotes have exactly one', !feedNoteHtml.includes('data-act="ask-quote"')
  && !M.renderItem(book, ownNote).includes('data-act="ask-quote"')
  && !M.renderItem(book, { id: 'q1-line', text: 'Session line.' }).includes('data-act="ask-quote"')
  && (bookQuoteHtml.match(/data-act="ask-quote"/g) || []).length === 1
  && (bookPageHtml.match(/data-act="ask-quote"/g) || []).length === 1);
const chatCss = fs.readFileSync(path.join(ROOT, 'shared/zp-chat-ui.css'), 'utf8');
const quoteAskCss = (chatCss.match(/\.zp \.zp-quote-ask\s*\{([^}]*)\}/s) || [])[1] || '';
expect('style: the compact Ask button has its own row, pill styling and desktop grid placement without zp-credit-row', !chatCss.includes('zp-credit-row')
  && /display:\s*flex/.test(quoteAskCss) && /width:\s*fit-content/.test(quoteAskCss) && /min-height:\s*40px/.test(quoteAskCss)
  && /padding:\s*6px 16px/.test(quoteAskCss) && /border:\s*1px solid rgba\(42,34,29,\.28\)/.test(quoteAskCss) && /border-radius:\s*999px/.test(quoteAskCss)
  && /@media\s*\(min-width:\s*701px\)\s*\{\s*\.zp \.zp-item--thumb\s*>\s*\.zp-quote-ask\s*\{[^}]*grid-column:\s*2;[^}]*justify-self:\s*start;/s.test(chatCss)
  && /\.zp-quote-ask:hover[^}]*background:\s*rgba\(42,34,29,\.11\)[^}]*border-color:\s*var\(--zp-accent\)/s.test(chatCss) && /\.zp-quote-ask:focus-visible/s.test(chatCss));

// ---------------------------------------------------------------- minimal real-DOM behavior stub -------------------------------
class TextNode {
  constructor(text) { this.nodeType = 3; this.data = String(text); this.parentNode = null; }
  get textContent() { return this.data; }
}
const decode = (s) => String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const dataKey = (k) => k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
class El {
  constructor(tag, doc) {
    this.nodeType = 1; this.tagName = String(tag).toUpperCase(); this.ownerDocument = doc; this.childNodes = []; this.parentNode = null;
    this.attrs = {}; this.dataset = {}; this.className = ''; this.id = ''; this.hidden = false; this.disabled = false; this.value = '';
    this.scrollTop = 0; this.scrollHeight = 0; this.offsetTop = 0; this.listeners = {};
    this.style = { props: {}, setProperty: (k, v) => { this.style.props[k] = v; } };
  }
  get firstChild() { return this.childNodes[0] || null; }
  get firstElementChild() { return this.children[0] || null; }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get isConnected() { return true; }
  get classList() { return { contains: (c) => this.className.split(/\s+/).includes(c), add: (c) => { if (!this.classList.contains(c)) this.className = (this.className + ' ' + c).trim(); } }; }
  appendChild(n) { if (n.parentNode) n.parentNode.removeChild(n); n.parentNode = this; this.childNodes.push(n); this.scrollHeight = this.childNodes.length * 100; return n; }
  append(...ns) { for (const n of ns) this.appendChild(n); }
  insertBefore(n, before) { if (n.parentNode) n.parentNode.removeChild(n); const i = before ? this.childNodes.indexOf(before) : -1; n.parentNode = this; if (i < 0) this.childNodes.push(n); else this.childNodes.splice(i, 0, n); return n; }
  removeChild(n) { const i = this.childNodes.indexOf(n); if (i < 0) throw new Error('removeChild: not a child'); this.childNodes.splice(i, 1); n.parentNode = null; return n; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'class') this.className = String(v); if (k === 'id') this.id = String(v); if (k.startsWith('data-')) this.dataset[dataKey(k)] = String(v); if (k === 'hidden') this.hidden = true; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
  removeEventListener(t, f) { const a = this.listeners[t] || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); }
  focus() { this.ownerDocument.activeElement = this; }
  blur() { if (this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = null; }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(v) { for (const n of this.childNodes) n.parentNode = null; this.childNodes = []; if (v !== '' && v != null) this.appendChild(new TextNode(v)); }
  set innerHTML(v) { for (const n of this.childNodes) n.parentNode = null; this.childNodes = []; parseHtml(this, String(v)); }
  get innerHTML() { return ''; }
  insertAdjacentHTML(where, html) { if (where !== 'beforeend') throw new Error('stub supports beforeend only'); const temp = new El('div', this.ownerDocument); temp.innerHTML = html; for (const n of [...temp.childNodes]) this.appendChild(n); }
  matches(selector) { return matches(this, selector); }
  closest(selector) { for (let n = this; n && n.nodeType === 1; n = n.parentNode) if (matches(n, selector)) return n; return null; }
  querySelector(selector) { return descendants(this).find((n) => matches(n, selector)) || null; }
  click() {
    const ev = { target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    this.ownerDocument.fireCapture('click', ev);
    const path = []; for (let n = this; n; n = n.parentNode) path.push(n);
    for (const n of path) for (const f of [...(n.listeners.click || [])]) f(ev);
  }
}
const descendants = (root) => root.childNodes.flatMap((n) => n.nodeType === 1 ? [n, ...descendants(n)] : []);
const byClass = (root, c) => descendants(root).filter((n) => n.classList.contains(c));
const parseHtml = (root, html) => {
  const voidTags = new Set(['input', 'img', 'br', 'meta', 'link', 'hr']);
  let cur = root;
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/g)) {
    if (m[4] !== undefined) { if (m[4]) cur.appendChild(new TextNode(decode(m[4]))); continue; }
    const tag = m[2].toLowerCase();
    if (m[1]) { if (cur !== root && cur.tagName === tag.toUpperCase()) cur = cur.parentNode; continue; }
    const n = new El(tag, root.ownerDocument);
    for (const a of m[3].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) n.setAttribute(a[1], decode(a[2] ?? ''));
    cur.appendChild(n);
    if (!voidTags.has(tag) && !m[0].endsWith('/>')) cur = n;
  }
};
function matches(n, selector) {
  return selector.split(',').some((raw) => {
    let s = raw.trim();
    if (!s) return false;
    if (s.includes(':not(')) {
      const excluded = /\.([\w-]+)/.exec(s.slice(s.indexOf(':not(')))?.[1];
      s = s.slice(0, s.indexOf(':not('));
      if (excluded && n.classList.contains(excluded)) return false;
    }
    const attrs = [...s.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)];
    s = s.replace(/\[[^\]]+\]/g, '');
    const classes = [...s.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
    const tag = (/^[a-zA-Z][\w-]*/.exec(s) || [])[0];
    return (!tag || n.tagName === tag.toUpperCase()) && classes.every((c) => n.classList.contains(c))
      && attrs.every(([, k, v]) => k in n.attrs && (v === undefined || n.attrs[k] === v));
  });
}
function makeDoc() {
  const doc = { nodeType: 9, activeElement: null, listeners: {}, defaultView: {} };
  doc.createElement = (tag) => new El(tag, doc);
  doc.createTextNode = (text) => new TextNode(text);
  doc.head = new El('head', doc); doc.body = new El('body', doc);
  doc.getElementById = (id) => [doc.head, doc.body].flatMap(descendants).find((n) => n.id === id) || null;
  doc.querySelector = (selector) => [doc.head, doc.body].flatMap(descendants).find((n) => matches(n, selector)) || null;
  doc.addEventListener = (t, f) => { (doc.listeners[t] ||= []).push(f); };
  doc.removeEventListener = (t, f) => { const a = doc.listeners[t] || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); };
  doc.fireCapture = (t, ev) => { for (const f of [...(doc.listeners[t] || [])]) f(ev); };
  return doc;
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
async function waitFor(fn) { for (let i = 0; i < 100; i++) { if (fn()) return true; await tick(); } return fn(); }

async function behavior() {
  const doc = makeDoc();
  globalThis.document = doc;
  delete globalThis.localStorage;
  const root = doc.createElement('main');
  doc.body.appendChild(root);
  const chatCalls = [];
  const answer = { kind: 'notes', reply: 'A connected reading.', sources: [], contact: null };
  const fetchImpl = async (url, init = {}) => {
    if (url === '/lib') return { ok: true, status: 200, json: async () => rawLibrary };
    if (url === C.CHAT_API.path) {
      chatCalls.push({ url, init, body: JSON.parse(init.body) });
      return { status: 200, headers: { get: () => null }, text: async () => JSON.stringify(answer) };
    }
    throw new Error('unexpected request: ' + url);
  };
  let chatHandle = null;
  let releaseChat = null;
  const chatReady = new Promise((resolve) => { releaseChat = () => resolve(chatHandle); });
  const app = M.mountZunigaPhilosophy(root, {
    fullUrl: '/lib', metaUrl: false, fetch: fetchImpl, hash: false,
    scroller: { scrollTo() {}, scrollBy() {} },
    mountAsk(host) { chatHandle = UI.mount(host, { header: false, layout: 'bar', fetch: fetchImpl }); return chatReady; },
  });
  await app.ready;
  const askButton = descendants(root).find((n) => n.dataset.act === 'ask-quote');
  expect('behavior: Feed renders a tappable Ask button on the quote only', !!askButton && descendants(root).filter((n) => n.dataset.act === 'ask-quote').length === 1,
    `button=${!!askButton}, count=${descendants(root).filter((n) => n.dataset.act === 'ask-quote').length}, nodes=${descendants(root).filter((n) => n.dataset.act === 'ask-quote').map((n) => `${n.tagName}:${n.dataset.book}/${n.dataset.note}`).join('|')}`);
  if (!askButton) {
    expect('behavior: Ask button switches views and submits a fresh thread', false, 'Feed Ask button is absent');
    app.unmount();
    delete globalThis.document;
    return;
  }
  askButton.click();
  expect('behavior: tapping Ask switches through go() to the Ask view and mounts it lazily', !!root.querySelector('.zp-ask')
    && !!descendants(root).find((n) => n.dataset.view === 'ask' && n.attrs['aria-current'] === 'page'));
  await tick();
  expect('behavior: submission waits for the pending mountAsk handle', chatCalls.length === 0 && !!chatHandle);
  releaseChat();
  const submitted = await waitFor(() => chatCalls.length === 1);
  const expected = build({ quote: quote.text, book: book.title, author: book.author });
  expect('behavior: the pending handle submits the exact quote question through the existing /api/zp-chat path', submitted
    && chatCalls[0].url === C.CHAT_API.path && chatCalls[0].body.message === expected);
  expect('behavior: the first quote question starts with empty history', submitted && chatCalls[0].body.history.length === 0);
  await waitFor(() => byClass(root, 'zpc-history-open').length === 1);

  const feedTab = descendants(root).find((n) => n.dataset.act === 'view' && n.dataset.view === 'feed');
  if (feedTab) feedTab.click();
  await app.ready;
  const secondAsk = descendants(root).find((n) => n.dataset.act === 'ask-quote');
  if (secondAsk) secondAsk.click();
  const secondSubmitted = await waitFor(() => chatCalls.length === 2);
  expect('behavior: a second quote tap resets the prior answer and sends a NEW thread, never follow-up history', secondSubmitted
    && chatCalls[1].body.history.length === 0 && byClass(root, 'zpc-msg--user').length === 1 && byClass(root, 'zpc-msg--user')[0].textContent === expected);
  await waitFor(() => byClass(root, 'zpc-history-open').length === 2);
  expect('behavior: the saved sidebar has two quote-labelled conversations after two taps', byClass(root, 'zpc-history-open').length === 2
    && byClass(root, 'zpc-history-open').every((b) => b.textContent === 'The obstacle becomes the way'));
  expect('behavior: no endpoint other than the existing library and chat paths was called', chatCalls.every((c) => c.url === C.CHAT_API.path));
  app.unmount();
  await tick();
  delete globalThis.document;
}

try {
  await behavior();
  const sources = ['shared/zp-chat-history.js', 'shared/zp-chat-ui.js', 'zp-member/notes/app/zuniga-philosophy.js']
    .map((p) => fs.readFileSync(path.join(ROOT, p), 'utf8')).join('\n');
  expect('isolation: no window.__*/globalThis.__* global was added', !/window\.__|globalThis\.__/.test(sources));
} catch (e) {
  expect('behavior: DOM click flow completes without an exception', false, String(e && e.stack || e).split('\n')[0]);
  try { delete globalThis.document; } catch { /* process is exiting */ }
}
finish();
