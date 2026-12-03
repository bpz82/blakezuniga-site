#!/usr/bin/env node
// t754u-zp-chat-eval: the EVAL of the notes chat engine (Blake t754u: "test its engine with way more questions").
// Questions: checks/fixtures/zp-chat-eval/part-*.json (hand-written, loaded by tools/zp-chat-eval-questions.mjs; held out
// from the calibration probes). This runner scores the REAL engine decision on them, offline, against the stored vectors.
//
// FIXTURE rows (always run, no private data): >= 300 questions, >= 120 theme, >= 70 offtopic, >= 10 edge, the loader's
//   validation (bad inputs throw), the deterministic dev / holdout split; with the real index present: every author and
//   every book of the index has >= 2 author / book questions (SKIP without the real index).
// REAL rows (private data; SKIP, exit 0, when the data or the eval question vectors are missing): for every question the
//   decision is computed EXACTLY as functions/api/zp-chat.js does: validateInput -> matchSetAnswer -> hybridSearch with the
//   stored query vector, the calibrated floor semanticFloor(calibration), the default cfg. Scoring:
//     theme/author/book  answered  iff covered with >= 3 hits (author / book: and >= 1 hit by that author / from that book)
//     offtopic/edge      false cover iff covered (a set answer is not a false cover)
//   Thresholds (rows): topical answered >= 0.90 AND off-topic false-cover == 0, on all, dev and holdout.
//   They are EXPECTED to FAIL on the engine of 8d440b1; the later tuning job makes them pass.
// Prints counts, rates, the 25 worst failures (id, kind, QUESTION text, cosines, counts: never note text) and the BM25-only
// baseline. Env EVAL_REPORT=<path> writes the full per-question JSON report. Data dir: env ZP_CHAT_DATA_DIR, else <root>/zp-chat-data.
// Usage: node checks/t754u-zp-chat-eval.mjs [--measure]   (default: exit 1 when a row FAILs, thresholds included;
//        --measure: prints everything, threshold rows are reported as MEASURE, and the exit is 0 unless a fixture row fails)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const rel = (p) => pathToFileURL(path.join(ROOT, p)).href;
const MEASURE = process.argv.includes('--measure');

// the thresholds, one place
export const THRESHOLDS = Object.freeze({ topicalAnswered: 0.9, offtopicFalseCover: 0, minHits: 3, worst: 25 });

let pass = 0;
const failures = [];
function expect(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); } else { failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`); }
}
const skip = (id, why) => console.log(`SKIP ${id} (${why})`);
const thresholdFails = [];
function threshold(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); return; }
  if (MEASURE) { thresholdFails.push(id); console.log(`MEASURE ${id}${detail ? ': ' + detail : ''} (not counted in --measure)`); return; }
  failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`);
}

let L, E, R, S, LIM, P;
try {
  L = await import(rel('tools/zp-chat-eval-questions.mjs'));
  E = await import(rel('shared/zp-chat-embed.js'));
  R = await import(rel('shared/zp-chat-retrieval.js'));
  S = await import(rel('shared/zp-chat-setanswers.js'));
  LIM = await import(rel('shared/zp-chat-limits.js'));
  P = await import(rel('shared/zp-chat-calibration-probes.js'));
} catch (e) {
  expect('modules present (tools/zp-chat-eval-questions.mjs, shared/zp-chat-*.js)', false, String(e.message).split('\n')[0]);
  console.log('FAIL t754u-zp-chat-eval (modules missing)');
  process.exit(1);
}
expect('modules present (tools/zp-chat-eval-questions.mjs, shared/zp-chat-*.js)', true);

