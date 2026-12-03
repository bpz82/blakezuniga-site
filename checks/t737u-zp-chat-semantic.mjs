#!/usr/bin/env node
// t737u-zp-chat-semantic: meaning-based retrieval, the bigger model first, and generated suggestions, proven by BEHAVIOUR.
// Node only, NO network: every Workers AI / HTTP call is a stub. Notes come only from INVENTED fixtures
// (checks/fixtures/zp-chat-semantic.fixture.json + the concept stub checks/fixtures/zp-chat-embed-stub.mjs), except
// section (k), which reads 5 sentences of the REAL notes file (read only, never written, never printed).
// Blake t737u/t738u: "What do the notes say about love?" must find the notes; the bigger free model first; suggested
// questions random, shuffled, generated from the notes, never "cost".
// Sections:
//   (a) embed helpers: int8 pack/unpack error bound, header guards, cosine / top-k, base64, embedQuery contract + failures
//   (b) hybrid on the fixture: meaning-only question covered where BM25 is not; off-topic stays uncovered; RRF = manual RRF,
//       deterministic; BM25 pop-out is IDENTICAL to search() for every fallback (disabled, no vec, no vectors, dims, foreign
//       vectors, no floor, foreign calibration, EMBED off)
//   (c) the staged chat function: embeds once per question with input exactly {text:[q]}, never for set answers / invalid
//       / denied; failing or hanging AI -> BM25 answer, never an engine failure; semantic off -> old answer
//   (d) the gated embed endpoint (404 unless the token matches, caps, no text logged, no CORS)
//   (e) the suggest endpoint (gate, n clamp, distinct, shuffled, blocklist, empty pool -> [] never generic, rate, methods)
//   (f) pickSuggestions: seeded, distinct, different rngs -> different sets, short pool, junk
//   (g) ENGINES: groq-120b first; 429 on it -> workers-ai -> groq-20b
//   (h) stage: embed endpoint absent by default, present only with --with-embed, verify catches both mismatches; data not under site/
//   (i) size guard at the REAL size (2,559 x 768 dense random int8 + a padded index): gzip of the built worker under the limit
//   (j) deploy tool: calibration floor between the ranges (never lowered), budget guard, token from env only and never
//       printed, retry on 429, no overwrite, pool verified + questions only
//   (k) privacy: 5 real sentences in no tracked/unignored file, no staged site file, no tool log line
// Usage: node checks/t737u-zp-chat-semantic.mjs [root]   (exit 0 = PASS, 1 = FAIL). T737U_ROOT runs another tree (fail-before).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || process.env.T737U_ROOT || path.resolve(HERE, '..'));
const FIXTURE = path.join(HERE, 'fixtures', 'zp-chat-semantic.fixture.json');
const STUB = path.join(HERE, 'fixtures', 'zp-chat-embed-stub.mjs');
const REAL_NOTES = process.env.ZP_NOTES_SOURCE || '/workspace/website/zuniga-philosophy-notes/data/books.clean.json';
const TOKEN = 'TEST-TOKEN-t737u-not-a-secret';   // invented; the real token is a Pages secret and never in any file

