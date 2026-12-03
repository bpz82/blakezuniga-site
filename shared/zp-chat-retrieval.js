// shared/zp-chat-retrieval.js (t721u) — pure BM25 over the ZP notes passages. No deps, no network.
// SINGLE OWNER of the BM25 tunables (RETRIEVAL) and of the index policy (INDEX.includeJournal).
// Input: an index object {books:[{id,title,author}], passages:[{id,bookId,text}]} (tools/build-zp-notes-index.mjs).
// The inverted index is built once per isolate, lazily, and cached per index object (WeakMap).

// BM25 tunables. k1/b: standard BM25. topK: passages handed to the model. minScore: below this the top passage
// does not cover the question, so the notes do not answer it and no engine is called.
// maxPassageChars: each passage is clipped to this before it reaches the prompt (keeps the prompt under budget).
// minTermFraction: the question is covered only when one passage contains at least this fraction of the question's
// distinct terms (rounded up). A single shared word is not enough: "what is the weather in Paris" must not be
// covered by a passage that only says "weather". minScore: a BM25 floor on that same passage's score.
export const RETRIEVAL = Object.freeze({
  k1: 1.2,
  b: 0.75,
  topK: 6,
  minTermFraction: 0.6,
  minScore: 2.0,
  maxPassageChars: 360,
});

// Index policy. Journal asides are Blake's own personal session notes (kind 'note' with a session date).
// They are excluded by default; tools/build-zp-notes-index.mjs reads this flag.
export const INDEX = Object.freeze({
  includeJournal: false,
});

const STOP = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'but', 'by', 'can', 'could', 'did', 'do', 'does', 'for',
  'from', 'had', 'has', 'have', 'he', 'her', 'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'me', 'my',
  'not', 'of', 'on', 'or', 'our', 'she', 'so', 'than', 'that', 'the', 'their', 'them', 'then', 'there', 'these',
  'they', 'this', 'to', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'who', 'why', 'will', 'with', 'would',
  'you', 'your', 'about', 'just', 'get', 'got', 'any', 'all', 'some', 'also', 'one', 'out', 'up', 'do', 'am',
  'wrote', 'written', 'write', 'book', 'author', 'say', 'says', 'said', 'tell', 'mean', 'means',
  // t721u filler / question vocabulary (Blake: "drop filler and question words like notes, say, what, does, about,
  // so the topic words decide"). Checked on the raw word before stemming, so each inflection is listed. Deliberately
  // NOT listed: "thought", "philosophy", author and book names; those can be the topic.
  'note', 'notes', 'quote', 'quotes', 'highlight', 'highlights', 'passage', 'passages', 'collection',
  'saying', 'talk', 'talks', 'talking', 'mention', 'mentions', 'think', 'thinks',
  'according', 'regarding', 'concerning', 'view', 'opinion', 'blake', 'zp', 'zuniga',
  'whom', 'whose', 'should', 'please', 'give', 'show', 'anything', 'something',
]);

// Light suffix stripping, applied identically to passages and questions.
function stem(w) {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}

// Unicode-aware: letters and digits from any script. Curly apostrophes fold to ', possessive 's is dropped.
export function tokenize(text) {
  if (typeof text !== 'string' || !text) return [];
  const s = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/'s\b/g, '');
  const words = s.match(/[\p{L}\p{N}]+/gu) || [];
  const out = [];
  for (const w of words) {
    if (w.length < 2 || STOP.has(w)) continue;
    out.push(stem(w));
  }
  return out;
}

const CACHE = new WeakMap();

function build(index) {
  const passages = Array.isArray(index?.passages) ? index.passages : [];
  const books = new Map((index?.books || []).map((b) => [b.id, b]));
  const docs = passages.map((p) => {
    // a passage is searchable by its text AND by its book's title and author ("who wrote X", "Dylan ...")
    const book = books.get(p.bookId) || {};
    const toks = tokenize(`${book.title || ''} ${book.author || ''} ${p.text}`);
    const tf = new Map();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    return { p, len: toks.length, tf };
  });
  const N = docs.length;
  const avgdl = N ? docs.reduce((a, d) => a + d.len, 0) / N : 0;
  const postings = new Map();   // term -> [{i, f}]
  docs.forEach((d, i) => {
    for (const [t, f] of d.tf) {
      let arr = postings.get(t);
      if (!arr) { arr = []; postings.set(t, arr); }
      arr.push({ i, f });
    }
  });
  return { docs, N, avgdl, postings, books };
}

function indexFor(index) {
  let built = CACHE.get(index);
  if (!built) {
    built = build(index);
    CACHE.set(index, built);
  }
  return built;
}

// Returns { covered, hits }. hits: up to topK passages with score > 0, best first, each
// {id, bookId, title, author, text (clipped), score}. covered: the best score reaches minScore.
export function search(index, query, cfg = RETRIEVAL) {
  const { docs, N, avgdl, postings, books } = indexFor(index);
  const terms = [...new Set(tokenize(query))];
  if (!terms.length || !N) return { covered: false, hits: [] };
  const scores = new Map();
  const matched = new Map();   // passage -> number of distinct question terms it contains
  for (const t of terms) {
    const post = postings.get(t);
    if (!post) continue;
    const n = post.length;
    const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
    for (const { i, f } of post) {
      const dl = docs[i].len || 1;
      const denom = f + cfg.k1 * (1 - cfg.b + cfg.b * (dl / (avgdl || 1)));
      const s = idf * (f * (cfg.k1 + 1)) / denom;
      scores.set(i, (scores.get(i) || 0) + s);
      matched.set(i, (matched.get(i) || 0) + 1);
    }
  }
  const need = Math.max(1, Math.ceil(terms.length * cfg.minTermFraction));
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  // covered: some single passage holds enough of the question's terms AND reaches the BM25 floor
  const covered = ranked.some(([i, score]) => matched.get(i) >= need && score >= cfg.minScore);
  const hits = ranked.slice(0, cfg.topK).map(([i, score]) => {
    const p = docs[i].p;
    const book = books.get(p.bookId) || {};
    return {
      id: p.id,
      bookId: p.bookId,
      title: book.title || p.bookId || '',
      author: book.author || '',
      text: clipPassage(p.text, cfg.maxPassageChars),
      score: Math.round(score * 1000) / 1000,
    };
  });
  return { covered, hits };
}

function clipPassage(text, maxChars) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxChars) return s;
  const cut = s.slice(0, Math.max(0, maxChars - 1));
  const sp = cut.lastIndexOf(' ');
  return (sp > maxChars * 0.5 ? cut.slice(0, sp) : cut).replace(/[\s,;:.]+$/, '') + '…';
}