// ---------------------------------------------------------------- FIXTURE rows ---------------------------------------------
let questions = [];
try { questions = await L.loadEvalQuestions(); expect('loadEvalQuestions loads and validates every part file', true); } catch (e) {
  expect('loadEvalQuestions loads and validates every part file', false, String(e.message).split('\n')[0]);
  console.log('FAIL t754u-zp-chat-eval (questions do not load)');
  process.exit(1);
}
const count = (list, kind) => list.filter((r) => r.kind === kind).length;
const kinds = Object.fromEntries(L.KINDS.map((k) => [k, count(questions, k)]));
console.log(`info questions ${questions.length} ${JSON.stringify(kinds)}`);
expect(`>= 300 questions (${questions.length})`, questions.length >= 300);
expect(`>= 120 theme questions (${kinds.theme})`, kinds.theme >= 120);
expect(`>= 70 offtopic questions (${kinds.offtopic})`, kinds.offtopic >= 70);
expect(`>= 10 edge questions (${kinds.edge})`, kinds.edge >= 10);
expect(`author (${kinds.author}) and book (${kinds.book}) questions exist`, kinds.author >= 2 && kinds.book >= 2);
expect('every topical question expects answer, every offtopic / edge expects none', questions.every((r) => (L.TOPICAL_KINDS.includes(r.kind) ? r.expect === 'answer' : r.expect === 'none')));
expect('no question equals a calibration probe or check question (held out)', (() => {
  const cal = new Set([...P.TOPICAL_PROBES, ...P.OFF_TOPIC_PROBES, ...P.CHECK_QUESTIONS.map((c) => c.q), ...P.NAMED_CHECK_QUESTIONS.map((c) => c.q)].map((q) => q.toLowerCase()));
  return !questions.some((r) => cal.has(r.q.toLowerCase()));
})());
expect('theme questions vary: > 10 one-word, > 10 lowercase-no-question-mark, > 5 with 15+ words', (() => {
  const t = questions.filter((r) => r.kind === 'theme');
  return t.filter((r) => !/\s/.test(r.q)).length > 10 && t.filter((r) => r.q === r.q.toLowerCase() && !/[?.!]/.test(r.q)).length > 10 && t.filter((r) => r.q.split(/\s+/).length >= 15).length > 5;
})());

// split
const split = L.splitDevHoldout(questions);
const split2 = L.splitDevHoldout([...questions].reverse());
expect(`split: dev ${split.dev.length} + holdout ${split.holdout.length} = all, disjoint`, split.dev.length + split.holdout.length === questions.length && !split.dev.some((r) => split.holdout.includes(r)));
expect('split: deterministic (same sets for a reversed input)', JSON.stringify(split.dev.map((r) => r.id).sort()) === JSON.stringify(split2.dev.map((r) => r.id).sort()));
expect('split: ~2/3 dev per kind (within 1 question)', L.KINDS.every((k) => Math.abs(count(split.dev, k) - (2 * kinds[k]) / 3) <= 1));
expect('split: both halves hold every kind', L.KINDS.every((k) => count(split.dev, k) > 0 && count(split.holdout, k) > 0));
expect('split: no Math.random in the loader', !/Math\.random/.test(fs.readFileSync(path.join(ROOT, 'tools/zp-chat-eval-questions.mjs'), 'utf8')));

// loader rejects bad input (temp dirs; nothing in the repo is touched)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't754u-eval-'));
async function loaderError(name, parts) {
  const d = path.join(tmp, name);
  fs.mkdirSync(d);
  Object.entries(parts).forEach(([f, body]) => fs.writeFileSync(path.join(d, f), typeof body === 'string' ? body : JSON.stringify(body)));
  try { await L.loadEvalQuestions(d); return null; } catch (e) { return String(e.message); }
}
const ok1 = { id: 'x-1', q: 'a fresh question about nothing', kind: 'offtopic', expect: 'none' };
expect('loader: a valid dir loads', (await loaderError('good', { 'part-a.json': [ok1] })) === null);
expect('loader: not an array / bad JSON / empty dir', (await loaderError('obj', { 'part-a.json': { a: 1 } })) !== null && (await loaderError('badjson', { 'part-a.json': '[{' })) !== null && (await loaderError('empty', {})) !== null);
expect('loader: missing id / q / bad kind / bad expect / kind-expect mismatch all throw', (await Promise.all([
  loaderError('m1', { 'part-a.json': [{ ...ok1, id: undefined }] }), loaderError('m2', { 'part-a.json': [{ ...ok1, q: '' }] }),
  loaderError('m3', { 'part-a.json': [{ ...ok1, kind: 'weird' }] }), loaderError('m4', { 'part-a.json': [{ ...ok1, expect: 'maybe' }] }),
  loaderError('m5', { 'part-a.json': [{ ...ok1, expect: 'answer' }] }),
])).every((m) => m !== null));
expect('loader: q longer than 300 throws', (await loaderError('long', { 'part-a.json': [{ ...ok1, q: 'x'.repeat(301) }] })) !== null);
expect('loader: duplicate id (also across files) and duplicate text (case-insensitive) throw', (await loaderError('dupid', { 'part-a.json': [ok1], 'part-b.json': [{ ...ok1, q: 'another one entirely' }] })) !== null && (await loaderError('duptxt', { 'part-a.json': [ok1, { ...ok1, id: 'x-2', q: ok1.q.toUpperCase() }] })) !== null);
expect('loader: a calibration probe / check question throws (held out)', (await loaderError('calib', { 'part-a.json': [{ ...ok1, q: P.OFF_TOPIC_PROBES[0] }] })) !== null && (await loaderError('calib2', { 'part-a.json': [{ ...ok1, q: P.CHECK_QUESTIONS[0].q.toUpperCase() }] })) !== null);
expect('loader: author / book questions need author / title', (await loaderError('au', { 'part-a.json': [{ id: 'a-1', q: 'who is x', kind: 'author', expect: 'answer' }] })) !== null && (await loaderError('bk', { 'part-a.json': [{ id: 'b-1', q: 'what is y', kind: 'book', expect: 'answer' }] })) !== null);
fs.rmSync(tmp, { recursive: true, force: true });

