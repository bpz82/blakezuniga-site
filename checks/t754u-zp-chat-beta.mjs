#!/usr/bin/env node
// t754u-zp-chat-beta: the BETA copy, the "Report a problem" mailto builder and the reply PUNCTUATION of shared/zp-chat-ui.js.
// Pure rows (no DOM, no browser, NO network). The DOM rows are in checks/t721u-zp-chat-ui.mjs (t754u block); the 390x844 browser
// pass and the screenshot are in checks/t721u-zp-chat-ui-browser.mjs (t754u block).
// Sections:
//   (a) copy: the beta label + line and the report labels live in ZP_CHAT_UI (one object, nothing typed twice)
//   (b) reportHref(): mailto:PERSONA.contactEmail, subject exact, body order, encoding round trip (& # ? % non-ASCII newline),
//       answer prefix <= 300 chars cut at a word boundary with an ellipsis, markdown stripped, href < 1800 chars, no raw < or quote
//   (c) displayParts() / displayText(): straight quotes around titles -> curly, curly quoted note text untouched byte for byte,
//       ' ... ' -> single ellipsis outside quotes, no double spaces / spaces before a newline, *Title* -> italic segment,
//       "(note 2)" and "[2]" tags dropped, the XSS sample unchanged, idempotent, no word changed
//   (d) static: no HTML sink added to shared/zp-chat-ui.js, no contact email literal in it
// Usage: node checks/t754u-zp-chat-beta.mjs [root]   (exit 0 = PASS, 1 = FAIL). T754U_ROOT=<dir> runs against another tree.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || process.env.T754U_ROOT || path.resolve(HERE, '..'));
const ELLIPSIS = '…';
const LQ = '“', RQ = '”';

