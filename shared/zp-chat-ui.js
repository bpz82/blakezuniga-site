/*
 * shared/zp-chat-ui.js (t721u, preview only) — the ZP notes chat PANEL: "Ask the Notes".
 * Owner of: ZP_CHAT_UI (enabled flag, tabs list, every UI copy string, client timeout, retry wait cap, suggestion fetch timeout,
 * t754u: the BETA label + line, the report copy + limits), the reply PUNCTUATION (displayParts / displayText, display only, t754u),
 * the "Report a problem" mailto builder (reportHref, t754u: subject + body, encoded; no endpoint, no storage, no fetch),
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
 * page title (the h1) and the bar layout's requested fresh-start heading use the title face; replies, sources and controls use the body face.
 *
 * Model output is untrusted: every reply, source and contact is set with textContent / setAttribute, never as HTML.
 *
 * mount(el, opts) -> { unmount(), mounted }   (pattern of shared/gold-title.js: one flag, one mount, one unmount)
 *   opts.header (default true): the title "Zuniga Philosophy", the Back link and the tab bar. false = the panel only (for a
 *            host page that already shows its own title, e.g. the ZP landing later).
 *   opts.fetch: fetch implementation (tests); default globalThis.fetch. opts.config: a ZP_CHAT_UI-shaped object (tests).
 *   opts.layout (t807u, default 'default'): 'bar' = the members notes page Ask: a fresh centered composer with its Mission-face heading and TWO
 *            looping rows of curated suggestion chips (shared/zp-ask-suggestions.js, none typed here; the SUGGEST_API fetch is NOT made), plus the
 *            saved-conversation column. A tapped chip goes through the same ask() path as typing (same request, limits, history). After the first
 *            question the start content goes away and the bar pins to the BOTTOM, centered in the conversation area to the right of the column.
 *            Any other value = the unchanged panel. t808u: each row scrolls by itself, slowly, as a seamless loop (createMarquee per row;
 *            ZP_CHAT_UI.marqueePxPerS / marqueeResumeMs), paused by touch / drag / hover / focus, off under prefers-reduced-motion, stopped when hidden
 *            or unmounted.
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
import { CHAT_API, RESPONSE_KINDS, SUGGEST_API, cleanResponseTitle } from './zp-chat-contract.js';
import { PERSONA } from './zp-chat-persona.js';
import { LIMITS } from './zp-chat-limits.js';
import { installTheme } from './zp-theme.js';
import { parseMarkdown, blocksToPlain } from './zp-chat-md.js';
import { chatTokensCss, CHAT_TOKENS_STYLE_ID } from './zp-chat-tokens.js';
import { ZP_ASK } from './zp-ask-suggestions.js';
import { LIMITS_H, labelFromQuestion, normalizeStore, mergeStores, removeLegacyLocal, loadLocal, saveLocal, fetchRemote, pushRemote } from './zp-chat-history.js';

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
  privacyLine: 'Chat questions are reviewed during the beta.',   // t779u: under the input; the one owner of this sentence
  sendLabel: 'Ask',
  typing: 'The librarian is looking through the notes',
  suggestLabel: 'Examples',
  startTitle: 'Ask the librarian to look for you',
  conversationsLabel: 'Conversations',
  contactLabel: 'Contact Blake',                   // the mailto line reads: Contact Blake: <PERSONA.contactEmail>
  sourcesPrefix: 'From: ',
  retryIn: 'You can ask again in {s} seconds.',    // {s} = the Retry-After seconds (when <= maxRetryWaitS)
  retryLater: 'You can ask again in a little while.',
  suggestTimeoutMs: 8000,                          // the suggestions request gives up after this (then no suggestions)
  // t808u (Blake t808u) bar layout: the open chip row scrolls by itself, slowly, as a seamless loop (createMarquee below). The ONE home of both numbers.
  marqueePxPerS: 30,                               // auto-scroll speed, CSS px per second (about 2 chips every 3 seconds)
  marqueeResumeMs: 1800,                           // the auto-scroll waits this long after a touch / drag / hover / focus ends (or the row is scrolled by hand)
  timeoutMs: 30000,                                // client timeout per question (AbortController)
  maxRetryWaitS: 60,                               // longest the input stays disabled after a 429
  // t754u BETA (Blake t754u): a small label + one line under the tabs. Not a title: the body face, muted.
  betaLabel: 'Beta',
  betaLine: 'Help make it better.',
  // t770u ANSWER ACTIONS + REFERENCED HIGHLIGHTS (Blake t769u/t770u): copy + retry under every answer; the cards of the notes behind it.
  copyLabel: 'Copy',
  copiedLabel: 'Copied',
  copyFailedLabel: 'Copy failed',
  retryLabel: 'Retry',
  refsTitle: 'Referenced highlights',
  refsShown: 3,                                    // cards shown before "View all N books" (one card per picked book; N = the number of books)
  viewAllLabel: 'View all {n} books',
  showFewerLabel: 'Show fewer',
  copiedMs: 1600,                                  // how long "Copied" stays on the button
  // t754u REPORT (Blake t754u): one mailto link under every answer. Subject + prompt are the copy; the limits are the tunables.
  // The address is PERSONA.contactEmail (read, never typed here). Body: question, answer prefix, sources line (or none), blank line, prompt.
  report: Object.freeze({
    label: 'Report a problem',
    subject: 'Zuniga Philosophy chat report',
    prompt: 'Describe what went wrong.',
    answerChars: 300,                              // the answer's first words, cut at a word boundary with an ellipsis
    questionChars: 200,                            // the question, same rule (only when the href would be too long)
    maxHref: 1800,                                 // the whole mailto: href stays under this (shorter parts when needed)
  }),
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

// t770u: the highlight cards of a notes answer, strings only, capped (the model was given at most RETRIEVAL.topK notes).
// t780u: one card per picked BOOK: { id, book, author, cited, highlights: [{ id, text }] } (the contract shape). A card of the older shape
// ({ id, book, author, text, cited }, one note per card) is read as a card with one highlight. Ids are checked, repeats dropped.
export function shapeCards(list) {
  const out = [], seen = new Set(), seenNotes = new Set();
  const ID = /^[A-Za-z0-9._-]{1,80}$/;
  for (const c of Array.isArray(list) ? list : []) {
    if (!c || typeof c.id !== 'string' || !ID.test(c.id) || seen.has(c.id) || typeof c.book !== 'string' || !c.book.trim()) continue;
    const raw = Array.isArray(c.highlights) ? c.highlights : (typeof c.text === 'string' ? [{ id: c.id, text: c.text }] : []);
    const highlights = [];
    for (const h of raw) {
      if (!h || typeof h.id !== 'string' || !ID.test(h.id) || seenNotes.has(h.id) || typeof h.text !== 'string' || !h.text.trim()) continue;
      seenNotes.add(h.id);
      highlights.push({ id: h.id, text: h.text.trim() });
    }
    if (!highlights.length) continue;
    seen.add(c.id);
    out.push({ id: c.id, book: c.book.trim(), author: typeof c.author === 'string' ? c.author.trim() : '', highlights, cited: c.cited === true });
    if (out.length >= 24) break;
  }
  return out;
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

// ------------------------------------------------ reply punctuation (DISPLAY only, t754u) -----------------------------------------
// The stored reply (history, view model, the sent history) is never changed; these rules only shape what is drawn and mailed.
// A curly-quoted note text (the curly double-quote span) passes through BYTE FOR BYTE: nothing inside it is touched.
// Outside those spans:
//   straight " and ' -> curly by position (an opening mark follows a space, ( [ { or the start; a closing mark follows a
//     non-space and comes before a space, punctuation or the end). An apostrophe between two letters -> the curly apostrophe.
//     A quote inside markup (onerror="...") is never at such a boundary, so it stays as it is.
//   " ... " (three dots) -> the single ellipsis character with one space each side kept; runs of spaces -> one space;
//     spaces before a newline are dropped (the markdown hard break).
//   "(note 2)" and "[2]" numbered tags are dropped (the model's own note numbers, not for the reader).
//   *Title* -> an italic segment (the EM path: <em>, text only); **bold** -> plain text.
const LQ = '“', RQ = '”', ELLIPSIS = '…';
const VERBATIM_RE = /“[^”]*”/g;
const OPEN_AFTER = /[\s([{—–\-\/]/;
const CLOSE_BEFORE = /[\s.,;:!?)\]}]/;
const TAG_RE = /[ \t]*\((?:note|notes|source|sources)[ \t]*\d+\)|[ \t]*\[\d{1,3}\]/gi;
const EM_RE = /\*(?=\S)([^*\n]+?)\*/g;
const EM_ON = '', EM_OFF = '';   // private-use markers for the italic runs; never in a reply, removed below