// ---------------------------------------------------------------- data -----------------------------------------------------
const { DATA_FILES } = R;
const DIR = process.env.ZP_CHAT_DATA_DIR || path.join(ROOT, DATA_FILES.dir);
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (_) { return null; } };
const index = readJson(DATA_FILES.index);

if (!index || !Array.isArray(index.books)) {
  skip('every author and every book of the index has >= 2 author / book questions', 'real index absent');
} else {
  // t756u: the index meta goes through the ONE exclusion filter (shared/zp-library-exclusions.js), so a stale index that still
  // holds an excluded book cannot demand questions for it
  const kept = (await import(rel('shared/zp-library-exclusions.js'))).filterExcludedBooks(index.books).kept;
  const authors = [...new Set(kept.map((b) => b.author).filter(Boolean))];
  const titles = [...new Set(kept.map((b) => b.title))];
  const needA = authors.filter((a) => questions.filter((r) => r.kind === 'author' && r.author === a).length < 2);
  const needB = titles.filter((t) => questions.filter((r) => r.kind === 'book' && r.title === t).length < 2);
  console.log(`info index: ${titles.length} books, ${authors.length} authors with a name; author questions ${kinds.author}, book questions ${kinds.book}`);
  expect(`every author (${authors.length}) has >= 2 author questions${needA.length ? ' (missing: ' + needA.join(' | ') + ')' : ''}`, needA.length === 0);
  expect(`every book (${titles.length}) has >= 2 book questions${needB.length ? ' (missing: ' + needB.join(' | ') + ')' : ''}`, needB.length === 0);
  expect('every author / title named by a question exists in the index', questions.every((r) => (r.kind === 'author' ? authors.includes(r.author) : r.kind === 'book' ? titles.includes(r.title) : true)));
}

const cal = readJson(DATA_FILES.calibration);
const qfile = readJson(DATA_FILES.queryVectors);
let vectors = null;
try { vectors = E.unpackVectors(new Uint8Array(fs.readFileSync(path.join(DIR, DATA_FILES.vectorsBin)))); } catch (_) { vectors = null; }
const qpacked = qfile && typeof qfile.packed === 'string' ? E.unpackVectors(E.bytesFromBase64(qfile.packed)) : null;
const qrow = new Map(((qfile && qfile.queries) || []).map((q, k) => [q, k]));
const floor = R.semanticFloor(cal);
// t759u: the anchors (probe vectors of the meaning rule) read from the same data dir, bound to this calibration. Missing ->
// null -> the meaning signal is off, as in the function.
const G = await import(rel('shared/zp-chat-guard.js'));
let anchorsObj = null;
try {
  const av = E.unpackVectors(new Uint8Array(fs.readFileSync(path.join(DIR, DATA_FILES.anchorsBin))));
  const cand = av && cal && cal.anchors ? { vectors: av, topical: cal.anchors.topical } : null;
  anchorsObj = cand && R.anchorsBound(cand, cal) ? cand : null;
} catch (_) { anchorsObj = null; }

function finish() {
  fs.rmSync(tmp, { recursive: true, force: true });
  if (MEASURE && thresholdFails.length) console.log(`info --measure: ${thresholdFails.length} threshold row(s) below target (expected before tuning): ${thresholdFails.join(' | ')}`);
  console.log(`${failures.length ? 'FAIL' : 'PASS'} t754u-zp-chat-eval ${pass} PASS ${failures.length} FAIL${MEASURE ? ' (--measure)' : ''}`);
  process.exit(failures.length ? 1 : 0);
}

