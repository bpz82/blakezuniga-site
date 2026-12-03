// shared/zp-chat-suggest.js (t737u) — suggested questions, generated from what the notes really cover. PURE: no I/O, no DOM.
// SINGLE OWNER of SUGGEST (count, clamp, pool size goal, verification bar, topic mining thresholds, blocklist, filler words,
// templates) and of the rules: candidate mining from the index (themes, authors, books), relevance of a hit to a candidate,
// candidate verification, and pickSuggestions (distinct, Fisher-Yates shuffled, seedable).
// Who uses it: tools/zp-chat-deploy-data.mjs generates + verifies the pool at deploy time (zp-chat-data/suggestions.json,
// private, never committed); functions/api/zp-chat-suggest.js picks from the pool on every request; the checks.
// Blake t738u: "make it so the suggested questions random and shuffeld generated ones about the actual notes ... why would
// you ask it about cost, thats random?" -> no hand-typed question exists anywhere; cost / access words are blocked.

export const SUGGEST = Object.freeze({
  count: 3,                 // questions per visit: the endpoint's default when ?n= is absent (the UI sends no n, so this is THE count)
  minN: 1,                  // the endpoint clamps ?n= to minN..maxN
  maxN: 6,
  poolMin: 40,              // the deploy tool reports a shortfall below this (it never hand-adds questions)
  minHits: 3,               // a candidate enters the pool only with >= minHits real, relevant hits
  // topic mining (themes = the notes' own most frequent content words)
  themeMinPassages: 6,      // a theme word appears in at least this many passages ...
  themeMinBooks: 3,         // ... across at least this many different books
  themeMaxShare: 0.12,      // words in more than this share of all passages are too generic to be a topic
  themeMinLength: 4,        // shortest theme stem
  themeDropSuffixes: Object.freeze(['ed', 'ful', 'ive', 'ous', 'ly', 'ing', 'al']),   // adjective / verb forms read badly as a topic
  maxThemes: 45,            // most theme candidates tried (most frequent first)
  perAuthorThemes: 2,       // author x theme pairs per author (the author's most frequent themes)
  skipBooks: Object.freeze(['extras']),   // pseudo-books: never a book or author suggestion
  // no suggestion may contain one of these words (whole word, case-insensitive; plural / -ing forms too):
  // money-and-access words (Blake t738u) and Blake's personal-life words.
  blocklist: Object.freeze([
    'cost', 'costs', 'price', 'prices', 'pricing', 'access', 'contact', 'email', 'apply', 'join', 'membership', 'member',
    'subscribe', 'subscription', 'buy', 'pay', 'paid', 'payment', 'lifetime', 'monthly', 'fee', 'fees', 'discount', 'refund',
    'zuniga', 'blake', 'blakes', 'girlfriend', 'boyfriend', 'wife', 'husband', 'ex', 'dating', 'divorce', 'sex', 'sexual',
    'drug', 'drugs', 'alcohol', 'sober', 'sobriety', 'rehab', 'therapy', 'therapist', 'diagnosis', 'medication', 'address',
    'phone', 'salary',
  ]),
  // generic words that are frequent in any prose but are not a topic (checked on the surface word and on the stem)
  fillerWords: Object.freeze([
    'about', 'after', 'again', 'against', 'almost', 'along', 'already', 'always', 'another', 'anyone', 'around', 'away',
    'back', 'became', 'because', 'become', 'becomes', 'before', 'begin', 'being', 'believe', 'best', 'better', 'between',
    'both', 'bring', 'call', 'called', 'came', 'cannot', 'come', 'comes', 'coming', 'day', 'days', 'does', 'doing', 'done',
    'down', 'during', 'each', 'either', 'else', 'enough', 'even', 'ever', 'every', 'everyone', 'everything', 'feel', 'find',
    'first', 'found', 'gave', 'gets', 'give', 'given', 'gives', 'goes', 'going', 'gone', 'good', 'great', 'hand', 'having',
    'here', 'high', 'himself', 'herself', 'itself', 'keep', 'kind', 'knew', 'know', 'known', 'knows', 'last', 'least', 'less',
    'like', 'little', 'live', 'long', 'look', 'made', 'make', 'makes', 'making', 'many', 'matter', 'might', 'more', 'most',
    'much', 'must', 'myself', 'need', 'never', 'next', 'nothing', 'often', 'once', 'only', 'other', 'others', 'over', 'part',
    'place', 'point', 'put', 'quite', 'rather', 'really', 'right', 'same', 'seem', 'seems', 'seen', 'shall', 'since', 'small',
    'still', 'such', 'sure', 'take', 'taken', 'takes', 'than', 'thing', 'things', 'those', 'though', 'through', 'today',
    'together', 'took', 'toward', 'true', 'turn', 'under', 'until', 'upon', 'used', 'very', 'want', 'wanted', 'wants', 'way',
    'ways', 'well', 'went', 'whatever', 'while', 'whole', 'within', 'without', 'yourself', 'year', 'years', 'yet', 'ones',
    'every', 'thought', 'thoughts', 'time', 'times', 'people', 'person', 'man', 'men', 'woman', 'women', 'thing', 'lot',
    'able', 'actually', 'also', 'another', 'anything', 'came', 'certain', 'chapter', 'different', 'end', 'example', 'fact',
    'full', 'general', 'half', 'idea', 'ideas', 'important', 'instead', 'large', 'later', 'means', 'mind', 'moment', 'new',
    'number', 'old', 'own', 'perhaps', 'possible', 'real', 'reason', 'say', 'second', 'simple', 'simply', 'sometimes',
    'something', 'start', 'started', 'state', 'stay', 'story', 'tell', 'three', 'two', 'four', 'five', 'try', 'trying', 'use',
    'word', 'words', 'world', 'young', 'whom', 'mr', 'mrs', 'son', 'dear', 'let', 'got', 'get', 'yes', 'no',
    'form', 'hard', 'understand', 'themselves', 'follow', 'sense', 'help', 'lead', 'forces', 'play', 'self', 'results',
    'ability', 'human', 'create', 'building', 'thinking', 'learn', 'achieve', 'experience', 'show', 'whose', 'kept',
    'happen', 'lack', 'listen', 'problems', 'future', 'gain', 'lose', 'someone', 'cause', 'order', 'remember', 'definite',
    'brain', 'plan', 'value', 'choose', 'reach', 'teach', 'accept', 'difference',
    'didn', 'don', 'doesn', 'isn', 'wasn', 'won', 'couldn', 'wouldn', 'shouldn', 'aren', 'haven',   // contraction fragments
  ]),
  templates: Object.freeze({
    theme: 'What do the notes say about {theme}?',
    authorTheme: 'What does {author} say about {theme}?',
    book: 'What do the notes say about {book}?',
  }),
});

