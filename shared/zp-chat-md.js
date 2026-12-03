// shared/zp-chat-md.js (t770u) — the SAFE MARKDOWN SUBSET of the ZP notes chat answers. Pure: no DOM, no network, no innerHTML.
// SINGLE OWNER of: the parser (text -> blocks of runs), the plain-text form (copy button, word count) and the SHAPE validator.
// The UI draws the blocks with createElement/textContent only (shared/zp-chat-ui.js); nothing here ever produces markup.
//
// Subset the model may produce (anything else is flattened to plain words, never shown as symbols):
//   paragraphs            blank-line separated (single newlines inside a paragraph become a space)
//   headings              "# ", "## " ... "###### " -> {type:'h'}
//   lists                 "- ", "* ", "• ", "1. " -> {type:'ul'} (rare; the shape validator rejects them in an answer)
//   inline                **bold**, *italic*, `code` (drawn as plain text)
//   citations             [words](#n:ID)  -> a {k:'cite', id} run. ID is [A-Za-z0-9._-]{1,80}. Resolved against the retrieved
//                         notes by shared/zp-chat-sources.js (resolveCitations) before the reply leaves the server.
//   any other link        [words](anything) -> the words only (an answer never carries an external link)
//   block quotes, fences  ">" and ``` markers are dropped, the words stay
// Run kinds: t (text), em, b, cite.
import { ANSWER_SHAPE } from './zp-chat-persona.js';

const CITE_ID = '[A-Za-z0-9._-]{1,80}';
// t780u: the longest link text of a citation (one value: the extractive quotes in shared/zp-chat-sources.js are kept under it).
export const CITE_MAX_CHARS = 300;
export const CITE_RE_SOURCE = `\\[([^\\]\\n]{1,${CITE_MAX_CHARS}})\\]\\(#n:(${CITE_ID})\\)`;

// one alternation, tried left to right: 1 cite text, 2 cite id, 3 link text, 4 bold, 5 italic, 6 code
const INLINE_RE_SOURCE = `${CITE_RE_SOURCE}|\\[([^\\]\\n]{1,300})\\]\\([^)\\s]{0,300}\\)|\\*\\*([^*\\n]+?)\\*\\*|\\*(?=\\S)([^*\\n]+?)\\*|\`([^\`\\n]+)\``;

// stray marker characters never reach the screen
const strip = (s) => s.replace(/[*`]/g, '').replace(/\\/g, '');

function inlineRuns(line) {
  const runs = [];
  const push = (k, t, id) => { if (t) { const last = runs[runs.length - 1]; if (last && last.k === k && k === 't' && !id) last.t += t; else runs.push(id ? { k, t, id } : { k, t }); } };
  const re = new RegExp(INLINE_RE_SOURCE, 'g');
  let at = 0, m;
  while ((m = re.exec(line))) {
    push('t', strip(line.slice(at, m.index)));
    if (m[1] !== undefined) push('cite', strip(m[1]), m[2]);
    else if (m[3] !== undefined) push('t', strip(m[3]));
    else if (m[4] !== undefined) push('b', strip(m[4]));
    else if (m[5] !== undefined) push('em', strip(m[5]));
    else if (m[6] !== undefined) push('t', strip(m[6]));
    at = m.index + m[0].length;
  }
  push('t', strip(line.slice(at)));
  return runs;
}

const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const BULLET = /^\s{0,6}(?:[-*•]|\d{1,2}[.)])\s+(.*)$/;

// text -> [{type:'p', runs} | {type:'h', level, runs} | {type:'ul', items:[runs]}]. Never throws.
export function parseMarkdown(text) {
  const out = [];
  let para = [];
  let list = null;
  const flushPara = () => { if (para.length) { const runs = inlineRuns(para.join(' ')); if (runs.length) out.push({ type: 'p', runs }); para = []; } };
  const flushList = () => { if (list) { out.push({ type: 'ul', items: list }); list = null; } };
  for (const raw of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    let line = raw.replace(/^\s*>+\s?/, '');
    if (/^\s*(```|~~~)/.test(line)) { flushPara(); flushList(); continue; }
    if (!line.trim()) { flushPara(); flushList(); continue; }
    const h = HEADING.exec(line);
    if (h) { flushPara(); flushList(); const runs = inlineRuns(h[2]); if (runs.length) out.push({ type: 'h', level: h[1].length, runs }); continue; }
    const b = BULLET.exec(line);
    if (b && !/^\s{0,6}\*\*/.test(line)) {          // "**The synthesis:** ..." is bold, not a bullet
      flushPara();
      (list ||= []).push(inlineRuns(b[1]));
      continue;
    }
    flushList();
    para.push(line.trim());
  }
  flushPara(); flushList();
  return out;
}