const dataMissing = !index || !vectors || !cal || !qpacked || !qfile;
if (dataMissing) { skip('real rows (engine decision on every eval question)', `private data absent in ${DIR}`); finish(); }
const realModel = floor !== null && qfile.model === E.EMBED.model;
if (!realModel) { skip('real rows (engine decision on every eval question)', 'data not made with EMBED.model (fake/stub): run the live deploy-data step'); finish(); }
const unstored = questions.filter((r) => !qrow.has(r.q));
if (unstored.length) {
  skip('real rows (engine decision on every eval question)', `${unstored.length}/${questions.length} eval question vectors not stored yet: run tools/zp-chat-deploy-data.mjs --reuse (embeds only the new ones)`);
  finish();
}
expect('vectors unpack and are bound to this index (count + idsHash)', vectors.count === index.passages.length && vectors.idsHash === E.idsHash(index.passages.map((p) => p.id)));

// ---------------------------------------------------------------- REAL rows ------------------------------------------------
const textOf = new Map(index.passages.map((p) => [p.id, String(p.text).toLowerCase()]));
const idxOf = new Map(index.passages.map((p, i) => [p.id, i]));
const hasAuthor = (h, a) => String(h.author).toLowerCase().includes(a.toLowerCase());
const hasTitle = (h, t) => String(h.title).toLowerCase() === t.toLowerCase();

function judge(r, res, set) {
  const hits = res.hits.length;
  const matched = r.kind === 'author' ? res.hits.filter((h) => hasAuthor(h, r.author)).length : r.kind === 'book' ? res.hits.filter((h) => hasTitle(h, r.title)).length : null;
  const stemRe = r.stem ? new RegExp(`\\b(${r.stem})`) : null;
  const stemHits = stemRe ? res.hits.filter((h) => stemRe.test(textOf.get(h.id) || '')).length : null;
  const topical = L.TOPICAL_KINDS.includes(r.kind);
  const answered = topical ? (!set && res.covered && hits >= THRESHOLDS.minHits && (matched === null || matched >= 1)) : null;
  const falseCover = topical ? null : (!set && res.covered);
  return { covered: res.covered, hits, matched, stemHits, answered, falseCover };
}

const rows = questions.map((r) => {
  const v = LIM.validateInput({ raw: JSON.stringify({ message: r.q }), contentType: 'application/json', contentLength: null });
  const message = v.ok ? v.message : null;
  const set = message !== null && S.matchSetAnswer(message, { index }) !== null;
  const qv = E.vectorAt(qpacked, qrow.get(r.q));
  const cos = E.cosineAll(qv, vectors);
  let best = -1;
  for (const x of cos) if (x > best) best = x;
  // the engine path (functions/api/zp-chat.js): invalid input / set answer never reach retrieval; t759u: nor does a
  // guarded question (shared/zp-chat-guard.js), and the anchors decide the meaning signal (null anchors -> BM25 only)
  const guarded = message !== null && !set && G.guardReason(message) !== null;
  const hyb = message === null || set || guarded ? { covered: false, hits: [] }
    : R.hybridSearch(index, message, { queryVec: qv, vectors, minCosine: floor, anchors: anchorsObj });
  // the BM25-only fallback (meaning off, or embed failed): the same guard first, then search()
  const bm = message === null || set || guarded ? { covered: false, hits: [] } : R.search(index, message);
  const h = judge(r, hyb, set);
  const b = judge(r, bm, set);
  return { id: r.id, kind: r.kind, q: r.q, expect: r.expect, invalid: !v.ok, set, bestCos: Math.round(best * 10000) / 10000, floor, ...h, bm25Covered: bm.covered, bm25Hits: b.hits, bm25Matched: b.matched, bm25Answered: b.answered, bm25FalseCover: b.falseCover };
});