const WORD = /[\p{L}\p{N}]+/gu;
const lowerWords = (s) => (String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[‘’ʼ]/g, "'").replace(/'s\b/g, '').match(WORD) || []);
const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));

// True when the text holds a blocklisted word (whole word; a trailing s / es / ing / ed form of it counts too).
export function hasBlockedWord(text, cfg = SUGGEST) {
  const block = new Set(cfg.blocklist);
  for (const w of lowerWords(text)) {
    if (block.has(w)) return true;
    for (const suf of ['s', 'es', 'ing', 'ed']) if (w.length > suf.length + 2 && w.endsWith(suf) && block.has(w.slice(0, -suf.length))) return true;
  }
  return false;
}

export function clampCount(n, cfg = SUGGEST) {
  const v = Number.parseInt(n, 10);
  if (!Number.isFinite(v)) return cfg.count;
  return Math.max(cfg.minN, Math.min(cfg.maxN, v));
}

// n DISTINCT questions from the pool, Fisher-Yates shuffled with rng (seedable). pool: [{q}] or [string]. Never throws;
// a pool shorter than n gives what exists; blocked or empty entries are skipped.
export function pickSuggestions(pool, n = SUGGEST.count, rng = Math.random, cfg = SUGGEST) {
  try {
    const seen = new Set();
    const qs = [];
    for (const it of Array.isArray(pool) ? pool : []) {
      const q = typeof it === 'string' ? it : it && typeof it.q === 'string' ? it.q : '';
      const t = q.trim();
      const key = t.toLowerCase();
      if (!t || seen.has(key) || hasBlockedWord(t, cfg)) continue;
      seen.add(key);
      qs.push(t);
    }
    const r = () => { const x = Number(rng()); return Number.isFinite(x) && x >= 0 && x < 1 ? x : Math.random(); };
    for (let i = qs.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [qs[i], qs[j]] = [qs[j], qs[i]];
    }
    return qs.slice(0, Math.max(0, Math.min(Number.isFinite(n) ? n : cfg.count, qs.length)));
  } catch (_) {
    return [];
  }
}

