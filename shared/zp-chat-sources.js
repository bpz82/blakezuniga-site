// shared/zp-chat-sources.js (t721u) — pure: which of the retrieved notes did the reply actually quote?
// SINGLE OWNER of the QUOTED tunables. No deps, no network, no DOM.
// A hit counts as quoted when its passage text and the reply share a contiguous run of QUOTED.minRunWords
// normalized words. If nothing is quoted (a paraphrase), the first hit whose book title appears in the reply is the
// only source; otherwise there are none. This module returns hit objects only; the function decides what leaves the server
// (sources: {id, book, author}; t770u cards add the clipped note text, see shared/zp-chat-contract.js).
import { CITE_RE_SOURCE, parseMarkdown, validateShape } from './zp-chat-md.js';
import { ANSWER_SHAPE } from './zp-chat-persona.js';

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

// ====================================================================================================================================
// t770u CITATIONS: [words from the note](#n:K). K is the note's number in the prompt (shared/zp-chat-persona.js groupByBook order).
// resolveCitations() VALIDATES every citation against the notes actually sent and returns the answer text with
//   - a valid citation rewritten to [words](#n:<real note id>)
//   - an unknown number, or words that are not a near-verbatim run of THAT note, reduced to the plain words (never a dead link)
// checkAnswer() adds the shape validator (shared/zp-chat-md.js) and names every reason. Passage text never leaves this module.
// ====================================================================================================================================

// TOLERANCE of "near-verbatim": the link text, normalized by quoteWords (lowercase, accents and curly quotes folded, punctuation
// dropped, an ellipsis splits it into pieces), must appear in the note as a run of words. Each piece of 2+ words must match a
// window of the note (piece length + slack words) with at least minMatch of its words in order (a longest-common-subsequence
// rule, so one dropped or changed word in a 6-word quote passes and a paraphrase does not). The whole citation needs
// ANSWER_SHAPE.citeMinWords to citeMaxWords words.
export const CITE = Object.freeze({ minMatch: 0.85, slack: 2, minWordsPerPiece: 2 });

function pieces(words) {
  const out = [];
  let cur = [];
  for (const w of words) { if (w === BREAK) { if (cur.length) out.push(cur); cur = []; } else cur.push(w); }
  if (cur.length) out.push(cur);
  return out;
}

function lcs(a, b) {
  let prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    prev = cur;
  }
  return prev[b.length];
}

function pieceInNote(piece, noteWords, cfg) {
  const need = Math.ceil(piece.length * cfg.minMatch);
  const win = piece.length + cfg.slack;
  for (let i = 0; i < noteWords.length; i++) {
    if (lcs(piece, noteWords.slice(i, i + win)) >= need) return true;
  }
  return false;
}

// -> {ok, reason}. reason: 'too-short' | 'too-long' | 'no-match' | null
export function citationMatches(linkText, noteText, cfg = CITE, shape = ANSWER_SHAPE) {
  const words = quoteWords(linkText);
  const real = words.filter((w) => w !== BREAK);
  if (real.length < shape.citeMinWords) return { ok: false, reason: 'too-short' };
  if (real.length > shape.citeMaxWords) return { ok: false, reason: 'too-long' };
  const noteWords = quoteWords(noteText).filter((w) => w !== BREAK);
  for (const piece of pieces(words)) {
    if (piece.length < cfg.minWordsPerPiece) continue;
    if (!pieceInNote(piece, noteWords, cfg)) return { ok: false, reason: 'no-match' };
  }
  return { ok: true, reason: null };
}

// hits: the notes in PROMPT ORDER (groupByBook(found.hits)). Returns { text, cited:[hit...] (distinct, first use first),
// issues:[{kind:'unknown-id'|'too-short'|'too-long'|'no-match'}], total }.
export function resolveCitations(rawText, hits, cfg = CITE) {
  const list = Array.isArray(hits) ? hits : [];
  const cited = [], issues = [];
  let total = 0;
  const text = String(rawText ?? '').replace(new RegExp(CITE_RE_SOURCE, 'g'), (whole, words, key) => {
    total++;
    const k = /^\d{1,3}$/.test(key) ? parseInt(key, 10) : 0;
    const hit = k >= 1 && k <= list.length ? list[k - 1] : null;
    if (!hit) { issues.push({ kind: 'unknown-id' }); return words; }
    const m = citationMatches(words, hit.text, cfg);
    if (!m.ok) { issues.push({ kind: m.reason }); return words; }
    if (!cited.includes(hit)) cited.push(hit);
    return `[${words}](#n:${hit.id})`;
  });
  return { text, cited, issues, total };
}

// One call for the function and for the proofs. -> { ok, reasons, text (validated markdown), cited, words, sections }
// reasons: the shape reasons (shared/zp-chat-md.js) plus 'bad-citation-id', 'citation-mismatch' (words not in that note) and
// 'citation-length'. ok is true only when every citation was valid AND the shape passes.
export function checkAnswer(rawText, hits, shape = ANSWER_SHAPE) {
  const r = resolveCitations(rawText, hits);
  const s = validateShape(parseMarkdown(r.text), shape);
  const reasons = [...s.reasons];
  for (const i of r.issues) {
    const name = i.kind === 'unknown-id' ? 'bad-citation-id' : i.kind === 'no-match' ? 'citation-mismatch' : 'citation-length';
    if (!reasons.includes(name)) reasons.push(name);
  }
  return { ok: reasons.length === 0, reasons, text: r.text, cited: r.cited, words: s.words, sections: s.sections };
}