const rate = (n, d) => (d ? n / d : 0);
const pct = (x) => (x * 100).toFixed(1) + '%';
function stats(list, field = { ans: 'answered', fc: 'falseCover' }) {
  const topical = list.filter((r) => L.TOPICAL_KINDS.includes(r.kind));
  const off = list.filter((r) => !L.TOPICAL_KINDS.includes(r.kind));
  const per = {};
  for (const k of L.TOPICAL_KINDS) { const t = topical.filter((r) => r.kind === k); per[k] = { n: t.length, answered: t.filter((r) => r[field.ans]).length }; }
  for (const k of ['offtopic', 'edge']) { const t = off.filter((r) => r.kind === k); per[k] = { n: t.length, falseCover: t.filter((r) => r[field.fc]).length }; }
  return {
    n: list.length, topical: topical.length, topicalAnswered: topical.filter((r) => r[field.ans]).length,
    off: off.length, offFalseCover: off.filter((r) => r[field.fc]).length, per,
  };
}
function printStats(label, list) {
  const s = stats(list);
  const b = stats(list, { ans: 'bm25Answered', fc: 'bm25FalseCover' });
  const per = (st, k) => (L.TOPICAL_KINDS.includes(k) ? `${k} ${st.per[k].answered}/${st.per[k].n} (${pct(rate(st.per[k].answered, st.per[k].n))})` : `${k} ${st.per[k].falseCover}/${st.per[k].n}`);
  console.log(`info [${label}] questions ${s.n}: ANSWERED RATE topical ${s.topicalAnswered}/${s.topical} = ${pct(rate(s.topicalAnswered, s.topical))}; ${L.KINDS.map((k) => per(s, k)).join('; ')}`);
  console.log(`info [${label}] FALSE-COVER RATE offtopic+edge ${s.offFalseCover}/${s.off} = ${pct(rate(s.offFalseCover, s.off))}`);
  console.log(`info [${label}] BM25-only baseline: answered ${b.topicalAnswered}/${b.topical} = ${pct(rate(b.topicalAnswered, b.topical))}; false cover ${b.offFalseCover}/${b.off} = ${pct(rate(b.offFalseCover, b.off))}; ${L.KINDS.map((k) => per(b, k)).join('; ')}`);
  return s;
}

console.log(`info data: passages ${index.passages.length}, floor ${floor.toFixed(4)}, eval vectors stored for all ${questions.length} questions`);
const ids = (list) => new Set(list.map((r) => r.id));
const devIds = ids(split.dev);
const sets = { all: rows, dev: rows.filter((r) => devIds.has(r.id)), holdout: rows.filter((r) => !devIds.has(r.id)) };
const results = {};
for (const [label, list] of Object.entries(sets)) results[label] = printStats(label, list);
console.log(`info set answers matched: ${rows.filter((r) => r.set).length}; invalid input: ${rows.filter((r) => r.invalid).length}`);

// the worst failures: the margin is how far the question sits on the wrong side of the floor
const failuresList = rows.filter((r) => r.answered === false || r.falseCover === true).map((r) => ({ ...r, margin: r.falseCover ? r.bestCos - floor : floor - r.bestCos }));
failuresList.sort((a, b) => b.margin - a.margin || (a.id < b.id ? -1 : 1));
console.log(`info failures: ${failuresList.length} (${failuresList.filter((r) => r.falseCover).length} false covers, ${failuresList.filter((r) => r.answered === false).length} unanswered topical); worst ${Math.min(THRESHOLDS.worst, failuresList.length)}:`);
for (const f of failuresList.slice(0, THRESHOLDS.worst)) {
  console.log(`  ${f.id} ${f.kind} ${f.falseCover ? 'FALSE-COVER' : 'UNANSWERED'} cos ${f.bestCos.toFixed(4)} floor ${floor.toFixed(4)} bm25Covered ${f.bm25Covered} hits ${f.hits}${f.matched !== null ? ' matched ' + f.matched : ''}${f.stemHits !== null ? ' stemHits ' + f.stemHits : ''} covered ${f.covered} :: ${JSON.stringify(f.q)}`);
}
const stemRows = rows.filter((r) => r.stemHits !== null && r.answered);
console.log(`info stem questions that were answered: ${stemRows.length}; with >= 1 stem hit ${stemRows.filter((r) => r.stemHits >= 1).length}; with all hits holding the stem ${stemRows.filter((r) => r.stemHits === r.hits).length}`);

if (process.env.EVAL_REPORT) {
  const out = { generatedAt: new Date().toISOString(), floor, thresholds: THRESHOLDS, summary: results, rows: rows.map((r) => ({ ...r, split: devIds.has(r.id) ? 'dev' : 'holdout' })) };
  fs.writeFileSync(process.env.EVAL_REPORT, JSON.stringify(out, null, 1));
  console.log(`info report written: ${process.env.EVAL_REPORT} (${rows.length} rows)`);
}

for (const [label, s] of Object.entries(results)) {
  threshold(`threshold [${label}] topical answered >= ${THRESHOLDS.topicalAnswered} (${pct(rate(s.topicalAnswered, s.topical))})`, rate(s.topicalAnswered, s.topical) >= THRESHOLDS.topicalAnswered);
  threshold(`threshold [${label}] offtopic + edge false-cover == ${THRESHOLDS.offtopicFalseCover} (${s.offFalseCover}/${s.off})`, s.offFalseCover <= THRESHOLDS.offtopicFalseCover);
}
finish();
