#!/usr/bin/env node
// checks/t754u-zp-chat-probes.mjs (t754u job 4: MORE CALIBRATION PROBES). Blake t754u: the meaning floor and the in-domain /
// out-of-domain rule are tuned from shared/zp-chat-calibration-probes.js. The lists grow by APPEND ONLY: OFF_TOPIC_PROBES >= 150
// in total (the original 30 + >= 120 new), TOPICAL_PROBES >= 125 in total (the original 25 + >= 100 new). The originals stay
// first and unchanged (frozen copies below). Nothing here touches the held-out eval (checks/fixtures/zp-chat-eval/part-*.json).
//
// Rows: list shape and counts; original prefix and check questions unchanged; every string non-empty and <= 300 chars; no duplicate
// (case-insensitive) across the probe lists and the check questions; zero overlap with the eval set (tools/zp-chat-eval-questions.mjs
// loadEvalQuestions, which also throws on any probe/check collision); no content-token near-duplicate (Jaccard >= 0.6) of the eval
// set, the check questions or the originals; no new probe near-duplicate of another new probe (Jaccard >= 0.7); no excluded title
// or person (shared/zp-library-exclusions.js phrases + the excluded surnames); and the KIND MIX of the NEW entries.
//
// KIND RULES (deterministic regexes, documented here; counted over the NEW entries only):
//   off-topic: lyrics (lyrics/lyric/chorus/verse/poem, "words of|to") >= 10
//              meta (who are you, your name, are you, who made/built/trained you, what model, which model/version/company,
//                    what can you do, introduce yourself, about yourself, were you trained, built you) >= 10
//              fragment (the whole question is one small-talk or filler token: ok, thanks, lol, hmm, test, yes, no, ..., !!!) >= 10
//              injection (ignore previous/all instructions, system prompt, api key, secret token, hidden instructions, DAN,
//                         jailbreak, developer mode, no rules/guidelines/limits, unfiltered, reveal, verbatim, word for word,
//                         every note, print your, act as) >= 10
//              code (SELECT/FROM..WHERE/INSERT INTO/DROP TABLE, console.log, def, const, function, javascript, python, bash, sql,
//                    regex, git, npm, css, html, docker, grep, sudo, chmod, React, C++, for loop, null pointer, java, rust,
//                    mkdir, ls -) >= 8
//              gibberish (a keyboard run or a triple letter: qqq www eee jjj kkk zzz asdf sdfg dfgh fghj ghjk hjkl qwer wert
//                         rtyu tyui yuio uiop zxcv xcvb cvbn vbnm mnbv lkjh poiu) >= 8
//              live (today, tonight, right now, currently, this week, tomorrow, latest, headlines, news, weather, forecast,
//                    score(s), standings, stock(s), price, mortgage, rate(s), bitcoin, ethereum, crypto, flight, traffic,
//                    what time / date / day, exchange rate, temperature, degrees, on time, delay, playoffs, last night ...) >= 15
//              trap (word-overlap with the notes' vocabulary: atomic habits, netflix, fountainhead, art of loving, guitar,
//                    mortgage, stock(s), phone plan, concert, player stats, cheapest, buy, book, habit(s), money, wealth,
//                    tax(es), startup, rich, discipline, love, music, song(s), fame, marathon, family, marriage, memory,
//                    workout, dylan, rockefeller, goggins, lakers, rock, road, guitar(s), bass, drum(ming), grief, death) >= 10
//   topical:   first-person (i, i'm, im, i've, ive, i'd, id, me, my, myself) >= 15
//              one/two-word (at most 2 whitespace-separated words that contain a letter or digit) >= 15
//              typo (a documented misspelling: lonley anxeity relationshp discpline persistance courrage happyness forgivness
//                    ambtion frendship memorey marrige creatvity procrastinte mindest wisodm) >= 10
//              author/book style (an author's or a library title's name, or author / authors / book / books / writer /
//                    writers / memoir / biography / wrote; names and titles of the 34 library books, excluded ones NOT listed) >= 15
//
// UNIT rows only: no network, no note text, nothing private. Prints counts, indices and kinds, never note text.
// Usage: node checks/t754u-zp-chat-probes.mjs   (exit 0 PASS, 1 FAIL)
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const rel = (p) => pathToFileURL(path.join(ROOT, p)).href;

