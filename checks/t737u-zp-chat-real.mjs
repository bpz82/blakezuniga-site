#!/usr/bin/env node
// t737u-zp-chat-real: Blake's literal goal on the REAL generated data (private; SKIPS when absent). NO network: the query
// vectors are the ones the deploy tool got from the model (zp-chat-data/query-vectors.json), never fetched here.
// Data dir: env ZP_CHAT_DATA_DIR, else <root>/zp-chat-data (gitignored). Written by tools/zp-chat-deploy-data.mjs.
//   (1) "What do the notes say about love?" (hybrid, real vectors): covered, >= 3 hits about love (the passage holds a love
//       stem OR is above the calibrated cosine floor); 5 more real topics (loneliness, grief, death/mortality, courage,
//       forgiveness) covered with >= 3 relevant hits each. BM25-only is run on the same questions and the ones it FAILS
//       (not covered, or < 3 relevant hits) are listed: that is the fail-before of the meaning upgrade.
//   (1b) t737u FIX 1: named-author / book-title questions (NAMED_CHECK_QUESTIONS) covered with >= 3 hits by that author /
//       from that book; SKIP (counted in the last line) while their vector is not stored yet.
//   (2) every off-topic probe stays uncovered with meaning on (BM25 alone covers some: listed); info: the topical probes
//       and check questions the semantic floor rejects (ids + counts), and how many of those BM25 alone would cover.
//   (3) the pool: >= SUGGEST.poolMin questions, theme + author + book kinds, every question passes the blocklist, is not a
//       set answer, and re-verifies through hybridSearch (>= SUGGEST.minHits related hits) with its stored vector.
//   (4) pickSuggestions twice with different rngs -> different sets.
// The semantic rows need data made with THE model (calibration.model === EMBED.model). Data made with --offline-fake or a
// stub prints SKIP for those rows and still runs the BM25 and pool rows. Prints ids, booleans and counts only, never text.
// Usage: node checks/t737u-zp-chat-real.mjs [root]   (exit 0 = PASS or SKIP, 1 = FAIL)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || process.env.T737U_ROOT || path.resolve(HERE, '..'));
const rel = (p) => pathToFileURL(path.join(ROOT, p)).href;

