// shared/zp-chat-retrieval.js (t721u) — pure BM25 over the ZP notes passages. No deps, no network.
// SINGLE OWNER of the BM25 tunables (RETRIEVAL) and of the index policy (INDEX.includeJournal).
// Input: an index object {books:[{id,title,author}], passages:[{id,bookId,text}]} (tools/build-zp-notes-index.mjs).
// The inverted index is built once per isolate, lazily, and cached per index object (WeakMap).
// t737u: also owns hybridSearch (BM25 + meaning, RRF), HYBRID, DATA_FILES, semanticFloor and deriveMinCosine (below).
import { EMBED, cosineAll, topK, idsHash } from './zp-chat-embed.js';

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
  // t737u hybrid (meaning) tunables; explained at HYBRID below.
  hybrid: Object.freeze({
    enabled: true,
    rrfK: 60,
    depth: 50,
    minSemanticHits: 3,
    slack: 0.03,
    calibrationMargin: 0.01,
  }),
});

// t737u HYBRID (meaning-based) retrieval. search() stays the BM25 pop-out; hybridSearch() fuses the BM25 ranking with
// the cosine ranking of the question's embedding (shared/zp-chat-embed.js) by reciprocal-rank fusion (RRF).
//   enabled: false -> hybridSearch === search (the pop-out). rrfK: the RRF constant (score = sum 1/(rrfK + rank)).
//   depth: how many entries of each ranking take part. minSemanticHits / slack: the semantic side covers a question only
//   when its best cosine >= minCosine AND at least minSemanticHits passages are >= minCosine - slack; only those passages
//   enter the cosine ranking. calibrationMargin: when the off-topic and topical probe ranges overlap, the floor sits this
//   far ABOVE the highest off-topic probe (never lowered to catch topical ones). minCosine itself is GENERATED at deploy
//   time (zp-chat-data/calibration.json, tools/zp-chat-deploy-data.mjs); no number for it is typed anywhere. Absent or
//   foreign calibration (other model / dims) -> semantic off -> BM25 only.
export const HYBRID = RETRIEVAL.hybrid;   // the values live in RETRIEVAL.hybrid (above)