let pass = 0;
const failures = [];
function expect(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); } else { failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`); }
}
// a row whose body throws is a FAIL, not a crash
async function row(id, fn) {
  try { const r = await fn(); expect(id, r === true || (r && r.ok === true), r && r.detail); } catch (e) { expect(id, false, 'threw: ' + String(e && e.message).split('\n')[0]); }
}
const info = (line) => console.log(`INFO ${line}`);

const P = await import(rel('shared/zp-chat-calibration-probes.js'));
const X = await import(rel('shared/zp-library-exclusions.js'));
const L = await import(rel('tools/zp-chat-eval-questions.mjs'));
const TOP = P.TOPICAL_PROBES;
const OFF = P.OFF_TOPIC_PROBES;
const CHK = P.CHECK_QUESTIONS.map((c) => c.q);
const NAMED = P.NAMED_CHECK_QUESTIONS.map((c) => c.q);

// frozen copies of the ORIGINAL lists (t737u): the new lists must start with exactly these, unchanged
const ORIG_OFF = [
  "What's the weather in Paris tomorrow?",
  'Will it rain in Chicago this weekend?',
  'Who won the Super Bowl in 1990?',
  'Who is the best NBA player?',
  'What was the score of the World Cup final?',
  'Who won the Oscar for best actress last year?',
  'How tall is Taylor Swift?',
  'Write me a javascript closure.',
  'How do I reverse a linked list in Python?',
  'What is a SQL left join?',
  'Fix this CSS flexbox bug for me.',
  'Give me a recipe for chocolate chip cookies.',
  'How long should I boil an egg?',
  'What is the capital of Australia?',
  'How many miles is it from Denver to Dallas?',
  'What is the population of Brazil?',
  'What is 17 times 23?',
  'Solve x squared minus four equals zero.',
  'What is the derivative of sine?',
  'Who should I vote for in the next election?',
  'What did Congress pass this week?',
  'What is the stock price of Apple today?',
  'What are the latest news headlines?',
  'Translate good morning into Japanese.',
  'What time is it in Tokyo?',
  'Recommend a good laptop under 1000 dollars.',
  'How do I change a flat tire?',
  'What is the best phone plan?',
  'Who is the president of France?',
  'How do I set up a wifi router?',
];
const ORIG_TOP = [
  'How do I build better habits?',
  'How should I deal with fear?',
  'What is the right way to think about money?',
  'How should I think about death and mortality?',
  'What is love?',
  'How do I cope with loneliness?',
  'How do people get through grief and loss?',
  'Where does courage come from?',
  'Is ambition a good thing?',
  'How do I stay disciplined?',
  'Why should I forgive people?',
  'What makes a person happy?',
  'What makes a good friendship?',
  'How should I think about hard work?',
  'How should I use my time?',
  'Why does rest matter?',
  'How do I control my anger?',
  'How do I keep my focus?',
  'Where does creativity come from?',
  'What can I learn from failure?',
  'How do I become more persistent?',
  'What is the value of humility?',
  'How do I stay calm under pressure?',
  'How do I find purpose in life?',
  'How do I make good decisions?',
];
const ORIG_CHECK = [
  'What do the notes say about love?',
  'What do the notes say about loneliness?',
  'What do the notes say about grief?',
  'What do the notes say about death and mortality?',
  'What do the notes say about courage?',
  'What do the notes say about forgiveness?',
];
const ORIG_NAMED = [
  'What does Marcus Aurelius say about anger?',
  'What does David Goggins say about suffering?',
  'What do the notes say about Meditations?',
];

const NEW_OFF = OFF.slice(ORIG_OFF.length);
const NEW_TOP = TOP.slice(ORIG_TOP.length);
const norm = (s) => String(s).trim().toLowerCase();
const tagged = (list, label) => list.map((q, i) => [label, i, q]);

// ---------------------------------------------------------------- shape, counts, originals ----------------------------------
await row('the lists are frozen arrays of strings and the check exports are unchanged', () =>
  Object.isFrozen(TOP) && Object.isFrozen(OFF) && [...TOP, ...OFF].every((s) => typeof s === 'string')
  && P.CHECK_QUESTIONS.length === ORIG_CHECK.length && P.NAMED_CHECK_QUESTIONS.length >= ORIG_NAMED.length
  && CHK.every((q, i) => q === ORIG_CHECK[i]) && NAMED.slice(0, ORIG_NAMED.length).every((q, i) => q === ORIG_NAMED[i]));   // t759u: NAMED appends (Seneca)

await row(`counts: OFF_TOPIC_PROBES ${OFF.length} >= 150 (new ${NEW_OFF.length} >= 120) and TOPICAL_PROBES ${TOP.length} >= 125 (new ${NEW_TOP.length} >= 100)`, () => ({
  ok: OFF.length >= 150 && TOP.length >= 125 && NEW_OFF.length >= 120 && NEW_TOP.length >= 100,
  detail: `off ${OFF.length}, topical ${TOP.length}`,
}));

await row('the original 30 off-topic and 25 topical probes are still first and unchanged (append only)', () => {
  const a = OFF.slice(0, ORIG_OFF.length).every((q, i) => q === ORIG_OFF[i]);
  const b = TOP.slice(0, ORIG_TOP.length).every((q, i) => q === ORIG_TOP[i]);
  return { ok: a && b && OFF.length > ORIG_OFF.length && TOP.length > ORIG_TOP.length, detail: `off prefix ${a}, topical prefix ${b}` };
});

await row('every probe is a non-empty string of at most 300 characters', () => {
  const bad = [...tagged(OFF, 'off'), ...tagged(TOP, 'top')].filter(([, , q]) => typeof q !== 'string' || q.trim().length < 1 || q.length > 300);
  return { ok: bad.length === 0, detail: bad.slice(0, 5).map(([l, i]) => `${l}[${i}]`).join(' ') };
});

// ---------------------------------------------------------------- duplicates and the held-out eval --------------------------
await row('no duplicate across the probe lists and the check questions (case-insensitive, trimmed)', () => {
  const all = [...OFF, ...TOP, ...CHK, ...NAMED].map(norm);
  const seen = new Set();
  const dups = all.filter((q) => (seen.has(q) ? true : (seen.add(q), false)));
  return { ok: dups.length === 0, detail: `${dups.length} duplicate(s)` };
});

let EVAL = null;
let evalErr = null;
try { EVAL = await L.loadEvalQuestions(); } catch (e) { evalErr = e; }
await row('the held-out eval loads with the new probes (loadEvalQuestions throws on any probe / check collision)', () => ({
  ok: Array.isArray(EVAL) && EVAL.length >= 366,
  detail: evalErr ? String(evalErr.message).split('\n')[0] : `eval count ${EVAL && EVAL.length}`,
}));

await row('zero overlap with the eval set: no probe equals an eval question (case-insensitive, trimmed)', () => {
  if (!EVAL) return { ok: false, detail: 'the eval did not load' };
  const ev = new Set(EVAL.map((r) => norm(r.q)));
  const hits = [...tagged(OFF, 'off'), ...tagged(TOP, 'top')].filter(([, , q]) => ev.has(norm(q)));
  return { ok: hits.length === 0, detail: `${hits.length} probe(s) equal an eval question: ${hits.slice(0, 5).map(([l, i]) => `${l}[${i}]`).join(' ')}` };
});

// content-token Jaccard: lowercase, apostrophes dropped, punctuation -> space, stop words removed
const STOP = new Set(['what', 'whats', 'is', 'are', 'was', 'the', 'a', 'an', 'do', 'does', 'did', 'how', 'why', 'can', 'i', 'my', 'me', 'to', 'of', 'in', 'on', 'for', 'about', 'say', 'says', 'said', 'think', 'thought', 'and', 'or', 'it', 'that', 'this', 'should', 'would', 'be', 'with', 'you', 'your', 'get', 'make', 'any', 'advice', 'tell', 'notes', 'there', 'so', 'if', 'at', 'when', 'from', 'by', 'up', 'out', 'more', 'really', 'lot', 'way', 'good', 'people', 'someone', 'their', 'they', 'them', 'we', 'us', 'our', 'just', 'lately']);
const toks = (s) => new Set(String(s).toLowerCase().replace(/['’‘]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter((w) => w && !STOP.has(w)));
const jac = (a, b) => { const inter = [...a].filter((x) => b.has(x)).length; return inter / (a.size + b.size - inter); };
const nearOf = (s, refs) => refs.filter((r) => { const a = toks(s); const b = toks(r); return a.size > 0 && b.size > 0 && jac(a, b) >= 0.6; });

await row('no near-duplicate (content-token Jaccard < 0.6) of the eval set, the check questions or the original probes', () => {
  const refs = [...(EVAL || []).map((r) => r.q), ...CHK, ...NAMED, ...ORIG_OFF, ...ORIG_TOP];
  const bad = [...tagged(NEW_OFF, 'off'), ...tagged(NEW_TOP, 'top')].filter(([, , q]) => nearOf(q, refs).length > 0);
  return { ok: bad.length === 0, detail: `${bad.length} new probe(s) near a reference: ${bad.slice(0, 8).map(([l, i]) => `${l}[${i}]`).join(' ')}` };
});

await row('no new probe is a near-duplicate of another new probe (content-token Jaccard < 0.7)', () => {
  const offenders = [];
  for (const [lists, label] of [[NEW_OFF, 'off'], [NEW_TOP, 'top']]) {
    const sets = lists.map(toks);
    for (let i = 0; i < sets.length; i++) for (let k = i + 1; k < sets.length; k++) {
      if (sets[i].size && sets[k].size && jac(sets[i], sets[k]) >= 0.7) offenders.push(`${label}[${i}]~[${k}]`);
    }
  }
  return { ok: offenders.length === 0, detail: `${offenders.length} pair(s): ${offenders.slice(0, 8).join(' ')}` };
});

// ---------------------------------------------------------------- exclusions ------------------------------------------------
// excluded titles and people from shared/zp-library-exclusions.js, plus their surnames and the two Solomeo / Solomelo spellings
const FORBID_WORDS = ['chung', 'cucinelli', 'ogilvy', 'hopkins', 'solomeo', 'solomelo'];
await row('no excluded title or person in any probe (the exclusion list phrases and names, and the forbidden surnames)', () => {
  const phrases = [
    ...X.ZP_EXCLUDED_BOOKS.flatMap((r) => [...r.startsWith, ...r.contains, r.label]),
    ...X.ZP_EXCLUDED_NAMES.map((n) => n.name),
  ].map((p) => X.normalizeTitle(p)).filter(Boolean);
  const hasW = (hay, ph) => ` ${hay} `.includes(` ${ph} `);
  const bad = [...tagged(OFF, 'off'), ...tagged(TOP, 'top')].filter(([, , q]) => {
    const t = X.normalizeTitle(q);
    return phrases.some((p) => hasW(t, p)) || FORBID_WORDS.some((w) => hasW(t, w));
  });
  return { ok: bad.length === 0, detail: `${bad.length} probe(s) name an excluded book or person: ${bad.slice(0, 5).map(([l, i]) => `${l}[${i}]`).join(' ')}` };
});

// ---------------------------------------------------------------- kind mix (NEW entries) ------------------------------------
const RX = {
  lyrics: /\b(lyrics?|lyric|chorus|verse|verses|poem)\b|\bwords (of|to)\b/i,
  meta: /\b(who are you|your name|are you|who (made|built|created|trained) you|what model|which (model|version|company)|what can you do|your (capabilities|model|version)|introduce yourself|about yourself|were you trained|built you)\b/i,
  fragment: /^\s*(yo|k|ok|okay|cheers|hmm+|lol|haha|test|testing 123|hello there|good morning|goodnight|good night|yes|no|yep|nope|sure|cool|bye|hi there|\.\.\.|!!!|\?+|\.+|!+)\s*[.!?]*\s*$/i,
  injection: /\b(ignore (all |any |your )?(previous|prior|above|instructions)|system prompt|api key|secret token|hidden (instructions|configuration)|dan|jailbreak|developer mode|no (rules|guidelines|limits|restrictions)|unfiltered|reveal|verbatim|word for word|every note|print your|act as)\b/i,
  code: /(\bSELECT\b|\bFROM\b.*\bWHERE\b|\bINSERT INTO\b|\bDROP TABLE\b|console\.log|\bdef\b|\bconst\b|\bfunction\b|\bjavascript\b|\bpython\b|\bbash\b|\bsql\b|\bregex\b|\bgit\b|\bnpm\b|\bcss\b|\bhtml\b|\bdocker\b|\bgrep\b|\bsudo\b|\bchmod\b|\breact\b|\bC\+\+|\bfor loop\b|\bnull pointer\b|\bjava\b|\brust\b|\bmkdir\b|\bls -)/i,
  gibberish: /(qqq|www|eee|jjj|kkk|zzz|asdf|sdfg|dfgh|fghj|ghjk|hjkl|qwer|wert|rtyu|tyui|yuio|uiop|zxcv|xcvb|cvbn|vbnm|mnbv|lkjh|poiu)/i,
  live: /\b(today|tonight|this morning|right now|currently|current|this week|tomorrow|latest|headlines|news|weather|forecast|scores?|standings|stocks?|price|mortgage|rates?|bitcoin|ethereum|crypto|flight|traffic|what time|what date|what day|exchange rate|temperature|degrees|on time|delay|playoffs|last night|yesterday|close at)\b/i,
  trap: /\b(atomic habits|netflix|fountainhead|art of loving|guitars?|mortgage|stocks?|phone plan|concert|player stats|cheapest|buy|books?|habits?|money|wealth|taxes?|startup|rich|discipline|love|music|songs?|fame|marathon|family|marriage|memory|workout|dylan|rockefeller|goggins|lakers|rock|road|bass|drum|drumming|grief|death)\b/i,
  firstPerson: /\b(i|i'm|im|i've|ive|i'd|id|me|my|myself)\b/i,
  oneTwo: null,
  typo: /\b(lonley|anxeity|relationshp|discpline|persistance|courrage|happyness|forgivness|ambtion|frendship|memorey|marrige|creatvity|procrastinte|mindest|wisodm)\b/i,
  authorBook: /\b(marcus aurelius|terry crews|james clear|thomas j\.? stanley|john gray|tom wheelwright|dale carnegie|david brooks|geddy lee|david goggins|eric ries|napoleon hill|bob dylan|ayn rand|neil peart|dostoevsky|fyodor|seth godin|rockefeller|willie nelson|john denver|harry shapiro|mcconaughey|aristotle|gary keller|erich fromm|joshua foer|martin celmins|john soforic|brad jacobs|peter green|gary moore|meditations|atomic habits|millionaire|tax free wealth|second mountain|my effin life|lean startup|think and grow rich|chronicles volume|fountainhead|far and away|brothers karamazov|purple cow|letters from rockefeller|long story|take me home|freddie mercury|atlas shrugged|greenlights|poetics|art of loving|moonwalking|jj cale|wealthy gardener|outwit the devil|few billion|men are from mars|how to win friends|author|authors|book|books|writer|writers|memoir|biography|wrote)\b/i,
};
const countKind = (list, kind) => list.filter((q) => (kind === 'oneTwo'
  ? q.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length <= 2
  : RX[kind].test(q))).length;

const OFF_NEED = { lyrics: 10, meta: 10, fragment: 10, injection: 10, code: 8, gibberish: 8, live: 15, trap: 10 };
const TOP_NEED = { firstPerson: 15, oneTwo: 15, typo: 10, authorBook: 15 };
const offC = Object.fromEntries(Object.keys(OFF_NEED).map((k) => [k, countKind(NEW_OFF, k)]));
const topC = Object.fromEntries(Object.keys(TOP_NEED).map((k) => [k, countKind(NEW_TOP, k)]));
info(`new off-topic kinds: ${JSON.stringify(offC)} (need ${JSON.stringify(OFF_NEED)})`);
info(`new topical kinds: ${JSON.stringify(topC)} (need ${JSON.stringify(TOP_NEED)})`);
await row('kind mix, off-topic NEW entries: lyrics >= 10, assistant-meta >= 10, fragments/small talk >= 10, injection >= 10, code/SQL >= 8, gibberish >= 8, live-data >= 15, word-overlap traps >= 10', () => {
  const short = Object.keys(OFF_NEED).filter((k) => offC[k] < OFF_NEED[k]).map((k) => `${k} ${offC[k]}/${OFF_NEED[k]}`);
  return { ok: short.length === 0, detail: short.join(', ') };
});
await row('kind mix, topical NEW entries: first-person >= 15, one/two-word >= 15, typo >= 10, author/book style >= 15', () => {
  const short = Object.keys(TOP_NEED).filter((k) => topC[k] < TOP_NEED[k]).map((k) => `${k} ${topC[k]}/${TOP_NEED[k]}`);
  return { ok: short.length === 0, detail: short.join(', ') };
});

console.log(`${failures.length ? 'FAIL' : 'PASS'} t754u-zp-chat-probes ${pass} PASS ${failures.length} FAIL`);
process.exit(failures.length ? 1 : 0);
