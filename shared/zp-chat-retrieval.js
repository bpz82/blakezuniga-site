// shared/zp-chat-retrieval.js (t721u) — pure BM25 over the ZP notes passages. No deps, no network.
// SINGLE OWNER of the BM25 tunables (RETRIEVAL) and of the index policy (INDEX.includeJournal).
// Input: an index object {books:[{id,title,author}], passages:[{id,bookId,text}]} (tools/build-zp-notes-index.mjs).
// The inverted index is built once per isolate, lazily, and cached per index object (WeakMap).
// t737u: also owns hybridSearch (BM25 + meaning, RRF), HYBRID, DATA_FILES, semanticFloor and deriveMinCosine (below).
// t759u THE MEANING RULE IN PLAIN WORDS: the notes answer a question only when (1) the input guard lets it through
// (shared/zp-chat-guard.js, before any embed call), (2) the question is nearer to one of the topical probes than to every
// off-topic probe the guard lets through (the ANCHOR margin, anchors.bin), and (3) at least minSemanticHits passages
// reach the calibrated passage floor minCosine (calibration.json). Anchors and floor are fitted at deploy time from the
// calibration probes ONLY by deriveAnchorRule (tools/zp-chat-deploy-data.mjs). No anchors / no floor / foreign model ->
// BM25 only, exactly as before. deriveMinCosine (the t737u overlap rule) is kept only for its unit rows.
import { EMBED, cosineAll, topK, idsHash } from './zp-chat-embed.js';
import { countWords } from './zp-chat-md.js';