function smartQuotes(s, prev, next) {
  const full = prev + s + next;
  return full.replace(/["']/g, (ch, off) => {
    const b = off > 0 ? full.charAt(off - 1) : '';
    const a = full.charAt(off + 1);
    if (ch === '"') {
      if ((b === '' || OPEN_AFTER.test(b)) && a !== '' && !/\s/.test(a)) return LQ;
      if (b !== '' && !/\s/.test(b) && (a === '' || CLOSE_BEFORE.test(a))) return RQ;
      return ch;
    }
    if (/[A-Za-z]/.test(b) && /[A-Za-z]/.test(a)) return '’';
    if ((b === '' || OPEN_AFTER.test(b)) && /[A-Za-z0-9]/.test(a)) return '‘';
    if (/[A-Za-z0-9.,!?]/.test(b) && (a === '' || CLOSE_BEFORE.test(a))) return '’';
    return ch;
  }).slice(prev.length, full.length - next.length);
}

function cleanOutside(raw, prev, next) {
  let s = raw.replace(TAG_RE, '').replace(/\*\*(?=\S)([^*\n]+?)\*\*/g, '$1');
  s = s.replace(EM_RE, EM_ON + '$1' + EM_OFF);
  s = smartQuotes(s, prev, next);
  s = s.replace(/([ \t])\.{3}([ \t]?)/g, (m, l, r) => ' ' + ELLIPSIS + (r ? ' ' : ''));   // only the spaced " ... " (the brief's rule)
  return s.replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ');
}

// -> [{ t: text, em: boolean }], the parts to draw in order (text nodes, and <em> for em:true). Pure.
export function displayParts(reply) {
  const src = String(reply ?? '').replace(/[]/g, '');   // the private-use markers are ours: never read from model text
  const re = new RegExp(VERBATIM_RE.source, 'g');
  let joined = '', last = 0, m;
  while ((m = re.exec(src))) {
    const before = src.slice(last, m.index);
    joined += cleanOutside(before, last > 0 ? src.charAt(last - 1) : '', m[0].charAt(0));
    joined += m[0];
    last = m.index + m[0].length;
  }
  joined += cleanOutside(src.slice(last), last > 0 ? src.charAt(last - 1) : '', '');
  joined = joined.replace(/^\s+|\s+$/g, '');
  const parts = [];
  let em = false;
  for (const chunk of joined.split(/([])/)) {
    if (chunk === EM_ON) { em = true; continue; }
    if (chunk === EM_OFF) { em = false; continue; }
    if (!chunk) continue;
    const prevPart = parts[parts.length - 1];
    if (prevPart && prevPart.em === em) prevPart.t += chunk;
    else parts.push({ t: chunk, em });
  }
  return parts;
}

export function displayText(reply) {
  return displayParts(reply).map((p) => p.t).join('');
}

// The answer / question as plain text for the report: markdown marks removed, one line. Cut at a word boundary:
// at most max characters, then one ellipsis when cut. hard: a question with no space at all is cut by character instead.
export function clipAtWord(text, max, { hard = false } = {}) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const head = flat.slice(0, max + 1);
  const sp = head.lastIndexOf(' ');
  if (sp > 0) return head.slice(0, sp) + ELLIPSIS;
  return (hard ? Array.from(flat).slice(0, max).join('') : '') + ELLIPSIS;
}