let pass = 0;
const failures = [];
function expect(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); }
  else { failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`); }
}
const skip = (id, why) => console.log(`SKIP ${id} (${why})`);
const rel = (p) => pathToFileURL(path.join(ROOT, p)).href;

let E, R, S, P, C, EN, SA, L, TOOL, BUILDER, STUBM;
try {
  E = await import(rel('shared/zp-chat-embed.js'));
  R = await import(rel('shared/zp-chat-retrieval.js'));
  S = await import(rel('shared/zp-chat-suggest.js'));
  P = await import(rel('shared/zp-chat-calibration-probes.js'));
  C = await import(rel('shared/zp-chat-contract.js'));
  EN = await import(rel('shared/zp-chat-engines.js'));
  SA = await import(rel('shared/zp-chat-setanswers.js'));
  L = await import(rel('shared/zp-chat-limits.js'));
  BUILDER = await import(rel('tools/build-zp-notes-index.mjs'));
  TOOL = await import(rel('tools/zp-chat-deploy-data.mjs'));
  for (const f of ['functions/api/zp-chat-suggest.js', 'functions/api/zp-embed.js', 'tools/zp-chat-stage-data.mjs']) if (!fs.existsSync(path.join(ROOT, f))) throw new Error(f + ' missing');
  STUBM = await import(pathToFileURL(STUB).href);
} catch (e) {
  expect('modules present (shared/zp-chat-embed.js, -suggest.js, -calibration-probes.js, functions/api/zp-chat-suggest.js, zp-embed.js, tools/zp-chat-deploy-data.mjs)', false, String(e.message).split('\n')[0]);
  console.log('FAIL t737u-zp-chat-semantic (modules missing)');
  process.exit(1);
}
expect('modules present (shared/zp-chat-embed.js, -suggest.js, -calibration-probes.js, functions/api/zp-chat-suggest.js, zp-embed.js, tools/zp-chat-deploy-data.mjs)', true);

const { EMBED, EMBED_API } = E;
const { RETRIEVAL, HYBRID, search, hybridSearch, semanticFloor, deriveMinCosine, tokenize } = R;
const { SUGGEST, pickSuggestions, seededRng, hasBlockedWord } = S;
const { embedOne } = STUBM;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't737u-sem-'));
const quiet = async (fn) => { const orig = console.log; const lines = []; console.log = (...a) => lines.push(a.join(' ')); try { return { r: await fn(), lines }; } finally { console.log = orig; } };
const sh = (args, opts = {}) => spawnSync(args[0], args.slice(1), { encoding: 'utf8', timeout: 300000, ...opts });
const fxSource = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const fxTexts = fxSource.books.flatMap((b) => b.notes.map((n) => n.text));

// ---------------------------------------------------------------- (a) embed helpers --------------------------------------------
{
  let seed = 7;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const vecs = Array.from({ length: 40 }, () => Array.from({ length: EMBED.dims }, gauss));
  const ids = vecs.map((_, i) => 'v' + i);
  const bin = E.packVectors(vecs, { ids });
  expect('(a) packed size = 16-byte header + count x (4 + dims)', bin.length === 16 + 40 * (4 + EMBED.dims), String(bin.length));
  const v = E.unpackVectors(bin);
  expect('(a) unpack reads header: version, dims, count, idsHash', v && v.version === EMBED.formatVersion && v.dims === EMBED.dims && v.count === 40 && v.idsHash === E.idsHash(ids));
  let worstCos = 1, worstErr = 0, worstBound = 0;
  vecs.forEach((orig, k) => {
    const n = E.normalize(orig);
    const dq = E.vectorAt(v, k);
    let dot = 0, nd = 0;
    for (let i = 0; i < n.length; i++) { dot += n[i] * dq[i]; nd += dq[i] * dq[i]; worstErr = Math.max(worstErr, Math.abs(n[i] - dq[i])); }
    worstBound = Math.max(worstBound, v.scales[k] / 2);
    worstCos = Math.min(worstCos, dot / Math.sqrt(nd));
  });
  expect(`(a) int8 roundtrip: every component within scale/2 (worst ${worstErr.toExponential(2)} <= ${worstBound.toExponential(2)})`, worstErr <= worstBound + 1e-7);
  expect(`(a) int8 roundtrip: cosine(original, dequantized) >= 0.999 (worst ${worstCos.toFixed(5)})`, worstCos >= 0.999);
  const q = Array.from({ length: EMBED.dims }, gauss);
  const cos = E.cosineAll(q, v);
  let worstDiff = 0;
  vecs.forEach((orig, k) => {
    const a = E.normalize(q), b = E.normalize(orig);
    let d = 0; for (let i = 0; i < a.length; i++) d += a[i] * b[i];
    worstDiff = Math.max(worstDiff, Math.abs(d - cos[k]));
  });
  expect(`(a) cosineAll matches exact float cosine within 0.005 (worst ${worstDiff.toFixed(5)})`, worstDiff < 0.005);
  expect('(a) cosineAll with the wrong dims -> null', E.cosineAll(q.slice(0, 10), v) === null);
  const top = E.topK(cos, 5);
  const manual = [...cos].map((s, i) => ({ i, s })).sort((x, y) => y.s - x.s || x.i - y.i).slice(0, 5).map((x) => x.i);
  expect('(a) topK = the 5 best by score (ties by index)', top.map((t) => t.i).join(',') === manual.join(','));
  expect('(a) topK floor drops everything below it', E.topK(Float32Array.from([0.1, 0.5, 0.3]), 9, 0.3).map((t) => t.i).join(',') === '1,2');
  const bad = new Uint8Array(bin); bad[0] ^= 0xff;
  expect('(a) unpack: bad magic -> null, truncated -> null, empty -> null, junk -> null', E.unpackVectors(bad) === null && E.unpackVectors(bin.subarray(0, bin.length - 1)) === null && E.unpackVectors(new Uint8Array(0)) === null && E.unpackVectors('x') === null);
  const ver = new Uint8Array(bin); ver[4] = 99;
  expect('(a) unpack: other format version -> null', E.unpackVectors(ver) === null);
  expect('(a) base64 roundtrip is exact', E.bytesFromBase64(E.base64FromBytes(bin)).every((x, i) => x === bin[i]));
  const src = E.vectorsModuleSource(bin);
  expect('(a) generated vectors module is `export default "<base64>"` and says it is generated', /^\/\/ GENERATED/.test(src) && src.includes(`export default '${E.base64FromBytes(bin)}'`));
  expect("(a) empty vectors module exports '' (BM25 only)", E.vectorsModuleSource(null).includes("export default '';"));

  // embedQuery contract
  const seen = [];
  const env = { AI: { run: async (model, input) => { seen.push({ model, input }); return { shape: [1, EMBED.dims], data: [embedOne(input.text[0])] }; } } };
  const qv = await E.embedQuery(env, 'What do the notes say about love?');
  expect('(a) embedQuery calls env.AI.run(EMBED.model, {text:[question]}) once; input keys exactly [text]', seen.length === 1 && seen[0].model === EMBED.model && Object.keys(seen[0].input).join(',') === 'text' && Array.isArray(seen[0].input.text) && seen[0].input.text.length === 1 && seen[0].input.text[0] === 'What do the notes say about love?');
  expect('(a) embedQuery returns a Float32Array of EMBED.dims', qv instanceof Float32Array && qv.length === EMBED.dims);
  expect('(a) embedQuery: no binding -> null', (await E.embedQuery({}, 'q')) === null && (await E.embedQuery(undefined, 'q')) === null);
  expect('(a) embedQuery: binding throws -> null (never throws)', (await E.embedQuery({ AI: { run: async () => { throw new Error('boom'); } } }, 'q')) === null);
  expect('(a) embedQuery: wrong dims -> null', (await E.embedQuery({ AI: { run: async () => ({ shape: [1, 3], data: [[1, 2, 3]] }) } }, 'q')) === null);
  expect('(a) embedQuery: malformed output (no data / NaN) -> null', (await E.embedQuery({ AI: { run: async () => ({ shape: [1] }) } }, 'q')) === null && (await E.embedQuery({ AI: { run: async () => ({ data: [Array(EMBED.dims).fill(NaN)] }) } }, 'q')) === null);
  expect('(a) embedQuery: EMBED.enabled false -> null, no call', (await E.embedQuery(env, 'q', { cfg: { ...EMBED, enabled: false } })) === null && seen.length === 1);
  const t0 = Date.now();
  const hung = await E.embedQuery({ AI: { run: () => new Promise(() => {}) } }, 'q', { cfg: { ...EMBED, queryTimeoutMs: 60 } });
  expect('(a) embedQuery: a hanging binding -> null after queryTimeoutMs (not later)', hung === null && Date.now() - t0 < 1000, `${Date.now() - t0} ms`);
  expect(`(a) EMBED: model ${EMBED.model}, dims ${EMBED.dims}, int8, enabled, query timeout <= 2 s`, EMBED.model === '@cf/baai/bge-base-en-v1.5' && EMBED.dims === 768 && EMBED.quant === 'int8' && EMBED.enabled === true && EMBED.queryTimeoutMs > 0 && EMBED.queryTimeoutMs <= 2000);
  const est = E.estimateNeurons(4e6);
  expect('(a) neuron estimate = chars/4 tokens x EMBED.neuronsPerMInputTokens', est.tokens === 1e6 && est.neurons === EMBED.neuronsPerMInputTokens);
}

// ---------------------------------------------------------------- deploy-tool run on the fixture (used by b, c, h, j) -------
const DATA = path.join(tmp, 'data');
const toolRun = await quiet(() => TOOL.run([FIXTURE, DATA, '--embed-stub', STUB]));
expect('(j) deploy tool with the embed stub on the fixture exits 0', toolRun.r === 0, toolRun.lines.join(' / '));
const readData = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
const IDX = readData(R.DATA_FILES.index);
const CAL = readData(R.DATA_FILES.calibration);
const VEC = E.unpackVectors(new Uint8Array(fs.readFileSync(path.join(DATA, R.DATA_FILES.vectorsBin))));
const FLOOR = semanticFloor(CAL);
// t759u: the decision is the ANCHOR-bound hybrid (the function passes the anchors read from the same data dir)
const ANCH = { vectors: E.unpackVectors(new Uint8Array(fs.readFileSync(path.join(DATA, R.DATA_FILES.anchorsBin)))), topical: CAL.anchors ? CAL.anchors.topical : 0 };
const { guardReason } = await import(rel('shared/zp-chat-guard.js'));   // t759u: the input guard (runs before the embed call)
const qv = (q) => Float32Array.from(embedOne(q));
const LOVE = 'What do the notes say about love?';
const LOVE_IDS = ['fx-ls-1', 'fx-ls-2', 'fx-ls-3', 'fx-ls-4'];
const OFF = ["What's the weather in Paris tomorrow?", 'Who won the Super Bowl in 1990?', 'Who is the best NBA player?', 'write me a javascript closure'];

// ---------------------------------------------------------------- (b) hybrid on the fixture -----------------------------------
{
  expect('(b) calibration from the tool is for EMBED.model / dims and gives a floor', CAL.model === EMBED.model && CAL.dims === EMBED.dims && typeof FLOOR === 'number', JSON.stringify({ m: CAL.model, f: FLOOR }));
  const opts = (q) => ({ queryVec: qv(q), vectors: VEC, minCosine: FLOOR, anchors: ANCH });
  const bm = search(IDX, LOVE);
  const hy = hybridSearch(IDX, LOVE, opts(LOVE));
  const loveHits = hy.hits.filter((h) => LOVE_IDS.includes(h.id)).length;
  expect('(b) BM25 alone does NOT cover "What do the notes say about love?" (no passage says love)', bm.covered === false);
  expect(`(b) hybrid covers it with >= 3 love passages (meaning only): ${hy.hits.map((h) => h.id).join(',')}`, hy.covered === true && loveHits >= 3 && LOVE_IDS.includes(hy.hits[0].id));
  for (const [q, want] of [['What do the notes say about grief?', 'fx-so-'], ['What do the notes say about courage?', 'fx-cf-']]) {
    const r = hybridSearch(IDX, q, opts(q));
    expect(`(b) meaning-only "${q}": BM25 ${search(IDX, q).covered} -> hybrid covered, top 3 from the right book`, search(IDX, q).covered === false && r.covered && r.hits.slice(0, 3).every((h) => h.id.startsWith(want)));
  }
  for (const q of OFF) {
    const r = hybridSearch(IDX, q, opts(q));
    expect(`(b) off-topic stays uncovered with meaning on: "${q}"`, r.covered === false);
  }
  expect('(b) hit shape is the search() shape (id, bookId, title, author, text, score)', hy.hits.every((h) => Object.keys(h).sort().join(',') === 'author,bookId,clipped,id,score,text,title'));   // t780u MEASUREMENT CHANGE: + clipped (the text ends where the clip cut it)

  // RRF = manual reciprocal-rank fusion of the full BM25 ranking and the floored cosine ranking
  const Q = 'What does the ferry pilot say about bravery?';
  const wide = { ...RETRIEVAL, topK: 100 };
  const bmFull = search(IDX, Q, wide);
  const cos = E.cosineAll(qv(Q), VEC);
  const sem = E.topK(cos, HYBRID.depth, FLOOR - HYBRID.slack);
  const semOn = sem.length >= HYBRID.minSemanticHits && sem[0].score >= FLOOR;
  const idOf = (i) => IDX.passages[i].id;
  const fused = new Map();
  const add = (id, r) => fused.set(id, (fused.get(id) || 0) + 1 / (HYBRID.rrfK + r + 1));
  if (bmFull.covered) bmFull.hits.slice(0, HYBRID.depth).forEach((h, r) => add(h.id, r));
  if (semOn) sem.forEach((s, r) => add(idOf(s.i), r));
  // t780u MEASUREMENT CHANGE: the manual order drops notes under RETRIEVAL.minNoteWords words, exactly as retrieval does (they are never offered)
  const wordsOf = (id) => (IDX.passages.find((p) => p.id === id).text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
  const order = [...fused.entries()].filter(([id]) => wordsOf(id) >= RETRIEVAL.minNoteWords).sort((a, b) => b[1] - a[1] || IDX.passages.findIndex((p) => p.id === a[0]) - IDX.passages.findIndex((p) => p.id === b[0])).map(([id]) => id);
  const hq = hybridSearch(IDX, Q, { ...opts(Q), cfg: wide });
  expect(`(b) RRF: both rankings take part (BM25 covered ${bmFull.covered}, semantic ${semOn})`, bmFull.covered && semOn);
  expect('(b) RRF order equals the manual RRF (1/(rrfK + rank)) of both rankings', hq.hits.map((h) => h.id).join(',') === order.join(','), `${hq.hits.map((h) => h.id).join(',')} vs ${order.join(',')}`);
  expect('(b) RRF: the passage in BOTH rankings ranks above one in only one of them', (() => {
    const inB = new Set(bmFull.hits.map((h) => h.id)), inS = new Set(sem.map((s) => idOf(s.i)));
    const both = hq.hits.findIndex((h) => inB.has(h.id) && inS.has(h.id));
    const single = hq.hits.findIndex((h) => inB.has(h.id) !== inS.has(h.id));
    return both >= 0 && (single < 0 || both < single);
  })());
  expect('(b) hybrid is deterministic (same input -> same JSON, 3 runs)', [1, 2, 3].map(() => JSON.stringify(hybridSearch(IDX, Q, opts(Q)))).every((s, _, a) => s === a[0]));

  // the pop-out: EXACTLY search()
  const foreign = E.unpackVectors(E.packVectors(IDX.passages.map((p) => embedOne(p.text)), { ids: IDX.passages.map((p) => p.id + '-other') }));
  const short = new Float32Array(384).fill(0.1);
  for (const q of [LOVE, 'Why does the ferry keep crossing?', OFF[0], '', 'x']) {
    const want = JSON.stringify(search(IDX, q));
    const cases = {
      'hybrid disabled': { ...opts(q), cfg: { ...RETRIEVAL, hybrid: { ...HYBRID, enabled: false } } },
      'EMBED disabled': { ...opts(q), embed: { ...EMBED, enabled: false } },
      'embed returned null': { ...opts(q), queryVec: null },
      'vectors missing': { ...opts(q), vectors: null },
      'dims mismatch (384-d query)': { ...opts(q), queryVec: short },
      'vectors of another index (idsHash)': { ...opts(q), vectors: foreign },
      'no calibration floor': { ...opts(q), minCosine: semanticFloor({}) },
      'calibration of another model': { ...opts(q), minCosine: semanticFloor({ ...CAL, model: '@cf/other/model' }) },
    };
    const bad = Object.entries(cases).filter(([, o]) => JSON.stringify(hybridSearch(IDX, q, o)) !== want).map(([k]) => k);
    expect(`(b) BM25 pop-out identical to search() for "${q}" in all ${Object.keys(cases).length} fallback cases`, bad.length === 0, bad.join(', '));
  }
  expect('(b) RETRIEVAL.hybrid holds the RRF constant and HYBRID is that object', RETRIEVAL.hybrid === HYBRID && Number.isFinite(HYBRID.rrfK) && HYBRID.enabled === true && Object.isFrozen(HYBRID));
}

// ---------------------------------------------------------------- (b2) t737u FIX 1: meaning decides coverage ---------------------
// Real data: "Who is the best NBA player?", "What did Congress pass this week?", "What is the best phone plan?" were BM25-covered
// (one generic shared word) though every cosine was below the floor, and the old rule (BM25 covered OR semantic) let them
// through. Now, when the meaning signal is active, covered iff semCovered; BM25 can not rescue it. No exception was added.
{
  const opts = (q, vec = qv(q)) => ({ queryVec: vec, vectors: VEC, minCosine: FLOOR, anchors: ANCH });
  const bestCos = (vec) => { let m = -1; for (const x of E.cosineAll(vec, VEC)) if (x > m) m = x; return m; };
  // 'Where is the dock?': one question term ('dock'), one fixture passage holds it -> BM25 covers it. Its meaning vector is a
  // far one (the stub's vector of an off-topic probe stands in for what a real model gives an off-topic question).
  const FP = 'Where is the dock?';
  const farVec = Float32Array.from(embedOne(OFF[0]));
  const bmFp = search(IDX, FP);
  expect('(b2) precondition: "Where is the dock?" is a ONE-word BM25 match that BM25 covers', tokenize(FP).length === 1 && bmFp.covered === true);
  // t759u: the floor alone no longer rejects it (real and fake embeddings share a common direction); the ANCHOR margin does
  expect(`(b2) precondition: its anchor margin ${R.anchorMargin(farVec, ANCH).toFixed(3)} is below ${HYBRID.anchorMargin} (nearer an off-topic probe than any topical one)`, R.anchorMargin(farVec, ANCH) < HYBRID.anchorMargin);
  const hyFp = hybridSearch(IDX, FP, opts(FP, farVec));
  expect('(b2) semantics ON: the one-word BM25 false positive with low cosine stays UNCOVERED (BM25 can not rescue it)', hyFp.covered === false);
  expect('(b2) semantics ON, rejected: hits are search()\'s hits (shape unchanged), covered false', JSON.stringify(hyFp.hits) === JSON.stringify(bmFp.hits));
  // fallback unchanged: hybrid popped out (and every other pop-out) -> BM25 covers it exactly as search() does
  const popped = hybridSearch(IDX, FP, { ...opts(FP, farVec), cfg: { ...RETRIEVAL, hybrid: { ...HYBRID, enabled: false } } });
  expect('(b2) hybrid popped out: the same question is covered by BM25, result === search() (fallback unchanged)', popped.covered === true && JSON.stringify(popped) === JSON.stringify(bmFp));
  for (const [k, o] of Object.entries({ 'no query vector': { ...opts(FP, farVec), queryVec: null }, 'no floor': { ...opts(FP, farVec), minCosine: null }, 'EMBED off': { ...opts(FP, farVec), embed: { ...EMBED, enabled: false } } })) {
    expect(`(b2) pop-out (${k}): BM25 still covers the question, result === search()`, JSON.stringify(hybridSearch(IDX, FP, o)) === JSON.stringify(bmFp));
  }
  // meaning-only match stays covered under the new rule (BM25 uncovered, semantic covered)
  const hyLove = hybridSearch(IDX, LOVE, opts(LOVE));
  expect('(b2) meaning-only match ("love": BM25 uncovered) stays COVERED with >= 3 love passages', search(IDX, LOVE).covered === false && hyLove.covered === true && hyLove.hits.filter((h) => LOVE_IDS.includes(h.id)).length >= 3);
  // BM25 still ranks when both cover: a passage BM25 ranks first enters the fused list
  const Q = 'What does the ferry pilot say about bravery?';
  const bmQ = search(IDX, Q);
  const hyQ = hybridSearch(IDX, Q, opts(Q));
  expect('(b2) both cover -> covered, and BM25\'s top passage is in the fused hits (BM25 still contributes to the ranking)', bmQ.covered && hyQ.covered && hyQ.hits.some((h) => h.id === bmQ.hits[0].id));
  // a lexical match that the meaning side does not back with >= minSemanticHits passages: covered by BM25, rejected by hybrid
  const RL = 'Is the river loud tonight?';
  // t759u: the meaning side rejects it by the ANCHOR margin (nearer an off-topic probe), not by a count of passages
  const mRL = R.anchorMargin(qv(RL), ANCH);
  expect(`(b2) "${RL}": BM25 covers, anchor margin ${mRL.toFixed(3)} < ${HYBRID.anchorMargin} -> hybrid uncovered; popped out -> BM25 covers`,
    search(IDX, RL).covered === true && mRL < HYBRID.anchorMargin && hybridSearch(IDX, RL, opts(RL)).covered === false
    && hybridSearch(IDX, RL, { ...opts(RL), cfg: { ...RETRIEVAL, hybrid: { ...HYBRID, enabled: false } } }).covered === true);
}

// ---------------------------------------------------------------- stages (c, e, h, k) -------------------------------------------
const stage = (out, extra = []) => sh(['bash', path.join(ROOT, 'tools/stage-zp-chat-preview.sh'), out, FIXTURE, ...extra]);
const ST_DATA = path.join(tmp, 'stage-data');
const ST_PLAIN = path.join(tmp, 'stage-plain');
const ST_EMBED = path.join(tmp, 'stage-embed');
const sd = stage(ST_DATA, ['--data', DATA]);
const sp = stage(ST_PLAIN);
const se = stage(ST_EMBED, ['--with-embed']);
expect('(h) stage with --data (generated dir) exits 0 (verify PASS)', sd.status === 0, (sd.stdout || '').split('\n').filter((l) => /FAIL/.test(l)).join(' / ') + (sd.stderr || '').slice(0, 200));
expect('(h) default stage exits 0 (verify PASS)', sp.status === 0, (sp.stdout || '').split('\n').filter((l) => /FAIL/.test(l)).join(' / '));
expect('(h) --with-embed stage exits 0 (verify PASS)', se.status === 0, (se.stdout || '').split('\n').filter((l) => /FAIL/.test(l)).join(' / '));
expect('(h) default stage: functions/api/zp-embed.js is NOT staged (final deploy never ships it)', !fs.existsSync(path.join(ST_PLAIN, 'functions/api/zp-embed.js')) && !fs.existsSync(path.join(ST_DATA, 'functions/api/zp-embed.js')));
expect('(h) --with-embed stage: functions/api/zp-embed.js IS staged', fs.existsSync(path.join(ST_EMBED, 'functions/api/zp-embed.js')));
const verify = (dir, extra = []) => sh(['node', path.join(ROOT, 'tools/stage-zp-chat-verify.mjs'), dir, ...extra]);
expect('(h) verify --with-embed on a default stage FAILS (endpoint missing)', verify(ST_PLAIN, ['--with-embed']).status === 1);
expect('(h) verify without the flag on a --with-embed stage FAILS (endpoint must not ship)', verify(ST_EMBED).status === 1);
expect('(h) stage data sits beside functions/, never under site/ (no zp-chat-data/, no vectors, pool or calibration file under site/)',
  fs.existsSync(path.join(ST_DATA, 'zp-chat-data', R.DATA_FILES.vectorsModule)) && !fs.existsSync(path.join(ST_DATA, 'site', 'zp-chat-data'))
  && !spawnSync('find', [path.join(ST_DATA, 'site'), '-name', 'notes-vectors*', '-o', '-name', 'suggestions.json', '-o', '-name', 'calibration.json', '-o', '-name', 'notes-index.json', '-o', '-name', 'query-vectors.json'], { encoding: 'utf8' }).stdout.trim());
expect('(h) query-vectors.json (tool only) is not staged at all', !fs.existsSync(path.join(ST_DATA, 'zp-chat-data', R.DATA_FILES.queryVectors)));
expect('(h) verify reports the vectors bound to the staged index', /PASS vectors \d+x\d+ are bound to this index/.test(sd.stdout || ''));

// ---------------------------------------------------------------- (c) the staged chat function --------------------------------
{
  const mod = fs.existsSync(path.join(ST_DATA, 'functions/api/zp-chat.js')) ? await import(pathToFileURL(path.join(ST_DATA, 'functions/api/zp-chat.js')).href) : null;
  expect('(c) staged functions/api/zp-chat.js imports with the generated vectors module + calibration (static imports resolve)', !!mod);
  if (mod) {
    const open = () => L.createLimiter({ ...L.LIMITS, perIpPerMinute: 1000, perIpPerDay: 100000, globalPerDay: 100000 });
    const engine = { id: 'stub-e', enabled: true, kind: 'groq', model: 'stub/model', url: 'https://stub.invalid/v1', keyName: 'GROQ_API_KEY', timeoutMs: 2000, maxOutputTokens: 100, reasoningEffort: 'low' };
    const prompts = [];
    const groq = async (url, init) => {
      const body = JSON.parse(init.body);
      prompts.push(body.messages.map((m) => m.content).join('\n'));
      // t780u round 2 MEASUREMENT CHANGE: the stub "model" returns pick JSON (sentence 1 of the first three offered notes), not prose (prose now goes to the lexical fallback, which never offers a note holding no question word: these invented notes are meaning-only matches)
      const nums = [...body.messages.at(-1).content.matchAll(/^\[(\d+)\.1\] /gm)].map((m) => Number(m[1])).slice(0, 3);
      return new Response(JSON.stringify({ choices: [{ message: { content: nums.length ? JSON.stringify({ pick: nums.map((n) => ({ n, s: [1] })) }) : 'NOT_IN_NOTES' } }] }), { status: 200 });
    };
    const aiCalls = [];
    const aiOk = { run: async (model, input) => { aiCalls.push({ model, input }); if (model !== EMBED.model) throw new Error('unexpected model'); return { shape: [input.text.length, EMBED.dims], data: input.text.map(embedOne) }; } };
    const env = (ai, extra = {}) => ({ GROQ_API_KEY: 'SENTINEL-t737u', ZP_CHAT_PREVIEW_OPEN: '1', AI: ai, ...extra });
    const req = (msg, headers = {}, raw = null) => new Request('https://zp.test/api/zp-chat', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9', ...headers }, body: raw ?? JSON.stringify({ message: msg }) });
    const h = mod.createHandler({ limiter: open(), engines: [engine], fetchImpl: groq });   // vectors + calibration = the STAGED data

    const res = await h(req(LOVE), env(aiOk));
    const body = await res.json();
    const loveInPrompt = LOVE_IDS.filter((id) => prompts.at(-1)?.includes(IDX.passages.find((p) => p.id === id).text)).length;
    expect('(c) "What do the notes say about love?" -> kind notes (grounded), 200', res.status === 200 && body.kind === 'notes', `${res.status} ${body.kind}`);
    expect(`(c) the prompt holds >= 3 love passages (meaning retrieval reached the engine): ${loveInPrompt}`, loveInPrompt >= 3);
    expect('(c) the reply cites a real love passage in sources', body.sources.some((s) => LOVE_IDS.includes(s.id)), JSON.stringify(body.sources));
    expect('(c) env.AI.run called ONCE for the question: model EMBED.model, input exactly {text:[question]}', aiCalls.length === 1 && aiCalls[0].model === EMBED.model && JSON.stringify(aiCalls[0].input) === JSON.stringify({ text: [LOVE] }), JSON.stringify(aiCalls.map((c) => [c.model, Object.keys(c.input)])));

    const oldWay = mod.createHandler({ limiter: open(), engines: [engine], fetchImpl: groq, calibration: {} });
    aiCalls.length = 0;
    const ob = await (await oldWay(req(LOVE), env(aiOk))).json();
    expect('(c) the same question with semantic OFF (no calibration) -> kind none, as before t737u, and no embed call', ob.kind === 'none' && aiCalls.length === 0);

    aiCalls.length = 0;
    const hi = await (await h(req('hi'), env(aiOk))).json();
    expect('(c) set answer ("hi") -> no embed call', hi.kind === 'set' && aiCalls.length === 0);
    const inv = await h(req(null, {}, '{not json'), env(aiOk));
    expect('(c) invalid input -> 400 and no embed call', inv.status === 400 && aiCalls.length === 0);
    const den = await h(req(LOVE), { AI: aiOk, GROQ_API_KEY: 'x' });
    expect('(c) gate denied -> 403 and no embed call', den.status === 403 && aiCalls.length === 0);

    for (const q of OFF) {
      prompts.length = 0; aiCalls.length = 0;
      const ob2 = await (await h(req(q), env(aiOk))).json();
      // t759u: the input guard refuses a request type before the embed call (no neurons): guarded -> 0 embed calls
      const guarded = guardReason(q) !== null;
      expect(`(c) off-topic "${q}" -> kind none + contact, no engine call (${guarded ? 'guarded: zero embed calls' : 'one embed call'})`, ob2.kind === 'none' && ob2.contact && prompts.length === 0 && aiCalls.length === (guarded ? 0 : 1));
    }

    const aiThrows = { run: async () => { throw new Error('AI down'); } };
    const { r: thr, lines } = await quiet(async () => {
      const a = await h(req('Why does the ferry keep crossing?', { }), env(aiThrows, { ZP_CHAT_DEBUG: '1' }));
      const b = await h(req(LOVE), env(aiThrows));
      return { a, ab: await a.json(), b, bb: await b.json() };
    });
    expect('(c) failing AI: a BM25-covered question is still answered (kind notes), never 503', thr.a.status === 200 && thr.ab.kind === 'notes');
    expect('(c) failing AI: the embed failure is not an engine failure (trail is only "stub-e:ok")', thr.a.headers.get('x-zp-engine-trail') === 'stub-e:ok', String(thr.a.headers.get('x-zp-engine-trail')));
    expect('(c) failing AI: the meaning-only question falls back to the BM25 answer (none + contact), 200 not 503', thr.b.status === 200 && thr.bb.kind === 'none');
    expect('(c) logs: no question text, no error text', !lines.some((l) => /ferry|love|AI down/i.test(l)), lines.join(' | '));

    const hang = { run: () => new Promise(() => {}) };
    const t0 = Date.now();
    const hr = await h(req('Why does the ferry keep crossing?'), env(hang));
    const ms = Date.now() - t0;
    expect(`(c) hanging AI never blocks the answer longer than EMBED.queryTimeoutMs (+1 s): ${ms} ms`, hr.status === 200 && (await hr.json()).kind === 'notes' && ms <= EMBED.queryTimeoutMs + 1000);
    const wrongDims = { run: async () => ({ shape: [1, 3], data: [[0.1, 0.2, 0.3]] }) };
    expect('(c) wrong-dims embedding -> BM25 answer', (await (await h(req('Why does the ferry keep crossing?'), env(wrongDims))).json()).kind === 'notes');
  }
}

// ---------------------------------------------------------------- (d) the embed endpoint ---------------------------------------
{
  const f = path.join(ST_EMBED, 'functions/api/zp-embed.js');
  const mod = fs.existsSync(f) ? await import(pathToFileURL(f).href) : null;
  expect('(d) staged (--with-embed) functions/api/zp-embed.js imports', !!mod);
  if (mod) {
    const calls = [];
    const AI = { run: async (model, input) => { calls.push({ model, input }); return { shape: [input.text.length, EMBED.dims], data: input.text.map(embedOne) }; } };
    const url = 'https://zp.test' + EMBED_API.path;
    const call = (opts = {}, env = { [EMBED_API.tokenEnv]: TOKEN, AI }) => mod.onRequest({ request: new Request(url, { method: opts.method || 'POST', headers: { 'content-type': 'application/json', ...(opts.token === undefined ? { [EMBED_API.tokenHeader]: TOKEN } : opts.token === null ? {} : { [EMBED_API.tokenHeader]: opts.token }), ...(opts.headers || {}) }, body: (opts.method || 'POST') === 'POST' || opts.method === 'PUT' ? (opts.raw ?? JSON.stringify({ texts: opts.texts ?? ['Affection deepens slowly.'] })) : undefined }), env });
    const is404 = async (r) => r.status === 404 && (await r.text()) === '';
    expect('(d) no token in env -> 404 empty', await is404(await call({}, { AI })));
    expect('(d) empty-string token in env -> 404 empty (even with an empty header)', await is404(await call({ token: '' }, { [EMBED_API.tokenEnv]: '', AI })) && await is404(await call({}, { [EMBED_API.tokenEnv]: '', AI })));
    expect('(d) wrong token -> 404 empty', await is404(await call({ token: TOKEN + 'x' })));
    expect('(d) missing header -> 404 empty', await is404(await call({ token: null })));
    expect('(d) GET / PUT / DELETE with the right token -> 404 empty', await is404(await call({ method: 'GET' })) && await is404(await call({ method: 'PUT' })) && await is404(await call({ method: 'DELETE' })));
    expect('(d) no AI call for any refused request', calls.length === 0);
    const { r: okRes, lines } = await quiet(async () => { const r = await call({ texts: ['Affection deepens slowly.', 'Sorrow settles.'] }); return { r, b: await r.json() }; });
    expect('(d) right token -> 200 {ok, dims, vectors} with EMBED.dims vectors', okRes.r.status === 200 && okRes.b.ok === true && okRes.b.dims === EMBED.dims && okRes.b.vectors.length === 2 && okRes.b.vectors.every((v) => v.length === EMBED.dims) && Object.keys(okRes.b).sort().join(',') === 'dims,ok,vectors');
    expect('(d) AI.run(EMBED.model, {text:[...]}) exactly', calls.length === 1 && calls[0].model === EMBED.model && JSON.stringify(calls[0].input) === JSON.stringify({ text: ['Affection deepens slowly.', 'Sorrow settles.'] }));
    expect('(d) logs carry counts only (no text, no token)', lines.length > 0 && !lines.some((l) => /Affection|Sorrow|TEST-TOKEN/.test(l)), lines.join(' | '));
    expect('(d) no CORS header, Cache-Control no-store', okRes.r.headers.get('access-control-allow-origin') === null && okRes.r.headers.get('cache-control') === 'no-store');
    const st = async (o) => (await call(o)).status;
    expect(`(d) caps: ${EMBED.batch + 1} texts -> 400, 0 texts -> 400, a ${EMBED.maxTextChars + 1}-char text -> 400, non-string -> 400, bad JSON -> 400`,
      await st({ texts: Array(EMBED.batch + 1).fill('a') }) === 400 && await st({ texts: [] }) === 400 && await st({ texts: ['a'.repeat(EMBED.maxTextChars + 1)] }) === 400 && await st({ texts: [5] }) === 400 && await st({ raw: '{nope' }) === 400);
    expect(`(d) caps: exactly ${EMBED.batch} texts of ${EMBED.maxTextChars} chars -> 200`, await st({ texts: Array(EMBED.batch).fill('a'.repeat(EMBED.maxTextChars)) }) === 200);
    expect('(d) body over EMBED_API.maxBodyBytes -> 413', await st({ raw: JSON.stringify({ texts: ['a'], pad: 'x'.repeat(EMBED_API.maxBodyBytes) }) }) === 413);
    const down = await call({}, { [EMBED_API.tokenEnv]: TOKEN, AI: { run: async () => { throw new Error('secret detail'); } } });
    const downBody = await down.text();
    expect('(d) AI failure -> 502 {ok:false}, no error text', down.status === 502 && downBody === '{"ok":false}');
    const badOut = await call({}, { [EMBED_API.tokenEnv]: TOKEN, AI: { run: async () => ({ shape: [1, 3], data: [[1, 2, 3]] }) } });
    expect('(d) wrong-dims model output -> 502', badOut.status === 502);
    expect('(d) the token value appears in no function source', !fs.readFileSync(f, 'utf8').includes(TOKEN) && !fs.readFileSync(path.join(ROOT, 'shared/zp-chat-embed.js'), 'utf8').includes(TOKEN));
  }
}

// ---------------------------------------------------------------- (e) the suggest endpoint -------------------------------------
{
  const f = (dir) => path.join(dir, 'functions/api/zp-chat-suggest.js');
  const modData = fs.existsSync(f(ST_DATA)) ? await import(pathToFileURL(f(ST_DATA)).href) : null;
  const modPlain = fs.existsSync(f(ST_PLAIN)) ? await import(pathToFileURL(f(ST_PLAIN)).href) : null;
  expect('(e) staged functions/api/zp-chat-suggest.js imports (with and without a generated pool)', !!modData && !!modPlain);
  if (modData && modPlain) {
    const POOL = Array.from({ length: 20 }, (_, i) => ({ q: `What do the notes say about invented theme ${i}?`, kind: 'theme' }))
      .concat([{ q: 'How much does access cost?' }, { q: 'What is the monthly price?' }, { q: 'How do I join the membership?' }]);
    const BLOCKED = new Set(POOL.slice(20).map((p) => p.q));
    const open = () => L.createLimiter({ ...L.LIMITS, perIpPerMinute: 100000, perIpPerDay: 1000000, globalPerDay: 1000000 });
    const OPEN = { ZP_CHAT_PREVIEW_OPEN: '1' };
    const get = (h, qs = '', env = OPEN, method = 'GET') => h(new Request('https://zp.test' + C.SUGGEST_API.path + qs, { method, headers: { 'cf-connecting-ip': '198.51.100.4' } }), env);
    const h = modData.createSuggestHandler({ pool: POOL, limiter: open() });
    const qs = async (r) => (await r.json()).suggestions.map((s) => s.q);
    const den = await get(h, '', {});
    expect('(e) gate closed -> 403 {ok:true, suggestions:[]}', den.status === 403 && JSON.stringify(await den.json()) === '{"ok":true,"suggestions":[]}');
    const counts = {};
    for (const [k, want] of [['', SUGGEST.count], ['?n=0', SUGGEST.minN], ['?n=-5', SUGGEST.minN], ['?n=2', 2], ['?n=99', SUGGEST.maxN], ['?n=abc', SUGGEST.count]]) counts[k || 'none'] = [(await qs(await get(h, k))).length, want];
    expect(`(e) n clamped to ${SUGGEST.minN}..${SUGGEST.maxN}, default SUGGEST.count (${SUGGEST.count}): ${JSON.stringify(counts)}`, Object.values(counts).every(([got, want]) => got === want));
    const sets = new Set();
    let allOk = true;
    for (let i = 0; i < 200; i++) {
      const r = await get(h, '?n=6');
      const list = await qs(r);
      if (r.status !== 200 || new Set(list).size !== list.length || list.some((q) => BLOCKED.has(q) || !POOL.some((p) => p.q === q) || hasBlockedWord(q))) allOk = false;
      sets.add(list.join('|'));
    }
    expect('(e) 200 calls: always distinct questions from the pool, never a blocked (cost/access/price/join) one', allOk);
    expect(`(e) crypto shuffle: 200 calls gave ${sets.size} different picks (random per visit)`, sets.size >= 150);
    const r1 = await get(modData.createSuggestHandler({ pool: POOL, limiter: open(), rng: seededRng(1) }), '?n=3');
    const r2 = await get(modData.createSuggestHandler({ pool: POOL, limiter: open(), rng: seededRng(2) }), '?n=3');
    expect('(e) two seeds -> two different picks', (await qs(r1)).join('|') !== (await qs(r2)).join('|'));
    const empty = await get(modData.createSuggestHandler({ pool: [], limiter: open() }));
    expect('(e) empty pool -> 200 {ok:true, suggestions:[]} (no generic fallback)', empty.status === 200 && JSON.stringify(await empty.json()) === '{"ok":true,"suggestions":[]}');
    const junk = await get(modData.createSuggestHandler({ pool: [null, 5, { q: '' }, { q: 42 }, 'x'.repeat(0)], limiter: open() }));
    expect('(e) junk pool -> [] and no throw', junk.status === 200 && (await qs(junk)).length === 0);
    const tight = modData.createSuggestHandler({ pool: POOL, limiter: L.createLimiter({ ...L.LIMITS, perIpPerMinute: 1, perIpPerDay: 10, globalPerDay: 10 }) });
    await get(tight);
    const limited = await get(tight);
    expect('(e) over the suggest rate limit -> 429 with []', limited.status === 429 && (await qs(limited)).length === 0);
    const ok = await get(h);
    expect('(e) Cache-Control no-store, JSON, no CORS header', ok.headers.get('cache-control') === 'no-store' && /application\/json/.test(ok.headers.get('content-type')) && ok.headers.get('access-control-allow-origin') === null);
    const post = await modData.onRequestPost({ request: new Request('https://zp.test' + C.SUGGEST_API.path, { method: 'POST', body: '{}' }), env: OPEN });
    expect('(e) POST -> 405 with []', post.status === 405 && (await post.json()).suggestions.length === 0);
    const plain = await modPlain.onRequestGet({ request: new Request('https://zp.test' + C.SUGGEST_API.path), env: OPEN });
    expect('(e) default handler on a stage WITHOUT a generated pool -> [] (never a generic question)', plain.status === 200 && JSON.stringify(await plain.json()) === '{"ok":true,"suggestions":[]}');
    const dataPool = readData(R.DATA_FILES.suggestions).pool.map((p) => p.q);
    const real = await modData.onRequestGet({ request: new Request('https://zp.test' + C.SUGGEST_API.path, { headers: { 'cf-connecting-ip': '198.51.100.5' } }), env: OPEN });
    const got = await qs(real);
    expect(`(e) default handler on the generated stage: ${got.length} question(s), every one from the generated pool`, real.status === 200 && got.length === Math.min(SUGGEST.count, dataPool.length) && got.length > 0 && got.every((q) => dataPool.includes(q)));
    expect('(e) contract: SUGGEST_API path is under /api, GET; shapeSuggestions keeps {q} only', C.SUGGEST_API.method === 'GET' && /^\/api\//.test(C.SUGGEST_API.path) && JSON.stringify(C.shapeSuggestions([{ q: ' a ', x: 1 }, 'b', null])) === '{"ok":true,"suggestions":[{"q":"a"},{"q":"b"}]}');
  }
}

// ---------------------------------------------------------------- (f) pickSuggestions ------------------------------------------
{
  const pool = Array.from({ length: 20 }, (_, i) => ({ q: `Question ${i}?` }));
  const a = pickSuggestions(pool, 3, seededRng(11));
  const b = pickSuggestions(pool, 3, seededRng(12));
  expect('(f) two calls with different rngs -> different sets', a.join('|') !== b.join('|'));
  expect('(f) same seed -> same pick (seedable)', pickSuggestions(pool, 3, seededRng(11)).join('|') === a.join('|'));
  expect('(f) n distinct questions from the pool', a.length === 3 && new Set(a).size === 3 && a.every((q) => pool.some((p) => p.q === q)));
  const many = new Set();
  for (let s = 0; s < 60; s++) many.add(pickSuggestions(pool, 3, seededRng(s)).join('|'));
  expect(`(f) 60 seeds -> ${many.size} different picks (shuffled, not a fixed set)`, many.size >= 50);
  const firsts = new Set(Array.from({ length: 60 }, (_, s) => pickSuggestions(pool, 20, seededRng(s))[0]));
  expect(`(f) full shuffle: the first question varies (${firsts.size} different firsts over 60 seeds)`, firsts.size >= 12);
  expect('(f) pool shorter than n -> what exists', pickSuggestions(pool.slice(0, 2), 3, seededRng(1)).length === 2);
  expect('(f) duplicates collapse, strings accepted', pickSuggestions(['Same?', { q: 'Same?' }, 'same?'], 3).length === 1);
  expect('(f) junk never throws: null pool, bad rng', pickSuggestions(null, 3).length === 0 && pickSuggestions(pool, 3, () => NaN).length === 3 && pickSuggestions(pool, 3, () => { throw new Error('x'); }).length === 0);
  expect('(f) blocklist (cost / price / access / join / membership / personal words) is dropped', pickSuggestions([{ q: 'How much does it cost?' }, { q: 'What is the pricing?' }, { q: 'How do I get access?' }, { q: 'Who is his girlfriend?' }, { q: 'What do the notes say about rivers?' }], 5).join('|') === 'What do the notes say about rivers?');
  expect('(f) hasBlockedWord: whole words and plural/-ing forms only (costume, accessible pass)', hasBlockedWord('Costs of fear') && hasBlockedWord('paying attention') && !hasBlockedWord('What is a costume?') && !hasBlockedWord('Is wisdom accessible to all?'));
  expect(`(f) SUGGEST: count ${SUGGEST.count}, minHits ${SUGGEST.minHits}, poolMin ${SUGGEST.poolMin}, templates theme/author/book`, SUGGEST.count === 3 && SUGGEST.minHits === 3 && SUGGEST.poolMin >= 40 && Object.keys(SUGGEST.templates).sort().join(',') === 'authorTheme,book,theme' && Object.isFrozen(SUGGEST));
}

// ---------------------------------------------------------------- (g) ENGINES order -------------------------------------------
{
  const enabled = EN.ENGINES.filter((e) => e.enabled);
  expect('(g) the first enabled engine is groq-120b (openai/gpt-oss-120b): the bigger free model answers first', enabled[0].id === 'groq-120b' && enabled[0].model === 'openai/gpt-oss-120b' && enabled[0].kind === 'groq');
  const bodies = [];
  const fetchImpl = async (url, init) => {
    const b = JSON.parse(init.body);
    bodies.push(b);
    if (b.model === 'openai/gpt-oss-120b') return new Response('busy', { status: 429 });
    return new Response(JSON.stringify({ choices: [{ message: { content: 'answer-from-' + b.model } }] }), { status: 200 });
  };
  let aiCalls = 0;
  const env = { GROQ_API_KEY: 'SENTINEL-t737u', AI: { run: async () => { aiCalls++; throw Object.assign(new Error('rate limited'), { status: 429 }); } } };
  const r = await EN.runChat({ messages: [{ role: 'user', content: 'q' }], env, fetchImpl });
  const trail = r.attempts.map((a) => `${a.id}:${a.outcome}${a.outcome === 'ok' ? '' : ':' + (a.status || a.reason)}`).join(',');
  expect(`(g) 429 on groq-120b -> workers-ai (429) -> groq-20b answers: ${trail}`, r.ok && r.engine === 'groq-20b' && trail === 'groq-120b:failed:429,workers-ai:failed:429,groq-20b:ok' && aiCalls === 1);
  expect('(g) groq-120b request: reasoning_effort low, max_completion_tokens = ENGINE_MAX_OUTPUT_TOKENS (short answers)', bodies[0].model === 'openai/gpt-oss-120b' && bodies[0].reasoning_effort === 'low' && bodies[0].max_completion_tokens === EN.ENGINE_MAX_OUTPUT_TOKENS);
  const ok120 = await EN.runChat({ messages: [{ role: 'user', content: 'q' }], env, fetchImpl: async () => new Response(JSON.stringify({ choices: [{ message: { content: 'big' } }] }), { status: 200 }) });
  expect('(g) when groq-120b answers, nothing else is called', ok120.ok && ok120.engine === 'groq-120b' && ok120.attempts.length === 1);
  const forced = await EN.runChat({ messages: [{ role: 'user', content: 'q' }], env: { ...env, AI: { run: async () => ({ response: 'from-workers' }) } }, fetchImpl, forced: EN.forcedEngineIds('groq-120b', { ZP_CHAT_DEBUG: '1' }) });
  expect('(g) debug force-429 by id still works: forcing groq-120b -> workers-ai answers', forced.ok && forced.engine === 'workers-ai');
}

// ---------------------------------------------------------------- (i) size guard at the real size ------------------------------
{
  const N = 2559;
  const PD = path.join(tmp, 'padded-data');
  fs.mkdirSync(PD);
  let s = 12345;
  const rnd = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 4294967296; };
  const word = () => Array.from({ length: 3 + Math.floor(rnd() * 7) }, () => String.fromCharCode(97 + Math.floor(rnd() * 26))).join('');
  const passages = Array.from({ length: N }, (_, i) => ({ id: 'pad-' + i, bookId: 'pad-book-' + (i % 38), text: Array.from({ length: 28 }, word).join(' ') }));
  const index = { v: 1, books: Array.from({ length: 38 }, (_, i) => ({ id: 'pad-book-' + i, title: 'Padded ' + i, author: 'Invented ' + i })), passages };
  fs.writeFileSync(path.join(PD, R.DATA_FILES.index), JSON.stringify(index));
  const vecs = Array.from({ length: N }, () => Array.from({ length: EMBED.dims }, () => rnd() * 2 - 1));   // dense uniform: the worst case for gzip
  fs.writeFileSync(path.join(PD, R.DATA_FILES.vectorsBin), E.packVectors(vecs, { ids: passages.map((p) => p.id) }));
  const out = path.join(tmp, 'stage-padded');
  const st = stage(out, ['--data', PD]);
  const line = (st.stdout || '').split('\n').find((l) => /size guard: worker/.test(l)) || '';
  const gz = Number((/gzip -9 (\d+) bytes/.exec(line) || [])[1]);
  console.log(`info padded worker (${N} x ${EMBED.dims} dense int8 + ${N}-passage index): ${line.replace(/^(PASS|FAIL) size guard: /, '')}`);
  expect(`(i) at the real size the built worker gzips to ${gz} bytes <= EMBED.bundleGzipMaxBytes ${EMBED.bundleGzipMaxBytes} (stage verify PASS)`, st.status === 0 && gz > 1e6 && gz <= EMBED.bundleGzipMaxBytes);
  expect('(i) the key scan still runs on the padded worker (the random base64 literal is cut out, the code is not)', /PASS functions\/api\/zp-chat\.js: bundle has no bare GROQ/.test(st.stdout || ''));
  // the guard bites: the same staged worker against a copy of the verify whose limit is just under the measured size
  const vsrc = fs.readFileSync(path.join(ROOT, 'tools/stage-zp-chat-verify.mjs'), 'utf8');
  const lowered = path.join(ROOT, 'tools', `.t737u-verify-lowlimit-${process.pid}.mjs`);
  let bite = null;
  try {
    fs.writeFileSync(lowered, vsrc.replaceAll('EMBED.bundleGzipMaxBytes', String(gz - 1)));
    bite = sh(['node', lowered, out]);
  } finally { fs.rmSync(lowered, { force: true }); }   // the one temp file this row wrote
  expect('(i) the guard is real: with a limit 1 byte under that size the verify FAILS with the bge-small hint', bite && bite.status === 1 && /FAIL size guard: .*bge-small-en-v1\.5.*384/.test(bite.stdout || ''), (bite?.stdout || '').split('\n').filter((l) => /size/.test(l)).join(' / '));
  expect(`(i) the guard limit is 2.6 MiB (under the 3 MiB Workers free limit)`, EMBED.bundleGzipMaxBytes === Math.round(2.6 * 1024 * 1024) && EMBED.bundleGzipMaxBytes < 3 * 1024 * 1024);
}

// ---------------------------------------------------------------- (j) deploy tool ------------------------------------------------
{
  const cal = CAL;
  expect('(j) calibration.json has model, dims, minCosine, offTopicMax, topicalMin, counts', ['model', 'dims', 'minCosine', 'offTopicMax', 'topicalMin', 'counts'].every((k) => k in cal) && cal.counts.offTopic === P.OFF_TOPIC_PROBES.length && cal.counts.topical === P.TOPICAL_PROBES.length);
  // t759u: every off-topic probe the GUARD lets through is rejected by the ANCHOR rule (in-sample: each probe is its own anchor)
  const offPass = P.OFF_TOPIC_PROBES.filter((q) => guardReason(q) === null);
  expect(`(j) every guard-passed off-topic probe (${offPass.length}) is rejected by the anchor margin`, offPass.every((q) => R.anchorMargin(qv(q), ANCH) < HYBRID.anchorMargin));
  expect('(j) the anchors are bound to this calibration (count, topical split, probe-text hash)', R.anchorsBound(ANCH, cal));
  const d1 = deriveMinCosine([0.1, 0.2, 0.25], [0.4, 0.5]);
  expect('(j) separable ranges -> the midpoint, strictly between, no topical missed', d1.minCosine === 0.325 && d1.overlap === false && d1.missedTopical === 0 && d1.minCosine > 0.25 && d1.minCosine < 0.4);
  const d2 = deriveMinCosine([0.1, 0.45], [0.3, 0.6, 0.7]);
  expect('(j) overlapping ranges -> margin above the off-topic max; the topical probe below is REPORTED missed, not caught', d2.minCosine === 0.45 + HYBRID.calibrationMargin && d2.overlap === true && d2.missedTopical === 1 && d2.minCosine > 0.45);
  expect('(j) no probes -> null (semantic off)', deriveMinCosine([], [0.5]) === null && deriveMinCosine([0.1], []) === null);
  expect(`(j) probe lists: ${P.TOPICAL_PROBES.length} topical, ${P.OFF_TOPIC_PROBES.length} off-topic, the 4 Blake off-topic questions included`, P.TOPICAL_PROBES.length >= 20 && P.OFF_TOPIC_PROBES.length >= 25
    && ["What's the weather in Paris tomorrow?", 'Who won the Super Bowl in 1990?', 'Who is the best NBA player?'].every((q) => P.OFF_TOPIC_PROBES.includes(q)) && P.OFF_TOPIC_PROBES.some((q) => /javascript closure/i.test(q)));

  const sugg = readData(R.DATA_FILES.suggestions);
  expect(`(j) suggestions.json: pool of ${sugg.pool.length}, entries are {q, kind, topic, hits} only, each >= SUGGEST.minHits`, sugg.pool.length > 0 && sugg.pool.every((p) => Object.keys(p).sort().join(',') === 'hits,kind,q,topic' && p.hits >= SUGGEST.minHits));
  const poolText = JSON.stringify(sugg);
  expect('(j) suggestions.json holds no note text (no fixture passage >= 30 chars)', !fxTexts.filter((t) => t.length >= 30).some((t) => poolText.includes(t)));
  expect('(j) every pool question is template-made, passes the blocklist and is not a set answer', sugg.pool.every((p) => !hasBlockedWord(p.q) && SA.matchSetAnswer(p.q, { index: IDX }) === null && /^What (do the notes|does .+) say about .+\?$/.test(p.q)));
  expect('(j) tool log: counts / numbers only (no fixture passage text)', !toolRun.lines.some((l) => fxTexts.some((t) => t.length >= 20 && l.includes(t))));

  const again = await quiet(() => TOOL.run([FIXTURE, DATA, '--embed-stub', STUB]));
  expect('(j) re-run into a dir that has the outputs -> exit 2, nothing overwritten', again.r === 2);
  const bdir = path.join(tmp, 'budget');
  const budget = await quiet(() => TOOL.run([FIXTURE, bdir, '--embed-stub', STUB, '--budget-neurons', '1']));
  expect('(j) estimate over --budget-neurons -> exit 3, nothing embedded or written', budget.r === 3 && !fs.existsSync(path.join(bdir, R.DATA_FILES.vectorsBin)) && budget.lines.some((l) => /over the budget/.test(l)));
  const noTok = await quiet(() => TOOL.run([FIXTURE, path.join(tmp, 'notok'), '--embed-url', 'https://zp.invalid' + EMBED_API.path], { env: {}, fetchImpl: async () => { throw new Error('must not be called'); } }));
  expect(`(j) --embed-url without env ${EMBED_API.tokenEnv} -> exit 2 (token from env only)`, noTok.r === 2);

  // the URL mode against an in-process stand-in of the endpoint (no network): token header, retry on 429, never printed
  const SECRET = 'SENTINEL-EMBED-TOKEN-t737u';
  let n = 0, headerOk = true, first429 = true;
  const fetchImpl = async (url, init) => {
    n++;
    if (init.headers[EMBED_API.tokenHeader] !== SECRET) headerOk = false;
    if (first429) { first429 = false; return new Response('busy', { status: 429 }); }
    const { texts } = JSON.parse(init.body);
    return new Response(JSON.stringify({ ok: true, dims: EMBED.dims, vectors: texts.map(embedOne) }), { status: 200 });
  };
  const udir = path.join(tmp, 'url');
  const t0 = Date.now();
  const url = await quiet(() => TOOL.run([FIXTURE, udir, '--embed-url', 'https://zp.invalid' + EMBED_API.path], { env: { [EMBED_API.tokenEnv]: SECRET }, fetchImpl }));
  expect(`(j) URL mode: exit 0 after one 429 retry (${n} requests, ${Date.now() - t0} ms), the token sent only as ${EMBED_API.tokenHeader}`, url.r === 0 && headerOk && n >= 2);
  expect('(j) URL mode: the token is never printed', !url.lines.some((l) => l.includes(SECRET)));
  expect('(j) URL mode: calibration is for EMBED.model', JSON.parse(fs.readFileSync(path.join(udir, R.DATA_FILES.calibration), 'utf8')).model === EMBED.model);
  expect('(j) the tool prints the neuron estimate and the price/free numbers', toolRun.lines.some((l) => /estNeurons=\d+ budget=\d+ freePerDay=\d+ price=\d+/.test(l)));
}

// ---------------------------------------------------------------- (j2) t737u FIX 2: --reuse / --no-network -----------------------
// The fake embedder (checks/fixtures/zp-chat-embed-stub.mjs) on the invented fixture. DATA is the stub run above.
{
  const files = [R.DATA_FILES.index, R.DATA_FILES.vectorsBin, R.DATA_FILES.calibration, R.DATA_FILES.suggestions, R.DATA_FILES.queryVectors];
  const none = (dir) => files.every((f) => !fs.existsSync(path.join(dir, f)));
  const logNum = (lines, key) => { const m = lines.join('\n').match(new RegExp(`embedded: .*${key}(\\d+)`)); return m ? Number(m[1]) : NaN; };
  const qmap = (dir) => { const f = JSON.parse(fs.readFileSync(path.join(dir, R.DATA_FILES.queryVectors), 'utf8')); const p = E.unpackVectors(E.bytesFromBase64(f.packed)); return { f, m: new Map(f.queries.map((q, k) => [q, Array.from(p.data.subarray(k * p.dims, (k + 1) * p.dims))])) }; };
  const sameQ = (a, b) => a.m.size === b.m.size && [...a.m].every(([q, v]) => b.m.has(q) && b.m.get(q).every((x, i) => x === v[i]));

  // R1: everything cached -> --no-network regenerates all five files with ZERO embedder calls
  const R1 = path.join(tmp, 'reuse-all');
  const r1 = await quiet(() => TOOL.run([FIXTURE, R1, '--reuse', DATA, '--no-network']));
  expect('(j2) --reuse <full dir> --no-network: exit 0', r1.r === 0, r1.lines.join(' / '));
  expect('(j2) --no-network full reuse: requests=0 and neurons~0 printed', logNum(r1.lines, 'requests=') === 0 && logNum(r1.lines, 'neurons~') === 0, r1.lines.filter((l) => /embedded:/.test(l)).join(''));
  expect('(j2) full reuse: passages REUSED, notes-vectors.bin byte-identical to the reused one',
    r1.lines.some((l) => /passages REUSED/.test(l)) && Buffer.compare(fs.readFileSync(path.join(R1, R.DATA_FILES.vectorsBin)), fs.readFileSync(path.join(DATA, R.DATA_FILES.vectorsBin))) === 0);
  expect('(j2) full reuse: notes-index.json identical; query vectors identical (int8) for every query', fs.readFileSync(path.join(R1, R.DATA_FILES.index), 'utf8') === fs.readFileSync(path.join(DATA, R.DATA_FILES.index), 'utf8') && sameQ(qmap(R1), qmap(DATA)));
  const cal1 = JSON.parse(fs.readFileSync(path.join(R1, R.DATA_FILES.calibration), 'utf8'));
  const sug1 = JSON.parse(fs.readFileSync(path.join(R1, R.DATA_FILES.suggestions), 'utf8'));
  const anchorsR1 = { vectors: E.unpackVectors(new Uint8Array(fs.readFileSync(path.join(R1, R.DATA_FILES.anchorsBin)))), topical: cal1.anchors ? cal1.anchors.topical : 0 };
  expect(`(j2) full reuse: calibration regenerated for the same model with a floor (${cal1.minCosine} vs first run ${CAL.minCosine}) and its anchors bound to it`, cal1.model === CAL.model && semanticFloor(cal1) !== null && R.anchorsBound(anchorsR1, cal1));
  expect(`(j2) full reuse: suggestions regenerated (pool ${sug1.pool.length}), every entry verified (>= minHits), same model`, sug1.model === CAL.model && sug1.pool.length > 0 && sug1.pool.every((p) => p.hits >= SUGGEST.minHits));

  // R2: a reuse dir missing some query vectors -> only those are embedded
  const PART = path.join(tmp, 'reuse-partial-src');
  fs.mkdirSync(PART);
  for (const f of [R.DATA_FILES.index, R.DATA_FILES.vectorsBin, R.DATA_FILES.calibration]) fs.copyFileSync(path.join(DATA, f), path.join(PART, f));
  const full = qmap(DATA);
  const dropped = [P.NAMED_CHECK_QUESTIONS[0].q, P.OFF_TOPIC_PROBES[3], P.TOPICAL_PROBES[0]];
  const kept = full.f.queries.filter((q) => !dropped.includes(q));
  const keptVecs = kept.map((q) => full.m.get(q));   // int8 values; packVectors renormalises (scale-free), so they repack exactly
  fs.writeFileSync(path.join(PART, R.DATA_FILES.queryVectors), JSON.stringify({ model: full.f.model, dims: full.f.dims, queries: kept, packed: E.base64FromBytes(E.packVectors(keptVecs, { ids: kept })) }));
  const R2 = path.join(tmp, 'reuse-partial-out');
  const r2 = await quiet(() => TOOL.run([FIXTURE, R2, '--embed-stub', STUB, '--reuse', PART]));
  const want2 = dropped.reduce((n, q) => n + q.length, 0);
  expect(`(j2) partial reuse: exit 0, passages REUSED, queries reused ${kept.length}/${full.f.queries.length}`, r2.r === 0 && r2.lines.some((l) => /passages REUSED/.test(l)) && r2.lines.some((l) => l.includes(`queries reused ${kept.length}/${full.f.queries.length}`)), r2.lines.join(' / '));
  expect(`(j2) partial reuse: ONE request with exactly the ${dropped.length} missing questions (${want2} chars), neurons = their estimate`,
    logNum(r2.lines, 'requests=') === 1 && logNum(r2.lines, 'chars=') === want2 && logNum(r2.lines, 'neurons~') === E.estimateNeurons(want2).neurons, r2.lines.filter((l) => /embedded:/.test(l)).join(''));
  expect('(j2) partial reuse: the budget line estimates only the missing texts', r2.lines.some((l) => l.startsWith(`budget: model=${EMBED.model} texts=${dropped.length} chars=${want2} `)));
  expect('(j2) partial reuse: the freshly embedded vectors equal the first run\'s; every query present', sameQ(qmap(R2), full));

  // R3: --no-network with something missing -> fail closed (exit 4), nothing written
  const R3 = path.join(tmp, 'reuse-nonet-missing');
  const r3 = await quiet(() => TOOL.run([FIXTURE, R3, '--reuse', PART, '--no-network']));
  expect(`(j2) --no-network with ${dropped.length} query vectors missing -> exit 4, nothing written, counts printed`, r3.r === 4 && none(R3) && r3.lines.some((l) => l.includes(`0 passages and ${dropped.length} queries would need embedding`)), r3.lines.join(' / '));

  // R4: a changed index (one invented passage edited) -> passages are NOT reused; --no-network fails closed
  const fx2 = JSON.parse(JSON.stringify(fxSource));
  fx2.books[0].notes[5].text += ' Invented edit for the reuse check.';
  const FX2 = path.join(tmp, 'fixture-edited.json');
  fs.writeFileSync(FX2, JSON.stringify(fx2));
  const r4 = await quiet(() => TOOL.run([FX2, path.join(tmp, 'reuse-edited'), '--embed-stub', STUB, '--reuse', DATA]));
  expect('(j2) edited index: passages re-embedded (not reused), queries still reused, exit 0', r4.r === 0 && r4.lines.some((l) => /passages need embedding/.test(l)) && logNum(r4.lines, 'requests=') === Math.ceil(IDX.passages.length / EMBED.batch), r4.lines.join(' / '));
  const r4b = await quiet(() => TOOL.run([FX2, path.join(tmp, 'reuse-edited-nonet'), '--reuse', DATA, '--no-network']));
  expect('(j2) edited index + --no-network -> exit 4, nothing written', r4b.r === 4 && none(path.join(tmp, 'reuse-edited-nonet')));

  // R5: reuse data of ANOTHER model -> nothing reused
  const FAKED = path.join(tmp, 'reuse-fake-model');
  await quiet(() => TOOL.run([FIXTURE, FAKED, '--offline-fake']));
  const r5 = await quiet(() => TOOL.run([FIXTURE, path.join(tmp, 'reuse-other-model'), '--embed-stub', STUB, '--reuse', FAKED]));
  expect('(j2) reuse dir of another model (fake-hash) -> passages and queries all re-embedded', r5.r === 0 && r5.lines.some((l) => /model differs/.test(l) && /need embedding/.test(l) && /queries reused 0\//.test(l)), r5.lines.join(' / '));

  // R6: usage
  const r6 = await quiet(() => TOOL.run([FIXTURE, path.join(tmp, 'reuse-usage'), '--no-network']));
  const r6b = await quiet(() => TOOL.run([FIXTURE, path.join(tmp, 'reuse-usage2')]));
  expect('(j2) --no-network without --reuse -> usage exit 2; no mode and no --no-network -> usage exit 2', r6.r === 2 && r6b.r === 2);
  expect('(j2) --reuse logs hold counts only (no fixture passage text)', ![r1, r2, r3, r4, r5].some((x) => x.lines.some((l) => fxTexts.some((t) => t.length >= 20 && l.includes(t)))));
}

// ---------------------------------------------------------------- (k) privacy ----------------------------------------------------
{
  let real = null;
  try { real = JSON.parse(fs.readFileSync(REAL_NOTES, 'utf8')); } catch (_) { real = null; }
  if (!real) skip('(k) privacy on the real notes', 'private notes file absent');
  else {
    const sentences = [];
    for (const b of real.books) for (const n of b.notes) {
      if (n.kind !== 'quote' || typeof n.text !== 'string') continue;
      for (const s of n.text.split(/(?<=[.!?])\s+/)) { const t = s.trim(); if (t.length >= 90 && t.length <= 260 && t.split(/\s+/).length >= 14) sentences.push(t); }
    }
    const pick = [];
    const stride = Math.max(1, Math.floor(sentences.length / 5));
    for (let i = 0; i < sentences.length && pick.length < 5; i += stride) pick.push(sentences[i]);
    expect('(k) five long real sentences chosen (read only)', pick.length === 5);
    const list = (spawnSync('git', ['-C', ROOT, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).stdout || '').split('\0').filter(Boolean);
    const leaks = list.filter((f) => { const p = path.join(ROOT, f); return fs.existsSync(p) && fs.statSync(p).isFile() && pick.some((s) => fs.readFileSync(p, 'utf8').includes(s)); });
    expect(`(k) none of the 5 in any tracked or unignored file (${list.length} scanned; fixtures, stub and checks included)`, leaks.length === 0, leaks.join(','));
    const rd = path.join(tmp, 'real-fake');
    const tr = await quiet(() => TOOL.run([REAL_NOTES, rd, '--offline-fake']));
    expect('(k) deploy tool on the real notes (--offline-fake, no network) exits 0', tr.r === 0, tr.lines.join(' / '));
    const realIdx = fs.existsSync(path.join(rd, R.DATA_FILES.index)) ? JSON.parse(fs.readFileSync(path.join(rd, R.DATA_FILES.index), 'utf8')) : { passages: [] };
    const longs = realIdx.passages.map((p) => p.text).filter((t) => t.length >= 40);
    expect(`(k) the tool's log on the real notes holds no passage (${longs.length} checked) and none of the 5 sentences`, !tr.lines.some((l) => pick.some((s) => l.includes(s)) || longs.some((t) => l.includes(t))));
    const poolJson = fs.existsSync(path.join(rd, R.DATA_FILES.suggestions)) ? fs.readFileSync(path.join(rd, R.DATA_FILES.suggestions), 'utf8') : '';
    expect('(k) the real pool file holds questions only (no passage >= 40 chars, none of the 5 sentences)', poolJson && !longs.some((t) => poolJson.includes(t)) && !pick.some((s) => poolJson.includes(s)));
    const siteLeaks = [];
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    for (const dir of [ST_DATA, ST_PLAIN, ST_EMBED]) {
      if (!fs.existsSync(path.join(dir, 'site'))) continue;
      for (const f of walk(path.join(dir, 'site'))) if (/\.(html?|m?js|css|json|txt|md|xml|svg)$/i.test(f) && pick.some((s) => fs.readFileSync(f, 'utf8').includes(s))) siteLeaks.push(path.relative(tmp, f));
    }
    expect('(k) none of the 5 under any staged site/', siteLeaks.length === 0, siteLeaks.join(','));
  }
}

fs.rmSync(tmp, { recursive: true, force: true });   // only the temp dir this check created
console.log(failures.length ? `FAIL t737u-zp-chat-semantic (${failures.length} failing, ${pass} passing)` : `PASS t737u-zp-chat-semantic (${pass} checks)`);
process.exit(failures.length ? 1 : 0);
