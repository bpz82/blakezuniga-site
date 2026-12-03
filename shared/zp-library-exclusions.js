// shared/zp-library-exclusions.js (t756u) — the ONE list of books that must NOT be in the ZP library (Blake t756u).
// Dependency-free ES module: no imports, runs in node tools and in the browser. The notes chat index builder
// (tools/build-zp-notes-index.mjs) applies it; the notes app and the landing count may import it later (do not copy it).
//
// A rule is DATA: {id, label, ids?, startsWith?, contains?, names?}
//   startsWith  normalised title phrases: the normalised title must START with the phrase (whole words)
//   contains    normalised title phrases: the normalised title must CONTAIN the phrase (whole words)
//   ids         exact book ids (optional extra)
//   names       people tied to the book (author names; used by the eval loader and the deploy guard, not for matching books)
// Normalisation (normalizeTitle): lowercase, curly -> straight apostrophes, apostrophes REMOVED (Founder's -> founders),
// every other non-alphanumeric run (colons, dashes, brackets...) -> one space, spaces collapsed. So subtitles after the
// phrase never matter ("Born of this Land: Chung Ju Yung") and "Advertising" alone never matches "Scientific Advertising".
export function normalizeTitle(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[‘’‛ʼ′]/g, "'")
    .replace(/'/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const rule = (r) => Object.freeze({ ids: Object.freeze([]), startsWith: Object.freeze([]), contains: Object.freeze([]), names: Object.freeze([]), ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Array.isArray(v) ? Object.freeze([...v]) : v])) });

export const ZP_EXCLUDED_BOOKS = Object.freeze([
  rule({ id: 'born-of-this-land', label: 'Born of This Land', startsWith: ['born of this land'], names: ['Chung Ju Yung'] }),
  // Blake typed "Solomelo"; the data's title is "The Dream of Solomeo" (book id the-dream-of-solomelo): both spellings match
  rule({ id: 'dream-of-solomeo', label: 'The Dream of Solomeo', ids: ['the-dream-of-solomelo', 'the-dream-of-solomeo'], startsWith: ['the dream of solomeo', 'the dream of solomelo'], names: ['Brunello Cucinelli'] }),
  rule({ id: 'ogilvy-unpublished', label: 'Ogilvy Unpublished', startsWith: ['ogilvy unpublished'], names: ['David Ogilvy'] }),
  rule({ id: 'scientific-advertising', label: 'Scientific Advertising', startsWith: ['scientific advertising'], names: ['Claude C. Hopkins'] }),
  // none in the data today; the rule stays (also covers "Founder's Notes" / "Founders' Notes": apostrophes are dropped)
  rule({ id: 'founders-notes', label: 'Founders Notes', contains: ['founders notes'] }),
]);

const hasWords = (hay, phrase) => ` ${hay} `.includes(` ${phrase} `);

function ruleMatches(r, book) {
  const id = book && book.id !== undefined && book.id !== null ? String(book.id) : '';
  if (id && r.ids.includes(id)) return true;
  const t = normalizeTitle(book && book.title);
  if (!t) return false;
  return r.startsWith.some((p) => t === p || t.startsWith(p + ' ')) || r.contains.some((p) => hasWords(t, p));
}

// the id of the first rule that excludes this book ({id,title}), else null
export function excludedRuleFor(book) {
  for (const r of ZP_EXCLUDED_BOOKS) if (ruleMatches(r, book)) return r.id;
  return null;
}
export const isExcludedBook = (book) => excludedRuleFor(book) !== null;

// books -> {kept:[book...], removed:[{id,title,rule}]} (input order kept; the input is not changed)
export function filterExcludedBooks(books) {
  const kept = [];
  const removed = [];
  for (const b of books || []) {
    const rule = excludedRuleFor(b);
    if (rule) removed.push({ id: String(b.id), title: String(b.title ?? ''), rule });
    else kept.push(b);
  }
  return { kept, removed };
}

// every person named by a rule (frozen list of {name, rule})
export const ZP_EXCLUDED_NAMES = Object.freeze(ZP_EXCLUDED_BOOKS.flatMap((r) => r.names.map((name) => Object.freeze({ name, rule: r.id }))));
