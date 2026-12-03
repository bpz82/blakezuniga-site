/*
 * shared/zp-chat-ui.js (t721u, preview only) — the ZP notes chat PANEL: "Ask the Notes".
 * Owner of: ZP_CHAT_UI (enabled flag, tabs list, every UI copy string, client timeout, retry wait cap, suggestion fetch timeout),
 * the reply -> view-model rule (toViewModel), the client history trim (trimHistory), the request (request) and mount/unmount.
 * READ, never retyped here:
 *   endpoint path + method ............ shared/zp-chat-contract.js CHAT_API
 *   suggested questions ............... FETCHED from shared/zp-chat-contract.js SUGGEST_API on every mount (t737u, Blake t738u:
 *                                       generated from the notes, random per visit). None is typed here; on failure/empty: none shown.
 *   response kinds .................... shared/zp-chat-contract.js RESPONSE_KINDS
 *   contact email, greeting, calm lines shared/zp-chat-persona.js PERSONA (contactEmail, copy.greeting/unavailable/rate/denied/...)
 *   max message length, history turns, reply clip ... shared/zp-chat-limits.js LIMITS
 *   theme (tokens, light paper, theme-color) .. shared/zp-theme.js installTheme(doc, { surface: 'chat' }), called in mount()
 * Look: shared/zp-chat-ui.css (var(--zp-*) only: no colour or font literal there). Typography (Blake t727u, hard rule): only the
 * page title (the h1) is the title face; everything else, librarian replies and sources included, is the body face.
 *
 * Model output is untrusted: every reply, source and contact is set with textContent / setAttribute, never as HTML.
 *
 * mount(el, opts) -> { unmount(), mounted }   (pattern of shared/gold-title.js: one flag, one mount, one unmount)
 *   opts.header (default true): the title "Zuniga Philosophy", the Back link and the tab bar. false = the panel only (for a
 *            host page that already shows its own title, e.g. the ZP landing later).
 *   opts.fetch: fetch implementation (tests); default globalThis.fetch. opts.config: a ZP_CHAT_UI-shaped object (tests).
 *   unmount() aborts the request in flight, clears timers, removes every listener it added and empties el.
 *
 * POP IN / OUT
 *   - the whole panel: ZP_CHAT_UI.enabled = false -> mount() adds nothing and returns { mounted:false, unmount() } (a no-op).
 *     Or delete the one mount line in zp-chat/index.html.
 *   - a tab: set its enabled:false in ZP_CHAT_UI.tabs -> it is not rendered. A tab id needs a panel in PANELS below
 *     (today only 'ask'); an id with no panel is not rendered either. A Notes reader tab pops in as one tabs row + one PANELS entry.
 * ENTRY HOOK (the page is reachable at /zp-chat/ only): to link from the landing, add one anchor in
 * zuniga-philosophy/index.html (owned by the landing job). Nothing is registered in widget-ids.js.
 */
import { CHAT_API, RESPONSE_KINDS, SUGGEST_API } from './zp-chat-contract.js';
import { PERSONA } from './zp-chat-persona.js';
import { LIMITS } from './zp-chat-limits.js';
import { installTheme } from './zp-theme.js';

export const ZP_CHAT_UI = Object.freeze({
  enabled: true,                                   // THE flag: false = mount() adds nothing
  tabs: Object.freeze([
    Object.freeze({ id: 'ask', label: 'Ask the Notes', enabled: true }),
  ]),
  // chrome copy
  title: 'Zuniga Philosophy',
  backLabel: 'Back',
  backHref: '../zuniga-philosophy/',               // relative to the page (zp-chat/index.html), same tab
  tabsLabel: 'Zuniga Philosophy sections',
  listLabel: 'Conversation with the librarian',
  inputLabel: 'Your question',
  placeholder: 'Ask a question about the notes',
  sendLabel: 'Ask',
  typing: 'The librarian is looking through the notes',
  suggestLabel: 'Examples',
  contactLabel: 'Contact Blake',                   // the mailto line reads: Contact Blake: <PERSONA.contactEmail>
  sourcesPrefix: 'From: ',
  retryIn: 'You can ask again in {s} seconds.',    // {s} = the Retry-After seconds (when <= maxRetryWaitS)
  retryLater: 'You can ask again in a little while.',
  suggestTimeoutMs: 8000,                          // the suggestions request gives up after this (then no suggestions)
  timeoutMs: 30000,                                // client timeout per question (AbortController)
  maxRetryWaitS: 60,                               // longest the input stays disabled after a 429
});

