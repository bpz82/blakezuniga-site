// t780u: the EXTRACTIVE ANSWER code at the bottom of this file (EXTRACT, parseSelection, resolvePicks, fallbackPicks, absentAuthor, assembleAnswer)
// is the LIVE path: the model only picks notes (JSON); the server validates the picks and writes the whole answer from templates + the notes'
// own sentences. quotedSources / resolveCitations / checkAnswer / trimSections (the t770u model-written-prose validators) are no longer called
// by the function; they stay because checks pin them (listed as dead code in the t780u report).
// shared/zp-chat-sources.js (t721u) — pure: which of the retrieved notes did the reply actually quote?
// SINGLE OWNER of the QUOTED tunables. No deps, no network, no DOM.
// A hit counts as quoted when its passage text and the reply share a contiguous run of QUOTED.minRunWords
// normalized words. If nothing is quoted (a paraphrase), the first hit whose book title appears in the reply is the
// only source; otherwise there are none. This module returns hit objects only; the function decides what leaves the server
// (sources: {id, book, author}; t770u cards add the clipped note text, see shared/zp-chat-contract.js).
import { clipMarkdown, countWords, markdownToPlain, parseMarkdown, validateShape, CITE_MAX_CHARS } from './zp-chat-md.js';
import { LIMITS } from './zp-chat-limits.js';
import { ANSWER_SHAPE, PERSONA, REFERENT_OPENERS, fillCopy, usableSentences } from './zp-chat-persona.js';
import { RETRIEVAL, tokenize, foldText, isStopWord } from './zp-chat-retrieval.js';
import { isExcludedBook } from './zp-library-exclusions.js';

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

// ------------------------------------------------------------------------------------------------------------------------------------
// t770u FIX 1 (live evidence, d8cf25f): the model wrote the quote in the sentence AND appended a link whose text was the WHOLE note;
// a failed long citation became plain words (a whole note dumped into prose); a raw "](#n:7)" reached the client. Server repair, in order:
//   1 MERGE    "“X”[long or same words](#n:K)" / "X[...](#n:K)": the words just before the link (a quoted line, or an exact run of the note)
//              become the link text, the appended copy is dropped (only when X validates against note K and overlaps the link text).
//   2 DROP     a citation that fails validation: link text of more than REPAIR.dropWords words is removed entirely (never dump a note
//              into prose); short text stays as plain words. An unknown number never leaves a link or a fragment.
//   3 SANITIZE no "](#n:", "[...](#n:...)" or bare "#n:" fragment survives, whatever its length.
//   4 SCRUB    plain text (outside links and quotes) that repeats words already quoted in the paragraph (REPAIR.repeatWords+) or copies
//              REPAIR.dumpWords+ words of a note is removed.
//   5 TRIM     checkAnswer only: over ANSWER_SHAPE.trimWords -> whole sections are dropped from the end (opening, first sections and
//              the synthesis stay); never a mid-sentence or mid-link cut.
// ------------------------------------------------------------------------------------------------------------------------------------
// t770u fix2 (live b20acc6): 6 LINKQUOTE a curly-quoted span that validates against exactly one sent note becomes a link to it; a quote directly
//   before a link is merged into it (or dropped when it is not in the note); 7 STRAY no lone ( ) [ ] or empty () is left where a link was
//   removed, and an edited paragraph ends with sentence punctuation. The input is capped at LIMITS.maxRepairChars first (one owner).
// REPAIR is the ONE OWNER of every repair number.
export const REPAIR = Object.freeze({
  dropWords: ANSWER_SHAPE.promptCiteMaxWords,   // a failed citation longer than this is removed (derived: what the prompt allows)
  repeatWords: 5, dumpWords: 21, bareMinWords: 4,
  linkMaxChars: 280,        // a link text longer than this is "too long" (never a valid citation)
  keepLinkChars: 400,       // a whole [..](#n:..) longer than this is removed by the sanitizer
  scanChars: 400,           // how far back a quote / bare words are searched for before a link
  repeatCovered: 0.6,       // a quoted line is a repeat when this share of it is covered by earlier quotes / links
  quoteKeepTotalWords: 25,  // a verified quote longer than this keeps only its linked first sentence
});

