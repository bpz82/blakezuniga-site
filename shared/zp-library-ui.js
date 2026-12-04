/*
 * shared/zp-library-ui.js (t787u, preview only). The notes page's library logic. PURE helpers (no DOM at import, no globals, no storage,
 * no network; Node 20+ and the browser) + two DOM builders that take the document as an argument and use only createElement,
 * createTextNode and textContent (NEVER innerHTML: the text is Blake's private notes, rendered as text nodes).
 *
 * The data (functions/api/zp-library.js): {v, books:[{id,title,author,count}], quotes:[{id,bookId,text}]}.
 *   groupByBook(lib)            -> [{ book, quotes:[quote...] }] ordered by title (folded); each book's quote order is kept
 *   parseQuery(q)               -> folded terms (case and accents ignored; every term must be found: AND)
 *   searchLibrary(prep, q)      -> { groups:[{ book, quotes }], quotes: N, books: M, terms }  (empty query = everything)
 *                                  A quote matches when every term is in its text OR its book's title / author.
 *   highlightRanges(text, terms)-> merged [start, end) ranges in the ORIGINAL text (accent / case folding is mapped back)
 *   segmentsOf(text, ranges)    -> [{ text, mark:boolean }] (the DOM builders turn each into a text node or a <mark>)
 *   summaryLine(q, b)           -> "N highlights in M books" (singular aware)
 *   debounce(fn, ms, timers)    -> a debounced function (timers = { set, clear }, default the globals; injectable for tests)
 * UI = { debounceMs, autoOpenMax }: the one place for the search delay and for how many matching highlights open books automatically.
 */
export const UI = Object.freeze({
  debounceMs: 180,    // search runs this long after the last key
  autoOpenMax: 120,   // a search matching at most this many highlights opens its books; more = books stay closed (tap to open)
});

// ---- folding: lower case, accents removed, mapped back to the original indices ----
const MARKS = /[̀-ͯ]/g;
export function foldChar(ch) {
  return ch.normalize('NFD').replace(MARKS, '').toLowerCase();
}
// -> { text: folded string, start: [orig start index per folded char], end: [orig end index per folded char] }
export function foldWithMap(s) {
  const src = String(s ?? '');
  let text = '';
  const start = [];
  const end = [];
  let i = 0;
  for (const ch of src) {
    const f = foldChar(ch);
    for (let k = 0; k < f.length; k++) { start.push(i); end.push(i + ch.length); }
    text += f;
    i += ch.length;
  }
  return { text, start, end };
}
export const fold = (s) => foldWithMap(s).text;

export function parseQuery(q) {
  const t = fold(String(q ?? '')).split(/\s+/).filter(Boolean);
  return [...new Set(t)];
}