// Kinds whose reply always carries the contact line (contract: contact is non-null for these).
const CONTACT_KINDS = new Set(['none', 'denied', 'unavailable']);
// Kinds that are real answers and go into the history sent with the next question.
const HISTORY_KINDS = new Set(['set', 'notes', 'none']);
const EMAIL_RE = /^[^\s@<>"'()\\]+@[^\s@<>"'()\\]+\.[A-Za-z]{2,}$/;

// The last `max` turns (default LIMITS.maxHistoryTurns), only {role:'user'|'assistant', content:string}.
export function trimHistory(history, max = LIMITS.maxHistoryTurns) {
  const ok = (Array.isArray(history) ? history : [])
    .filter((t) => t && (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string')
    .map((t) => ({ role: t.role, content: t.content }));
  return max > 0 ? ok.slice(-max) : [];
}

// Retry-After: delta seconds or an HTTP date. Returns whole seconds >= 1, or 0 when absent / unreadable.
export function parseRetryAfter(v, nowMs = Date.now()) {
  if (v === null || v === undefined || v === '') return 0;
  const s = String(v).trim();
  if (/^\d+$/.test(s)) return Math.max(1, parseInt(s, 10));
  const t = Date.parse(s);
  return Number.isFinite(t) ? Math.max(1, Math.ceil((t - nowMs) / 1000)) : 0;
}

const safeEmail = (e) => (typeof e === 'string' && EMAIL_RE.test(e) ? e : PERSONA.contactEmail);

// The sources line: "From: Book, Author; Book2, Author2" (each book once), or '' when there are none.
export function sourcesLine(sources, cfg = ZP_CHAT_UI) {
  if (!Array.isArray(sources)) return '';
  const seen = new Set(), parts = [];
  for (const s of sources) {
    if (!s || typeof s.book !== 'string' || !s.book.trim()) continue;
    const book = s.book.trim(), author = typeof s.author === 'string' ? s.author.trim() : '';
    const key = book + '\u0000' + author;
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(author ? `${book}, ${author}` : book);
  }
  return parts.length ? cfg.sourcesPrefix + parts.join('; ') : '';
}

/*
 * The one rule from a request outcome to what the panel shows. outcome is what request() returns:
 *   { status, body, retryAfter }  (body = parsed JSON)   or   { error: 'network'|'timeout'|'json'|'aborted' }
 * -> { kind, reply, sourcesLine, contact (email|null), retryAfterS, keep (goes into history), failed }
 * Anything that is not a well-formed contract response is 'unavailable': the calm line + the contact. Raw errors never show.
 */
export function toViewModel(outcome, cfg = ZP_CHAT_UI, nowMs = Date.now()) {
  const fail = () => ({ kind: 'unavailable', reply: PERSONA.copy.unavailable, sourcesLine: '', contact: PERSONA.contactEmail, retryAfterS: 0, keep: false, failed: true });
  if (!outcome || outcome.error || !outcome.body || typeof outcome.body !== 'object') return fail();
  const b = outcome.body;
  if (!RESPONSE_KINDS.includes(b.kind)) return fail();
  const kind = b.kind;
  const fallback = { rate: PERSONA.copy.rate, denied: PERSONA.copy.denied, invalid: PERSONA.copy.invalid, unavailable: PERSONA.copy.unavailable, none: PERSONA.copy.notCovered };
  let reply = typeof b.reply === 'string' ? b.reply.trim() : '';
  if (!reply) {
    if (!fallback[kind]) return fail();             // an empty answer is not an answer
    reply = fallback[kind];
  }
  reply = reply.slice(0, LIMITS.maxReplyChars);
  const contact = b.contact ? safeEmail(b.contact) : (CONTACT_KINDS.has(kind) ? PERSONA.contactEmail : null);
  const retryAfterS = kind === 'rate' ? parseRetryAfter(outcome.retryAfter, nowMs) : 0;
  return {
    kind,
    reply,
    sourcesLine: sourcesLine(b.sources, cfg),
    contact,
    retryAfterS,
    keep: HISTORY_KINDS.has(kind),
    failed: kind === 'unavailable',
  };
}

// One question to the backend. Never throws. Returns { status, body, retryAfter } or { error }.
export async function request(message, history, { fetchImpl = globalThis.fetch, timeoutMs = ZP_CHAT_UI.timeoutMs, signal } = {}) {
  if (typeof fetchImpl !== 'function') return { error: 'network' };
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeoutMs);
  const onAbort = () => ctrl.abort();
  if (signal) { if (signal.aborted) ctrl.abort(); else signal.addEventListener('abort', onAbort); }
  try {
    const res = await fetchImpl(CHAT_API.path, {
      method: CHAT_API.method,
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ message, history: trimHistory(history) }),
      signal: ctrl.signal,
      credentials: 'same-origin',
    });
    const text = await res.text();
    let body;
    try { body = JSON.parse(text); } catch (_) { return { error: 'json' }; }
    const retryAfter = res.headers && typeof res.headers.get === 'function' ? res.headers.get('retry-after') : null;
    return { status: res.status, body, retryAfter };
  } catch (_) {
    return { error: timedOut ? 'timeout' : (ctrl.signal.aborted ? 'aborted' : 'network') };
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

// The suggested questions for this visit, from the suggest endpoint (contract SUGGEST_API). Never throws.
// Returns [] on any failure, a non-contract body, or an empty list; otherwise the distinct non-empty questions, in order.
export async function fetchSuggestions({ fetchImpl = globalThis.fetch, timeoutMs = ZP_CHAT_UI.suggestTimeoutMs, signal } = {}) {
  if (typeof fetchImpl !== 'function') return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onAbort = () => ctrl.abort();
  if (signal) { if (signal.aborted) ctrl.abort(); else signal.addEventListener('abort', onAbort); }
  try {
    const res = await fetchImpl(SUGGEST_API.path, {
      method: SUGGEST_API.method,
      headers: { accept: 'application/json' },
      signal: ctrl.signal,
      credentials: 'same-origin',
    });
    if (!res || res.status !== 200) return [];
    const body = JSON.parse(await res.text());
    if (!body || body.ok !== true || !Array.isArray(body.suggestions)) return [];
    const seen = new Set(), out = [];
    for (const s of body.suggestions) {
      const q = s && typeof s.q === 'string' ? s.q.trim() : '';
      if (!q || q.length > LIMITS.maxMessageChars || seen.has(q)) continue;
      seen.add(q);
      out.push(q);
    }
    return out;
  } catch (_) {
    return [];
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

// ---------------------------------------------------------------- DOM ----------------------------------------------------------
function make(doc, tag, cls, text) {
  const n = doc.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;   // text only, always
  return n;
}

let SEQ = 0;   // unique ids when more than one panel is mounted on a page

// Panels per tab id. A tab renders only when enabled AND it has a panel here.
const PANELS = Object.freeze({ ask: askPanel });

function askPanel(doc, ctx) {
  const { cfg, on, state } = ctx;
  const panel = make(doc, 'div', 'zpc-panel');
  const list = make(doc, 'div', 'zpc-list');
  list.setAttribute('role', 'log');
  list.setAttribute('aria-live', 'polite');
  list.setAttribute('aria-relevant', 'additions');
  list.setAttribute('aria-label', cfg.listLabel);
  list.setAttribute('tabindex', '0');

  const form = make(doc, 'form', 'zpc-form');
  form.setAttribute('novalidate', '');
  const inputId = 'zpc-input-' + ctx.uid;
  const label = make(doc, 'label', 'zpc-visually-hidden', cfg.inputLabel);
  label.setAttribute('for', inputId);
  const input = make(doc, 'input', 'zpc-input');
  input.setAttribute('id', inputId);
  input.setAttribute('type', 'text');
  input.setAttribute('name', 'message');
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('enterkeyhint', 'send');
  input.setAttribute('maxlength', String(LIMITS.maxMessageChars));
  input.setAttribute('placeholder', cfg.placeholder);
  const send = make(doc, 'button', 'zpc-send', cfg.sendLabel);
  send.setAttribute('type', 'submit');
  form.appendChild(label);
  form.appendChild(input);
  form.appendChild(send);

  const scrollEnd = () => { list.scrollTop = list.scrollHeight; };
  const add = (node) => { list.appendChild(node); scrollEnd(); return node; };

  const librarian = (vm) => {
    const msg = make(doc, 'div', 'zpc-msg zpc-msg--lib' + (vm.failed ? ' zpc-msg--failed' : ''));
    msg.setAttribute('data-kind', vm.kind);
    msg.appendChild(make(doc, 'p', 'zpc-reply', vm.reply));
    if (vm.sourcesLine) msg.appendChild(make(doc, 'p', 'zpc-sources', vm.sourcesLine));
    if (vm.contact) {
      const line = make(doc, 'p', 'zpc-contact');
      const a = make(doc, 'a', 'zpc-contact-link', `${cfg.contactLabel}: ${vm.contact}`);
      a.setAttribute('href', 'mailto:' + vm.contact);
      line.appendChild(a);
      msg.appendChild(line);
    }
    return add(msg);
  };
  const user = (text) => add(make(doc, 'div', 'zpc-msg zpc-msg--user', text));
  const status = (text, extra = '') => add(make(doc, 'p', 'zpc-status' + extra, text));

  // opening line; then this visit's suggestions, fetched (never typed). Shown only if they arrive before the first question.
  librarian({ kind: 'set', reply: PERSONA.copy.greeting, sourcesLine: '', contact: null, failed: false });
  let suggest = null;
  const suggestButtons = [];
  const sctrl = new AbortController();
  state.suggestCtrl = sctrl;
  ctx.api.suggestionsReady = fetchSuggestions({ fetchImpl: ctx.fetchImpl, timeoutMs: cfg.suggestTimeoutMs, signal: sctrl.signal }).then((qs) => {
    if (state.gone || state.asked || !qs.length) return;
    suggest = make(doc, 'div', 'zpc-suggest');
    suggest.setAttribute('role', 'group');
    suggest.setAttribute('aria-label', cfg.suggestLabel);
    for (const q of qs) {
      const b = make(doc, 'button', 'zpc-suggestion', q);   // textContent only
      b.setAttribute('type', 'button');
      b.disabled = state.busy;
      on(b, 'click', () => ask(q, false));
      suggest.appendChild(b);
      suggestButtons.push(b);
    }
    add(suggest);
  });

  const setBusy = (busy) => {
    input.disabled = busy;
    send.disabled = busy;
    for (const b of suggestButtons) b.disabled = busy;
    panel.setAttribute('aria-busy', busy ? 'true' : 'false');
  };

  async function ask(raw, fromInput) {
    const text = String(raw || '').trim().slice(0, LIMITS.maxMessageChars);
    if (!text || state.busy || state.gone) return;
    state.busy = true;
    state.asked = true;
    setBusy(true);
    if (suggest) { list.removeChild(suggest); suggest = null; }
    if (fromInput) input.value = '';
    user(text);
    const typing = status(cfg.typing, ' zpc-typing');
    const ctrl = new AbortController();
    state.ctrl = ctrl;
    const outcome = await request(text, state.history, { fetchImpl: ctx.fetchImpl, timeoutMs: cfg.timeoutMs, signal: ctrl.signal });
    if (state.gone) return;                          // unmounted while waiting: nothing is drawn
    state.ctrl = null;
    if (typing.parentNode) typing.parentNode.removeChild(typing);
    const vm = toViewModel(outcome, cfg);
    librarian(vm);
    if (vm.keep) {
      state.history = trimHistory([...state.history, { role: 'user', content: text }, { role: 'assistant', content: vm.reply }]);
    }
    const done = () => {
      state.busy = false;
      if (state.gone) return;
      setBusy(false);
      if (fromInput && typeof input.focus === 'function') input.focus();
    };
    if (vm.retryAfterS > 0) {
      const wait = Math.min(vm.retryAfterS, cfg.maxRetryWaitS);
      status(vm.retryAfterS <= cfg.maxRetryWaitS ? cfg.retryIn.replace('{s}', String(vm.retryAfterS)) : cfg.retryLater);
      state.timers.push(setTimeout(done, wait * 1000));
    } else {
      done();
    }
  }

  on(form, 'submit', (e) => { if (e && typeof e.preventDefault === 'function') e.preventDefault(); ask(input.value, true); });
  on(input, 'keydown', (e) => { if (e && e.key === 'Escape' && typeof input.blur === 'function') input.blur(); });

  panel.appendChild(list);
  panel.appendChild(form);
  ctx.api.ask = (q) => ask(q, false);
  return panel;
}

export function mount(el, opts = {}) {
  const cfg = opts.config || ZP_CHAT_UI;
  const noop = { mounted: false, unmount: () => false };
  if (!cfg.enabled || !el) return noop;
  const doc = el.ownerDocument || globalThis.document;
  if (doc && doc.head && typeof doc.getElementById === 'function') installTheme(doc, { surface: 'chat' });   // light tokens, reuses the page's first-paint node
  const listeners = [];
  const on = (t, type, fn) => { t.addEventListener(type, fn); listeners.push([t, type, fn]); };
  const state = { busy: false, gone: false, asked: false, history: [], ctrl: null, suggestCtrl: null, timers: [] };
  const api = {};
  const ctx = { cfg, on, state, api, fetchImpl: opts.fetch || globalThis.fetch, uid: ++SEQ };

  const tabs = cfg.tabs.filter((t) => t && t.enabled && PANELS[t.id]);
  const root = make(doc, 'div', 'zpc');

  if (opts.header !== false) {
    const head = make(doc, 'header', 'zpc-head');
    const back = make(doc, 'a', 'zpc-back', cfg.backLabel);
    back.setAttribute('href', cfg.backHref);
    head.appendChild(back);
    head.appendChild(make(doc, 'h1', 'zpc-title', cfg.title));
    root.appendChild(head);
  }
  const bar = make(doc, 'div', 'zpc-tabs');
  bar.setAttribute('role', 'tablist');
  bar.setAttribute('aria-label', cfg.tabsLabel);
  if (opts.header === false) bar.hidden = true;
  root.appendChild(bar);

  const tabEls = [];
  const select = (i) => {
    tabEls.forEach(({ tab, panel }, k) => {
      tab.setAttribute('aria-selected', k === i ? 'true' : 'false');
      tab.setAttribute('tabindex', k === i ? '0' : '-1');
      panel.hidden = k !== i;
    });
  };
  tabs.forEach((t, i) => {
    const tab = make(doc, 'button', 'zpc-tab', t.label);
    tab.setAttribute('type', 'button');
    tab.setAttribute('role', 'tab');
    tab.setAttribute('id', `zpc-tab-${t.id}-${ctx.uid}`);
    const panel = PANELS[t.id](doc, ctx);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.getAttribute('id'));
    on(tab, 'click', () => select(i));
    bar.appendChild(tab);
    root.appendChild(panel);
    tabEls.push({ tab, panel });
  });
  select(0);
  el.appendChild(root);

  return {
    mounted: true,
    ask: (q) => (api.ask ? api.ask(q) : undefined),   // tests / host pages: same path as a tapped suggestion
    suggestionsReady: api.suggestionsReady || Promise.resolve(),   // settles when this visit's suggestions are drawn (or not)
    unmount() {
      if (state.gone) return false;
      state.gone = true;
      if (state.ctrl) state.ctrl.abort();
      if (state.suggestCtrl) state.suggestCtrl.abort();
      for (const t of state.timers) clearTimeout(t);
      for (const [t, type, fn] of listeners) t.removeEventListener(type, fn);
      listeners.length = 0;
      while (el.firstChild) el.removeChild(el.firstChild);
      return true;
    },
  };
}
