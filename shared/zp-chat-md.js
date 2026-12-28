// shared/zp-chat-md.js (t770u) — the SAFE MARKDOWN SUBSET of the ZP notes chat answers. Pure: no DOM, no network, no innerHTML.
// SINGLE OWNER of: the parser (text -> blocks of runs), the plain-text form, word count and reply clipping.
// The UI draws the blocks with createElement/textContent only (shared/zp-chat-ui.js); nothing here ever produces markup.
//
// Subset the model may produce (anything else is flattened to plain words, never shown as symbols):
//   paragraphs            blank-line separated (single newlines inside a paragraph become a space)
//   headings              "# ", "## " ... "######" -> {type:'h'}
//   lists                 "- ", "* ", "• ", "1. " -> {type:'ul'}
//   inline                **bold**, *italic*, `code` (drawn as plain text)
//   citations             [words](#n:ID)  -> a {k:'cite', id} run. ID is [A-Za-z0-9._-]{1,80}. Resolved against the retrieved
//                         notes by shared/zp-chat-sources.js (resolveNoteCitations) before the reply leaves the server.
//   any other link        [words](anything) -> the words only (an answer never carries an external link)
//   block quotes, fences  ">" and ``` markers are dropped, the words stay
// Run kinds: t (text), em, b, cite.

const CITE_ID = '[A-Za-z0-9._-]{1,80}';
// The longest link text accepted by the safe citation parser.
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