// ---- grouping ----
const titleKey = (b) => fold(b.title).replace(/^(the|a|an)\s+/, '');
export function groupByBook(lib) {
  const books = lib && Array.isArray(lib.books) ? lib.books : [];
  const by = new Map(books.map((b) => [b.id, { book: b, quotes: [] }]));
  for (const q of lib && Array.isArray(lib.quotes) ? lib.quotes : []) {
    const g = by.get(q.bookId);
    if (g) g.quotes.push(q);   // a quote with an unknown book is not shown; order within a book = order in the data
  }
  return [...by.values()].sort((a, b) => {
    const x = titleKey(a.book), y = titleKey(b.book);
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

// prepared library: the groups plus a folded haystack per quote and per book (built once, searched many times)
export function prepare(lib) {
  const groups = groupByBook(lib).map((g) => ({
    book: g.book,
    bookHay: fold(g.book.title + ' ' + g.book.author),
    quotes: g.quotes.map((q) => ({ quote: q, text: fold(q.text) })),
  }));
  return { groups };
}

export function searchLibrary(prep, query) {
  const terms = Array.isArray(query) ? query : parseQuery(query);
  const groups = [];
  let nq = 0;
  for (const g of prep.groups) {
    const own = terms.filter((t) => g.bookHay.includes(t));
    const rest = terms.filter((t) => !own.includes(t));
    const quotes = [];
    for (const pq of g.quotes) if (rest.every((t) => pq.text.includes(t))) quotes.push(pq.quote);
    if (quotes.length) { groups.push({ book: g.book, quotes }); nq += quotes.length; }
  }
  return { groups, quotes: nq, books: groups.length, terms };
}

// ---- highlight ranges (in the original text) ----
export function highlightRanges(text, terms) {
  const m = foldWithMap(text);
  const raw = [];
  for (const t of terms || []) {
    if (!t) continue;
    let from = 0;
    for (;;) {
      const i = m.text.indexOf(t, from);
      if (i < 0) break;
      raw.push([m.start[i], m.end[i + t.length - 1]]);
      from = i + t.length;
    }
  }
  raw.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out = [];
  for (const r of raw) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

export function segmentsOf(text, ranges) {
  const s = String(text ?? '');
  const segs = [];
  let at = 0;
  for (const [a, b] of ranges || []) {
    if (a > at) segs.push({ text: s.slice(at, a), mark: false });
    segs.push({ text: s.slice(a, b), mark: true });
    at = b;
  }
  if (at < s.length) segs.push({ text: s.slice(at), mark: false });
  return segs;
}

export function summaryLine(quotes, books) {
  return `${quotes} ${quotes === 1 ? 'highlight' : 'highlights'} in ${books} ${books === 1 ? 'book' : 'books'}`;
}

export function debounce(fn, ms, timers) {
  const T = timers || { set: (f, d) => setTimeout(f, d), clear: (h) => clearTimeout(h) };
  let h = null;
  return (...args) => {
    if (h !== null) T.clear(h);
    h = T.set(() => { h = null; fn(...args); }, ms);
  };
}

// ---- DOM builders (document passed in; text nodes and <mark> only) ----
export function appendMarked(doc, parent, text, terms) {
  for (const s of segmentsOf(text, highlightRanges(text, terms))) {
    if (s.mark) { const m = doc.createElement('mark'); m.textContent = s.text; parent.appendChild(m); }
    else parent.appendChild(doc.createTextNode(s.text));
  }
}

// one quote: <li class="zpl-quote"><p>…</p></li>
export function buildQuoteNode(doc, quote, terms) {
  const li = doc.createElement('li');
  li.className = 'zpl-quote';
  const p = doc.createElement('p');
  appendMarked(doc, p, quote.text, terms);
  li.appendChild(p);
  return li;
}

// one book: <section class="zpl-book"><h2><button aria-expanded>title / author / count</button></h2><ul hidden>…</ul></section>
// The quote list is built the first time the book opens (a book can hold hundreds). open: boolean at build time.
export function buildBookNode(doc, group, terms, open) {
  const sec = doc.createElement('section');
  sec.className = 'zpl-book';
  const h = doc.createElement('h2');
  h.className = 'zpl-book-h';
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.className = 'zpl-book-btn';
  const title = doc.createElement('span');
  title.className = 'zpl-book-title';
  appendMarked(doc, title, group.book.title, terms);
  const author = doc.createElement('span');
  author.className = 'zpl-book-author';
  appendMarked(doc, author, group.book.author, terms);
  const count = doc.createElement('span');
  count.className = 'zpl-book-count';
  count.textContent = String(group.quotes.length);
  btn.append(title, author, count);
  h.appendChild(btn);
  const list = doc.createElement('ul');
  list.className = 'zpl-quotes';
  let built = false;
  const setOpen = (on) => {
    if (on && !built) { for (const q of group.quotes) list.appendChild(buildQuoteNode(doc, q, terms)); built = true; }
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    list.hidden = !on;
  };
  btn.addEventListener('click', () => setOpen(btn.getAttribute('aria-expanded') !== 'true'));
  list.id = 'zpl-q-' + String(group.book.id).replace(/[^A-Za-z0-9_-]/g, '');
  btn.setAttribute('aria-controls', list.id);
  sec.append(h, list);
  setOpen(!!open);
  return sec;
}