let pass = 0;
const failures = [];
function expect(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); }
  else { failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`); }
}
const finish = () => {
  console.log(`\n${failures.length ? 'FAIL' : 'PASS'} t754u-zp-chat-beta: ${pass} passed, ${failures.length} failed`);
  process.exit(failures.length ? 1 : 0);
};

const rel = (p) => pathToFileURL(path.join(ROOT, p)).href;
let M, PERSONA;
try {
  M = await import(rel('shared/zp-chat-ui.js'));
  ({ PERSONA } = await import(rel('shared/zp-chat-persona.js')));
} catch (e) {
  expect('modules present (shared/zp-chat-ui.js, shared/zp-chat-persona.js)', false, String(e.message).split('\n')[0]);
  finish();
}
expect('modules present (shared/zp-chat-ui.js, shared/zp-chat-persona.js)', true);

// a missing export fails its rows (never a crash): call() returns undefined
const call = (name, ...args) => (typeof M[name] === 'function' ? M[name](...args) : undefined);
const Z = M.ZP_CHAT_UI || {};
const R = Z.report || {};
const EMAIL = PERSONA.contactEmail;

// decode a mailto: href the way a mail client does (percent-decoding each query value)
function decodeHref(href) {
  if (typeof href !== 'string' || !href.startsWith('mailto:')) return null;
  const rest = href.slice('mailto:'.length);
  const qi = rest.indexOf('?');
  const to = qi < 0 ? rest : rest.slice(0, qi);
  const params = {};
  for (const pair of (qi < 0 ? '' : rest.slice(qi + 1)).split('&')) {
    const e = pair.indexOf('=');
    if (e < 0) continue;
    params[pair.slice(0, e)] = decodeURIComponent(pair.slice(e + 1));
  }
  return { to: decodeURIComponent(to), subject: params.subject, body: params.body };
}
const bodyLines = (body) => String(body ?? '').split('\n');

// ---------------------------------------------------------------- (a) copy ---------------------------------------------------
{
  expect('(a) beta label is the one word "Beta" (ZP_CHAT_UI.betaLabel)', Z.betaLabel === 'Beta', String(Z.betaLabel));
  expect('(a) beta line is short (<= 40 characters) and says it is for making it better', typeof Z.betaLine === 'string' && Z.betaLine.length <= 40 && /better/i.test(Z.betaLine), String(Z.betaLine));
  expect('(a) report link label is "Report a problem"', R.label === 'Report a problem', String(R.label));
  expect('(a) report subject is exactly "Zuniga Philosophy chat report"', R.subject === 'Zuniga Philosophy chat report', String(R.subject));
  expect('(a) report prompt is a short sentence (<= 60 characters, not empty)', typeof R.prompt === 'string' && R.prompt.length > 0 && R.prompt.length <= 60, String(R.prompt));
  expect('(a) report limits are tunables: answerChars 300, maxHref 1800', R.answerChars === 300 && R.maxHref === 1800, JSON.stringify({ a: R.answerChars, h: R.maxHref }));
}

// ---------------------------------------------------------------- (b) reportHref --------------------------------------------
const PREFIX = `mailto:${EMAIL}?subject=`;
{
  const href = call('reportHref', 'Is love a habit?', 'Love is an active concern.', 'From: The Art of Loving, Erich Fromm');
  expect('(b) href starts with mailto:<PERSONA.contactEmail>?subject= (the persona address, never retyped)', typeof href === 'string' && href.startsWith(PREFIX), String(href).slice(0, 90));
  const d = decodeHref(href);
  expect('(b) subject decodes to exactly "Zuniga Philosophy chat report"', !!d && d.subject === 'Zuniga Philosophy chat report', d && d.subject);
  expect('(b) to decodes to the persona contact email', !!d && d.to === EMAIL, d && d.to);
  expect('(b) body order: question, answer, sources line, blank line, prompt',
    !!d && bodyLines(d.body).join('|') === `Is love a habit?|Love is an active concern.|From: The Art of Loving, Erich Fromm||${R.prompt}`, d && JSON.stringify(d.body));
  const none = decodeHref(call('reportHref', 'What is x?', 'Not in the notes.', ''));
  expect('(b) no sources -> the third line is "none"', !!none && bodyLines(none.body)[2] === 'none', none && JSON.stringify(none.body));
}
{
  // round trip: & # ? % non-ASCII, a newline, quotes and angle brackets all come back exactly
  const Q = 'Does love & hate # matter? 100% of été 漢字 \u{1F600}\nsecond "line" <b> it\'s';
  const A = 'Love is the active concern for the life and growth of that which we love.';
  const href = call('reportHref', Q, A, 'From: The Art of Loving, Erich Fromm');
  const d = decodeHref(href);
  expect('(b) round trip: the question (& # ? % non-ASCII, newline, quotes, <b>) decodes byte for byte', !!d && d.body.startsWith(Q + '\n'), d && JSON.stringify(d.body.slice(0, 120)));
  expect('(b) round trip: the answer decodes to the plain answer text', !!d && d.body.split('\n')[bodyLines(Q).length] === A, d && JSON.stringify(d.body));
  expect('(b) round trip: the whole body is question + newline + answer + newline + sources + blank line + prompt',
    !!d && d.body === `${Q}\n${A}\nFrom: The Art of Loving, Erich Fromm\n\n${R.prompt}`, d && JSON.stringify(d.body));
  expect('(b) href is printable ASCII with no space, no raw < > " or \' or backtick', typeof href === 'string' && /^[\x21-\x7e]+$/.test(href) && !/[<>"'`]/.test(href), String(href).slice(0, 60));
  expect('(b) spaces are %20 and newlines are %0A in the href', typeof href === 'string' && href.includes('%20') && href.includes('%0A') && !href.includes(' '));
}
{
  const long = 'Love is a practice of attention and patience and daily choices that build trust over many years of effort. '.repeat(6);
  const d = decodeHref(call('reportHref', 'q?', long, 'none'));
  const ans = d ? bodyLines(d.body)[1] : '';
  const flat = long.trim();
  const core = ans.endsWith(ELLIPSIS) ? ans.slice(0, -1) : ans;
  expect(`(b) long answer: at most 300 characters plus one ellipsis (${ans.length})`, ans.length <= 301 && ans.endsWith(ELLIPSIS), ans.slice(-20));
  expect('(b) long answer: cut at a word boundary (the next character of the reply is a space), never mid-word',
    flat.startsWith(core) && flat.charAt(core.length) === ' ' && !/\s$/.test(core), JSON.stringify(core.slice(-12)));
  const short = decodeHref(call('reportHref', 'q?', 'A short answer.', 'none'));
  expect('(b) a short answer is kept whole, no ellipsis', !!short && bodyLines(short.body)[1] === 'A short answer.');
  const exact = 'word '.repeat(60).trim();   // exactly 299 characters
  const e = decodeHref(call('reportHref', 'q?', exact, 'none'));
  expect('(b) an answer under 300 characters is not cut', !!e && bodyLines(e.body)[1] === exact, e && bodyLines(e.body)[1].length);
  const noSpaces = decodeHref(call('reportHref', 'q?', 'x'.repeat(400), 'none'));
  expect('(b) a 400-character word with no space: never a partial word (only the ellipsis, or nothing of it)', !!noSpaces && (bodyLines(noSpaces.body)[1] === ELLIPSIS || bodyLines(noSpaces.body)[1] === ''), noSpaces && bodyLines(noSpaces.body)[1].slice(0, 20));
}
{
  // markdown is stripped from the answer text
  const md = decodeHref(call('reportHref', 'q?', '**Bold** and [a link](http://example.test) with `code`.\n# Heading', 'none'));
  const line = md ? bodyLines(md.body)[1] : '';
  expect('(b) markdown stripped from the answer: no * # ` [ or link URL', !!md && !/[*#`\[\]]|http/.test(line), JSON.stringify(line));
  expect('(b) the answer keeps its words once markdown is stripped', !!md && line.includes('Bold and') && line.includes('a link') && line.includes('code') && line.includes('Heading'), JSON.stringify(line));
  const nl = decodeHref(call('reportHref', 'q?', 'First line.\n\nSecond line.', 'none'));
  expect('(b) newlines in the reply become spaces in the answer line (one answer line)', !!nl && bodyLines(nl.body)[1] === 'First line. Second line.', nl && JSON.stringify(bodyLines(nl.body)));
}
{
  // worst case: the longest question, answer and sources still give an href under maxHref, in order
  const bigQ = '漢'.repeat(500);
  const bigA = 'é'.repeat(320);
  const bigS = 'From: ' + Array.from({ length: 12 }, (_, i) => `Book Number ${i} of Many, Author Name ${i}`).join('; ');
  const href = call('reportHref', bigQ, bigA, bigS);
  const d = decodeHref(href);
  expect(`(b) worst case stays under ${R.maxHref} characters (${href ? href.length : 'none'})`, typeof href === 'string' && href.length < R.maxHref);
  expect('(b) worst case: body still has the three parts in order and the prompt last', !!d && bodyLines(d.body).length >= 4 && d.body.endsWith(`\n\n${R.prompt}`) && d.body.indexOf('\n') > 0);
  const big2 = call('reportHref', '漢'.repeat(9), 'Short.', 'From: A, B');
  expect('(b) a short question with non-ASCII still round-trips exactly', decodeHref(big2)?.body === `${'漢'.repeat(9)}\nShort.\nFrom: A, B\n\n${R.prompt}`);
}

// ---------------------------------------------------------------- (c) punctuation ------------------------------------------
const dt = (s) => call('displayText', s);
const parts = (s) => call('displayParts', s);
const SAMPLE_A = `From "The Art of Loving", by Erich Fromm: ${LQ}Love is the active concern for the life and growth of that which we love.${RQ}  \n`
  + `From the same work: ${LQ}Mature love says: ‘I need you because I love you.’${RQ}  \n`
  + `Also: ${LQ}Infantile love ...${RQ}  \n`
  + `From "Think and Grow Rich", by Napoleon Hill: love may come and go ...`;
const curly = (s) => (String(s ?? '').match(/“[^”]*”/g) || []);
const outsideSpans = (s) => String(s ?? '').replace(/“[^”]*”/g, '\u0000');
{
  const out = dt(SAMPLE_A);
  expect('(c) sample A: every straight double quote is gone (titles became curly quotes)', typeof out === 'string' && !outsideSpans(out).includes('"'), JSON.stringify(out));
  expect(`(c) sample A: the titles are curly and match: ${LQ}The Art of Loving${RQ} and ${LQ}Think and Grow Rich${RQ}`,
    typeof out === 'string' && out.includes(`${LQ}The Art of Loving${RQ}, by Erich Fromm`) && out.includes(`${LQ}Think and Grow Rich${RQ}, by Napoleon Hill`));
  expect('(c) sample A: every curly quoted note text of the input appears byte for byte in the output (ellipsis and inner quotes included)',
    typeof out === 'string' && curly(SAMPLE_A).length === 3 && curly(SAMPLE_A).every((s) => out.includes(s)), JSON.stringify(curly(out)));
  expect('(c) sample A: no double space, no space before a newline (the markdown hard breaks are gone)', typeof out === 'string' && !/ {2}/.test(out) && !/ \n/.test(out) && !/ $/.test(out));
  expect(`(c) sample A: " ... " outside a quote becomes the single ellipsis character (${ELLIPSIS})`, typeof out === 'string' && out.endsWith(`go ${ELLIPSIS}`));
  expect('(c) sample A: no three-dot ellipsis left outside the quoted text', typeof out === 'string' && !/\.\.\./.test(outsideSpans(out)));
  expect('(c) sample A: no straight apostrophe outside the quoted text', typeof out === 'string' && !outsideSpans(out).includes("'"));
  expect('(c) sample A: no word changed (letters and digits equal to the input)', typeof out === 'string' && out.replace(/[^\p{L}\p{N}]/gu, '') === SAMPLE_A.replace(/[^\p{L}\p{N}]/gu, ''));
  expect('(c) sample A: displayText is idempotent', typeof out === 'string' && dt(out) === out);
}
{
  const B = `${LQ}How much more damage anger and grief do than the things that cause them.${RQ}`;
  expect('(c) sample (b) Meditations quote is unchanged', dt(B) === B, dt(B));
  expect('(c) sample (c) sources line has no quotes and is unchanged', dt('From: Millionaire Next Door, Thomas J. Stanley') === 'From: Millionaire Next Door, Thomas J. Stanley');
  expect('(c) sample (d) "(note 2)" tag after a quote is dropped; the quote and its full stop stay', dt(`${LQ}Courage.${RQ} (note 2)`) === `${LQ}Courage.${RQ}`, dt(`${LQ}Courage.${RQ} (note 2)`));
  expect('(c) numbered note tags "[2]" are dropped too', dt(`The reply says it [2] here.`) === 'The reply says it here.', dt('The reply says it [2] here.'));
  expect('(c) apostrophes outside quotes become the curly apostrophe (Blake’s, isn’t)', dt("Blake's notes aren't long.") === 'Blake’s notes aren’t long.', dt("Blake's notes aren't long."));
  expect('(c) a single-quoted word outside quotes gets curly single quotes', dt("He said 'yes' today.") === 'He said ‘yes’ today.', dt("He said 'yes' today."));
  expect('(c) inside a curly quote, straight quotes and apostrophes are not touched', dt(`${LQ}It's "fine".${RQ}`) === `${LQ}It's "fine".${RQ}`);
  expect('(c) double spaces outside quotes collapse to one; inside a quote they stay', dt('one  two') === 'one two' && dt(`${LQ}a  b${RQ}`) === `${LQ}a  b${RQ}`);
  expect('(c) "Infantile love ..." inside its quote keeps the three dots (verbatim)', dt(`Also: ${LQ}Infantile love ...${RQ}`) === `Also: ${LQ}Infantile love ...${RQ}`);
  expect(`(c) spaced " ... " outside a quote -> " ${ELLIPSIS} "`, dt('Love may come and go ... and stay.') === `Love may come and go ${ELLIPSIS} and stay.`, dt('Love may come and go ... and stay.'));
  const XSS = '<img src=x onerror="document.title=\'pwned\'"><b>bold</b>';
  expect('(c) the markup sample from the escaping rows is unchanged (no quote conversion inside attributes)', dt(XSS) === XSS, dt(XSS));
  const ital = parts('The notes cite *The Art of Loving* twice.');
  expect('(c) *Title* becomes an italic segment (the EM path), with no asterisks left in the text',
    Array.isArray(ital) && ital.some((p) => p.em === true && p.t === 'The Art of Loving') && dt('The notes cite *The Art of Loving* twice.') === 'The notes cite The Art of Loving twice.', JSON.stringify(ital));
  expect('(c) a lone asterisk (2 * 3) is not italic and keeps its character', dt('2 * 3 = 6') === '2 * 3 = 6', dt('2 * 3 = 6'));
  const plain = parts('just text');
  expect('(c) plain reply is one plain segment (no em)', Array.isArray(plain) && plain.length === 1 && plain[0].em !== true && plain[0].t === 'just text', JSON.stringify(plain));
  const once = dt("Blake's \"x\" ... go  now\n");
  expect('(c) displayText is idempotent on mixed input', dt(once) === once);
}

// ---------------------------------------------------------------- (d) static ----------------------------------------------
{
  const js = fs.readFileSync(path.join(ROOT, 'shared/zp-chat-ui.js'), 'utf8');
  const code = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  expect('(d) shared/zp-chat-ui.js adds no HTML sink (innerHTML / outerHTML / insertAdjacentHTML / document.write)', !/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(code));
  expect('(d) the report href is built with encodeURIComponent (every part encoded)', /encodeURIComponent\(/.test(code));
  expect('(d) no contact email literal in the panel code (PERSONA.contactEmail is read)', !/[\w.+-]+@[\w-]+\.[A-Za-z]{2,}/.test(code));
}

// ---------------------------------------------------------------- (e) review fixes (t754u FIX) ---------------------------------
{
  // a lone surrogate in a model reply or a pasted question must not throw (the answer would never be drawn)
  let threw = false, href = '';
  try { href = call('reportHref', 'bad \uD800 question', 'reply \uDC00 here.', 'none'); } catch (_) { threw = true; }
  expect('(e) a lone surrogate in the question or reply does not throw and the href is still printable ASCII', !threw && /^[\x21-\x7e]+$/.test(href), threw ? 'threw' : href.slice(0, 60));
  // the private-use markers used by the italic path are never read from model text
  const pu = dt('a  b  c');
  expect('(e) private-use marker characters from model text are dropped, not turned into italic', pu === 'a b c', JSON.stringify(pu));
  expect('(e) "..." without a space before it is NOT an ellipsis rule (only spaced " ... " is)', dt('wait...') === 'wait...', dt('wait...'));
  expect('(e) the sources line in the report body goes through the same display rules', (() => {
    const d = decodeHref(call('reportHref', 'q?', 'a', 'From: Blake’s Book, Author  Name'));
    return !!d && bodyLines(d.body)[2] === 'From: Blake’s Book, Author Name';
  })(), '');
}

finish();