export const runsText = (runs) => runs.map((r) => r.t).join('');

// The plain text of an answer: headings on their own line, paragraphs separated by a blank line, bullets as "- ". No markers.
export function blocksToPlain(blocks) {
  return blocks.map((b) => (b.type === 'ul' ? b.items.map((it) => '- ' + runsText(it)).join('\n') : runsText(b.runs))).join('\n\n');
}
export const markdownToPlain = (text) => blocksToPlain(parseMarkdown(text));

export function countWords(text) {
  return (String(text ?? '').match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
}

// Sentences of a run list. A period, ! or ? ends one when a space and a capital / quote / digit follows. Inside a citation run the
// punctuation is ignored (a quoted line is one piece of the sentence it sits in).
export function countSentences(runs) {
  const text = runs.map((r) => (r.k === 'cite' ? r.t.replace(/[.!?…]+/g, '') : r.t)).join('').trim();
  if (!text) return 0;
  const parts = text.split(/(?<=[.!?])["”’)]*\s+(?=["“‘(A-Z0-9])/);
  return parts.filter((p) => /[\p{L}\p{N}]/u.test(p)).length;
}

const wordsOf = (runs) => countWords(runsText(runs));

// Clip a markdown answer to at most max characters: at the last paragraph break past 40% of max when there is one (so a link or
// a section is never cut in half), else a hard cut with a dangling "[words](#n:..." fragment removed. Never throws.
export function clipMarkdown(text, max) {
  const s = String(text ?? '');
  if (s.length <= max) return s;
  const head = s.slice(0, max);
  const para = head.lastIndexOf('\n\n');
  if (para > max * 0.4) return head.slice(0, para).trimEnd();
  return head.replace(/\[[^\]]*$|\[[^\]]*\]\([^)]*$/, '');
}

// THE SHAPE VALIDATOR. blocks: parseMarkdown output. Returns { ok, reasons:[names], words, sections }.
// Target shape: opening paragraph (no heading), 2 to 4 sections of "## heading" + ONE short paragraph, one closing synthesis
// paragraph, 120 to 350 words in all. Reason names (stable, the checks pin them):
//   empty, no-opening, opening-long, list-block, too-few-sections, too-many-sections, section-not-prose, section-long,
//   section-no-citation, no-synthesis, synthesis-long, too-short, too-long
export function validateShape(blocks, shape = ANSWER_SHAPE) {
  const reasons = [];
  const add = (r) => { if (!reasons.includes(r)) reasons.push(r); };
  if (!Array.isArray(blocks) || !blocks.length) return { ok: false, reasons: ['empty'], words: 0, sections: 0 };
  const words = countWords(blocksToPlain(blocks));
  if (blocks.some((b) => b.type === 'ul')) add('list-block');
  if (blocks[0].type !== 'p') add('no-opening');
  else if (countSentences(blocks[0].runs) > shape.openingMaxSentences) add('opening-long');
  // sections: a heading and the paragraphs that follow it up to the next heading
  const sections = [];
  for (const b of blocks.slice(1)) {
    if (b.type === 'h') sections.push({ head: b, paras: [] });
    else if (sections.length) sections[sections.length - 1].paras.push(b);
  }
  if (sections.length < shape.minSections) add('too-few-sections');
  if (sections.length > shape.maxSections) add('too-many-sections');
  sections.forEach((s, i) => {
    const last = i === sections.length - 1;
    const bodyParas = last ? s.paras.slice(0, 1) : s.paras;
    if (!s.paras.length || s.paras.some((p) => p.type !== 'p') || bodyParas.length !== 1) add('section-not-prose');
    const body = bodyParas[0];
    if (body && body.type === 'p') {
      if (wordsOf(body.runs) > shape.sectionMaxWords) add('section-long');
      if (!body.runs.some((r) => r.k === 'cite')) add('section-no-citation');
    }
  });
  // closing synthesis: after the last section's one paragraph, exactly one more paragraph
  const lastSec = sections[sections.length - 1];
  const closing = lastSec ? lastSec.paras.slice(1) : [];
  if (closing.length !== 1 || closing[0].type !== 'p') add('no-synthesis');
  else if (wordsOf(closing[0].runs) > shape.synthesisMaxWords || countSentences(closing[0].runs) > shape.synthesisMaxSentences) add('synthesis-long');
  if (words < shape.minWords) add('too-short');
  if (words > shape.maxWords) add('too-long');
  return { ok: reasons.length === 0, reasons, words, sections: sections.length };
}