// BM25 tunables. k1/b: standard BM25. topK: passages handed to the model. minScore: below this the top passage
// does not cover the question, so the notes do not answer it and no engine is called.
// maxPassageChars: each passage is clipped to this before it reaches the prompt (keeps the prompt under budget).
// minTermFraction: the question is covered only when one passage contains at least this fraction of the question's
// distinct terms (rounded up). A single shared word is not enough: "what is the weather in Paris" must not be
// covered by a passage that only says "weather". minScore: a BM25 floor on that same passage's score.
export const RETRIEVAL = Object.freeze({
  k1: 1.2,
  b: 0.75,
  topK: 12,                    // t770u: 6 -> 12 notes per answer (grouped by book in the prompt); prompt budget in shared/zp-chat-persona.js
  minTermFraction: 0.6,
  minScore: 2.0,
  maxPassageChars: 360,
  // t780u (Blake t780u, audit: "several retrieved notes are 4-15 characters long"): a note of fewer words than this is never offered to the
  // model and never quoted (a label or a fragment is not an answer). 327 of 2,380 notes are shorter. The coverage decision (covered) is
  // computed before this filter, so the eval gates are unaffected; topK stays 12 (the filter runs before the cut to topK).
  // Round 4 (Blake 6:45 PM): 8 -> 6 so a short direct note (the Rockefeller note n0250, 7 words; t787u: its text removed from this public file, the library leak scan caught it) is offered and quotable.
  // THE ONE OWNER of this number: shared/zp-chat-sources.js isQuotable and the checks READ it; no other file holds a copy.
  minNoteWords: 6,
  // t737u hybrid (meaning) tunables; explained at HYBRID below.
  hybrid: Object.freeze({
    enabled: true,
    rrfK: 60,
    depth: 50,
    minSemanticHits: 3,
    slack: 0.03,
    calibrationMargin: 0.01,     // legacy (t737u) overlap margin: deriveMinCosine only, not used by the decision since t759u
    // t759u ANCHOR rule (the decision since t759u). anchorMargin: a question is on-topic only when its best cosine to a
    // TOPICAL probe beats its best cosine to a guard-passed OFF-TOPIC probe by at least this (0 = nearest anchor wins).
    // topicalKeep: the passage floor (minCosine) is fitted so this share of the topical probes that pass the anchor rule
    // still reach it. Both are applied at deploy time by deriveAnchorRule (tools/zp-chat-deploy-data.mjs).
    anchorMargin: 0,
    topicalKeep: 0.95,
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
  anchorsBin: 'anchors.bin',            // t759u: packed int8 probe vectors, topical rows first (same format as the notes)
  anchorsModule: 'anchor-vectors.js',   // generated at stage time from anchors.bin (export default '<base64>')
  suggestions: 'suggestions.json',
  library: 'notes-library.json',        // t787u: the members' notes page library (tools/build-zp-library.mjs); read by functions/api/zp-library.js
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

// t759u: the one STOP list, exported for the input guard (shared/zp-chat-guard.js). Read-only.
export const isStopWord = (w) => STOP.has(w);

// Light suffix stripping, applied identically to passages and questions.
function stem(w) {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}

// t759u: the ONE text folding (accents off, lower case, curly apostrophes to ', possessive 's dropped). Read by tokenize()
// and by the input guard (shared/zp-chat-guard.js), so the two can never disagree about a word.
export function foldText(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/'s\b/g, '');
}

// Unicode-aware: letters and digits from any script. Curly apostrophes fold to ', possessive 's is dropped.
export function tokenize(text) {
  if (typeof text !== 'string' || !text) return [];
  const s = foldText(text);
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
    clipped: String(p.text ?? '').replace(/\s+/g, ' ').trim().length > cfg.maxPassageChars,   // t780u: the text ends where the clip cut it, not at a sentence
    score: Math.round(score * 1000) / 1000,
  };
}

// t780u: ranked entries [i, score] whose note holds at least cfg.minNoteWords words (the ONE place that rule lives).
function offerable(built, ranked, cfg) {
  const min = cfg.minNoteWords || 0;
  return min ? ranked.filter(([i]) => countWords(built.docs[i].p.text) >= min) : ranked;
}

// t780u round 2: the question's content stems with their BM25 idf over this index, rarest first. A stem that no note holds is left out (no
// sentence could match it). This is the ONE owner of "what are the question's topic words": the same tokenize() (stop list + stemming) and the
// same idf as the ranking above; shared/zp-chat-sources.js reads it for the relevance gate. -> [{ stem, idf }]
export function topicStems(index, question) {
  const { N, postings } = indexFor(index);
  if (!N) return [];
  return [...new Set(tokenize(question))]
    .map((stem) => { const post = postings.get(stem); return post ? { stem, idf: Math.log(1 + (N - post.length + 0.5) / (post.length + 0.5)) } : null; })
    .filter(Boolean)
    .sort((a, b) => b.idf - a.idf || (a.stem < b.stem ? -1 : 1));
}

// Returns { covered, hits }. hits: up to topK passages with score > 0, best first, each
// {id, bookId, title, author, text (clipped), score}. covered: the best score reaches minScore.
export function search(index, query, cfg = RETRIEVAL) {
  const built = indexFor(index);
  const { ranked, covered } = rankBm25(index, query, cfg);
  return { covered, hits: offerable(built, ranked, cfg).slice(0, cfg.topK).map(([i, score]) => hitFor(built, i, score, cfg)) };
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
// t759u: the ANCHOR test. anchors = {vectors: packed int8 probe vectors, topical: n} (topical rows first, then the
// guard-passed off-topic probes). Returns the best topical cosine minus the best off-topic cosine, or null when the
// anchors do not hold both kinds. A question is on-topic only when this margin is >= hybrid.anchorMargin.
export function anchorMargin(queryVec, anchors) {
  if (!anchors || !anchors.vectors || !queryVec) return null;
  const cos = cosineAll(queryVec, anchors.vectors);
  const n = anchors.vectors.count, t = anchors.topical;
  if (!cos || !(t > 0) || !(t < n)) return null;
  let top = -Infinity, off = -Infinity;
  for (let i = 0; i < n; i++) { if (i < t) { if (cos[i] > top) top = cos[i]; } else if (cos[i] > off) off = cos[i]; }
  return top - off;
}

// t759u: the anchors are bound to the calibration that was made with them (same count, same probe-text hash, same dims).
export function anchorsBound(anchors, calibration) {
  const a = calibration && calibration.anchors;
  return Boolean(anchors && anchors.vectors && a && a.count === anchors.vectors.count && a.topical === anchors.topical
    && a.idsHash === anchors.vectors.idsHash && anchors.vectors.count > a.topical && a.topical > 0);
}

// t759u: the same vectors-and-anchors decision for the deploy tool and the eval: the calibration arithmetic in one place.
// topical / off: arrays of unit vectors (Float32Array); topBest / offBest: each probe's best passage cosine (the notes).
// Leave-one-out for the probes themselves (a probe never anchors itself). Returns the fitted rule and its own counts.
export function deriveAnchorRule({ top, off, topBest, offBest }, hybrid = HYBRID) {
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  const maxOf = (arr, vec, skip) => { let m = -Infinity; arr.forEach((u, j) => { if (u !== skip) { const s = dot(vec, u); if (s > m) m = s; } }); return m; };
  const topAccepted = [];
  let topKept = 0, offKept = 0;
  top.forEach((v, i) => {
    const margin = maxOf(top, v, v) - maxOf(off, v, null);
    if (margin >= hybrid.anchorMargin) { topAccepted.push(topBest[i]); }
  });
  topAccepted.sort((a, b) => a - b);
  // the floor: the (1 - topicalKeep) quantile of the accepted topical probes' best passage cosines, rounded DOWN
  const k = Math.floor((1 - hybrid.topicalKeep) * topAccepted.length);
  const minCosine = topAccepted.length ? Math.floor(topAccepted[k] * 1e6) / 1e6 : null;
  off.forEach((v, i) => {
    const margin = maxOf(top, v, null) - maxOf(off, v, v);
    if (margin >= hybrid.anchorMargin && minCosine !== null && offBest[i] >= minCosine) offKept++;
  });
  top.forEach((v, i) => {
    const margin = maxOf(top, v, v) - maxOf(off, v, null);
    if (margin >= hybrid.anchorMargin && minCosine !== null && topBest[i] >= minCosine) topKept++;
  });
  return { minCosine, anchorMargin: hybrid.anchorMargin, topicalKeep: hybrid.topicalKeep, topicalAccepted: topAccepted.length, topicalKept: topKept, offKept, offChecked: off.length };
}

export function hybridSearch(index, query, { queryVec = null, vectors = null, minCosine = null, anchors = undefined, cfg = RETRIEVAL, hybrid = cfg.hybrid || HYBRID, embed = EMBED } = {}) {
  const base = search(index, query, cfg);
  if (!hybrid.enabled || !embed.enabled || typeof minCosine !== 'number' || !vectorsMatch(index, vectors, queryVec)) return base;
  // t759u: anchors === null -> the anchor test is missing, so the meaning signal is off (BM25 only)
  if (anchors === null) return base;
  const cos = cosineAll(queryVec, vectors);
  if (!cos) return base;
  const sem = topK(cos, hybrid.depth, minCosine - hybrid.slack);
  let semCovered = sem.length >= hybrid.minSemanticHits && sem[0].score >= minCosine;
  if (semCovered && anchors !== undefined) {
    const m = anchorMargin(queryVec, anchors);
    semCovered = m !== null && m >= hybrid.anchorMargin;
  }
  if (!semCovered) return { covered: false, hits: base.hits };
  const fused = new Map();
  const add = (i, rank) => fused.set(i, (fused.get(i) || 0) + 1 / (hybrid.rrfK + rank + 1));
  if (base.covered) rankBm25(index, query, cfg).ranked.slice(0, hybrid.depth).forEach(([i], r) => add(i, r));
  sem.forEach(({ i }, r) => add(i, r));
  const built = indexFor(index);
  const hits = offerable(built, [...fused.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]), cfg)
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
