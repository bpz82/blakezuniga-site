// shared/zp-chat-sources.js (t721u) — pure: which of the retrieved notes did the reply actually quote?
// SINGLE OWNER of the QUOTED tunables. No deps, no network, no DOM.
// A hit counts as quoted when its passage text and the reply share a contiguous run of QUOTED.minRunWords
// normalized words. If nothing is quoted (a paraphrase), the first hit whose book title appears in the reply is the
// only source; otherwise there are none. This module returns hit objects only; the function decides what leaves the server
// (sources: {id, book, author}; t770u cards add the clipped note text, see shared/zp-chat-contract.js).
import { clipMarkdown, countWords, markdownToPlain, parseMarkdown, validateShape } from './zp-chat-md.js';
import { LIMITS } from './zp-chat-limits.js';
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