// The private data files the chat deploy produces (all under zp-chat-data/, gitignored, never under site/).
// functions/api/*.js must import them with literal paths (static imports); those import lines are the only other copies.
export const DATA_FILES = Object.freeze({
  dir: 'zp-chat-data',
  index: 'notes-index.json',
  vectorsBin: EMBED.vectorFile,
  vectorsModule: EMBED.vectorModule,
  calibration: 'calibration.json',
  suggestions: 'suggestions.json',
  queryVectors: 'query-vectors.json',   // deploy tool only (probes + check questions + pool); read by the real-data check, never staged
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

// BM25 ranking of every passage that shares a term with the question: {ranked:[[i, score]], covered}. search() and
// hybridSearch() both read it, so the BM25 side of hybrid is exactly search().
function rankBm25(index, query, cfg) {
  const { docs, N, avgdl, postings } = indexFor(index);
  const terms = [...new Set(tokenize(query))];
  if (!terms.length || !N) return { ranked: [], covered: false };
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
  return { ranked, covered };
}

function hitFor(built, i, score, cfg) {
  const p = built.docs[i].p;
  const book = built.books.get(p.bookId) || {};
  return {
    id: p.id,
    bookId: p.bookId,
    title: book.title || p.bookId || '',
    author: book.author || '',
    text: clipPassage(p.text, cfg.maxPassageChars),
    score: Math.round(score * 1000) / 1000,
  };
}

// Returns { covered, hits }. hits: up to topK passages with score > 0, best first, each
// {id, bookId, title, author, text (clipped), score}. covered: the best score reaches minScore.
export function search(index, query, cfg = RETRIEVAL) {
  const built = indexFor(index);
  const { ranked, covered } = rankBm25(index, query, cfg);
  return { covered, hits: ranked.slice(0, cfg.topK).map(([i, score]) => hitFor(built, i, score, cfg)) };
}

// The calibrated cosine floor, or null (semantic off): calibration must come from THIS model + dims and hold a floor in (0, 1).
export function semanticFloor(calibration, embed = EMBED) {
  if (!calibration || typeof calibration !== 'object') return null;
  if (calibration.model !== embed.model || calibration.dims !== embed.dims) return null;
  const m = calibration.minCosine;
  return typeof m === 'number' && Number.isFinite(m) && m > 0 && m < 1 ? m : null;
}

const HASHES = new WeakMap();
function passagesHash(index) {
  let h = HASHES.get(index);
  if (h === undefined) {
    h = idsHash((index.passages || []).map((p) => p.id));
    HASHES.set(index, h);
  }
  return h;
}

// True when packed vectors belong to this index (same count, same ids in the same order) and the query has their dims.
export function vectorsMatch(index, vectors, queryVec) {
  return Boolean(vectors && queryVec && Array.isArray(index?.passages) && vectors.count === index.passages.length
    && vectors.dims === queryVec.length && vectors.idsHash === passagesHash(index));
}

// Hybrid search. Same shape as search(): {covered, hits}. opts: {queryVec, vectors (unpackVectors), minCosine, cfg, hybrid}.
// Returns EXACTLY search() when hybrid / EMBED is off, there is no query vector, no vectors, no floor, or the vectors do
// not match this index. t737u FIX 1: when the meaning signal is ACTIVE (the guard below passes), IT decides coverage:
// covered iff semCovered (the HYBRID rule). BM25's own coverage can not rescue a question the meaning signal rejects (a
// lone shared word like "best" / "plan" / "player" made BM25 cover off-topic probes). When covered, the BM25 ranking is
// still fused (RRF) if BM25 itself covers the question; otherwise its ranking is noise and only the cosine ranking is used.
// Rejected -> {covered:false, hits: search()'s hits}. hit.score is the fused RRF score x 1000 (rank order, not BM25 units).
export function hybridSearch(index, query, { queryVec = null, vectors = null, minCosine = null, cfg = RETRIEVAL, hybrid = cfg.hybrid || HYBRID, embed = EMBED } = {}) {
  const base = search(index, query, cfg);
  if (!hybrid.enabled || !embed.enabled || typeof minCosine !== 'number' || !vectorsMatch(index, vectors, queryVec)) return base;
  const cos = cosineAll(queryVec, vectors);
  if (!cos) return base;
  const sem = topK(cos, hybrid.depth, minCosine - hybrid.slack);
  const semCovered = sem.length >= hybrid.minSemanticHits && sem[0].score >= minCosine;
  if (!semCovered) return { covered: false, hits: base.hits };
  const fused = new Map();
  const add = (i, rank) => fused.set(i, (fused.get(i) || 0) + 1 / (hybrid.rrfK + rank + 1));
  if (base.covered) rankBm25(index, query, cfg).ranked.slice(0, hybrid.depth).forEach(([i], r) => add(i, r));
  sem.forEach(({ i }, r) => add(i, r));
  const built = indexFor(index);
  const hits = [...fused.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, cfg.topK)
    .map(([i, score]) => hitFor(built, i, score * 1000, cfg));
  return { covered: true, hits };
}

// CALIBRATION (deploy time): the floor sits strictly between the best cosines of the off-topic probes and of the topical
// probes (midpoint). If the ranges overlap, the floor is margin above the highest off-topic probe: every off-topic probe
// stays uncovered, and the topical probes below it are counted (missedTopical), never caught by lowering the floor.
export function deriveMinCosine(offTopicBest, topicalBest, { margin = HYBRID.calibrationMargin } = {}) {
  const off = (offTopicBest || []).filter(Number.isFinite);
  const top = (topicalBest || []).filter(Number.isFinite);
  if (!off.length || !top.length) return null;
  const offTopicMax = Math.max(...off);
  const topicalMin = Math.min(...top);
  const overlap = offTopicMax >= topicalMin;
  let minCosine = Math.round((overlap ? offTopicMax + margin : (offTopicMax + topicalMin) / 2) * 1e6) / 1e6;
  if (minCosine <= offTopicMax) minCosine = offTopicMax + 1e-6;   // rounding never lands on an off-topic probe
  const missedTopical = top.filter((c) => c < minCosine).length;
  return { minCosine, offTopicMax, topicalMin, overlap, missedTopical };
}

function clipPassage(text, maxChars) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxChars) return s;
  const cut = s.slice(0, Math.max(0, maxChars - 1));
  const sp = cut.lastIndexOf(' ');
  return (sp > maxChars * 0.5 ? cut.slice(0, sp) : cut).replace(/[\s,;:.]+$/, '') + '…';
}