// A tiny seedable PRNG (mulberry32) for tests and the deploy tool.
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const shortTitle = (t) => String(t || '').split(':')[0].trim();

// Mines candidate topics from the index itself. tokenize: the retrieval tokenizer (stems; stop + filler words removed).
// Returns { themes:[{stem, surface, passages, books}], books:[{id, title, passages}], authors:[{author, passages}], stemsOf }.
export function mineTopics(index, tokenize, cfg = SUGGEST) {
  const passages = Array.isArray(index?.passages) ? index.passages : [];
  const bookById = new Map((index?.books || []).map((b) => [b.id, b]));
  const skip = new Set(cfg.skipBooks);
  const filler = new Set(cfg.fillerWords);
  const stemCache = new Map();
  const stemOf = (w) => {
    if (!stemCache.has(w)) { const t = tokenize(w); stemCache.set(w, t.length === 1 ? t[0] : null); }
    return stemCache.get(w);
  };
  const df = new Map();        // stem -> passages containing it
  const bookSet = new Map();   // stem -> Set(bookId)
  const surface = new Map();   // stem -> Map(raw word -> count)
  const stemsOf = new Map();   // passage id -> Set(stems)
  for (const p of passages) {
    const stems = new Set();
    for (const w of lowerWords(p.text)) {
      const s = stemOf(w);
      if (!s) continue;
      stems.add(s);
      let m = surface.get(s);
      if (!m) { m = new Map(); surface.set(s, m); }
      m.set(w, (m.get(w) || 0) + 1);
    }
    stemsOf.set(p.id, stems);
    for (const s of stems) {
      df.set(s, (df.get(s) || 0) + 1);
      let b = bookSet.get(s);
      if (!b) { b = new Set(); bookSet.set(s, b); }
      b.add(p.bookId);
    }
  }
  const N = passages.length || 1;
  const themes = [];
  for (const [stem, n] of df) {
    if (n < cfg.themeMinPassages || n / N > cfg.themeMaxShare || stem.length < cfg.themeMinLength || /\d/.test(stem)) continue;
    if ((bookSet.get(stem)?.size || 0) < cfg.themeMinBooks) continue;
    const word = [...surface.get(stem).entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
    if (filler.has(word) || filler.has(stem) || hasBlockedWord(word, cfg)) continue;
    if (cfg.themeDropSuffixes.some((suf) => word.length > suf.length + 2 && word.endsWith(suf))) continue;
    themes.push({ stem, surface: word, passages: n, books: bookSet.get(stem).size });
  }
  themes.sort((a, b) => b.passages - a.passages || (a.stem < b.stem ? -1 : 1));
  const perBook = new Map();
  const perAuthor = new Map();
  for (const p of passages) {
    if (skip.has(p.bookId)) continue;
    perBook.set(p.bookId, (perBook.get(p.bookId) || 0) + 1);
    const a = (bookById.get(p.bookId)?.author || '').trim();
    if (a) perAuthor.set(a, (perAuthor.get(a) || 0) + 1);
  }
  const books = [...perBook.entries()].map(([id, n]) => ({ id, title: shortTitle(bookById.get(id)?.title), passages: n })).filter((b) => b.title);
  const authors = [...perAuthor.entries()].map(([author, n]) => ({ author, passages: n }));
  return { themes: themes.slice(0, cfg.maxThemes), books, authors, stemsOf };
}

// Candidate questions from the mined topics. Each: {q, kind:'theme'|'author'|'book', topic, stem?, author?, bookId?}.
export function buildCandidates(index, topics, cfg = SUGGEST) {
  const out = [];
  const bookById = new Map((index?.books || []).map((b) => [b.id, b]));
  for (const t of topics.themes) out.push({ q: fill(cfg.templates.theme, { theme: t.surface }), kind: 'theme', topic: t.surface, stem: t.stem });
  for (const a of topics.authors) {
    if (a.passages < cfg.minHits) continue;
    const counts = [];
    for (const t of topics.themes) {
      let n = 0;
      for (const p of index.passages) {
        if ((bookById.get(p.bookId)?.author || '').trim() === a.author && topics.stemsOf.get(p.id)?.has(t.stem)) n++;
      }
      // distinctive for THIS author: count x idf (a theme every book shares, like "life", ranks below the author's own)
      if (n >= cfg.minHits) counts.push({ t, n, w: n * Math.log((index.passages.length || 1) / t.passages) });
    }
    counts.sort((x, y) => y.w - x.w || (x.t.stem < y.t.stem ? -1 : 1));
    for (const { t } of counts.slice(0, cfg.perAuthorThemes)) {
      out.push({ q: fill(cfg.templates.authorTheme, { author: a.author, theme: t.surface }), kind: 'author', topic: `${a.author} / ${t.surface}`, stem: t.stem, author: a.author });
    }
  }
  for (const b of topics.books) {
    if (b.passages < cfg.minHits) continue;
    out.push({ q: fill(cfg.templates.book, { book: b.title }), kind: 'book', topic: b.title, bookId: b.id });
  }
  return out;
}

// Is this hit about the candidate's topic? theme: the passage holds the theme stem. author: by that author AND holds the
// stem. book: from that book. ctx: {stemsOf: Map(id -> Set(stem)), cosOf?: (id) => number, minCos?: number}. When a cosine
// floor is given, the hit must also reach it.
export function hitRelates(c, hit, ctx) {
  if (!hit) return false;
  const stems = ctx.stemsOf.get(hit.id);
  let ok = false;
  if (c.kind === 'theme') ok = Boolean(stems && stems.has(c.stem));
  else if (c.kind === 'author') ok = hit.author === c.author && Boolean(stems && stems.has(c.stem));
  else if (c.kind === 'book') ok = hit.bookId === c.bookId;
  if (ok && typeof ctx.minCos === 'number' && typeof ctx.cosOf === 'function') ok = ctx.cosOf(hit.id) >= ctx.minCos;
  return ok;
}

// A candidate passes when: no blocklist word, not a set answer (isSetAnswer injected), covered, and >= minHits related hits.
export function verifyCandidate(c, result, ctx, cfg = SUGGEST) {
  if (!c || typeof c.q !== 'string' || hasBlockedWord(c.q, cfg)) return { ok: false, reason: 'blocked', hits: 0 };
  if (typeof ctx.isSetAnswer === 'function' && ctx.isSetAnswer(c.q)) return { ok: false, reason: 'set-answer', hits: 0 };
  if (typeof ctx.isGuarded === 'function' && ctx.isGuarded(c.q)) return { ok: false, reason: 'guarded', hits: 0 };   // t759u
  if (!result || !result.covered) return { ok: false, reason: 'not-covered', hits: 0 };
  const n = (result.hits || []).filter((h) => hitRelates(c, h, ctx)).length;
  return n >= cfg.minHits ? { ok: true, reason: 'ok', hits: n } : { ok: false, reason: 'few-hits', hits: n };
}
