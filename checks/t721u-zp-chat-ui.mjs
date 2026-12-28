#!/usr/bin/env node
// t721u-zp-chat-ui: the ZP notes chat PANEL (shared/zp-chat-ui.js), proven by behaviour in Node. NO network, no browser.
// A minimal DOM stub (below; checks/lib.mjs stubDom is canvas-only, so it does not fit) lets mount() really run: every
// fetch is a stub. Its innerHTML / outerHTML / insertAdjacentHTML THROW, so any HTML insertion fails the run.
// Sections:
//   (a) reply -> view model: kinds set / notes / none / denied / rate / invalid / unavailable, network / timeout / non-JSON
//   (b) request(): path + method + JSON from the contract, history trimmed to LIMITS.maxHistoryTurns, timeout, throw, non-JSON
//   (c) mounted panel: notes -> sources line, no contact; none -> mailto contact; failures -> calm line + contact, input back on;
//       rate -> retry line, Retry-After honoured; an HTML-looking reply makes no element
//   (d) enabled:false -> no-op; unmount aborts the request, removes every listener, empties el, draws nothing after
//   (e) history never exceeds the backend limit through the panel
//   (f) suggestions are answerable (set answer on the fixture, or covered by the REAL notes; booleans only are printed)
//   (g) one value, one file: endpoint path, contact email, max message length, gold: every hit listed as file:line
//   (h) static: page is thin (one mount line), no window.__ name, no third-party URL, no HTML sinks, typography stacks
// Usage: node checks/t721u-zp-chat-ui.mjs [root]      (exit 0 = PASS, 1 = FAIL). T721U_ROOT=<dir> runs against another tree.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || process.env.T721U_ROOT || path.resolve(HERE, '..'));
const REAL_NOTES = process.env.ZP_NOTES_SOURCE || '/workspace/website/zuniga-philosophy-notes/data/books.clean.json';
const FIXTURE = path.join(HERE, 'fixtures', 'zp-chat-notes.fixture.json');