export function plainReply(reply) {
  return displayText(reply)
    .replace(/`+/g, '')
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, '')
    .replace(/^[ \t]*>[ \t]?/gm, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
}

// The "Report a problem" href: mailto:<PERSONA.contactEmail>?subject=<exact>&body=<question / answer prefix / sources or none / blank / prompt>.
// Every part is encodeURIComponent'd (and ' ( ) * ! too), so the href is printable ASCII with no raw < > " ' or space.
// When the whole href would be over cfg.report.maxHref, the question, answer and sources are shortened (word boundary) in steps.
export function reportHref(question, reply, sources, cfg = ZP_CHAT_UI) {
  const R = cfg.report;
  const q0 = String(question ?? '').trim();
  const a0 = clipAtWord(plainReply(reply), R.answerChars);
  const s0 = displayText(String(sources ?? '').trim()) || 'none';
  // a lone surrogate (from model text or a pasted question) would make encodeURIComponent throw: it becomes U+FFFD first
  const enc = (s) => encodeURIComponent(String(s).replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '�'))
    .replace(/['()*!]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  const build = (q, a, s) => `mailto:${PERSONA.contactEmail}?subject=${enc(R.subject)}&body=${enc(`${q}\n${a}\n${s}\n\n${R.prompt}`)}`;
  const steps = [
    [q0, a0, s0],
    [clipAtWord(q0, R.questionChars, { hard: true }), a0, clipAtWord(s0, R.questionChars)],
    [clipAtWord(q0, 100, { hard: true }), clipAtWord(a0, 150), clipAtWord(s0, 100)],
    [clipAtWord(q0, 40, { hard: true }), clipAtWord(a0, 40), clipAtWord(s0, 40)],
    [clipAtWord(q0, 20, { hard: true }), '', clipAtWord(s0, 20)],
  ];
  let href = '';
  for (const [q, a, s] of steps) {
    href = build(q, a, s);
    if (href.length <= R.maxHref) break;
  }
  return href;
}

/*
 * The one rule from a request outcome to what the panel shows. outcome is what request() returns:
 *   { status, body, retryAfter }  (body = parsed JSON)   or   { error: 'network'|'timeout'|'json'|'aborted' }
 * -> { kind, reply, sourcesLine, contact (email|null), retryAfterS, keep (goes into history), failed }
 * Anything that is not a well-formed contract response is 'unavailable': the calm line + the contact. Raw errors never show.
 */
export function toViewModel(outcome, cfg = ZP_CHAT_UI, nowMs = Date.now()) {
  const fail = () => ({ kind: 'unavailable', reply: PERSONA.copy.unavailable, sourcesLine: '', cards: [], contact: PERSONA.contactEmail, retryAfterS: 0, keep: false, failed: true, title: '' });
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
    cards: kind === 'notes' ? shapeCards(b.cards) : [],
    contact,
    retryAfterS,
    keep: HISTORY_KINDS.has(kind),
    failed: kind === 'unavailable',
    title: kind === 'notes' ? cleanResponseTitle(b.title) : '',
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

// t770u: the answer as plain text (copy button, history): no markdown marks, no citation links, paragraphs kept, typographic quotes.
export function answerPlain(reply) {
  const blocks = parseMarkdown(reply);
  if (!blocks.length) return displayText(reply);
  return blocksToPlain(blocks).split('\n\n').map((p) => displayText(p)).join('\n\n');
}
const isRichReply = (reply) => /\]\(#n:|^\s{0,3}#{1,6}\s|\*\*/m.test(String(reply ?? ''));

// Copy text to the clipboard: the async Clipboard API, else a hidden textarea + execCommand. Resolves true / false, never throws.
async function copyToClipboard(doc, text) {
  const view = doc.defaultView || globalThis;
  try {
    if (view.navigator && view.navigator.clipboard && typeof view.navigator.clipboard.writeText === 'function') { await view.navigator.clipboard.writeText(text); return true; }
  } catch (_) { /* fall through */ }
  try {
    if (typeof doc.execCommand === 'function' && doc.body) {
      const ta = doc.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      doc.body.appendChild(ta);
      ta.select();
      const ok = doc.execCommand('copy');
      doc.body.removeChild(ta);
      return ok === true;
    }
  } catch (_) { /* no clipboard */ }
  return false;
}

let SEQ = 0;   // unique ids when more than one panel is mounted on a page

// Panels per tab id. A tab renders only when enabled AND it has a panel here.
// t808u MARQUEE (bar layout): the open chip row advances by itself, slowly, as a seamless loop. The row holds the chip set TWICE (the second set is the
// .zpc-chip--dup clones, aria-hidden, tabindex -1); one set's width is the period and scrollLeft wraps by it, so the wrap is invisible.
// Speed and resume delay: cfg.marqueePxPerS / cfg.marqueeResumeMs (ZP_CHAT_UI, the only home). One requestAnimationFrame at a time, only while the
// row is wanted (bar open, no question asked yet), on screen (IntersectionObserver + isConnected) and motion is allowed (prefers-reduced-motion off).
// Held (no advance) while a finger / mouse button is down, a mouse hovers, a chip has focus, or for cfg.marqueeResumeMs after any of these ends or the
// row was scrolled by something else (a swipe's momentum, the wheel, the keyboard). row[data-marquee] is 'on' while the frame loop is scheduled, else 'off'.
// Returns { setWanted(bool), destroy() }; every listener goes through `on` so unmount removes it.
function createMarquee(row, doc, cfg, on) {
  const win = doc.defaultView || globalThis;
  const raf = typeof win.requestAnimationFrame === 'function' ? (f) => win.requestAnimationFrame(f) : null;
  const caf = typeof win.cancelAnimationFrame === 'function' ? (i) => win.cancelAnimationFrame(i) : () => {};
  const mq = typeof win.matchMedia === 'function' ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const clock = () => (win.performance && typeof win.performance.now === 'function' ? win.performance.now() : Date.now());
  const speed = Number(cfg.marqueePxPerS), resume = Number(cfg.marqueeResumeMs);
  let id = 0, wanted = false, onScreen = true, dead = false, io = null;
  let pos = 0, setTo = 0, last = 0, holdUntil = 0, down = false, touching = false, hover = false, focused = false;
  const flag = (v) => row.setAttribute('data-marquee', v);
  flag('off');
  const reduced = () => !!(mq && mq.matches);
  const visible = () => row.isConnected !== false && !row.hidden && (typeof row.getClientRects !== 'function' || row.getClientRects().length > 0);
  const canRun = () => !dead && wanted && onScreen && !!raf && speed > 0 && !reduced() && visible();
  const period = () => {
    const a = row.querySelector('.zpc-chip:not(.zpc-chip--dup)'), d = row.querySelector('.zpc-chip--dup');
    return a && d ? d.offsetLeft - a.offsetLeft : 0;
  };
  // a detached / hidden row may never get pointerup / pointerleave / focusout: stopping clears every hold so a return starts clean
  const stop = () => { if (id) caf(id); id = 0; down = touching = hover = focused = false; flag('off'); };
  const frame = (ts) => {
    id = 0;
    if (!canRun()) { flag('off'); return; }
    const dt = Math.min(Math.max(ts - last, 0), 100);
    last = ts;
    if (Math.abs(row.scrollLeft - setTo) > 1.5) { pos = setTo = row.scrollLeft; holdUntil = ts + resume; }   // scrolled by hand / momentum / wheel: follow it, wait
    const p = period();
    if (!(down || touching || hover || focused || ts < holdUntil) && p > 0) {
      pos += speed * dt / 1000;
      while (pos >= p) pos -= p;                     // the second set looks exactly like the first: the wrap is invisible
      row.scrollLeft = pos;
      setTo = row.scrollLeft;
    }
    id = raf(frame);
  };
  const start = () => {
    if (id || !canRun()) return;
    if (row.scrollLeft < 1 && pos > 1) row.scrollLeft = pos;   // a re-attached row lost its scroll: go back to where the loop was
    pos = setTo = row.scrollLeft;
    last = clock();
    flag('on');
    id = raf(frame);
  };
  const release = () => { holdUntil = clock() + resume; };
  on(row, 'pointerdown', () => { down = true; });
  on(row, 'pointerup', (e) => { down = false; if (!e || e.pointerType !== 'touch') release(); });
  on(row, 'pointercancel', () => { down = false; });
  on(row, 'pointerenter', (e) => { if (e && (e.pointerType === 'mouse' || e.pointerType === 'pen')) hover = true; });
  on(row, 'pointerleave', (e) => { if (e && (e.pointerType === 'mouse' || e.pointerType === 'pen')) { hover = false; release(); } });
  on(row, 'touchstart', () => { touching = true; });
  const touchEnd = (e) => { if (!e || !e.targetTouches || e.targetTouches.length === 0) { touching = false; down = false; release(); } };
  on(row, 'touchend', touchEnd);
  on(row, 'touchcancel', touchEnd);
  on(row, 'focusin', () => { focused = true; });
  on(row, 'focusout', () => { focused = false; release(); });
  if (mq && typeof mq.addEventListener === 'function') on(mq, 'change', () => { if (reduced()) stop(); else start(); });
  if (typeof win.IntersectionObserver === 'function') {
    onScreen = false;                                // until the observer says the row is on screen
    io = new win.IntersectionObserver((entries) => {
      const e = entries[entries.length - 1];
      onScreen = !!(e && e.isIntersecting);
      if (onScreen) start(); else stop();
    });
    io.observe(row);
  }
  return {
    setWanted(v) { wanted = !!v; if (wanted) start(); else stop(); },
    destroy() { dead = true; stop(); if (io) io.disconnect(); io = null; },
  };
}

const PANELS = Object.freeze({ ask: askPanel });

function askPanel(doc, ctx) {
  const { cfg, on, state } = ctx;
  const barMode = ctx.layout === 'bar';   // t807u: the central ask bar layout (see mount opts.layout)
  const panel = make(doc, 'div', 'zpc-panel' + (barMode ? ' zpc-panel--bar' : ''));
  let historyShell = null;
  const setBar = (value) => { panel.setAttribute('data-bar', value); if (historyShell) historyShell.setAttribute('data-bar', value); };
  if (barMode) panel.setAttribute('data-bar', 'idle');   // idle -> open (bar tapped) -> talk (a question was asked)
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
  const send = make(doc, 'button', 'zpc-send', barMode ? '↑' : cfg.sendLabel);
  send.setAttribute('type', 'submit');
  if (barMode) send.setAttribute('aria-label', cfg.sendLabel);
  form.appendChild(label);
  form.appendChild(input);
  form.appendChild(send);

  const scrollEnd = () => { list.scrollTop = list.scrollHeight; };
  const add = (node) => { list.appendChild(node); scrollEnd(); return node; };

  // ---- t770u markdown view: DOM APIs only (createElement / createTextNode / textContent), never innerHTML of model text ----
  const retryButtons = [];
  const historyControls = [];
  let saveTurn = () => {};
  let msgSeq = 0;
  const trimRuns = (runs) => runs.map((r, i) => ({ ...r, t: i === 0 ? r.t.replace(/^\s+/, '') : i === runs.length - 1 ? r.t.replace(/\s+$/, '') : r.t }));
  const renderRuns = (runs, parent, refs) => {
    const rs = trimRuns(runs);
    rs.forEach((r, i) => {
      const prev = i > 0 ? rs[i - 1].t.slice(-1) : '';
      const next = i < rs.length - 1 ? rs[i + 1].t.charAt(0) : '';
      const t = cleanOutside(r.t, prev, next);
      if (!t) return;
      if (r.k === 'em') parent.appendChild(make(doc, 'em', 'zpc-em', t));
      else if (r.k === 'b') parent.appendChild(make(doc, 'strong', 'zpc-lead', t));
      else if (r.k === 'cite' && refs && refs.has(r.id)) {
        const a = make(doc, 'a', 'zpc-cite', t);
        a.setAttribute('href', '#' + refs.domId(r.id));
        a.setAttribute('data-note', r.id);
        on(a, 'click', (e) => { if (e && typeof e.preventDefault === 'function') e.preventDefault(); refs.open(r.id); });
        parent.appendChild(a);
      } else parent.appendChild(doc.createTextNode(t));
    });
  };
  const renderBlocks = (blocks, parent, refs) => {
    for (const b of blocks) {
      if (b.type === 'h') { const h = make(doc, b.level <= 2 ? 'h3' : 'h4', 'zpc-h'); renderRuns(b.runs, h, refs); parent.appendChild(h); }
      else if (b.type === 'ul') {
        const ul = make(doc, 'ul', 'zpc-ul');
        for (const it of b.items) { const li = make(doc, 'li', 'zpc-li'); renderRuns(it, li, refs); ul.appendChild(li); }
        parent.appendChild(ul);
      } else { const p = make(doc, 'p', 'zpc-p'); renderRuns(b.runs, p, refs); parent.appendChild(p); }
    }
  };
  // REFERENCED HIGHLIGHTS (t780u): one card per picked BOOK (title bold, author below). Tapping it opens that book's picked highlights,
  // verbatim. The first cfg.refsShown cards show, the rest wait behind "View all N books". A card is a button (aria-expanded, >= 44px);
  // a citation link opens the card of its book (byNote: highlight id -> card id).
  const buildRefs = (cards) => {
    const mid = `zpc-${ctx.uid}-${++msgSeq}`;
    const node = make(doc, 'section', 'zpc-refs');
    node.setAttribute('aria-label', cfg.refsTitle);
    node.appendChild(make(doc, 'h3', 'zpc-refs-title', cfg.refsTitle));
    const ul = make(doc, 'ul', 'zpc-cards');
    const items = new Map();
    const byNote = new Map();
    cards.forEach((c, i) => {
      for (const h of c.highlights) byNote.set(h.id, c.id);
      const li = make(doc, 'li', 'zpc-card' + (c.cited ? ' zpc-card--cited' : ''));
      li.setAttribute('id', `${mid}-${c.id}`);
      li.setAttribute('data-note', c.id);
      li.hidden = i >= cfg.refsShown;
      const bodyId = `${mid}-${c.id}-text`;
      const btn = make(doc, 'button', 'zpc-card-btn');
      btn.setAttribute('type', 'button');
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', bodyId);
      btn.appendChild(make(doc, 'span', 'zpc-card-book', displayText(c.book)));
      if (c.author) btn.appendChild(make(doc, 'span', 'zpc-card-author', displayText(c.author)));
      const body = make(doc, 'div', 'zpc-card-body');
      body.setAttribute('id', bodyId);
      body.hidden = true;
      for (const h of c.highlights) {
        const p = make(doc, 'p', 'zpc-card-text', displayText(h.text));
        p.setAttribute('data-highlight', h.id);
        body.appendChild(p);
      }
      const toggle = (open) => { body.hidden = !open; btn.setAttribute('aria-expanded', open ? 'true' : 'false'); };
      on(btn, 'click', () => toggle(body.hidden));
      li.appendChild(btn);
      li.appendChild(body);
      ul.appendChild(li);
      items.set(c.id, { li, btn, toggle });
    });
    node.appendChild(ul);
    let all = false;
    let more = null;
    const showAll = (v) => {
      all = v;
      cards.forEach((c, i) => { items.get(c.id).li.hidden = !v && i >= cfg.refsShown; });
      if (more) { more.textContent = v ? cfg.showFewerLabel : cfg.viewAllLabel.replace('{n}', String(cards.length)); more.setAttribute('aria-expanded', v ? 'true' : 'false'); }
    };
    if (cards.length > cfg.refsShown) {
      more = make(doc, 'button', 'zpc-viewall', cfg.viewAllLabel.replace('{n}', String(cards.length)));
      more.setAttribute('type', 'button');
      more.setAttribute('aria-expanded', 'false');
      on(more, 'click', () => showAll(!all));
      node.appendChild(more);
    }
    return {
      node,
      has: (id) => byNote.has(id),
      domId: (id) => `${mid}-${byNote.get(id)}`,
      open(id) {
        const it = items.get(byNote.get(id));
        if (!it) return;
        if (it.li.hidden) showAll(true);
        it.toggle(true);
        if (typeof it.li.scrollIntoView === 'function') it.li.scrollIntoView({ block: 'nearest' });
        if (typeof it.btn.focus === 'function') it.btn.focus();
      },
    };
  };

  // question: the user's question this reply answers. Only answers pass it (the greeting does not): the report link is added then.
  const librarian = (vm, question) => {
    const msg = make(doc, 'div', 'zpc-msg zpc-msg--lib' + (vm.failed ? ' zpc-msg--failed' : ''));
    msg.setAttribute('data-kind', vm.kind);
    const cards = vm.cards || [];
    const refs = cards.length ? buildRefs(cards, msg) : null;
    // t770u: a plain one-paragraph reply keeps the old <p> (text nodes only); anything with sections, bold or citations is the markdown view
    const blocks = vm.kind === 'notes' || vm.kind === 'set' ? parseMarkdown(vm.reply) : [];
    const plainOne = blocks.length <= 1 && (!blocks.length || (blocks[0].type === 'p' && blocks[0].runs.every((r) => r.k !== 'cite')));
    let reply;
    if (plainOne) {
      reply = make(doc, 'p', 'zpc-reply');
      for (const part of displayParts(vm.reply)) reply.appendChild(part.em ? make(doc, 'em', null, part.t) : doc.createTextNode(part.t));
    } else {
      reply = make(doc, 'div', 'zpc-reply zpc-md');
      renderBlocks(blocks, reply, refs);
    }
    msg.appendChild(reply);
    if (!plainOne || refs) msg.className += ' zpc-msg--rich';
    if (refs) msg.appendChild(refs.node);
    else if (vm.sourcesLine) msg.appendChild(make(doc, 'p', 'zpc-sources', displayText(vm.sourcesLine)));
    if (vm.contact) {
      const line = make(doc, 'p', 'zpc-contact');
      const a = make(doc, 'a', 'zpc-contact-link', `${cfg.contactLabel}: ${vm.contact}`);
      a.setAttribute('href', 'mailto:' + vm.contact);
      line.appendChild(a);
      msg.appendChild(line);
    }
    if (question !== undefined) {
      // t770u: Copy (the plain-text answer) and Retry (ask the same question again) under every answer
      const actions = make(doc, 'div', 'zpc-actions');
      const copy = make(doc, 'button', 'zpc-act zpc-copy', cfg.copyLabel);
      copy.setAttribute('type', 'button');
      on(copy, 'click', async () => {
        const ok = await copyToClipboard(doc, answerPlain(vm.reply));
        copy.textContent = ok ? cfg.copiedLabel : cfg.copyFailedLabel;
        state.timers.push(setTimeout(() => { copy.textContent = cfg.copyLabel; }, cfg.copiedMs));
      });
      const retry = make(doc, 'button', 'zpc-act zpc-retry', cfg.retryLabel);
      retry.setAttribute('type', 'button');
      retry.disabled = state.busy;
      on(retry, 'click', () => ask(question, false, true));
      retryButtons.push(retry);
      actions.appendChild(copy);
      actions.appendChild(retry);
      msg.appendChild(actions);
      const report = make(doc, 'a', 'zpc-report', cfg.report.label);
      report.setAttribute('href', reportHref(question, vm.reply, vm.sourcesLine, cfg));
      msg.appendChild(report);
    }
    return add(msg);
  };
  const user = (text) => add(make(doc, 'div', 'zpc-msg zpc-msg--user', text));
  const status = (text, extra = '') => add(make(doc, 'p', 'zpc-status' + extra, text));

  // opening line; then this visit's suggestions, fetched (never typed). Shown only if they arrive before the first question.
  // t807u bar layout: no greeting, no fetch; two curated rows sit under the centered Ask bar and loop independently.
  let suggest = null;
  const suggestButtons = [];
  const chipRows = [];
  let startTitle = null;
  let suggestionRows = null;
  let setStartVisible = () => {};
  const sctrl = new AbortController();
  state.suggestCtrl = sctrl;
  if (barMode) {
    startTitle = make(doc, 'h2', 'zpc-start-title', cfg.startTitle);
    suggestionRows = make(doc, 'div', 'zpc-suggestion-rows');
    suggestionRows.hidden = true;
    const marquees = [];
    const buildRow = (questions, rowNumber) => {
      const row = make(doc, 'div', 'zpc-chips');
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', `${cfg.suggestLabel} ${rowNumber}`);
      row.setAttribute('data-row', String(rowNumber));
      row.hidden = true;
      const asks = (Array.isArray(questions) ? questions : []).filter((q) => typeof q === 'string' && q.trim() && q.length <= LIMITS.maxMessageChars).slice(0, ZP_ASK.max);
      // the set twice: the second pass is the loop's seamless wrap (t808u); a clone is hidden from assistive tech and the tab order, a tap sends its question
      for (const dup of [false, true]) {
        asks.forEach((q, i) => {
          const b = make(doc, 'button', 'zpc-suggestion zpc-chip' + (dup ? ' zpc-chip--dup' : ''), q);   // textContent only
          b.setAttribute('type', 'button');
          if (dup) { b.setAttribute('aria-hidden', 'true'); b.setAttribute('tabindex', '-1'); }
          b.style.setProperty('--i', String(i));
          on(b, 'click', () => ask(q, false));
          row.appendChild(b);
          suggestButtons.push(b);
        });
      }
      chipRows.push(row);
      suggestionRows.appendChild(row);
      marquees.push(createMarquee(row, doc, cfg, on));
    };
    buildRow(ZP_ASK.questions, 1);
    buildRow(ZP_ASK.questionsRow2, 2);
    state.marquee = {
      setWanted(value) { for (const marquee of marquees) marquee.setWanted(value); },
      destroy() { for (const marquee of marquees) marquee.destroy(); },
    };
    setStartVisible = (visible) => {
      startTitle.hidden = !visible;
      suggestionRows.hidden = !visible;
      for (const row of chipRows) row.hidden = !visible;
      state.marquee.setWanted(visible);
    };
    const openBar = () => {
      if (panel.getAttribute('data-bar') !== 'idle') return;
      setBar('open');
      setStartVisible(true);
    };
    on(form, 'focusin', openBar);
    on(form, 'click', (e) => { openBar(); if (e && e.target === form && typeof input.focus === 'function') input.focus(); });
    openBar();   // pt868u (Blake Dec 7): the suggestions roll as soon as the Ask view is shown, not after the bar is tapped (no focus: no phone keyboard). The marquee itself waits until the row is on screen.
    ctx.api.suggestionsReady = Promise.resolve();
  } else {
  librarian({ kind: 'set', reply: PERSONA.copy.greeting, sourcesLine: '', contact: null, failed: false });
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
  }

  const setBusy = (busy) => {
    input.disabled = busy;
    send.disabled = busy;
    for (const b of suggestButtons) b.disabled = busy;
    for (const b of retryButtons) b.disabled = busy;
    for (const b of historyControls) b.disabled = busy;
    panel.setAttribute('aria-busy', busy ? 'true' : 'false');
  };

  async function ask(raw, fromInput, isRetry = false) {
    const text = String(raw || '').trim().slice(0, LIMITS.maxMessageChars);
    if (!text || state.busy || state.gone) return;
    state.busy = true;
    state.asked = true;
    setBusy(true);
    if (suggest) { list.removeChild(suggest); suggest = null; }
    const followUp = barMode && panel.getAttribute('data-bar') === 'talk';
    if (barMode) { setBar('talk'); setStartVisible(false); }
    if (fromInput) input.value = '';
    // t770u retry: the answer being retried leaves the history, so the model is not shown its own earlier reply to the same question
    if (isRetry) {
      const h = state.history;
      if (h.length >= 2 && h[h.length - 2].role === 'user' && h[h.length - 2].content === text) state.history = h.slice(0, -2);
    }
    const asked = user(text);
    if (followUp && typeof asked.scrollIntoView === 'function') asked.scrollIntoView({ block: 'start' });   // bar layout: the page scrolls to the new question (css scroll-margin keeps it under the header)
    const typing = status(cfg.typing, ' zpc-typing');
    const ctrl = new AbortController();
    state.ctrl = ctrl;
    const outcome = await request(text, state.history, { fetchImpl: ctx.fetchImpl, timeoutMs: cfg.timeoutMs, signal: ctrl.signal });
    if (state.gone) return;                          // unmounted while waiting: nothing is drawn
    state.ctrl = null;
    if (typing.parentNode) typing.parentNode.removeChild(typing);
    const vm = toViewModel(outcome, cfg);
    librarian(vm, text);
    if (vm.keep) {
      state.history = trimHistory([...state.history, { role: 'user', content: text }, { role: 'assistant', content: isRichReply(vm.reply) ? answerPlain(vm.reply) : vm.reply }]);
      if (barMode) saveTurn(text, vm);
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

  if (barMode) { panel.appendChild(startTitle); panel.appendChild(form); panel.appendChild(suggestionRows); panel.appendChild(list); }
  else { panel.appendChild(list); panel.appendChild(form); }
  panel.appendChild(make(doc, 'p', 'zpc-privacy', cfg.privacyLine));
  ctx.api.ask = (q) => ask(q, false);
  if (!barMode) return panel;

  // Saved chats belong to the members' bar layout only. Storage and sync failures are deliberately silent.
  const SIDEBAR_KEY = 'zp_chat_history_sidebar_v1';
  let storage = null;
  try {
    const candidate = globalThis.localStorage;
    if (candidate && typeof candidate.getItem === 'function' && typeof candidate.setItem === 'function' && typeof candidate.removeItem === 'function') {
      if (removeLegacyLocal(candidate)) storage = candidate; // a SecurityError here means: no storage and no history network calls
    }
  } catch (_) { storage = null; }
  let historyStore = normalizeStore(null);
  let historyOwner = null;
  let activeThreadId = null;
  let drawerOpen = false;
  let sidebarHidden = false;
  try { sidebarHidden = storage && storage.getItem(SIDEBAR_KEY) === 'hidden'; } catch (_) { sidebarHidden = false; }

  historyShell = make(doc, 'div', 'zpc-history-shell');
  historyShell.setAttribute('data-bar', panel.getAttribute('data-bar') || 'open');
  const sidebar = make(doc, 'aside', 'zpc-history-sidebar');
  sidebar.setAttribute('aria-label', 'Chat history');
  const historyTitle = make(doc, 'h2', 'zpc-history-title');
  const historyHeading = make(doc, 'button', 'zpc-history-heading', cfg.conversationsLabel);
  historyHeading.setAttribute('type', 'button');
  historyTitle.appendChild(historyHeading);
  const historyList = make(doc, 'div', 'zpc-history-list');
  historyList.setAttribute('aria-label', 'Saved chats');
  sidebar.appendChild(historyTitle);
  sidebar.appendChild(historyList);
  const main = make(doc, 'div', 'zpc-history-main');
  const toggle = make(doc, 'button', 'zpc-history-toggle', '☰');
  toggle.setAttribute('type', 'button');
  toggle.setAttribute('aria-controls', `zpc-history-${ctx.uid}`);
  sidebar.setAttribute('id', `zpc-history-${ctx.uid}`);
  const backdrop = make(doc, 'button', 'zpc-history-backdrop');
  backdrop.setAttribute('type', 'button');
  backdrop.setAttribute('aria-label', 'Close chat history');
  backdrop.hidden = true;
  main.appendChild(toggle);
  main.appendChild(panel);
  historyShell.appendChild(sidebar);
  historyShell.appendChild(main);
  historyShell.appendChild(backdrop);

  const win = doc.defaultView || globalThis;
  const media = typeof win.matchMedia === 'function' ? win.matchMedia('(max-width: 899px)') : null;
  const updateHeaderOffset = () => {
    const head = typeof doc.querySelector === 'function' ? doc.querySelector('.zp-head') : null;
    let top = 96;
    if (head && typeof head.getBoundingClientRect === 'function') {
      const rect = head.getBoundingClientRect();
      if (rect && Number.isFinite(rect.bottom) && rect.bottom > 0) top = Math.ceil(rect.bottom);
    }
    historyShell.style.setProperty('--zpc-history-top', `${top}px`);
  };
  const applyChrome = () => {
    const narrow = !!(media && media.matches);
    historyShell.setAttribute('data-sidebar', sidebarHidden ? 'hidden' : 'shown');
    historyShell.setAttribute('data-drawer', drawerOpen ? 'open' : 'closed');
    backdrop.hidden = !narrow || !drawerOpen;
    sidebar.setAttribute('aria-hidden', narrow ? (drawerOpen ? 'false' : 'true') : (sidebarHidden ? 'true' : 'false'));
    toggle.setAttribute('aria-expanded', narrow ? (drawerOpen ? 'true' : 'false') : (sidebarHidden ? 'false' : 'true'));
    toggle.setAttribute('aria-label', narrow ? (drawerOpen ? 'Close chat history' : 'Open chat history') : (sidebarHidden ? 'Show chat history' : 'Hide chat history'));
    toggle.textContent = narrow ? (drawerOpen ? '×' : '☰') : (sidebarHidden ? '☰' : '‹');
  };
  const setDrawer = (open) => { drawerOpen = !!open; applyChrome(); };
  on(toggle, 'click', () => {
    if (media && media.matches) setDrawer(!drawerOpen);
    else {
      sidebarHidden = !sidebarHidden;
      try { if (storage) storage.setItem(SIDEBAR_KEY, sidebarHidden ? 'hidden' : 'shown'); } catch (_) { /* a visual preference only */ }
      applyChrome();
    }
  });
  on(backdrop, 'click', () => setDrawer(false));
  if (media && typeof media.addEventListener === 'function') on(media, 'change', () => { drawerOpen = false; applyChrome(); });
  updateHeaderOffset();
  if (typeof win.addEventListener === 'function') {
    on(win, 'scroll', updateHeaderOffset);
    on(win, 'resize', updateHeaderOffset);
  }
  // Capture runs before the notebook replaces its header: reset only when Ask was already mounted, not when returning from another tab.
  if (typeof doc.addEventListener === 'function') on(doc, 'click', (e) => {
    if (historyShell.isConnected === false) return;
    const target = e && e.target;
    const askTab = target && typeof target.closest === 'function' ? target.closest('[data-view="ask"]') : null;
    if (askTab) startFresh();
  }, true);

  const nextStamp = () => {
    let latest = 0;
    for (const t of historyStore.threads) latest = Math.max(latest, t.updatedAt);
    for (const d of historyStore.deleted) latest = Math.max(latest, d.deletedAt);
    return Math.max(Date.now(), latest + 1);
  };
  const resetConversation = () => {
    activeThreadId = null;
    state.history = [];
    state.asked = false;
    input.value = '';
    retryButtons.length = 0;
    while (list.firstChild) list.removeChild(list.firstChild);
    setBar('open');
    setStartVisible(true);
  };
  const renderHistory = () => {
    while (historyList.firstChild) historyList.removeChild(historyList.firstChild);
    historyControls.length = 0;
    historyControls.push(historyHeading);
    historyHeading.disabled = state.busy;
    for (const thread of historyStore.threads) {
      const item = make(doc, 'div', 'zpc-history-item' + (thread.id === activeThreadId ? ' zpc-history-item--active' : ''));
      const open = make(doc, 'button', 'zpc-history-open', thread.title);
      open.setAttribute('type', 'button');
      open.setAttribute('aria-current', thread.id === activeThreadId ? 'true' : 'false');
      open.disabled = state.busy;
      const del = make(doc, 'button', 'zpc-history-delete', '×');
      del.setAttribute('type', 'button');
      del.setAttribute('aria-label', 'Delete chat');
      del.disabled = state.busy;
      on(open, 'click', () => openThread(thread.id));
      on(del, 'click', () => deleteThread(thread.id));
      item.appendChild(open);
      item.appendChild(del);
      historyList.appendChild(item);
      historyControls.push(open, del);
    }
  };
  const applyRemote = (remote) => {
    if (!remote || state.gone || !storage) return;
    if (historyOwner && remote.owner !== historyOwner) return; // never merge two accounts if a session changes mid-request
    const memory = historyStore;
    historyOwner = remote.owner;
    historyStore = mergeStores(mergeStores(loadLocal(storage, historyOwner), remote.store), memory);
    saveLocal(storage, historyStore, historyOwner);
    renderHistory();                         // list only: an answer in progress is never cleared or redrawn
  };
  const persist = () => {
    historyStore = normalizeStore(historyStore);
    renderHistory();
    if (!storage || !historyOwner) return;  // before ownership, or after a failed lookup, this turn is memory only
    saveLocal(storage, historyStore, historyOwner);
    pushRemote(ctx.fetchImpl, historyStore).then(applyRemote).catch(() => {});
  };
  function startFresh() {
    if (state.busy || state.gone) return false;
    resetConversation();
    renderHistory();
    setDrawer(false);
    return true;
  }
  function openThread(id) {
    if (state.busy || state.gone) return;
    const thread = historyStore.threads.find((t) => t.id === id);
    if (!thread) return;
    resetConversation();
    activeThreadId = id;
    const history = [];
    for (const turn of thread.turns) {
      const vm = { kind: turn.a.kind, reply: turn.a.reply, sourcesLine: turn.a.sourcesLine, cards: shapeCards(turn.a.cards), contact: turn.a.contact, failed: turn.a.failed };
      user(turn.q);
      librarian(vm, turn.q);                 // exactly the live answer path: markdown, cards and citation clicks included
      history.push({ role: 'user', content: turn.q }, { role: 'assistant', content: isRichReply(vm.reply) ? answerPlain(vm.reply) : vm.reply });
    }
    state.history = history;
    state.asked = history.length > 0;
    setBar('talk');
    setStartVisible(false);
    renderHistory();
    setDrawer(false);
  }
  function deleteThread(id) {
    if (state.busy || state.gone) return;
    if (!historyStore.threads.some((t) => t.id === id)) return;
    const deletedAt = nextStamp();
    historyStore = normalizeStore({
      v: 1,
      threads: historyStore.threads.filter((t) => t.id !== id),
      deleted: [...historyStore.deleted.filter((d) => d.id !== id), { id, deletedAt }],
    });
    if (activeThreadId === id) resetConversation();
    persist();
  }
  saveTurn = (question, vm) => {
    if (state.gone) return;
    const stamp = nextStamp();
    let thread = historyStore.threads.find((t) => t.id === activeThreadId);
    if (!thread) {
      thread = { id: `zpc-${stamp.toString(36)}-${(++msgSeq).toString(36)}-${Math.random().toString(36).slice(2, 9)}`, title: labelFromQuestion(question), createdAt: stamp, updatedAt: stamp, turns: [] };
      activeThreadId = thread.id;
    }
    const fallbackTitle = labelFromQuestion(thread.turns[0]?.q || question);
    if (vm.title && (!thread.title || thread.title === fallbackTitle)) thread.title = vm.title; // the first model title wins
    thread.updatedAt = stamp;
    thread.turns = [...thread.turns, {
      q: question,
      a: { kind: vm.kind, reply: vm.reply, sourcesLine: vm.sourcesLine, cards: vm.cards || [], contact: vm.contact, failed: vm.failed === true },
    }].slice(-LIMITS_H.maxTurnsPerThread);
    historyStore = normalizeStore({ v: 1, threads: [thread, ...historyStore.threads.filter((t) => t.id !== thread.id)], deleted: historyStore.deleted });
    persist();
  };
  on(historyHeading, 'click', startFresh);
  ctx.api.startFresh = startFresh;
  applyChrome();
  renderHistory();                           // empty until a validated owner allows the scoped cache and remote stores to merge
  if (storage) fetchRemote(ctx.fetchImpl).then(applyRemote).catch(() => {});
  return historyShell;
}

export function mount(el, opts = {}) {
  const cfg = opts.config || ZP_CHAT_UI;
  const noop = { mounted: false, unmount: () => false };
  if (!cfg.enabled || !el) return noop;
  const doc = el.ownerDocument || globalThis.document;
  if (doc && doc.head && typeof doc.getElementById === 'function') installTheme(doc, { surface: 'chat' });
  // t770u: the chat-only tokens (the citation link colour, shared/zp-chat-tokens.js) as one <style> text node, never an inline style
  if (doc && doc.head && typeof doc.getElementById === 'function' && !doc.getElementById(CHAT_TOKENS_STYLE_ID)) {
    const tk = doc.createElement('style');
    tk.setAttribute('id', CHAT_TOKENS_STYLE_ID);
    tk.textContent = chatTokensCss();
    doc.head.appendChild(tk);
  }   // light tokens, reuses the page's first-paint node
  const listeners = [];
  const on = (t, type, fn, options) => { t.addEventListener(type, fn, options); listeners.push([t, type, fn, options]); };
  const state = { busy: false, gone: false, asked: false, history: [], ctrl: null, suggestCtrl: null, marquee: null, timers: [] };
  const api = {};
  const ctx = { cfg, on, state, api, fetchImpl: opts.fetch || globalThis.fetch, uid: ++SEQ, layout: opts.layout === 'bar' ? 'bar' : 'default' };

  const tabs = cfg.tabs.filter((t) => t && t.enabled && PANELS[t.id]);
  const root = make(doc, 'div', ctx.layout === 'bar' ? 'zpc zpc--bar' : 'zpc');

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
  // t754u: the BETA label and line, under the tabs and above the panel (a small paragraph; the body face, not a title)
  const beta = make(doc, 'p', 'zpc-beta');
  beta.appendChild(make(doc, 'span', 'zpc-beta-tag', cfg.betaLabel));
  if (ctx.layout !== 'bar') beta.appendChild(make(doc, 'span', 'zpc-beta-line', cfg.betaLine));   // t821u: the bar (members Ask) shows the Beta mark only
  if (ctx.layout !== 'bar') root.appendChild(beta);   // bar layout: the Beta line goes under the panel (small, below the bar)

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
  if (ctx.layout === 'bar') root.appendChild(beta);
  el.appendChild(root);

  return {
    mounted: true,
    ask: (q) => (api.ask ? api.ask(q) : undefined),   // tests / host pages: same path as a tapped suggestion
    startFresh: () => (api.startFresh ? api.startFresh() : false),   // the same reset as the Conversations heading; false while busy
    suggestionsReady: api.suggestionsReady || Promise.resolve(),   // settles when this visit's suggestions are drawn (or not)
    unmount() {
      if (state.gone) return false;
      state.gone = true;
      if (state.ctrl) state.ctrl.abort();
      if (state.suggestCtrl) state.suggestCtrl.abort();
      if (state.marquee) state.marquee.destroy();
      for (const t of state.timers) clearTimeout(t);
      for (const [t, type, fn, options] of listeners) t.removeEventListener(type, fn, options);
      listeners.length = 0;
      while (el.firstChild) el.removeChild(el.firstChild);
      return true;
    },
  };
}