const TOKEN_RE = /[\p{L}\p{N}]+(?:['’ʼ`´][\p{L}\p{N}]+)*/gu;
const norm1 = (t) => quoteWords(t).filter((w) => w !== BREAK).join('');
function tokensOf(text) {   // [{w: normalized word, a: start, b: end}]
  const out = [];
  for (const m of String(text).matchAll(TOKEN_RE)) { const w = norm1(m[0]); if (w) out.push({ w, a: m.index, b: m.index + m[0].length }); }
  return out;
}
const realWords = (t) => quoteWords(t).filter((w) => w !== BREAK);
const WIDE_CITE_SOURCE = '\\[([^\\]\\n]*)\\]\\(#n:([^)\\s\\n]{0,80})\\)';

// Maximal runs of `words` (indexes [a, b)) of length >= minLen that equal a contiguous run of one source word array.
function runsAgainst(words, sources, minLen) {
  const n = Math.min(minLen, 5), out = [];
  const maps = sources.map((src) => {
    const m = new Map();
    for (let i = 0; i + n <= src.length; i++) {
      const k = src.slice(i, i + n).join(' ');
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(i);
    }
    return { src, m };
  });
  let i = 0;
  while (i + n <= words.length) {
    let best = 0;
    const key = words.slice(i, i + n).join(' ');
    for (const { src, m } of maps) {
      for (const p of m.get(key) || []) {
        let l = n;
        while (i + l < words.length && p + l < src.length && words[i + l] === src[p + l]) l++;
        if (l > best) best = l;
      }
    }
    if (best >= minLen) { out.push([i, i + best]); i += best; } else i++;
  }
  return out;
}

// A verified quote as link text. x validates against the note (whatever its length); longer than promptCiteMaxWords: its first sentence
// (<= that many words) is the link, and the rest stays as plain words only when the whole quote is <= REPAIR.quoteKeepTotalWords.
// -> { text, after } or null. Stray double quote marks are stripped from the promoted text.
const stripQ = (t) => String(t).replace(/[“”"\[\]()]/g, '').replace(/\s+/g, ' ').trim();
function linkableQuote(x0, note, shape) {
  const x = stripQ(x0), n = realWords(x).length;
  if (n < shape.citeMinWords) return null;
  if (!citationMatches(x, note, CITE, { ...shape, citeMaxWords: 1e6 }).ok) return null;
  if (n <= shape.promptCiteMaxWords) return { text: x, after: '' };
  const sents = x.split(/(?<=[.!?])\s+/);
  const first = sents[0], fn = realWords(first).length;
  if (sents.length > 1 && fn >= shape.citeMinWords && fn <= shape.promptCiteMaxWords) return { text: first, after: n <= REPAIR.quoteKeepTotalWords ? sents.slice(1).join(' ') : '' };
  if (n <= shape.citeMaxWords) return { text: x, after: '' };
  return null;
}

// Step 1. prefix: the text before the link. Returns { prefix, text, after? } (text = the new link text) or null.
function mergeDuplicate(prefix, linkText, note, shape, titles = new Set()) {
  const lw = realWords(linkText);
  const tail = /[”"’*)\s,;:—–-]*$/.exec(prefix)[0];
  if (/[”"’]/.test(tail)) {                       // a quoted line right before the link
    const closer = [...tail].reverse().find((c) => '”"’'.includes(c));   // the OUTER closing mark decides the opening mark
    const closeAt = prefix.length - tail.length + tail.lastIndexOf(closer);   // the outer closing mark itself
    const open = prefix.lastIndexOf(closer === '”' ? '“' : closer === '"' ? '"' : '‘', closeAt - 1);
    if (open >= 0 && closeAt - open <= REPAIR.scanChars) {
      const x = prefix.slice(open + 1, closeAt).trim();
      let from = open;
      if (tail.includes('*') && prefix[from - 1] === '*') from--;
      // the quote validates against THIS note: it becomes the link text, whatever the link text said (one of them stays, never both)
      const lq = x ? linkableQuote(x, note, shape) : null;
      if (lq) return { prefix: prefix.slice(0, from), text: lq.text, after: lq.after };
      // the quote is not from this note but the link is: keep the link, drop the unverified quote (never a book title)
      const xw = realWords(x);
      if (xw.length >= shape.citeMinWords && !titles.has(xw.join(' ')) && citationMatches(linkText, note, CITE, shape).ok) return { prefix: prefix.slice(0, from), text: linkText, unquoted: true };
    }
    return null;
  }
  if (lw.length <= shape.promptCiteMaxWords) return null;   // unquoted words: only when the link is a whole note
  const start = Math.max(0, prefix.length - REPAIR.scanChars);
  const toks = tokensOf(prefix.slice(start));
  if (!toks.length || !/^[\s,;:—–-]*$/.test(prefix.slice(start + toks[toks.length - 1].b))) return null;
  const hay = (words) => ` ${words.join(' ')} `;
  const inLink = hay(lw), inNote = hay(realWords(note));
  for (let len = Math.min(shape.citeMaxWords, toks.length); len >= REPAIR.bareMinWords; len--) {
    const cand = toks.slice(-len);
    const needle = ` ${cand.map((t) => t.w).join(' ')} `;
    if (!inLink.includes(needle) || !inNote.includes(needle)) continue;
    const a = start + cand[0].a, b = start + cand[cand.length - 1].b;
    return { prefix: prefix.slice(0, a), text: prefix.slice(a, b) };
  }
  return null;
}

// Step 4a. A quoted line (“…” or "…") whose words are mostly a run already quoted or linked earlier in the same paragraph is removed
// whole (the model repeated its own quote). Links are never removed. Returns { line, removed }.
function dropRepeatedQuotes(line) {
  const ranges = [];
  for (const re of [/\[[^\]\n]*\]\([^)\n]*\)/g, /“[^”\n]*”/g, /"[^"\n]*"/g]) for (const m of line.matchAll(re)) ranges.push({ a: m.index, b: m.index + m[0].length, link: m[0][0] === '[' });
  ranges.sort((x, y) => x.a - y.a);
  const earlier = [], cut = [];
  let last = -1, removed = 0;
  for (const r of ranges) {
    if (r.a < last) continue;   // nested inside a range already seen
    last = r.b;
    const words = tokensOf(line.slice(r.a, r.b)).map((t) => t.w);
    if (!r.link && words.length >= REPAIR.repeatWords) {
      const covered = runsAgainst(words, earlier, REPAIR.repeatWords).reduce((n, [lo, hi]) => n + hi - lo, 0);
      if (covered >= words.length * REPAIR.repeatCovered) { cut.push(r); removed += words.length; continue; }
    }
    earlier.push(words);
  }
  let res = '', at = 0;
  for (const r of cut) { res += line.slice(at, r.a); at = r.b; }
  return { line: cut.length ? res + line.slice(at) : line, removed };
}

// Step 4b. Remove plain words that repeat what the paragraph already quoted, or that copy a note.
function scrubPlain(text, noteWordLists) {
  let removed = 0;
  const out = String(text).split('\n').map((line0) => {
    if (!line0.trim() || /^\s*#{1,6}\s/.test(line0)) return line0;
    const dq = dropRepeatedQuotes(line0);
    const line = dq.line;
    removed += dq.removed;
    const prot = [];
    for (const re of [/\[[^\]\n]*\]\([^)\n]*\)/g, /“[^”\n]*”/g, /"[^"\n]*"/g]) for (const m of line.matchAll(re)) prot.push([m.index, m.index + m[0].length]);
    const inProt = (a) => prot.some(([x, y]) => a >= x && a < y);
    const toks = tokensOf(line).map((t) => ({ ...t, p: inProt(t.a) }));
    const protWords = [];
    let cur = null;
    for (const t of toks) { if (t.p) { if (!cur) protWords.push(cur = []); cur.push(t.w); } else cur = null; }
    const drop = new Set();
    for (let g = 0; g < toks.length;) {
      if (toks[g].p) { g++; continue; }
      let e = g;
      while (e < toks.length && !toks[e].p) e++;
      const words = toks.slice(g, e).map((t) => t.w);
      for (const [lo, hi] of [...runsAgainst(words, protWords, REPAIR.repeatWords), ...runsAgainst(words, noteWordLists, REPAIR.dumpWords)]) for (let k = lo; k < hi; k++) drop.add(g + k);
      g = e;
    }
    if (!drop.size) return dq.removed ? line.replace(/[ \t]{2,}/g, ' ').replace(/ +([.,;:!?])/g, '$1').replace(/([.!?])[.,;]+/g, '$1').replace(/^(\s*)[.,;:]\s*/, '$1') : line;
    let res = '', at = 0;
    const idx = [...drop].sort((x, y) => x - y);
    for (let k = 0; k < idx.length;) {
      let j = k;
      while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
      res += line.slice(at, toks[idx[k]].a);
      at = toks[idx[j]].b;
      removed += j - k + 1;
      k = j + 1;
    }
    res += line.slice(at);
    return res.replace(/[ \t]{2,}/g, ' ').replace(/ +([.,;:!?])/g, '$1').replace(/([.!?])[.,;]+/g, '$1').replace(/^(\s*)[.,;:]\s*/, '$1');
  });
  return { text: out.join('\n'), removed };
}

// hits: the notes in PROMPT ORDER (groupByBook(found.hits)). Returns { text, cited:[hit...] (distinct, first use first),
// issues:[{kind:'unknown-id'|'too-short'|'too-long'|'no-match'}], total, repairs:{merged, dropped, scrubbed} } (counts only).
export function resolveCitations(rawText, hits, cfg = CITE, shape = ANSWER_SHAPE) {
  const list = Array.isArray(hits) ? hits : [];
  const issues = [], repairs = { merged: 0, dropped: 0, scrubbed: 0, linked: 0, unquoted: 0 };
  const raw = clipMarkdown(String(rawText ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''), LIMITS.maxRepairChars);   // bounded work (one owner: shared/zp-chat-limits.js)
  const titles = titleSet(list);
  let total = 0, out = '', at = 0, m;
  const re = new RegExp(WIDE_CITE_SOURCE, 'g');
  while ((m = re.exec(raw))) {
    total++;
    let prefix = out + raw.slice(at, m.index);
    at = m.index + m[0].length;
    let words = m[1];
    const key = m[2];
    const k = /^\d{1,3}$/.test(key) ? parseInt(key, 10) : 0;
    const hit = k >= 1 && k <= list.length ? list[k - 1] : null;
    if (!hit) {
      issues.push({ kind: 'unknown-id' });
      if (realWords(words).length > REPAIR.dropWords) { repairs.dropped++; out = prefix; } else out = prefix + words;
      continue;
    }
    const merged = mergeDuplicate(prefix, words, hit.text, shape, titles);
    let after = '';
    if (merged) { prefix = merged.prefix; words = merged.text; after = merged.after ? ` ${merged.after}` : ''; if (merged.unquoted) repairs.unquoted++; else repairs.merged++; }
    const v = words.length > REPAIR.linkMaxChars ? { ok: false, reason: 'too-long' } : citationMatches(words, hit.text, cfg, shape);
    if (!v.ok) {
      issues.push({ kind: v.reason });
      if (realWords(words).length > REPAIR.dropWords) { repairs.dropped++; out = prefix; } else out = prefix + words;
      continue;
    }
    out = prefix + `[${words}](#n:${hit.id})${after}`;
  }
  let text = out + raw.slice(at);
  // step 3: nothing of a citation but a validated link may remain (a leftover is removed, whatever its length)
  const ids = new Set(list.map((h) => h.id));
  const keep = [];
  text = text.replace(/\[[^\]\n]*\]\(#n:[^)\n]*\)?/g, (w) => {
    const id = /\]\(#n:([^)]*)\)$/.exec(w);
    if (id && ids.has(id[1]) && w.length <= REPAIR.keepLinkChars) { keep.push(w); return `\u0001${keep.length - 1}\u0001`; }
    return '';
  }).replace(/\]\(#n:[^)\n]*\)?/g, '').replace(/#n:\S*/g, '').replace(/\u0001(\d+)\u0001/g, (_, i) => keep[+i]);
  const lq = linkQuotes(text, list, shape, titles);   // step 6
  repairs.linked = lq.linked;
  const sc = scrubPlain(lq.text, list.map((h) => realWords(h.text)));
  repairs.scrubbed = sc.removed;
  text = cleanStray(sc.text);   // step 7
  const byId = new Map(list.map((h) => [h.id, h])), cited = [];
  for (const c of text.matchAll(/\]\(#n:([^)\n]*)\)/g)) { const h = byId.get(c[1]); if (h && !cited.includes(h)) cited.push(h); }
  return { text, cited, issues, total, repairs };
}

const titleSet = (list) => new Set(list.map((h) => realWords(h && h.title).join(' ')).filter(Boolean));
const LINK_RE_G = '\\[[^\\]\\n]*\\]\\(#n:[^)\\n]*\\)';

// Step 6. A curly-quoted span of 3+ words that validates against exactly one sent note (or, when several match, the one whose title is
// named in the same sentence) becomes a link to that note: server-side, the words are the note's own, never invented. A book title in
// quotation marks and a quote that repeats words of a link already in the paragraph are left alone (the scrub handles repeats).
function linkQuotes(text, list, shape, titles) {
  let linked = 0;
  const out = String(text).split('\n').map((line) => {
    if (!line.trim() || /^\s*#{1,6}\s/.test(line)) return line;
    const linkWords = [...line.matchAll(new RegExp(`\\[([^\\]\\n]*)\\]\\(#n:[^)\\n]*\\)`, 'g'))].map((x) => realWords(x[1]));
    return line.replace(new RegExp(`${LINK_RE_G}|“([^”\\n]*)”|"([^"\\n]*)"`, 'g'), (mt, q1, q2, idx) => {
      const q = q1 !== undefined ? q1 : q2;
      if (q === undefined) return mt;
      const qw = realWords(q);
      if (qw.length < shape.citeMinWords || titles.has(qw.join(' '))) return mt;
      const covered = runsAgainst(qw, linkWords, Math.min(qw.length, REPAIR.repeatWords)).reduce((n, [lo, hi]) => n + hi - lo, 0);
      if (covered >= qw.length * REPAIR.repeatCovered) return mt;
      let cands = list.filter((h) => linkableQuote(q, h.text, shape));
      if (cands.length > 1) {
        const before = line.slice(0, idx), tail = line.slice(idx + mt.length);
        const s0 = Math.max(before.lastIndexOf('. '), before.lastIndexOf('! '), before.lastIndexOf('? ')) + 1;
        const e = tail.search(/[.!?](\s|$)/);
        const sentence = quoteWords(line.slice(s0, idx + mt.length + (e < 0 ? tail.length : e)));
        cands = cands.filter((h) => titleInReply(sentence, h.title));
      }
      if (cands.length !== 1) return mt;
      const lq = linkableQuote(q, cands[0].text, shape);
      linked++;
      linkWords.push(realWords(lq.text));
      return `[${lq.text}](#n:${cands[0].id})${lq.after ? ` ${lq.after}` : ''}`;
    });
  });
  return { text: out.join('\n'), linked };
}

// Step 7. Outside the validated links: no unmatched ( ) [ ] and no empty "()" / "[]" (a removed link leaves these); a lone "(" before a capital
// that starts a new sentence reads as a sentence break. A paragraph whose last word is a letter / number / link gets a full stop.
const STARTERS = /^(By|The|This|That|These|Those|It|In|On|When|If|As|He|His|She|Blake|With|So|Thus|Instead|But|And|Yet|For|Because|Here|There|Each|Every|One|We|You|They)$/;
function cleanStray(text) {
  return String(text).split('\n').map((line) => {
    if (!line.trim() || /^\s*#{1,6}\s/.test(line) || /^\s*([-*+]|\d+[.)])\s/.test(line)) return line;
    const keep = [];
    let s = line.replace(new RegExp(LINK_RE_G, 'g'), (w) => { keep.push(w); return '\u0001'; });
    const was = s;
    for (let prev = ''; prev !== s;) { prev = s; s = s.replace(/\(\s*\)/g, '(').replace(/\[\s*\]/g, ''); }
    const stack = [], del = new Set();
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '(' || c === '[') stack.push(i);
      else if (c === ')' || c === ']') { const top = stack.length ? stack[stack.length - 1] : -1; if (top >= 0 && s[top] === (c === ')' ? '(' : '[')) stack.pop(); else del.add(i); }
    }
    for (const i of stack) del.add(i);
    if (del.size) {
      let res = '';
      for (let i = 0; i < s.length; i++) {
        if (!del.has(i)) { res += s[i]; continue; }
        const next = /^\s*(\p{L}+)/u.exec(s.slice(i + 1));
        if (s[i] === '(' && next && STARTERS.test(next[1]) && /[\p{Ll}\p{N}]\s*$/u.test(res)) res = res.replace(/\s+$/, '') + '. ';
      }
      s = res;
    }
    if (s !== was) s = s.replace(/[ \t]{2,}/g, ' ').replace(/ +([.,;:!?])/g, '$1').replace(/([.!?])[,;]+/g, '$1');
    if (s !== was || /[\p{L}\p{N}\u0001]\s*$/u.test(s)) {
      const t = s.replace(/\s+$/, '');
      if (/[\p{L}\p{N}\u0001]$/u.test(t) && t.replace(/\u0001/g, ' x ').split(/\s+/).length >= 4) s = t + '.';
    }
    return s.replace(/\u0001/g, () => keep.shift());
  }).join('\n');
}

// Step 5. Drop whole sections from the end until the plain text is at most max words (never below minSections sections).
// The opening, the first sections and the closing synthesis paragraph stay.
export function trimSections(text, max, shape = ANSWER_SHAPE) {
  const headIdx = (ls) => ls.map((l, i) => (/^\s*#{1,6}\s/.test(l) ? i : -1)).filter((i) => i >= 0);
  let cur = String(text), dropped = 0;
  for (;;) {
    if (countWords(markdownToPlain(cur)) <= max) break;
    const lines = cur.split('\n');
    const heads = headIdx(lines);
    if (heads.length <= shape.minSections) break;
    const tailParas = lines.slice(heads[heads.length - 1]).join('\n').split(/\n{2,}/);
    if (tailParas.length < 2) break;   // no separate synthesis paragraph: nothing safe to keep
    cur = lines.slice(0, heads[heads.length - 1]).join('\n').replace(/\s+$/, '') + '\n\n' + tailParas[tailParas.length - 1].trim();
    dropped++;
  }
  return { text: cur, dropped };
}

// One call for the function and for the proofs. -> { ok, reasons, text (validated markdown), cited, words, sections, repairs }
// reasons: the shape reasons (shared/zp-chat-md.js) plus 'bad-citation-id', 'citation-mismatch' (words not in that note) and
// 'citation-length'. ok is true only when every citation was valid AND the shape passes.
export function checkAnswer(rawText, hits, shape = ANSWER_SHAPE) {
  const r = resolveCitations(rawText, hits, CITE, shape);   // (caps its input at LIMITS.maxRepairChars)
  const t = shape.trimWords ? trimSections(r.text, shape.trimWords, shape) : { text: r.text, dropped: 0 };
  const s = validateShape(parseMarkdown(t.text), shape);
  const reasons = [...s.reasons];
  for (const i of r.issues) {
    const name = i.kind === 'unknown-id' ? 'bad-citation-id' : i.kind === 'no-match' ? 'citation-mismatch' : 'citation-length';
    if (!reasons.includes(name)) reasons.push(name);
  }
  const cited = t.dropped ? r.cited.filter((h) => t.text.includes(`(#n:${h.id})`)) : r.cited;
  return { ok: reasons.length === 0, reasons, text: t.text, cited, words: s.words, sections: s.sections, repairs: { ...r.repairs, trimmed: t.dropped } };
}

// ====================================================================================================================================
// t780u EXTRACTIVE ANSWERS (Blake t780u: "it still sucks and is just making stuff up"; audit: 46% of the sentences were model-written and
// unsupported). The model returns ONLY {"pick":[{"n":3,"s":[2,3]}, ...]}. Every word the reader sees is either a persona template
// (shared/zp-chat-persona.js copy.*) or whole sentences of a note, linked as the inline citation. The model can not add a word.
// ROUND 2 (Blake 5:05 PM; audit: 7 of 25 picks were weak or off-topic because the server showed a note's LEADING sentence): the model
// chooses SENTENCE numbers (required); the server shows exactly those sentences, applies deterministic gates (relevance, referent, total
// length), and groups the quotes by BOOK.
// EXTRACT is the ONE OWNER of every extractive number. (The prompt text and the sentence splitter are persona.js; engine sampling is
// engines.js; the minimum note length and the topic stems are retrieval.js; the link-text ceiling is md.js CITE_MAX_CHARS.)
// ====================================================================================================================================
export const EXTRACT = Object.freeze({
  maxPicks: 4,                    // quotes in one answer (the prompt is told the same number)
  maxQuoteWords: 45,              // one quote: the picked run keeps its leading sentences while the total stays within this
  maxSingleSentenceWords: 60,     // a first sentence longer than maxQuoteWords is still quoted whole (never cut mid-sentence) up to this
  maxTotalWords: 140,             // all quotes of one answer (best-matching picks first, the rest dropped): answers stay short (~60 to 140 words)
  minQuoteWords: 6,               // a quote shorter than this is a fragment and is dropped
  minTopicStems: 1,               // RELEVANCE GATE: the picked sentences must hold at least this many of the question's topic stems (the idf share only RANKS picks)
  fallbackPicks: 3,               // notes shown when the model's output is not the JSON shape (never prose)
  maxSelectChars: 1000,           // raw model output longer than this is not the JSON shape
  maxRawPicks: RETRIEVAL.topK,    // a pick list longer than the notes offered is not the JSON shape
  maxSentenceNumbers: 12,
  maxTopicWords: 6,               // the topic words copied from the question in the absent-author line
  // Round 4 (Blake 6:45 PM), 1) THIN ANSWERS: fewer quotes than this triggers the deterministic FILL (completePicks): other offered notes with a sentence that holds a topic stem.
  minAnswerQuotes: 2,
  lightWords: Object.freeze(['deal', 'handle', 'build', 'good', 'better', 'best', 'believe', 'cope', 'manage', 'make', 'get', 'help', 'want', 'need', 'use', 'take', 'keep', 'become', 'way', 'start']),   // FILL ONLY, see LIGHT_STEMS
  maxFillTotal: 3,                // the fill tops an answer up to this many quotes at most (deterministic word matching can not judge "answers": fewer is better than a weak pick); 2 to 4 good quotes come from the model's own picks (maxPicks)
  // Round 4, 2) QUALIFIER: the sentence right after the picked run is kept in the same quote when it is short and opens like a qualifier of the run.
  qualifierMaxWords: 25,          // the qualifying sentence is at most this long
  maxQualifiedQuoteWords: 70,     // DOCUMENTED BUMP over maxQuoteWords (45): a qualifier is kept rather than dropped, so a run plus its qualifier may reach this (never mid-sentence; the answer cap maxTotalWords still drops a later pick)
  qualifierOpeners: Object.freeze(['if', 'when', 'whenever', 'because', 'unless', 'though', 'although', 'even if', 'only if', 'as long as', 'so that', 'which is why']),
  maxNameChars: 40,
});

const isPlain = (o) => o !== null && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype;
const isInt = (x) => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 999;

// STRICT parse of the model output. Only a code fence is stripped; any other text, key or type -> { ok:false } (the caller falls back).
// Round 2: "s" is REQUIRED (1 to maxSentenceNumbers whole numbers); a pick without it is not the shape.
// -> { ok:true, picks:[{n, s:[...]}] } | { ok:false, reason }
export function parseSelection(raw) {
  if (typeof raw !== 'string') return { ok: false, reason: 'not-text' };
  if (raw.length > EXTRACT.maxSelectChars) return { ok: false, reason: 'too-long' };
  let t = raw.trim();
  const fence = /^```[A-Za-z]*\s*\n?([\s\S]*?)\n?```$/.exec(t);
  if (fence) t = fence[1].trim();
  let j;
  try { j = JSON.parse(t); } catch (_) { return { ok: false, reason: 'not-json' }; }
  if (!isPlain(j) || Object.keys(j).join() !== 'pick' || !Array.isArray(j.pick)) return { ok: false, reason: 'shape' };
  if (j.pick.length > EXTRACT.maxRawPicks) return { ok: false, reason: 'too-many' };
  const picks = [];
  for (const it of j.pick) {
    if (!isPlain(it) || !isInt(it.n)) return { ok: false, reason: 'shape' };
    if (Object.keys(it).some((k) => k !== 'n' && k !== 's')) return { ok: false, reason: 'extra-key' };
    if (!Array.isArray(it.s) || it.s.length < 1 || it.s.length > EXTRACT.maxSentenceNumbers || !it.s.every(isInt)) return { ok: false, reason: 'no-sentences' };
    picks.push({ n: it.n, s: it.s });
  }
  return { ok: true, picks };
}

// Round 4 FILL ONLY: question words that name an action or a quality, not the subject ("deal with fear", "handle criticism", "build good habits"). A
// sentence that holds only one of these is not an answer, so the fill never counts them (topicMatch .head). The relevance gate does not use this list.
const LIGHT_STEMS = new Set(EXTRACT.lightWords.flatMap((w) => tokenize(w)));

const MARKUP_UNSAFE = /[\[\]*`\\]/;   // characters the safe markdown subset would eat or turn into formatting: such a sentence is not quoted
const wordsOf = (t) => countWords(t);

// A sentence can be quoted: not longer than a single quote may be, holds no markup character.
const sentenceOk = (x) => wordsOf(x) <= EXTRACT.maxSingleSentenceWords && x.length <= CITE_MAX_CHARS && !MARKUP_UNSAFE.test(x);

// REFERENT RULE helper: a sentence that opens with an unresolved pronoun or connective (persona REFERENT_OPENERS), or with a lower-case letter
// (a fragment: the note starts mid-sentence), leans on the sentence before it.
export function opensWithReferent(sentence) {
  const m = /^[^\p{L}\p{N}]*(\p{L}+)/u.exec(String(sentence ?? ''));
  if (!m) return true;
  return m[1] === m[1].toLowerCase() || REFERENT_OPENERS.includes(m[1].toLowerCase());
}

// QUOTE CLEANUP. Collapses whitespace; trims an UNBALANCED quote mark at the start or the end (never any other change to the words);
// -> the cleaned text, or null when a quote mark is still unbalanced after that (a mark in the middle can not be fixed without changing the words).
// Pairs: curly double “ ”, straight double " (even count), curly single ‘ ’ (only when the text opens with ‘ and holds no ’, or ends with .!?,’ and holds no ‘).
export function cleanQuote(text) {
  let t = String(text ?? '').replace(/\s+/g, ' ').trim();
  const cnt = (c) => { let n = 0; for (const x of t) if (x === c) n++; return n; };
  for (let guard = 0; guard < 6 && t; guard++) {
    const o = cnt('“'), c = cnt('”'), d = cnt('"');
    if (o > c && t[0] === '“') t = t.slice(1).trim();
    else if (c > o && t.at(-1) === '”') t = t.slice(0, -1).trim();
    else if (d % 2 === 1 && t[0] === '"') t = t.slice(1).trim();
    else if (d % 2 === 1 && t.at(-1) === '"') t = t.slice(0, -1).trim();
    else if (t[0] === '‘' && cnt('’') === 0) t = t.slice(1).trim();
    else if (/[.!?,]’$/.test(t) && cnt('‘') === 0) t = t.slice(0, -1).trim();
    else break;
  }
  if (!t || cnt('“') !== cnt('”') || cnt('"') % 2 === 1) return null;
  return t;
}

// RELEVANCE of a text to the question's topic. topic: retrieval topicStems(index, question) = [{ stem, idf }] (stop words removed and stems
// folded by the retrieval owner). A stem that is the note's AUTHOR (a person named in the question) is not required of the sentence; when every
// remaining stem is also a word of the book's title, the question is about the book itself and nothing is required. A topic word that only
// happens to sit in a title (Atomic Habits / "habits") stays required.
// -> { required, matched, share }: how many required stems the text holds, and the idf share (0..1) of them (used to rank picks for the cap).
// No topic stems (or topic null) -> nothing is required (share 1).
export function topicMatch(text, hit, topic) {
  if (!Array.isArray(topic) || !topic.length) return { required: 0, matched: 0, share: 1, head: true };
  const by = new Set(tokenize(hit && hit.author ? hit.author : ''));
  const named = new Set(tokenize(hit && hit.title ? hit.title : ''));
  const need = topic.filter((s) => !by.has(s.stem));
  if (!need.length || need.every((s) => named.has(s.stem))) return { required: 0, matched: 0, share: 1, head: true };
  const have = new Set(tokenize(String(text ?? '')));
  let all = 0, got = 0, matched = 0, head = false;
  for (const s of need) { all += s.idf; if (have.has(s.stem)) { got += s.idf; matched++; if (!LIGHT_STEMS.has(s.stem)) head = true; } }
  return { required: need.length, matched, share: all > 0 ? got / all : 1, head };   // head: the text holds a CONTENT stem of the question, not only a generic verb (deal, handle, build ...); only the round-4 FILL asks for it
}

// The quote of one pick: whole sentences only, joined by a space, always ONE contiguous run of the note (no splice, no reorder, no ellipsis).
// s: the picked sentence numbers (1-based, over usableSentences). The run starts at the first valid picked sentence and grows over the next
// picked sentences while they are adjacent and the quote stays within EXTRACT limits. There is NO default: no valid number -> no quote.
// Gates, in order: RELEVANCE (the picked run must hold EXTRACT.minTopicStems of the question's topic stems unless its whole note holds none, i.e. a meaning-only match; skipped when topic is null), REFERENT (a run that opens
// with an unresolved pronoun / connective is extended back by ONE sentence that stands alone and fits the word cap, else dropped), CLEANUP.
// -> { ok:true, text, sentences:[1-based], share } | { ok:false, reason: 'unquotable'|'nosentence'|'offtopic'|'referent' }
export function buildQuote(hit, s = [], topic = null) {
  const all = usableSentences(hit);
  if (!all.length) return { ok: false, reason: 'unquotable' };
  const valid = Array.isArray(s) ? [...new Set(s.filter((x) => Number.isInteger(x) && x >= 1 && x <= all.length))].sort((a, b) => a - b) : [];
  if (!valid.length) return { ok: false, reason: 'nosentence' };
  const wanted = new Set(valid);
  const run = [];
  let words = 0, chars = 0;
  for (let i = valid[0] - 1; i < all.length; i++) {
    if (run.length && !wanted.has(i + 1)) break;
    const sw = wordsOf(all[i]);
    const tooBig = !run.length
      ? (sw > EXTRACT.maxSingleSentenceWords || all[i].length > CITE_MAX_CHARS)
      : (words + sw > EXTRACT.maxQuoteWords || chars + 1 + all[i].length > CITE_MAX_CHARS);
    if (tooBig) break;
    chars += (run.length ? 1 : 0) + all[i].length;
    words += sw;
    run.push(i + 1);
  }
  if (!run.length) return { ok: false, reason: 'unquotable' };
  const tm = topicMatch(run.map((k) => all[k - 1]).join(' '), hit, topic);
  // RELEVANCE: no topic stem in the picked sentences. When the SAME NOTE holds a stem in another sentence, the model chose the wrong sentence of a
  // lexically matching note (the audit's failure: "To love a thing..." chosen where the money sentences came right after): dropped. When the note holds
  // no stem anywhere, it was retrieved by MEANING (a synonym: terror for fear) and the model's pick is trusted, ranked last (share 0).
  let share = tm.share;
  if (tm.required > 0 && tm.matched < EXTRACT.minTopicStems) {
    if (topicMatch(all.join(' '), hit, topic).matched >= EXTRACT.minTopicStems) return { ok: false, reason: 'offtopic' };
    share = 0;
  }
  const runWords = () => run.reduce((a, k) => a + wordsOf(all[k - 1]), 0);
  const runChars = () => run.reduce((a, k) => a + all[k - 1].length, 0) + run.length - 1;
  if (opensWithReferent(all[run[0] - 1])) {
    const prev = run[0] - 1;
    const room = EXTRACT.maxQuoteWords - words;
    if (prev < 1 || opensWithReferent(all[prev - 1]) || wordsOf(all[prev - 1]) > room || chars + 1 + all[prev - 1].length > CITE_MAX_CHARS) return { ok: false, reason: 'referent' };
    run.unshift(prev);
  }
  if (!run.every((k) => sentenceOk(all[k - 1]))) return { ok: false, reason: 'unquotable' };
  const finish = (ks) => {
    const t = cleanQuote(ks.map((k) => all[k - 1]).join(' '));
    return t && wordsOf(t) >= EXTRACT.minQuoteWords && t.length <= CITE_MAX_CHARS ? t : null;
  };
  // ROUND 4 QUALIFIER: the NEXT sentence of the same note is kept in this quote (one contiguous verbatim run) when it is short, quotable, opens like
  // a qualifier (EXTRACT.qualifierOpeners: If / When / Because / Unless / Though / Although / So that / which is why ...) and fits the (bumped) cap.
  // A new unrelated claim never qualifies. If the qualified text can not be cleaned (a stray quote mark), the plain run is shown.
  const next = run[run.length - 1];
  if (next < all.length && qualifies(all[next]) && runWords() + wordsOf(all[next]) <= EXTRACT.maxQualifiedQuoteWords && runChars() + 1 + all[next].length <= CITE_MAX_CHARS) {
    const withQ = finish([...run, next + 1]);
    if (withQ) return { ok: true, text: withQ, sentences: [...run, next + 1], share };
  }
  const text = finish(run);
  if (!text) return { ok: false, reason: 'unquotable' };
  return { ok: true, text, sentences: run, share };
}

// ROUND 4: a sentence that qualifies the sentence before it: short, quotable, and it opens with one of EXTRACT.qualifierOpeners.
function qualifies(sentence) {
  if (!sentenceOk(sentence) || wordsOf(sentence) > EXTRACT.qualifierMaxWords) return false;
  const t = String(sentence).replace(/^[^\p{L}\p{N}]+/u, '').toLowerCase();
  return EXTRACT.qualifierOpeners.some((o) => t === o || t.startsWith(o + ' ') || t.startsWith(o + ','));
}

// True when the note can be offered to the model and quoted: id shape, long enough, not a library-excluded book, and at least one of its
// sentences can be quoted.
export function isQuotable(hit) {
  if (!hit || typeof hit.text !== 'string' || typeof hit.id !== 'string' || !/^[A-Za-z0-9._-]{1,80}$/.test(hit.id)) return false;
  if (countWords(hit.text) < RETRIEVAL.minNoteWords) return false;
  if (isExcludedBook({ id: hit.bookId, title: hit.title })) return false;
  return usableSentences(hit).some(sentenceOk);
}

// Validates a pick list against the notes that were OFFERED (ordered: the prompt order, [n-1]). Dropped, by reason (counts only): unknown
// numbers, repeated notes or quotes, unquotable notes, picks with no valid sentence number, picks the RELEVANCE gate refused, picks the REFERENT
// rule refused, and picks past the length cap. The survivors are ranked by topic share (then note number) for the cap (EXTRACT.maxPicks quotes,
// EXTRACT.maxTotalWords words), then returned in reading order (ascending note number).
// topic: topicStems(index, question) (the function always passes it; null turns the relevance gate off, for unit rows only).
// -> { picks:[{ hit, quote, sentences }], dropped:{ unknown, repeat, unquotable, nosentence, offtopic, referent, cap } }
export function resolvePicks(picks, ordered, { topic = null } = {}) {
  const list = Array.isArray(ordered) ? ordered : [];
  const dropped = { unknown: 0, repeat: 0, unquotable: 0, nosentence: 0, offtopic: 0, referent: 0, cap: 0 };
  const seen = new Set(), texts = new Set(), ok = [];
  for (const p of Array.isArray(picks) ? picks : []) {
    const hit = p && Number.isInteger(p.n) && p.n >= 1 && p.n <= list.length ? list[p.n - 1] : null;
    if (!hit) { dropped.unknown++; continue; }
    if (seen.has(p.n)) { dropped.repeat++; continue; }
    seen.add(p.n);
    const q = isQuotable(hit) ? buildQuote(hit, p.s, topic) : { ok: false, reason: 'unquotable' };
    if (!q.ok) { dropped[q.reason]++; continue; }
    const key = q.text.toLowerCase();
    if (texts.has(key)) { dropped.repeat++; continue; }
    texts.add(key);
    ok.push({ n: p.n, hit, quote: q.text, sentences: q.sentences, share: q.share, words: wordsOf(q.text) });
  }
  const kept = [];
  let total = 0;
  for (const c of [...ok].sort((a, b) => b.share - a.share || a.n - b.n)) {
    if (kept.length >= EXTRACT.maxPicks || (kept.length && total + c.words > EXTRACT.maxTotalWords)) { dropped.cap++; continue; }
    kept.push(c);
    total += c.words;
  }
  kept.sort((a, b) => a.n - b.n);
  return { picks: kept.map(({ hit, quote, sentences }) => ({ hit, quote, sentences })), dropped };
}

// ROUND 4 THIN-ANSWER FILL (Blake 6:45 PM: grief, time and "What can you do about fear?" each showed one quote though other offered notes answered).
// Deterministic, no model words. current: resolvePicks().picks; ordered: the notes offered (prompt order); topic: topicStems(). When fewer than
// EXTRACT.minAnswerQuotes quotes survived, other OFFERED notes are scanned sentence by sentence: a sentence qualifies only when it (a) holds a topic stem of the
// question (the SAME topicMatch / stemmer / stop list as the relevance gate; a question with no topic stems fills nothing), (b) passes buildQuote (referent, cleanup,
// min words, word cap, qualifier), and (c) is not a duplicate quote. Per note the best sentence (topic share, then earliest) is a candidate; candidates are
// taken best share first, preferring a book not yet shown, up to EXTRACT.maxFillTotal quotes in all and EXTRACT.maxTotalWords words. FILL-ONLY extra rule: the sentence holds a CONTENT stem of the question, not only a generic verb from EXTRACT.lightWords (topicMatch .head).
// TRADE-OFF (documented): with 0 survivors the fill is shown only when it finds at least EXTRACT.minAnswerQuotes quotes (two on-topic sentences beat a false "not in the notes",
// one lexical hit alone does not override the model's / gates' "nothing"); with 1 survivor any number found is added. Nothing is filled when the question has no topic stem.
// -> { picks:[{ hit, quote, sentences }] in reading order, filled: number added }
export function completePicks(current, ordered, { topic = null } = {}) {
  const cur = Array.isArray(current) ? current : [];
  if (cur.length >= EXTRACT.minAnswerQuotes || !Array.isArray(topic) || !topic.length) return { picks: cur, filled: 0 };
  const list = Array.isArray(ordered) ? ordered : [];
  const bookOf = (h) => String(h.bookId !== undefined ? h.bookId : h.title);
  const shown = new Set(cur.map((p) => p.hit.id)), texts = new Set(cur.map((p) => p.quote.toLowerCase())), books = new Set(cur.map((p) => bookOf(p.hit)));
  let total = cur.reduce((a, p) => a + wordsOf(p.quote), 0);
  const pool = [];
  list.forEach((hit, i) => {
    if (shown.has(hit.id) || !isQuotable(hit)) return;
    let best = null;
    usableSentences(hit).forEach((x, k) => {
      const tm = topicMatch(x, hit, topic);
      if (tm.required < 1 || tm.matched < EXTRACT.minTopicStems || !tm.head) return;   // FILL ONLY: a lone "deal" / "handle" / "believe" is not an answer
      const q = buildQuote(hit, [k + 1], topic);
      if (!q.ok || q.share <= 0) return;
      if (!best || q.share > best.share + 1e-9) best = { n: i + 1, hit, quote: q.text, sentences: q.sentences, share: q.share, words: wordsOf(q.text) };
    });
    if (best) pool.push(best);
  });
  pool.sort((a, b) => b.share - a.share || a.n - b.n);
  const added = [];
  while (cur.length + added.length < EXTRACT.maxFillTotal && pool.length) {
    let at = pool.findIndex((c) => !books.has(bookOf(c.hit)));
    if (at < 0) at = 0;
    const c = pool.splice(at, 1)[0];
    if (texts.has(c.quote.toLowerCase()) || total + c.words > EXTRACT.maxTotalWords) continue;
    texts.add(c.quote.toLowerCase()); books.add(bookOf(c.hit)); total += c.words; added.push(c);
  }
  if (!cur.length && added.length < EXTRACT.minAnswerQuotes) return { picks: cur, filled: 0 };
  const idxOf = (h) => list.indexOf(h);
  const all = [...cur, ...added.map(({ hit, quote, sentences }) => ({ hit, quote, sentences }))].sort((a, b) => idxOf(a.hit) - idxOf(b.hit));
  return { picks: all, filled: added.length };
}

// The fallback when the model's output is not the JSON shape: for each retrieved note the sentence holding the most of the question's topic
// (idf weight; ties: the earliest sentence that does not open with a referent word), numbered as in `ordered`; the best EXTRACT.fallbackPicks
// notes (rank order breaks ties). A note holding no topic stem is not offered. It writes nothing: it only returns pick numbers + sentence numbers,
// and the same gates as a model pick apply afterwards. topic: topicStems(index, question).
export function fallbackPicks(ranked, ordered, question, topic = null) {
  const stems = Array.isArray(topic) && topic.length ? topic : [...new Set(tokenize(String(question ?? '')))].map((stem) => ({ stem, idf: 1 }));
  const out = [];
  (Array.isArray(ranked) ? ranked : []).forEach((h, rank) => {
    const n = (ordered || []).indexOf(h) + 1;
    if (n < 1) return;
    let best = null;
    usableSentences(h).forEach((x, i) => {
      const have = new Set(tokenize(x));
      const w = stems.reduce((a, s) => a + (have.has(s.stem) ? s.idf : 0), 0);
      if (w <= 0) return;
      const lead = opensWithReferent(x) ? 1 : 0;
      if (!best || w > best.w + 1e-9 || (Math.abs(w - best.w) <= 1e-9 && lead < best.lead)) best = { w, lead, s: i + 1 };
    });
    if (best) out.push({ rank, n, s: [best.s], w: best.w });
  });
  out.sort((a, b) => b.w - a.w || a.rank - b.rank);
  return out.slice(0, EXTRACT.fallbackPicks).map((x) => ({ n: x.n, s: x.s }));
}

// ABSENT-AUTHOR HONESTY, deterministic. The line "The notes have no <Name>, but on <topic>, ..." is printed only when ALL of these hold:
//   1 the question uses an explicit author frame ("what does <Name> say/think/...", "according to <Name>", "<Name>'s view/take/..."),
//   2 <Name> (1 to 3 capitalized words, no stop word) has no word of 3+ letters anywhere in the index: not in any author, book title or
//     note text (so "Socrates" is never called absent when a note names him),
//   3 the topic is the question's own words after "about / on / regarding / concerning" (sanitized, at most EXTRACT.maxTopicWords words).
// -> { name, topic } | null. topic is '' when the question has no such phrase.
const NAME_RE = "([A-Z][\\p{L}’'-]+(?:\\s+[A-Z][\\p{L}’'-]+){0,2})";
const FRAMES = [
  new RegExp(`\\b(?:[Dd]oes|[Dd]id|[Dd]o|[Ww]ould|[Ww]ill|[Hh]as|[Hh]ave|[Ww]as|[Ii]s)\\s+${NAME_RE}\\s+(?:have to say|say|said|write|wrote|think|thought|believe|teach|taught|argue|argued|mean|meant|recommend|advise|suggest|talk|speak|feel|mention|offer)\\b`, 'u'),
  new RegExp(`\\b[Aa]ccording to\\s+${NAME_RE}`, 'u'),
  new RegExp(`${NAME_RE}['’]s\\s+(?:view|views|take|thoughts|opinion|philosophy|advice|ideas?|writing|writings|notes)\\b`, 'u'),
];
const WORDS_OF = new WeakMap();
function indexWords(index) {
  let w = WORDS_OF.get(index);
  if (!w) {
    w = new Set();
    const add = (t) => { for (const x of foldText(t).match(/[\p{L}\p{N}]+/gu) || []) w.add(x); };
    for (const b of index.books || []) { add(b.title); add(b.author); }
    for (const p of index.passages || []) add(p.text);
    WORDS_OF.set(index, w);
  }
  return w;
}
export function absentAuthor(question, index) {
  if (!index || typeof question !== 'string') return null;
  const q = question.replace(/\s+/g, ' ').trim();
  let m = null;
  for (const re of FRAMES) { m = re.exec(q); if (m) break; }
  if (!m) return null;
  const name = m[1].trim();
  if (name.length > EXTRACT.maxNameChars) return null;
  const words = name.split(/\s+/).map((x) => foldText(x).replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  if (!words.length || words.some((x) => isStopWord(x) || x === 'blake' || x === 'zuniga')) return null;
  const have = indexWords(index);
  if (words.some((x) => x.length >= 3 && have.has(x))) return null;
  const after = q.slice(m.index + m[0].length);
  const t = /\b(?:about|on|regarding|concerning)\s+(.+)$/i.exec(after);
  const topic = t ? t[1].replace(/[^\p{L}\p{N}'’\s-]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase().split(' ').slice(0, EXTRACT.maxTopicWords).join(' ') : '';
  return { name: name.replace(/[^\p{L}'’\s-]/gu, ''), topic };
}

// THE ANSWER, written by the server only. picks: resolvePicks().picks; absent: absentAuthor() or null. Shape (and nothing more):
//   From Blake’s notes, N books:                                  (opening template; N = distinct books)
//   From “Book”, by Author:                                       (ONE lead per BOOK, books in order of first pick; a book appears once)
//   [one verbatim quote](#n:<note id>)                            (one paragraph per quote of that book, in reading order)
// -> { reply, cited:[hit], cards:[{ id: bookId, book, author, cited:true, highlights:[{ id, text }] }], books, words }
export function assembleAnswer(picks, absent = null) {
  const list = Array.isArray(picks) ? picks : [];
  const byBook = new Map();
  for (const p of list) {
    const key = String(p.hit.bookId !== undefined ? p.hit.bookId : p.hit.title);
    if (!byBook.has(key)) byBook.set(key, { id: key, book: p.hit.title, author: p.hit.author || '', cited: true, highlights: [], quotes: [] });
    const g = byBook.get(key);
    g.quotes.push(p);
    if (!g.highlights.some((h) => h.id === p.hit.id)) g.highlights.push({ id: p.hit.id, text: p.hit.text });
  }
  const n = byBook.size;
  const vars = { n, books: n === 1 ? 'book' : 'books' };
  const C = PERSONA.copy;
  const opening = absent && absent.name
    ? (absent.topic ? fillCopy(C.openingAbsent, { ...vars, name: absent.name, topic: absent.topic }) : fillCopy(C.openingAbsentBare, { ...vars, name: absent.name }))
    : fillCopy(C.opening, vars);
  const paras = [opening];
  for (const g of byBook.values()) {
    paras.push(g.author ? fillCopy(C.pickLead, { book: g.book, author: g.author }) : fillCopy(C.pickLeadBare, { book: g.book }));
    for (const p of g.quotes) paras.push(`[${p.quote}](#n:${p.hit.id})`);
  }
  const reply = paras.join('\n\n');
  const cards = [...byBook.values()].map(({ quotes, ...card }) => card);
  return { reply, cited: list.map((p) => p.hit), cards, books: n, words: countWords(reply.replace(/\]\(#n:[^)]*\)/g, ' ')) };
}