let pass = 0;
const failures = [];
function expect(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); }
  else { failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`); }
}
const finish = () => {
  console.log(`\n${failures.length ? 'FAIL' : 'PASS'} t721u-zp-chat-ui: ${pass} passed, ${failures.length} failed`);
  process.exit(failures.length ? 1 : 0);
};

const rel = (p) => pathToFileURL(path.join(ROOT, p)).href;
let UI, C, P, L, G;
try {
  UI = await import(rel('shared/zp-chat-ui.js'));
  C = await import(rel('shared/zp-chat-contract.js'));
  P = await import(rel('shared/zp-chat-persona.js'));
  L = await import(rel('shared/zp-chat-limits.js'));
  G = await import(rel('shared/site-gold.js'));
  for (const f of ['zp-chat/index.html', 'shared/zp-chat-ui.css']) if (!fs.existsSync(path.join(ROOT, f))) throw new Error(f + ' missing');
} catch (e) {
  expect('modules present (shared/zp-chat-ui.js + .css, shared/site-gold.js, zp-chat/index.html)', false, String(e.message).split('\n')[0]);
  finish();
}
expect('modules present (shared/zp-chat-ui.js + .css, shared/site-gold.js, zp-chat/index.html)', true);
const { ZP_CHAT_UI, mount, toViewModel, request, trimHistory, parseRetryAfter } = UI;
const { CHAT_API } = C;
const { PERSONA } = P;
const { LIMITS } = L;
const EMAIL = PERSONA.contactEmail;

// ---------------------------------------------------------------- minimal DOM stub ----------------------------------------
let listenerCount = 0;
class Text { constructor(t) { this.nodeType = 3; this.data = String(t); this.parentNode = null; } get textContent() { return this.data; } }
class El {
  constructor(tag, doc) {
    this.nodeType = 1; this.tagName = tag.toUpperCase(); this.ownerDocument = doc; this.childNodes = []; this.parentNode = null;
    this.attrs = {}; this.className = ''; this.hidden = false; this.disabled = false; this.value = '';
    this.scrollTop = 0; this.scrollHeight = 0; this.listeners = {};
    this.style = { props: {}, setProperty: (k, v) => { this.style.props[k] = v; } };
  }
  get firstChild() { return this.childNodes[0] || null; }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  appendChild(n) { if (n.parentNode) n.parentNode.removeChild(n); n.parentNode = this; this.childNodes.push(n); this.scrollHeight = this.childNodes.length * 100; return n; }
  removeChild(n) { const i = this.childNodes.indexOf(n); if (i < 0) throw new Error('removeChild: not a child'); this.childNodes.splice(i, 1); n.parentNode = null; return n; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(v) { for (const n of this.childNodes) n.parentNode = null; this.childNodes = []; if (v !== '' && v != null) this.appendChild(new Text(v)); }
  set innerHTML(_) { throw new Error('innerHTML used'); }
  get innerHTML() { throw new Error('innerHTML read'); }
  set outerHTML(_) { throw new Error('outerHTML used'); }
  insertAdjacentHTML() { throw new Error('insertAdjacentHTML used'); }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); listenerCount++; }
  removeEventListener(t, f) { const a = this.listeners[t] || []; const i = a.indexOf(f); if (i >= 0) { a.splice(i, 1); listenerCount--; } }
  fire(t, ev = {}) { for (const f of [...(this.listeners[t] || [])]) f({ preventDefault() { }, ...ev }); }
  focus() { this.ownerDocument.activeElement = this; }
  blur() { if (this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = null; }
}
const makeDoc = () => { const doc = { activeElement: null }; doc.createElement = (t) => new El(t, doc); doc.createTextNode = (t) => new Text(t); return doc; };
const all = (n) => (n.nodeType === 1 ? [n, ...n.childNodes.flatMap(all)] : []);
const byClass = (root, c) => all(root).filter((n) => n.className.split(/\s+/).includes(c));
const one = (root, c) => byClass(root, c)[0];
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

// t737u: the suggested questions are FETCHED (GET SUGGEST_API.path) on every mount. Invented stub sets (never real notes).
const SUGGESTED_A = ['What do the notes say about lanterns?', 'What does Ada Fenwick say about rivers?', 'What do the notes say about The Glass River?'];
const SUGGESTED_B = ['What do the notes say about copper bells?', 'What do the notes say about salt bridges?', 'What does Ada Fenwick say about tides?'];
const suggestJson = (list) => ({ json: { ok: true, suggestions: list.map((q) => ({ q })) } });

// fetch stub: canned Response-like objects; records every chat call in f.calls and every suggestions GET in f.suggestCalls.
// suggestHandler (t737u): the canned answer of the suggestions endpoint (default: SUGGESTED_A).
function cannedFetch(handler, suggestHandler = () => suggestJson(SUGGESTED_A)) {
  const calls = [];
  const suggestCalls = [];
  const f = async (url, init) => {
    if (url === C.SUGGEST_API.path) {
      suggestCalls.push({ url, init });
      const r = await suggestHandler(suggestCalls.length, init);
      if (r instanceof Error) throw r;
      return { status: r.status || 200, headers: { get: () => null }, text: async () => (typeof r.raw === 'string' ? r.raw : JSON.stringify(r.json)) };
    }
    calls.push({ url, init, body: JSON.parse(init.body) });
    const r = await handler(calls[calls.length - 1], init);
    if (r instanceof Error) throw r;
    const headers = new Map(Object.entries(r.headers || {}));
    return { status: r.status || 200, headers: { get: (k) => headers.get(k.toLowerCase()) ?? null }, text: async () => (typeof r.raw === 'string' ? r.raw : JSON.stringify(r.json)) };
  };
  f.calls = calls;
  f.suggestCalls = suggestCalls;
  return f;
}
const resp = (kind, reply, extra = {}) => ({ ok: ['set', 'notes', 'none'].includes(kind), kind, reply, sources: [], contact: null, ...extra });

// ---------------------------------------------------------------- (a) view model -------------------------------------------
{
  const notes = toViewModel({ status: 200, body: resp('notes', 'Habits compound.', { sources: [{ id: 'x1', book: 'Atomic Habits', author: 'James Clear' }, { id: 'x2', book: 'Atomic Habits', author: 'James Clear' }, { id: 'x3', book: 'Meditations', author: 'Marcus Aurelius' }] }) });
  expect('(a) notes -> sources line "From: Book, Author" (each book once), contact absent, kept in history',
    notes.sourcesLine === `${ZP_CHAT_UI.sourcesPrefix}Atomic Habits, James Clear; Meditations, Marcus Aurelius` && notes.contact === null && notes.keep && !notes.failed, JSON.stringify(notes));
  const set = toViewModel({ status: 200, body: resp('set', 'You are welcome.') });
  expect('(a) set -> reply, no sources, no contact', set.reply === 'You are welcome.' && set.sourcesLine === '' && set.contact === null && set.keep);
  const none = toViewModel({ status: 200, body: resp('none', 'Not in the notes.', { contact: EMAIL }) });
  expect('(a) none -> reply + contact email', none.kind === 'none' && none.contact === EMAIL && none.reply === 'Not in the notes.');
  const noneNull = toViewModel({ status: 200, body: resp('none', 'Not in the notes.') });
  expect('(a) none with contact missing still shows the contact (persona email)', noneNull.contact === EMAIL);
  const denied = toViewModel({ status: 403, body: resp('denied', 'Closed.', { contact: EMAIL }) });
  expect('(a) denied -> calm denial + contact, not kept', denied.contact === EMAIL && denied.reply === 'Closed.' && !denied.keep);
  const rate = toViewModel({ status: 429, body: resp('rate', 'Slow down.'), retryAfter: '7' });
  expect('(a) rate -> retry reply, Retry-After 7 s read, no contact', rate.retryAfterS === 7 && rate.contact === null && !rate.keep);
  expect('(a) Retry-After as an HTTP date is read', parseRetryAfter(new Date(Date.UTC(2026, 0, 1, 0, 0, 30)).toUTCString(), Date.UTC(2026, 0, 1)) === 30);
  const invalid = toViewModel({ status: 400, body: resp('invalid', 'Could not read that.') });
  expect('(a) invalid -> the reply, no contact', invalid.reply === 'Could not read that.' && invalid.contact === null);
  const unav = toViewModel({ status: 503, body: resp('unavailable', 'Not now.', { contact: EMAIL }) });
  expect('(a) unavailable -> calm line + contact', unav.failed && unav.contact === EMAIL);
  for (const error of ['network', 'timeout', 'json', 'aborted']) {
    const vm = toViewModel({ error });
    expect(`(a) ${error} -> calm line (PERSONA.copy.unavailable) + contact, no raw error`, vm.kind === 'unavailable' && vm.reply === PERSONA.copy.unavailable && vm.contact === EMAIL && !vm.reply.includes(error));
  }
  const odd = toViewModel({ status: 200, body: { kind: 'weird', reply: 'Error: at foo (x.js:1)' } });
  expect('(a) a body that is not the contract -> calm line + contact (never shows it)', odd.kind === 'unavailable' && !odd.reply.includes('x.js'));
  const badMail = toViewModel({ status: 200, body: resp('none', 'n', { contact: 'javascript:alert(1)' }) });
  expect('(a) a contact that is not an email falls back to the persona email', badMail.contact === EMAIL);
  const long = toViewModel({ status: 200, body: resp('notes', 'x'.repeat(LIMITS.maxReplyChars + 50)) });
  expect('(a) reply clipped to LIMITS.maxReplyChars', long.reply.length === LIMITS.maxReplyChars);
}

// ---------------------------------------------------------------- (b) request -----------------------------------------------
{
  const f = cannedFetch(() => ({ json: resp('set', 'ok') }));
  const hist = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 't' + i }));
  const out = await request('hello', hist, { fetchImpl: f });
  const c = f.calls[0];
  expect('(b) fetch(CHAT_API.path, {method: CHAT_API.method}) with a JSON content type', c.url === CHAT_API.path && c.init.method === CHAT_API.method && c.init.headers['content-type'] === 'application/json', `${c.url} ${c.init.method}`);
  expect('(b) body is {message, history}; history trimmed to LIMITS.maxHistoryTurns (most recent kept)',
    c.body.message === 'hello' && c.body.history.length === LIMITS.maxHistoryTurns && c.body.history.at(-1).content === 't19', JSON.stringify(c.body.history.map((h) => h.content)));
  expect('(b) a good response returns {status, body}', out.status === 200 && out.body.kind === 'set');
  const thrown = await request('q', [], { fetchImpl: cannedFetch(() => new TypeError('Failed to fetch')) });
  expect('(b) fetch throws -> {error:"network"}', thrown.error === 'network');
  const notJson = await request('q', [], { fetchImpl: cannedFetch(() => ({ status: 500, raw: '<html>Internal Server Error at Object.<anonymous></html>' })) });
  expect('(b) non-JSON body -> {error:"json"}', notJson.error === 'json');
  const hang = (url, init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
  const t0 = Date.now();
  const timed = await request('q', [], { fetchImpl: hang, timeoutMs: 40 });
  expect('(b) timeout via AbortController -> {error:"timeout"}', timed.error === 'timeout' && Date.now() - t0 < 2000);
  expect('(b) client timeout is a ZP_CHAT_UI tunable (about 30 s)', ZP_CHAT_UI.timeoutMs >= 20000 && ZP_CHAT_UI.timeoutMs <= 40000, String(ZP_CHAT_UI.timeoutMs));
  expect('(b) trimHistory drops junk turns and keeps the last N', trimHistory([{ role: 'system', content: 'x' }, null, { role: 'user', content: 'a' }], 6).length === 1 && trimHistory(hist).length === LIMITS.maxHistoryTurns);
}

// ---------------------------------------------------------------- (c) mounted panel ------------------------------------------
async function mounted(handler, opts = {}, suggestHandler) {
  const doc = makeDoc();
  const el = doc.createElement('main');
  const f = cannedFetch(handler, suggestHandler);
  const h = mount(el, { fetch: f, ...opts });
  if (h && h.suggestionsReady) await h.suggestionsReady;   // t737u: this visit's suggestions are fetched, then drawn
  return { doc, el, f, h, input: one(el, 'zpc-input'), send: one(el, 'zpc-send'), form: one(el, 'zpc-form'), list: one(el, 'zpc-list') };
}
const lastLib = (el) => byClass(el, 'zpc-msg--lib').at(-1);
{
  const m = await mounted((c) => {
    const q = c.body.message;
    if (q.includes('habits')) return { json: resp('notes', 'Small habits compound.', { sources: [{ id: 'a', book: 'Atomic Habits', author: 'James Clear' }] }) };
    if (q.includes('weather')) return { json: resp('none', "That isn't in the notes.", { contact: EMAIL }) };
    if (q.includes('denied')) return { status: 403, json: resp('denied', 'The notes are not open right now.', { contact: EMAIL }) };
    if (q.includes('xss')) return { json: resp('notes', '<img src=x onerror=alert(1)><script>alert(2)</script>') };
    if (q.includes('500')) return { status: 500, raw: 'Error: boom\n    at handler (functions/api/zp-chat.js:12:3)' };
    if (q.includes('offline')) return new TypeError('Failed to fetch');
    if (q.includes('invalid')) return { status: 400, json: resp('invalid', 'That question could not be read.') };
    if (q.includes('unav')) return { status: 503, json: resp('unavailable', 'Not available.', { contact: EMAIL }) };
    return { json: resp('set', 'Hello.') };
  });
  const { el, input, form, h } = m;
  expect('(c) mount builds the title, Back link, one tab, list (aria-live polite), labelled input, send button',
    one(el, 'zpc-title')?.textContent === ZP_CHAT_UI.title && one(el, 'zpc-back')?.getAttribute('href') === ZP_CHAT_UI.backHref
    && byClass(el, 'zpc-tab').length === 1 && one(el, 'zpc-tab').textContent === ZP_CHAT_UI.tabs[0].label
    && m.list.getAttribute('aria-live') === 'polite' && all(el).some((n) => n.tagName === 'LABEL' && n.getAttribute('for') === input.getAttribute('id')) && !!m.send);
  // t737u TIGHT MC (Blake t738u: suggestions generated from the notes, random per visit): the 3 buttons are exactly what the
  // suggestions endpoint returned for this mount (was: the 3 strings typed in ZP_CHAT_UI.suggestions, now removed).
  expect('(c) opening librarian line (PERSONA.copy.greeting) + the 3 tappable suggestions the endpoint returned',
    lastLib(el)?.textContent === PERSONA.copy.greeting && byClass(el, 'zpc-suggestion').map((b) => b.textContent).join('|') === SUGGESTED_A.join('|') && m.f.suggestCalls.length === 1);
  expect('(c) input maxlength is LIMITS.maxMessageChars (read, not typed)', input.getAttribute('maxlength') === String(LIMITS.maxMessageChars));
  // t727u (Blake t727u/t728u): the colours are the light theme's (shared/zp-theme.js, installTheme); the panel root sets no inline colour
  expect('(c) no inline colour on the panel root (t727u: the theme owns the light tokens, not site-gold)', Object.keys(one(el, 'zpc').style.props).length === 0);

  // send via Enter / submit; disabled while waiting
  input.value = 'what about habits?';
  form.fire('submit');
  expect('(c) while waiting: input + button disabled, typing line shown', input.disabled && m.send.disabled && !!one(el, 'zpc-typing'));
  await tick(5);
  let lib = lastLib(el);
  expect('(c) notes -> reply bubble, sources line, NO contact', lib.getAttribute('data-kind') === 'notes' && one(lib, 'zpc-reply').textContent === 'Small habits compound.'
    && one(lib, 'zpc-sources')?.textContent === `${ZP_CHAT_UI.sourcesPrefix}Atomic Habits, James Clear` && !one(lib, 'zpc-contact-link'));
  expect('(c) after the reply: input re-enabled, cleared, typing gone, suggestions gone', !input.disabled && input.value === '' && !one(el, 'zpc-typing') && !one(el, 'zpc-suggest'));

  await h.ask('what is the weather?');
  lib = lastLib(el);
  const a = one(lib, 'zpc-contact-link');
  expect('(c) none -> reply + a mailto: link to the contact', lib.getAttribute('data-kind') === 'none' && a && a.tagName === 'A' && a.getAttribute('href') === 'mailto:' + EMAIL && a.textContent === `${ZP_CHAT_UI.contactLabel}: ${EMAIL}` && !one(lib, 'zpc-sources'));
  await h.ask('denied please');
  expect('(c) denied -> calm denial + mailto', lastLib(el).getAttribute('data-kind') === 'denied' && one(lastLib(el), 'zpc-contact-link')?.getAttribute('href') === 'mailto:' + EMAIL);
  await h.ask('invalid?');
  expect('(c) invalid -> the reply, no contact', lastLib(el).getAttribute('data-kind') === 'invalid' && !one(lastLib(el), 'zpc-contact-link'));
  for (const [q, label] of [['500 please', '500 with a non-JSON stack'], ['offline now', 'fetch throws'], ['unav', '503 unavailable']]) {
    await h.ask(q);
    lib = lastLib(el);
    const text = lib.textContent;
    expect(`(c) ${label} -> calm line + mailto, no raw error, input back on`, lib.getAttribute('data-kind') === 'unavailable' && one(lib, 'zpc-contact-link')?.getAttribute('href') === 'mailto:' + EMAIL
      && !/Error|at handler|zp-chat\.js|TypeError|Failed to fetch/.test(text) && !input.disabled, text);
  }
  const before = all(el).length;
  await h.ask('xss now');
  lib = lastLib(el);
  expect('(c) an HTML-looking reply is inserted as TEXT: no IMG / SCRIPT element anywhere, text equals the string',
    !all(el).some((n) => n.tagName === 'IMG' || n.tagName === 'SCRIPT') && one(lib, 'zpc-reply').textContent === '<img src=x onerror=alert(1)><script>alert(2)</script>'
    && one(lib, 'zpc-reply').childNodes.every((n) => n.nodeType === 3), `elements ${before} -> ${all(el).length}`);
  h.unmount();
}

// rate + Retry-After honoured (disabled until it passes; capped at maxRetryWaitS)
{
  const cfg = { ...ZP_CHAT_UI, maxRetryWaitS: 0.05 };   // 50 ms cap so the check is quick; the rule is the same code path
  const m = await mounted(() => ({ status: 429, headers: { 'retry-after': '1' }, json: resp('rate', PERSONA.copy.rate) }), { config: cfg });
  await m.h.ask('again?');
  const st = byClass(m.el, 'zpc-status').at(-1);
  expect('(c) rate -> retry reply + "ask again" line, input stays disabled for the Retry-After wait', lastLib(m.el).getAttribute('data-kind') === 'rate' && m.input.disabled && st && st.textContent === ZP_CHAT_UI.retryLater);
  await tick(120);
  expect('(c) rate -> input re-enabled after the (capped) wait', !m.input.disabled);
  m.h.unmount();
  const m2 = await mounted(() => ({ status: 429, headers: { 'retry-after': '1' }, json: resp('rate', PERSONA.copy.rate) }));
  await m2.h.ask('again?');
  expect('(c) Retry-After 1 -> "You can ask again in 1 seconds" line from ZP_CHAT_UI.retryIn', byClass(m2.el, 'zpc-status').at(-1)?.textContent === ZP_CHAT_UI.retryIn.replace('{s}', '1') && m2.input.disabled);
  await tick(1100);
  expect('(c) ... and the input comes back after 1 s', !m2.input.disabled);
  m2.h.unmount();
}

// ---------------------------------------------------------------- (d) enabled:false, unmount ---------------------------------
{
  const doc = makeDoc();
  const el = doc.createElement('main');
  const lc = listenerCount;
  const h = mount(el, { config: { ...ZP_CHAT_UI, enabled: false }, fetch: () => { throw new Error('no'); } });
  expect('(d) enabled:false -> mount adds nothing (no child, no listener), unmount is a no-op', el.childNodes.length === 0 && listenerCount === lc && h.mounted === false && h.unmount() === false);
  const hidden = mount(el, { config: { ...ZP_CHAT_UI, tabs: [{ id: 'ask', label: 'Ask the Notes', enabled: false }, { id: 'notes', label: 'Notes', enabled: true }] } });
  expect('(d) a tab with enabled:false is not rendered; a tab with no panel is not rendered', byClass(el, 'zpc-tab').length === 0 && !one(el, 'zpc-panel'));
  hidden.unmount();

  let signal = null;
  const lc2 = listenerCount;
  const m = await mounted((c, init) => { signal = init.signal; return new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted')))); });
  const added = listenerCount - lc2;
  m.h.ask('a slow question');
  await tick(5);
  const kids = m.el.childNodes.length;
  const r = m.h.unmount();
  await tick(5);
  expect('(d) unmount aborts the fetch in flight', signal && signal.aborted === true);
  expect('(d) unmount empties el and removes every listener it added', r === true && kids > 0 && m.el.childNodes.length === 0 && listenerCount === lc2 && added > 0, `added ${added}, left ${listenerCount - lc2}`);
  expect('(d) nothing is drawn after unmount; a second unmount is a no-op', m.el.childNodes.length === 0 && m.h.unmount() === false);
}

// ---------------------------------------------------------------- (e) history through the panel -------------------------------
{
  const m = await mounted(() => ({ json: resp('notes', 'Answer.') }));
  for (let i = 0; i < 12; i++) await m.h.ask('question ' + i);
  const lens = m.f.calls.map((c) => c.body.history.length);
  expect(`(e) history sent never exceeds LIMITS.maxHistoryTurns (${LIMITS.maxHistoryTurns}); lengths ${lens.join(',')}`, Math.max(...lens) === LIMITS.maxHistoryTurns && lens[0] === 0 && lens.every((n) => n <= LIMITS.maxHistoryTurns));
  const last = m.f.calls.at(-1).body.history;
  expect('(e) history is the most recent turns, user/assistant alternating', last.at(-1).role === 'assistant' && last.at(-2).content === 'question 10');
  m.h.unmount();
}

// ---------------------------------------------------------------- (f) suggestions are fetched, per visit ----------------------
// t737u TIGHT MC (Blake t738u: "random and shuffeld generated ones about the actual notes ... why would you ask it about cost").
// Was: each of the 3 typed ZP_CHAT_UI.suggestions is answerable. The typed list is gone; the pool is generated and verified
// against the notes at deploy time (checks/t737u-zp-chat-semantic.mjs + t737u-zp-chat-real.mjs prove that). Here: the UI shows
// EXACTLY what the endpoint returns, a new fetch per mount, nothing on failure, never a typed or cost question.
{
  const texts = (el) => byClass(el, 'zpc-suggestion').map((b) => b.textContent);
  const SUGG = await import(rel('shared/zp-chat-suggest.js'));
  expect('(f) ZP_CHAT_UI has no typed suggestions list', !('suggestions' in ZP_CHAT_UI));
  const code = fs.readFileSync(path.join(ROOT, 'shared/zp-chat-ui.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const qLiterals = [...code.matchAll(/'([^'\n]{8,}\?)'/g)].map((x) => x[1]);
  expect('(f) no question literal in the panel code (no hand-typed or generic suggestion)', qLiterals.length === 0, qLiterals.join(' | '));
  expect('(f) the old generic "How much does access cost?" is gone from the panel', !/How much does access cost/i.test(code));

  const a = await mounted(() => ({ json: resp('set', 'ok') }), {}, () => suggestJson(SUGGESTED_A));
  const b = await mounted(() => ({ json: resp('set', 'ok') }), {}, () => suggestJson(SUGGESTED_B));
  expect('(f) mount 1 renders exactly the endpoint answer (order kept, textContent)', texts(a.el).join('|') === SUGGESTED_A.join('|'));
  expect('(f) mount 2 with a different endpoint answer renders a different set', texts(b.el).join('|') === SUGGESTED_B.join('|') && texts(a.el).join('|') !== texts(b.el).join('|'));
  const sc = a.f.suggestCalls[0];
  expect('(f) one GET per mount to SUGGEST_API.path (contract), same-origin, no body', a.f.suggestCalls.length === 1 && sc.url === C.SUGGEST_API.path && sc.init.method === C.SUGGEST_API.method && sc.init.method === 'GET' && sc.init.body === undefined && sc.init.credentials === 'same-origin');
  a.h.unmount(); b.h.unmount();

  for (const [name, sh] of [
    ['empty list', () => suggestJson([])],
    ['HTTP 500', () => ({ status: 500, raw: 'Error: boom' })],
    ['HTTP 403 (gate)', () => ({ status: 403, json: { ok: true, suggestions: [] } })],
    ['non-JSON body', () => ({ raw: '<html>' })],
    ['ok:false body', () => ({ json: { ok: false, suggestions: [{ q: 'What is x?' }] } })],
    ['network error', () => new TypeError('Failed to fetch')],
  ]) {
    const m = await mounted(() => ({ json: resp('set', 'ok') }), {}, sh);
    expect(`(f) ${name} -> no suggestions block at all (no generic fallback), greeting still shown`, !one(m.el, 'zpc-suggest') && byClass(m.el, 'zpc-suggestion').length === 0 && lastLib(m.el)?.textContent === PERSONA.copy.greeting);
    m.h.unmount();
  }

  const html = await mounted(() => ({ json: resp('set', 'ok') }), {}, () => suggestJson(['<img src=x onerror=alert(1)>', 'What do the notes say about lanterns?']));
  expect('(f) a markup-looking suggestion is text only (no element made from it)', texts(html.el)[0] === '<img src=x onerror=alert(1)>' && !all(html.el).some((n) => n.tagName === 'IMG'));
  html.h.unmount();

  // a tapped fetched suggestion is asked as typed
  const tap = await mounted((c) => ({ json: resp('notes', 'From the notes: ' + c.body.message) }), {}, () => suggestJson(SUGGESTED_B));
  byClass(tap.el, 'zpc-suggestion')[1].fire('click');
  await tick(5);
  expect('(f) tapping a fetched suggestion asks exactly that question, then the block goes away', tap.f.calls.length === 1 && tap.f.calls[0].body.message === SUGGESTED_B[1] && !one(tap.el, 'zpc-suggest'));
  tap.h.unmount();

  // late answer: suggestions arriving after the first question are never drawn; unmount aborts the suggestions request
  let release;
  const gate = new Promise((r) => { release = r; });
  const doc = makeDoc();
  const el = doc.createElement('main');
  const lf = cannedFetch(() => ({ json: resp('set', 'ok') }), async () => { await gate; return suggestJson(SUGGESTED_A); });
  const late = mount(el, { fetch: lf });
  await late.ask('first question');
  release();
  await late.suggestionsReady;
  expect('(f) suggestions that arrive after the first question are not drawn', !one(el, 'zpc-suggest'));
  late.unmount();
  let aborted = false;
  const hang = async (url, init) => {
    if (url === C.SUGGEST_API.path) return new Promise((_, rej) => init.signal.addEventListener('abort', () => { aborted = true; rej(new Error('aborted')); }));
    return { status: 200, headers: { get: () => null }, text: async () => JSON.stringify(resp('set', 'ok')) };
  };
  const el2 = makeDoc().createElement('main');
  const hm = mount(el2, { fetch: hang });
  hm.unmount();
  await hm.suggestionsReady;
  expect('(f) unmount aborts the suggestions request and draws nothing after', aborted && el2.childNodes.length === 0);

  // the cost/access words never pass the shared pick (the endpoint's rule), even if a pool held them
  const picked = SUGG.pickSuggestions([{ q: 'How much does access cost?' }, { q: 'What is the monthly price?' }, { q: 'What do the notes say about lanterns?' }], 3, SUGG.seededRng(1));
  expect('(f) blocklist: cost / access / price questions never come out of pickSuggestions', picked.length === 1 && picked[0] === 'What do the notes say about lanterns?' && !picked.some((q) => SUGG.hasBlockedWord(q)), picked.join(' | '));
}

// ---------------------------------------------------------------- (g) one value, one file ------------------------------------
{
  const SKIP = new Set(['.git', '.scratch', 'node_modules', 'zp-chat-data']);
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (SKIP.has(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const TEXT = /\.(m?js|cjs|html?|css|json|jsonc|md|sh|txt|xml)$/i;
  const files = walk(ROOT).filter((f) => TEXT.test(f)).map((f) => path.relative(ROOT, f));
  const isComment = (line) => /^\s*(\/\/|\/?\*|<!--|#)/.test(line);
  const grep = (re) => {
    const hits = [];
    for (const f of files) {
      const lines = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n');
      lines.forEach((ln, i) => { if (re.test(ln)) hits.push({ f, n: i + 1, ln }); });
    }
    return hits;
  };
  // where a hit may live: its owner (code), checks/ (tests), *.md (docs), or a comment line. Anything else is a COPY.
  const classify = (h, owner) => (h.f === owner ? 'owner' : h.f.startsWith('checks/') ? 'check' : /\.md$/i.test(h.f) ? 'doc' : isComment(h.ln) ? 'comment' : 'COPY');
  const report = (name, re, owner, known = []) => {
    const hits = grep(re);
    console.log(`      ${name}: ${hits.length} hit(s)`);
    const isKnown = (h) => known.some((k) => k.f === h.f && k.re.test(h.ln));
    for (const h of hits) console.log(`        ${(isKnown(h) ? 'KNOWN' : classify(h, owner)).padEnd(7)} ${h.f}:${h.n}`);
    const copies = hits.filter((h) => classify(h, owner) === 'COPY' && !isKnown(h));
    expect(`(g) ${name}: code literal only in ${owner}${known.length ? ` (+ ${known.length} listed KNOWN duplicate line(s))` : ''}`, hits.some((h) => classify(h, owner) === 'owner') && copies.length === 0, copies.map((h) => `${h.f}:${h.n}`).join(', '));
  };
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // the URL path (relative or inside an absolute URL), not the function's file name functions/api/zp-chat.js
  report('endpoint path', new RegExp('(?<!functions)' + esc(CHAT_API.path) + '(?![\\w.-])'), 'shared/zp-chat-contract.js');
  report('contact email', new RegExp(esc(EMAIL)), 'shared/zp-chat-persona.js',
    // KNOWN, PRE-EXISTING (home contact widget, not ZP chat, not touched here): widgets.js keeps its own MAILTO_FALLBACK const
    // and retypes it once in a link label. Pinned to those two exact lines; any other copy FAILS.
    [{ f: 'widgets.js', re: /^const MAILTO_FALLBACK = 'blake@blakezuniga\.com';$/ },
      { f: 'widgets.js', re: /^\s*a\.textContent = 'Email blake@blakezuniga\.com instead';$/ }]);
  // the max message length: the LIMITS key with a number, a hard maxlength attribute, or "<n> characters"
  report('max message length', new RegExp(`maxMessageChars\\s*:\\s*\\d|maxlength\\s*=\\s*["']?\\d|\\b${LIMITS.maxMessageChars}\\s*char`, 'i'), 'shared/zp-chat-limits.js',
    // KNOWN (backend job's copy, not touched here): PERSONA.copy.invalid spells the limit in words. Pinned to that one line.
    [{ f: 'shared/zp-chat-persona.js', re: /invalid:\s*'That question could not be read\. Ask one question, under \d+ characters\.'/ }]);
  const goldHex = G.SITE_GOLD.toString(16).padStart(6, '0');
  // t727u: the light theme (shared/zp-theme.js, a byte copy of the landing's) carries the same brand gold as its one GOLD line, and the
  // chat page's first-paint token node (zp-chat/index.html) is that theme's themeCss() text. Both are pinned to those exact lines.
  report('site gold', new RegExp(`(0x|#)${goldHex}\\b`, 'i'), 'shared/site-gold.js',
    // COMBINED MC (old bound: the one chat page's token node was the only generated copy): every other ZP page of the combined tree carries
    // the same generated first-paint token node (tools/zp-theme-css.mjs from the theme; proof-zp-light section 7 / proof-zp-light-pay assert
    // each equals themeCss() for its surface). They are pinned to the SAME exact line shape, one per named file; any other copy still FAILS.
    [{ f: 'shared/zp-theme.js', re: /^const GOLD = '#ffc04d';$/ }, { f: 'zp-chat/index.html', re: /^<style id="zp-theme-tokens">:root\{/ }]
      .concat(['zuniga-philosophy/index.html', 'zp-member/mock-checkout/index.html', 'zp-member/notes/index.html', 'zp-member/success/index.html', 'emails/zp-24h-access-preview.html', 'emails/zp-application-received-preview.html', 'emails/zp-approved-preview.html']
        .map((f) => ({ f, re: /^<style id="zp-theme-tokens">(?:@font-face\{[^}]*\}\n?)?:root\{/ }))));   // t787u RE-TARGET: the welcome page (and its second-line :root node) is gone; zp-member/notes/index.html (listed above) carries the same node shape
  const gt = fs.readFileSync(path.join(ROOT, 'shared/gold-title.js'), 'utf8');
  expect('(g) shared/gold-title.js reads SITE_GOLD (GOLD_TITLE.color is not retyped)', /import\s*\{\s*SITE_GOLD\s*\}\s*from\s*'\.\/site-gold\.js'/.test(gt) && /color:\s*SITE_GOLD\b/.test(gt));
}

// ---------------------------------------------------------------- (h) static: page, globals, sinks, fonts -----------------------
{
  const html = fs.readFileSync(path.join(ROOT, 'zp-chat/index.html'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'shared/zp-chat-ui.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'shared/zp-chat-ui.css'), 'utf8');
  const code = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1].trim());
  expect('(h) page is thin: one module script with exactly one mount(...) call', scripts.length === 1 && (scripts[0].match(/\bmount\(/g) || []).length === 1 && /from '\.\.\/shared\/zp-chat-ui\.js'/.test(scripts[0]));
  const htmlCode = html.replace(/<!--[\s\S]*?-->/g, '');
  expect('(h) page loads only same-origin files (no http(s):// URL in src/href, no importmap, no analytics)', !/(src|href)=["']https?:/i.test(htmlCode) && !/importmap|gtag|analytics|googletagmanager/i.test(htmlCode));
  expect('(h) panel: no HTML sinks (innerHTML / outerHTML / insertAdjacentHTML / document.write / eval)', !/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/.test(code));
  expect('(h) no window.__ name and no new global in the page or the panel', !/window\.__|globalThis\.__/.test(code + html));
  expect('(h) no secret / engine detail in client code (GROQ, gsk_, engine, workers-ai)', !/GROQ|gsk_|workers-ai|zp-chat-engines|x-zp-/i.test(code + html));
  expect('(h) panel imports only the contract, persona, limits, the markdown subset and the chat tokens (t770u) and the theme (t727u: theme replaces site-gold), (t807u RE-TARGET: the curated Ask suggestion owner, data only) ./zp-ask-suggestions.js and (wb108) the pure saved-history owner ./zp-chat-history.js', [...code.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]).sort().join(',') === ['./zp-ask-suggestions.js', './zp-chat-contract.js', './zp-chat-history.js', './zp-chat-limits.js', './zp-chat-md.js', './zp-chat-persona.js', './zp-chat-tokens.js', './zp-theme.js'].join(','));
  expect('(h) css: @font-face Zuniga Mission from assets/fonts/ZunigaMission-Regular-v3.woff2', /font-family:\s*'Zuniga Mission';\s*src:\s*url\('\.\.\/assets\/fonts\/ZunigaMission-Regular-v3\.woff2'\)/.test(css));
  // t727u: reading and UI text are the theme's body face; only the title (.zpc-title) takes the theme's title face
  expect('(h) css: reading + UI text use the theme body stack; only .zpc-title uses the title stack', /--zpc-read:\s*var\(--zp-font-body\);/.test(css) && /--zpc-ui:\s*var\(--zp-font-body\);/.test(css) && /\.zpc-title\s*\{[^}]*font-family:\s*var\(--zp-font-title\)/.test(css));
  expect('(h) css: .zpc-reply and .zpc-sources use the reading stack; never Georgia / Charter / Mulish / Iowan',
    /\.zpc-reply\s*\{[^}]*font-family:\s*var\(--zpc-read\)/.test(css) && /\.zpc-sources\s*\{[^}]*font-family:\s*var\(--zpc-read\)/.test(css) && !/Georgia|Charter|Mulish|Iowan/i.test(css + js));
  expect('(h) css: 100svh, safe-area, 16px input, reduced motion stops the grain and the typing pulse',
    /100svh/.test(css) && /safe-area-inset-bottom/.test(css) && /\.zpc-input\s*\{[^}]*font-size:\s*16px/.test(css) && /prefers-reduced-motion:\s*reduce[\s\S]*\.zpc::after[\s\S]*animation:\s*none/.test(css));
  expect('(h) entry-hook note is in the module header; nothing registered in widget-ids.js',
    js.includes('to link from the landing, add one anchor in') && !/zp-chat/.test(fs.readFileSync(path.join(ROOT, 'widget-ids.js'), 'utf8')));
}

// ---------------------------------------------------------------- (t754u) beta label, report link, reply punctuation ----------
// Blake t754u: a small BETA label + line under the tabs (not a title); a "Report a problem" mailto under every ANSWER (not the
// greeting, not while the reply is loading); the reply text goes through displayParts (punctuation, display only).
// Pure rows (href encoding, truncation, punctuation strings) are in checks/t754u-zp-chat-beta.mjs.
{
  const cfgR = ZP_CHAT_UI.report || {};
  const reportsIn = (node) => (node ? byClass(node, 'zpc-report') : []);
  const hrefParam = (href, key) => { const m = String(href || '').match(new RegExp('[?&]' + key + '=([^&]*)')); return m ? decodeURIComponent(m[1]) : null; };
  const LQ = '“', RQ = '”';
  const REFLECT = (c) => {
    const q = c.body.message;
    if (q.includes('habits')) return { json: resp('notes', 'Small habits compound.', { sources: [{ id: 'a', book: 'Atomic Habits', author: 'James Clear' }] }) };
    if (q.includes('weather')) return { json: resp('none', 'Not in the notes.', { contact: EMAIL }) };
    if (q.includes('denied')) return { status: 403, json: resp('denied', 'Closed.', { contact: EMAIL }) };
    if (q.includes('invalid')) return { status: 400, json: resp('invalid', 'Could not read that.') };
    if (q.includes('unav')) return { status: 503, json: resp('unavailable', 'Not now.', { contact: EMAIL }) };
    if (q.includes('500')) return { status: 500, raw: 'Error: boom' };
    if (q.includes('offline')) return new TypeError('Failed to fetch');
    if (q.includes('slow')) return { status: 429, headers: { 'retry-after': '1' }, json: resp('rate', 'Slow down.') };
    if (q.includes('quotes')) return { json: resp('notes', 'From "Meditations", by Marcus Aurelius: ' + LQ + 'How much more damage anger and grief do than the things that cause them.' + RQ + '  \nSee ... below.', { sources: [{ id: 'm', book: 'Meditations', author: 'Marcus Aurelius' }] }) };
    if (q.includes('italic')) return { json: resp('notes', 'The notes cite *The Art of Loving* here.') };
    return { json: resp('set', 'Hello.') };
  };

  // greeting: the opening line has no report link (it is not an answer)
  const g = await mounted(REFLECT);
  expect('(t754u) the greeting has NO "Report a problem" link', reportsIn(lastLib(g.el)).length === 0 && lastLib(g.el)?.textContent === PERSONA.copy.greeting);
  g.h.unmount();

  // beta label + line: a small paragraph under the tabs, before the panel; the words are the config's
  const m = await mounted(REFLECT, { config: { ...ZP_CHAT_UI, maxRetryWaitS: 0.01 } });
  const kids = m.el.firstChild.children;
  const at = (cls) => kids.findIndex((n) => n.className.split(/\s+/).includes(cls));
  const beta = one(m.el, 'zpc-beta');
  expect('(t754u) beta label + line: exactly one <p class="zpc-beta"> with the tag and the line from ZP_CHAT_UI',
    !!beta && beta.tagName === 'P' && one(beta, 'zpc-beta-tag')?.textContent === ZP_CHAT_UI.betaLabel && one(beta, 'zpc-beta-line')?.textContent === ZP_CHAT_UI.betaLine
    && byClass(m.el, 'zpc-beta').length === 1);
  expect('(t754u) beta sits near the tabs: after the tab bar, before the panel (not inside the panel)', at('zpc-tabs') >= 0 && at('zpc-tabs') < at('zpc-beta') && at('zpc-beta') < at('zpc-panel') && !all(one(m.el, 'zpc-panel')).includes(beta));
  expect('(t754u) beta is not a title (no h1 / h2 / h3 in it)', !!beta && all(beta).every((n) => !/^H[1-6]$/.test(n.tagName)));

  // every answer kind carries the link; the link is inside the bubble, after the sources line
  const cases = [['notes', 'habits?', 'notes'], ['none', 'weather?', 'none'], ['denied', 'denied?', 'denied'], ['invalid', 'invalid?', 'invalid'],
    ['503 unavailable', 'unav?', 'unavailable'], ['500 non-JSON', '500 please', 'unavailable'], ['network', 'offline now', 'unavailable'],
    ['set', 'hello?', 'set'], ['rate (429)', 'slow down', 'rate']];
  for (const [label, q, kind] of cases) {
    await m.h.ask(q);
    await tick(30);   // a 429 keeps the input busy for the retry wait (capped to 10 ms here)
    const lib = lastLib(m.el);
    const links = reportsIn(lib);
    const a = links[0];
    const subj = a ? hrefParam(a.getAttribute('href'), 'subject') : null;
    expect(`(t754u) answer kind ${label}: one "Report a problem" link, mailto to the persona address, subject exact`,
      lib.getAttribute('data-kind') === kind && links.length === 1 && a.tagName === 'A' && a.textContent === cfgR.label
      && a.getAttribute('href').startsWith(`mailto:${EMAIL}?subject=`) && subj === cfgR.subject, `kind ${lib.getAttribute('data-kind')} links ${links.length}`);
  }
  {
    await m.h.ask('habits?');
    const lib = lastLib(m.el);
    const sources = one(lib, 'zpc-sources');
    const a = one(lib, 'zpc-report');
    expect('(t754u) the link sits inside the answer bubble, after the "From:" sources line', !!sources && !!a && a.parentNode === lib && lib.childNodes.indexOf(a) > lib.childNodes.indexOf(sources));
    const body = a ? hrefParam(a.getAttribute('href'), 'body') : '';
    expect('(t754u) the link body starts with the question, then the answer, then the sources line (decoded)',
      body.startsWith('habits?\nSmall habits compound.\nFrom: Atomic Habits, James Clear\n\n'), JSON.stringify(body.slice(0, 80)));
  }

  // loading: no report link while the reply is still on its way; it appears with the answer
  let release;
  const hold = new Promise((r) => { release = r; });
  const L = await mounted(async (c) => { await hold; return REFLECT(c); });
  const before = reportsIn(L.el).length;
  const pending = L.h.ask('habits?');
  await tick(5);
  expect('(t754u) while the reply is loading: the typing line shows and NO report link exists yet', !!one(L.el, 'zpc-typing') && reportsIn(L.el).length === before && before === 0);
  release();
  await pending;
  expect('(t754u) the link appears once the answer is drawn', reportsIn(lastLib(L.el)).length === 1);
  L.h.unmount();

  // punctuation in the DOM: straight title quotes -> curly; a *Title* -> an EM element; the text is displayText of the reply
  const Q = await mounted(REFLECT);
  await Q.h.ask('quotes please');
  const ql = lastLib(Q.el);
  const qr = one(ql, 'zpc-reply');
  const raw = 'From "Meditations", by Marcus Aurelius: ' + LQ + 'How much more damage anger and grief do than the things that cause them.' + RQ + '  \nSee ... below.';
  expect('(t754u) DOM reply: titles are curly, the note quote is untouched, no double spaces, "..." -> ellipsis (displayText)',
    typeof UI.displayText === 'function' && qr.textContent === UI.displayText(raw) && qr.textContent.includes(`${LQ}Meditations${RQ}, by Marcus Aurelius`)
    && qr.textContent.includes(`${LQ}How much more damage anger and grief do than the things that cause them.${RQ}`) && !/ {2}| \n/.test(qr.textContent) && qr.textContent.includes('See … below.'), JSON.stringify(qr.textContent));
  await Q.h.ask('italic please');
  const il = one(lastLib(Q.el), 'zpc-reply');
  expect('(t754u) DOM reply: *Title* is an <em> element with the title text, no asterisks left', !!il && il.childNodes.some((n) => n.tagName === 'EM' && n.textContent === 'The Art of Loving') && !il.textContent.includes('*'));
  Q.h.unmount();
  m.h.unmount();
}

finish();