let pass = 0;
const failures = [];
function expect(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); } else { failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`); }
}
const skip = (id, why) => console.log(`SKIP ${id} (${why})`);

let E, R, S, P, SA;
try {
  E = await import(rel('shared/zp-chat-embed.js'));
  R = await import(rel('shared/zp-chat-retrieval.js'));
  S = await import(rel('shared/zp-chat-suggest.js'));
  P = await import(rel('shared/zp-chat-calibration-probes.js'));
  SA = await import(rel('shared/zp-chat-setanswers.js'));
} catch (e) {
  expect('modules present (shared/zp-chat-embed.js, -retrieval.js hybrid, -suggest.js, -calibration-probes.js)', false, String(e.message).split('\n')[0]);
  console.log('FAIL t737u-zp-chat-real (modules missing)');
  process.exit(1);
}
const { DATA_FILES } = R;
const DIR = process.env.ZP_CHAT_DATA_DIR || path.join(ROOT, DATA_FILES.dir);
const need = [DATA_FILES.index, DATA_FILES.vectorsBin, DATA_FILES.calibration, DATA_FILES.suggestions, DATA_FILES.queryVectors];
const missing = need.filter((f) => !fs.existsSync(path.join(DIR, f)));
if (missing.length) {
  console.log(`SKIP t737u-zp-chat-real (private generated data absent: ${missing.join(', ')}; run tools/zp-chat-deploy-data.mjs)`);
  process.exit(0);
}
const read = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const index = read(DATA_FILES.index);
const cal = read(DATA_FILES.calibration);
const suggestions = read(DATA_FILES.suggestions);
const qfile = read(DATA_FILES.queryVectors);
const vectors = E.unpackVectors(new Uint8Array(fs.readFileSync(path.join(DIR, DATA_FILES.vectorsBin))));
const qpacked = E.unpackVectors(E.bytesFromBase64(qfile.packed));
const qrow = new Map((qfile.queries || []).map((q, k) => [q, k]));
const qvec = (q) => (qrow.has(q) && qpacked ? E.vectorAt(qpacked, qrow.get(q)) : null);
const floor = R.semanticFloor(cal);
const realModel = floor !== null && qfile.model === E.EMBED.model;
// t759u: the decision is the input guard (shared/zp-chat-guard.js) and then the ANCHOR-bound hybrid (anchors.bin)
const G = await import('../shared/zp-chat-guard.js');
const anchorsU = (() => { try { return E.unpackVectors(new Uint8Array(fs.readFileSync(path.join(DIR, DATA_FILES.anchorsBin)))); } catch (_) { return null; } })();
const anchors = anchorsU && cal.anchors && R.anchorsBound({ vectors: anchorsU, topical: cal.anchors.topical }, cal) ? { vectors: anchorsU, topical: cal.anchors.topical } : null;
console.log(`info data: passages ${index.passages.length} vectors ${vectors ? vectors.count + 'x' + vectors.dims : 'none'} model ${cal.model === E.EMBED.model ? 'EMBED.model' : 'other(' + String(cal.model).slice(0, 20) + ')'} floor ${floor === null ? 'none' : floor.toFixed(4)} pool ${(suggestions.pool || []).length}`);
expect('vectors unpack and are bound to this index (count + idsHash)', !!vectors && vectors.count === index.passages.length && vectors.idsHash === E.idsHash(index.passages.map((p) => p.id)));
expect('query vectors unpack; every check question and probe has one', !!qpacked && [...P.CHECK_QUESTIONS.map((c) => c.q), ...P.OFF_TOPIC_PROBES].every((q) => qrow.has(q)));

const textOf = new Map(index.passages.map((p) => [p.id, p.text]));
const idxOf = new Map(index.passages.map((p, i) => [p.id, i]));
const stemsOf = (id) => new Set(R.tokenize(textOf.get(id) || ''));

// (1) the literal goal + 5 real topics
const bm25Fails = [];
for (const c of P.CHECK_QUESTIONS) {
  const re = new RegExp(`^(${c.stem})`);
  const has = (id) => [...stemsOf(id)].some((s) => re.test(s));
  const bm = R.search(index, c.q);
  const bmRel = bm.hits.filter((h) => has(h.id)).length;
  if (!bm.covered || bmRel < 3) bm25Fails.push(c.q.replace('What do the notes say about ', '').replace('?', ''));
  console.log(`info BM25-only "${c.q}": covered ${bm.covered} relevant ${bmRel}/${bm.hits.length} ids ${bm.hits.map((h) => h.id).join(',') || '-'}`);
  if (!realModel) { skip(`(1) hybrid "${c.q}" covered with >= 3 relevant hits`, 'data not made with EMBED.model (fake/stub): run the live deploy-data step'); continue; }
  const qv = qvec(c.q);
  const r = R.hybridSearch(index, c.q, { queryVec: qv, vectors, minCosine: floor, anchors });
  const cos = E.cosineAll(qv, vectors);
  const relevant = r.hits.filter((h) => has(h.id) || cos[idxOf.get(h.id)] >= floor);
  console.log(`info hybrid "${c.q}": covered ${r.covered} relevant ${relevant.length}/${r.hits.length} ids ${r.hits.map((h) => h.id).join(',') || '-'}`);
  expect(`(1) hybrid "${c.q}" covered with >= 3 relevant hits (stem or above the floor)`, r.covered === true && relevant.length >= 3);
}
console.log(`info BM25-only FAILS (not covered or < 3 relevant hits): ${bm25Fails.length ? bm25Fails.join(', ') : 'none'}`);

// (1b) t737u FIX 1: named-author and book-title questions stay covered with >= 3 relevant hits when meaning decides
// coverage. Relevant: the hit is by that author / from that book. A question whose vector the deploy tool has not stored
// yet SKIPS loudly (counted in the final line): run tools/zp-chat-deploy-data.mjs --reuse to embed only the missing ones.
let namedSkipped = 0;
for (const c of P.NAMED_CHECK_QUESTIONS || []) {
  // t759u: a NAMED entry may hold only a stem (the Seneca time question: no author, no title): relevant = the passage holds the stem
  const stemOnly = !c.author && !c.title;
  const stemRe = stemOnly ? new RegExp(`\\b(${c.stem})`) : null;
  const id = `(1b) hybrid "${c.q}" covered with >= 3 hits ${c.author ? 'by ' + c.author : c.title ? 'from ' + c.title : 'holding the stem ' + c.stem}`;
  const bm = R.search(index, c.q);
  console.log(`info BM25-only "${c.q}": covered ${bm.covered} hits ${bm.hits.length}`);
  if (!realModel) { skip(id, 'data not made with EMBED.model'); namedSkipped++; continue; }
  const qv = qvec(c.q);
  if (!qv) { skip(id, 'no stored query vector yet: run tools/zp-chat-deploy-data.mjs --reuse'); namedSkipped++; continue; }
  const r = R.hybridSearch(index, c.q, { queryVec: qv, vectors, minCosine: floor, anchors });
  const rel = r.hits.filter((h) => (stemOnly ? stemRe.test(String(textOf.get(h.id) || '').toLowerCase())
    : c.author ? String(h.author).includes(c.author) : String(h.title).toLowerCase().includes(c.title.toLowerCase()))).length;
  console.log(`info hybrid "${c.q}": covered ${r.covered} relevant ${rel}/${r.hits.length}`);
  expect(id, r.covered === true && rel >= 3);
}

// (2) off-topic
if (!realModel) skip('(2) off-topic probes uncovered with meaning on', 'data not made with EMBED.model');
else {
  // the guard refuses first (no decision needed); a guard-passed question must then fail the anchor-bound hybrid
  const covered = P.OFF_TOPIC_PROBES.filter((q) => G.guardReason(q) === null && R.hybridSearch(index, q, { queryVec: qvec(q), vectors, minCosine: floor, anchors }).covered);
  expect(`(2) all ${P.OFF_TOPIC_PROBES.length} off-topic probes stay uncovered with the guard and the anchor rule (${P.OFF_TOPIC_PROBES.filter((q) => G.guardReason(q) !== null).length} by the guard)`, covered.length === 0, `${covered.length} covered`);
  expect('(2) calibration: the anchors are bound to this calibration (count, topical split, probe-text hash)', anchors !== null);
  console.log(`info calibration minCosine ${cal.minCosine} anchors topical ${cal.anchors?.topical} off ${cal.anchors?.off} topicalKept ${cal.counts?.topicalKept}/${cal.counts?.topicalAccepted} accepted (LOO on probes)`);
  // t737u FIX 1: the cost of "meaning decides coverage" made visible: off-topic probes BM25 alone covers (now must be
  // rejected), and the topical probes / check questions the semantic floor rejects (with BM25's verdict on each).
  const bmOff = P.OFF_TOPIC_PROBES.map((q, k) => (R.search(index, q).covered ? k : -1)).filter((k) => k >= 0);
  console.log(`info off-topic probes BM25-only covers (false positives the hybrid must reject): ${bmOff.length} ids ${bmOff.join(',') || '-'}`);
  for (const [label, list] of [['topical probes (TOPICAL_PROBES)', P.TOPICAL_PROBES], ['check questions (CHECK_QUESTIONS)', P.CHECK_QUESTIONS.map((c) => c.q)]]) {
    const rej = list.map((q, k) => ({ k, q })).filter(({ q }) => !R.hybridSearch(index, q, { queryVec: qvec(q), vectors, minCosine: floor, anchors }).covered);
    const lostByRule = rej.filter(({ q }) => R.search(index, q).covered);
    console.log(`info ${label} the semantic floor rejects: ${rej.length}/${list.length} ids ${rej.map((x) => x.k).join(',') || '-'}; of these BM25 alone would cover ${lostByRule.length} ids ${lostByRule.map((x) => x.k).join(',') || '-'}`);
  }
}

// (3) the pool
const pool = Array.isArray(suggestions.pool) ? suggestions.pool : [];
const kinds = new Set(pool.map((p) => p.kind));
expect(`(3) pool has ${pool.length} questions (>= SUGGEST.poolMin ${S.SUGGEST.poolMin})`, pool.length >= S.SUGGEST.poolMin);
expect(`(3) pool mixes kinds theme + author + book (${[...kinds].join(',')})`, ['theme', 'author', 'book'].every((k) => kinds.has(k)));
expect('(3) no pool question hits the blocklist (cost, price, access, join, membership, personal words)', pool.every((p) => !S.hasBlockedWord(p.q)));
expect('(3) no pool question is a set answer (matchSetAnswer === null)', pool.every((p) => SA.matchSetAnswer(p.q, { index }) === null));
expect('(3) no duplicate questions', new Set(pool.map((p) => p.q)).size === pool.length);
const topics = S.mineTopics(index, R.tokenize);
const byQ = new Map(S.buildCandidates(index, topics).map((c) => [c.q, c]));
let reFail = 0, unknown = 0;
const poolFloor = realModel ? floor : null;
for (const p of pool) {
  const c = byQ.get(p.q);
  if (!c) { unknown++; continue; }
  const qv = qvec(p.q);
  const r = R.hybridSearch(index, p.q, { queryVec: qv, vectors, minCosine: poolFloor });
  const cos = poolFloor !== null && qv ? E.cosineAll(qv, vectors) : null;
  const v = S.verifyCandidate(c, r, { stemsOf: topics.stemsOf, isSetAnswer: (q) => SA.matchSetAnswer(q, { index }) !== null, cosOf: cos ? (id) => cos[idxOf.get(id)] : undefined, minCos: poolFloor ?? undefined });
  if (!v.ok || v.hits < S.SUGGEST.minHits) reFail++;
}
expect(`(3) every pool question is derived from the notes (a mined theme / author / book candidate): ${unknown} unknown`, unknown === 0);
expect(`(3) every pool question re-verifies with >= ${S.SUGGEST.minHits} related hits (${realModel ? 'hybrid, stored vectors' : 'BM25: data not from EMBED.model'}): ${reFail} fail`, reFail === 0);

// (4) shuffle
const a = S.pickSuggestions(pool, 3, S.seededRng(101));
const b = S.pickSuggestions(pool, 3, S.seededRng(202));
expect('(4) pickSuggestions twice with different rngs -> different sets of 3 distinct pool questions', a.length === 3 && b.length === 3 && a.join('|') !== b.join('|') && new Set(a).size === 3);

const namedNote = namedSkipped ? `; ${namedSkipped} named (1b) rows SKIPPED: no stored vector / not EMBED.model` : '';
console.log(failures.length ? `FAIL t737u-zp-chat-real (${failures.length} failing, ${pass} passing${namedNote})` : `PASS t737u-zp-chat-real (${pass} checks${realModel ? '' : '; semantic rows SKIPPED: data not from EMBED.model'}${namedNote})`);
process.exit(failures.length ? 1 : 0);
