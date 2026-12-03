// shared/zp-chat-sources.js (t721u) — pure: which of the retrieved notes did the reply actually quote?
// SINGLE OWNER of the QUOTED tunables. No deps, no network, no DOM.
// A hit counts as quoted when its passage text and the reply share a contiguous run of QUOTED.minRunWords
// normalized words. If nothing is quoted (a paraphrase), the first hit whose book title appears in the reply is the
// only source; otherwise there are none. Passage text never leaves this module: the result is the hit objects.

// minRunWords: words in a row the reply must share with a passage (~5). minPassageWords: a passage shorter than
// minRunWords still counts when the reply holds all of its words in a row, but never below this many words (one or
// two common words must not "quote" a note). maxSources: cap on the returned list.
export const QUOTED = Object.freeze({
  minRunWords: 5,
  minPassageWords: 3,
  maxSources: 4,
});

// Lowercase, curly quotes/apostrophes folded (apostrophes then dropped so "don't" == "dont"), punctuation stripped.
// An ellipsis (… or ...) is a break: a run never spans it.
export function quoteWords(text) {
  if (typeof text !== 'string' || !text) return [];
  const s = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[‘’ʼ'`´]/g, '')
    .replace(/…|\.{2,}/g, ' \u0000 ');
  const out = [];
  for (const tok of s.split(/[^\p{L}\p{N}\u0000]+/u)) {
    if (tok) out.push(tok);
  }
  return out;   // '\u0000' tokens are the breaks
}

const BREAK = '\u0000';

function runKeys(words, n) {
  const keys = new Set();
  for (let i = 0; i + n <= words.length; i++) {
    const slice = words.slice(i, i + n);
    if (!slice.includes(BREAK)) keys.add(slice.join(' '));
  }
  return keys;
}

function hasRun(replyWords, passageWords, cfg) {
  const real = passageWords.filter((w) => w !== BREAK);
  const n = Math.min(cfg.minRunWords, real.length);
  if (n < Math.min(cfg.minRunWords, cfg.minPassageWords)) return false;
  const have = runKeys(replyWords, n);
  if (!have.size) return false;
  for (const k of runKeys(passageWords, n)) if (have.has(k)) return true;
  return false;
}

function titleInReply(replyWords, title) {
  const t = quoteWords(title).filter((w) => w !== BREAK);
  if (!t.length) return false;
  const r = replyWords.filter((w) => w !== BREAK);
  outer: for (let i = 0; i + t.length <= r.length; i++) {
    for (let j = 0; j < t.length; j++) if (r[i + j] !== t[j]) continue outer;
    return true;
  }
  return false;
}

// hits: the retrieval hits ({id, title, author, text, ...}) in retrieval order. Returns a subset of them, same order.
export function quotedSources(replyText, hits, cfg = QUOTED) {
  if (!Array.isArray(hits) || !hits.length) return [];
  const reply = quoteWords(typeof replyText === 'string' ? replyText : '');
  if (!reply.length) return [];
  const quoted = hits.filter((h) => hasRun(reply, quoteWords(h && h.text), cfg)).slice(0, cfg.maxSources);
  if (quoted.length) return quoted;
  const named = hits.find((h) => h && titleInReply(reply, h.title));
  return named ? [named] : [];
}
