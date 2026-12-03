#!/usr/bin/env node
// tools/zp-chat-deploy-data.mjs (t737u) — builds ALL private chat data at deploy time into <out-dir> (never committed):
//   notes-index.json   (tools/build-zp-notes-index.mjs buildIndex, same code)
//   notes-vectors.bin  (every passage embedded with EMBED.model, packed int8: shared/zp-chat-embed.js format)
//   calibration.json   ({model, dims, minCosine, offTopicMax, topicalMin, overlap, counts}; probes: shared/zp-chat-calibration-probes.js)
//   suggestions.json   ({generatedAt, model, kinds, pool:[{q, kind, topic, hits}]}: questions only, each VERIFIED against the
//                       notes with the same hybridSearch the function uses; rules in shared/zp-chat-suggest.js)
//   query-vectors.json ({model, dims, queries:[q...], packed:<base64 packVectors>}: the vectors of every probe, check question
//                       and pool candidate, so checks/t737u-zp-chat-real.mjs runs on the real data with NO network; never staged)
//
// Usage:
//   ZP_EMBED_TOKEN=<secret> node tools/zp-chat-deploy-data.mjs <books.clean.json> <out-dir> --embed-url https://<preview>/api/zp-embed [--budget-neurons N]
//   node tools/zp-chat-deploy-data.mjs <books> <out-dir> --offline-fake          (deterministic hash vectors, no network; the
//        calibration is marked model 'fake-hash' so the function ignores it -> BM25 only. For tests / dry runs.)
//   node tools/zp-chat-deploy-data.mjs <books> <out-dir> --embed-stub <module.mjs>   (module: export default async (texts) => vectors;
//        optional export const model. Tests.)
// The token is read from env ZP_EMBED_TOKEN only (never argv), sent only as the EMBED_API.tokenHeader header, never printed.
// Budget guard: estimate = chars / EMBED.charsPerToken tokens x EMBED.neuronsPerMInputTokens; refuses to start when the
// estimate is above --budget-neurons (default EMBED.defaultBudgetNeurons). Prints counts, ids and numbers only: no note text.
// <out-dir> may exist, but none of the five output files may (nothing is overwritten or deleted).
// t737u FIX 2 (do not re-spend neurons):
//   --reuse <dir>   <dir> holds a previous run (notes-index.json + notes-vectors.bin [+ query-vectors.json]). When the
//                   previous index is IDENTICAL to the freshly built one (same passages, ids, order, books) and the vectors'
//                   idsHash / count / dims and the previous model (calibration.json + query-vectors.json) match this run's
//                   model, the passages are NOT re-embedded (the .bin is copied byte for byte). Every query already in
//                   query-vectors.json is reused; only the missing probes / check questions / candidates are embedded.
//                   Anything that does not match is re-embedded (reported), never silently mixed.
//   --no-network    never call the embedder. Needs --reuse; no embed mode needed (the model is the reused one). Fails
//                   closed (exit 4, nothing written) when ANY text would need embedding. Used to regenerate calibration.json
//                   and suggestions.json after a rule change with zero neurons.
// "embedded: ... neurons~N" is what this run actually sent (0 when everything was reused).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const imp = (rel) => import(pathToFileURL(path.join(HERE, '..', rel)).href);
const { buildIndex } = await import(pathToFileURL(path.join(HERE, 'build-zp-notes-index.mjs')).href);
const { EMBED, EMBED_API, packVectors, unpackVectors, vectorAt, idsHash, cosineAll, estimateNeurons, fakeEmbed, base64FromBytes, bytesFromBase64 } = await imp('shared/zp-chat-embed.js');
const { tokenize, hybridSearch, semanticFloor, deriveMinCosine, DATA_FILES } = await imp('shared/zp-chat-retrieval.js');
const { SUGGEST, mineTopics, buildCandidates, verifyCandidate } = await imp('shared/zp-chat-suggest.js');
const { TOPICAL_PROBES, OFF_TOPIC_PROBES, CHECK_QUESTIONS, NAMED_CHECK_QUESTIONS } = await imp('shared/zp-chat-calibration-probes.js');
const { matchSetAnswer } = await imp('shared/zp-chat-setanswers.js');

export const FAKE_MODEL = 'fake-hash';
const RETRY = Object.freeze({ attempts: 4, baseMs: 1000 });

// The text embedded for a passage: its book and author first (so "What is <book> about?" has meaning too), then the note.
export function passageEmbedText(p, book) {
  const skip = SUGGEST.skipBooks.includes(p.bookId);
  const head = !book || skip ? '' : book.author ? `${book.title} by ${book.author}: ` : `${book.title}: `;
  return (head + p.text).slice(0, EMBED.maxTextChars);
}

function parseArgs(argv) {
  const o = { pos: [], embedUrl: null, fake: false, stub: null, budget: EMBED.defaultBudgetNeurons, reuse: null, noNetwork: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--embed-url') o.embedUrl = argv[++i];
    else if (a === '--reuse') o.reuse = argv[++i];
    else if (a === '--no-network') o.noNetwork = true;
    else if (a === '--offline-fake') o.fake = true;
    else if (a === '--embed-stub') o.stub = argv[++i];
    else if (a === '--budget-neurons') o.budget = Number(argv[++i]);
    else o.pos.push(a);
  }
  return o;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// FIX 2: read a previous run from <dir>. Returns {index, bin, vectors, model, queries: Map(q -> Float32Array)}; every
// piece is null / empty when absent or unreadable (the caller then re-embeds that piece). Prints nothing.
export function readReuse(dir) {
  const p = (f) => path.join(dir, f);
  const json = (f) => { try { return JSON.parse(fs.readFileSync(p(f), 'utf8')); } catch (_) { return null; } };
  const index = json(DATA_FILES.index);
  let bin = null;
  try { bin = new Uint8Array(fs.readFileSync(p(DATA_FILES.vectorsBin))); } catch (_) { bin = null; }
  const vectors = bin ? unpackVectors(bin) : null;
  const cal = json(DATA_FILES.calibration);
  const qf = json(DATA_FILES.queryVectors);
  const queries = new Map();
  let qModel = null;
  if (qf && Array.isArray(qf.queries) && typeof qf.packed === 'string') {
    const qp = unpackVectors(bytesFromBase64(qf.packed));
    if (qp && qp.count === qf.queries.length && qp.dims === EMBED.dims) {
      qModel = qf.model;
      qf.queries.forEach((q, k) => queries.set(q, vectorAt(qp, k)));
    }
  }
  // the model of the reused data: calibration.json and query-vectors.json must agree when both exist
  const models = [cal?.model, qModel].filter((m) => typeof m === 'string');
  const model = models.length && models.every((m) => m === models[0]) ? models[0] : null;
  return { index, bin, vectors, model, queries: model === null ? new Map() : queries };
}

// FIX 2: may the reused passage vectors stand in for embedding this index? Same index JSON (ids, order, text, books ->
// same embed texts), vectors bound to it (count + idsHash), THE dims, and the same model as this run.
// Returns '' when reusable, else the first reason it is not (printed; never note text).
export function passagesReuseBlocker(reuse, index, model) {
  if (!reuse) return 'no reuse dir';
  if (reuse.model !== model) return 'model differs/absent';
  if (!reuse.index) return 'no readable index';
  if (!reuse.vectors) return 'no readable vectors';
  const v = reuse.vectors;
  if (v.dims !== EMBED.dims) return 'dims differ';
  if (v.count !== index.passages.length) return 'count differs';
  if (v.idsHash !== idsHashOf(index)) return 'idsHash differs';
  if (JSON.stringify(reuse.index) !== JSON.stringify(index)) return 'index content differs';
  return '';
}
export const passagesReusable = (reuse, index, model) => passagesReuseBlocker(reuse, index, model) === '';
const idsHashOf = (index) => idsHash(index.passages.map((p) => p.id));

function urlEmbedder(url, token, fetchImpl = globalThis.fetch) {
  return async (texts) => {
    let last = 'none';
    for (let k = 0; k < RETRY.attempts; k++) {
      if (k) await sleep(RETRY.baseMs * 2 ** (k - 1));
      let res;
      try {
        res = await fetchImpl(url, {
          method: EMBED_API.method,
          headers: { 'content-type': 'application/json', [EMBED_API.tokenHeader]: token },
          body: JSON.stringify({ texts }),
        });
      } catch (_) { last = 'network'; continue; }
      if (res.status === 429 || res.status >= 500) { last = 'http-' + res.status; continue; }
      if (res.status !== 200) throw new Error(`embed endpoint answered http-${res.status} (404 = token missing/wrong or endpoint not staged)`);
      const body = await res.json();
      if (!body || body.ok !== true || !Array.isArray(body.vectors)) throw new Error('embed endpoint: malformed reply');
      return body.vectors;
    }
    throw new Error(`embed endpoint failed after ${RETRY.attempts} tries (${last})`);
  };
}

export async function run(argv, { log = console.log, env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const o = parseArgs(argv);
  const [src, outDir] = o.pos;
  const modes = [Boolean(o.embedUrl), o.fake, Boolean(o.stub)].filter(Boolean).length;
  // FIX 2: --no-network needs --reuse and may run without an embed mode (the model is then the reused one)
  const modesOk = modes === 1 || (modes === 0 && o.noNetwork);
  if (!src || !outDir || !modesOk || (o.noNetwork && !o.reuse) || (argv.includes('--reuse') && !o.reuse) || !Number.isFinite(o.budget)) {
    log('usage: zp-chat-deploy-data.mjs <books.clean.json> <out-dir> (--embed-url <url> | --offline-fake | --embed-stub <module>) [--budget-neurons N] [--reuse <dir>] | <books> <out-dir> --reuse <dir> --no-network');
    return 2;
  }
  const outs = [DATA_FILES.index, DATA_FILES.vectorsBin, DATA_FILES.calibration, DATA_FILES.suggestions, DATA_FILES.queryVectors].map((f) => path.join(outDir, f));
  const exists = outs.filter((f) => fs.existsSync(f));
  if (exists.length) { log(`FAIL output file(s) already exist in out-dir (nothing is overwritten): ${exists.map((f) => path.basename(f)).join(', ')}`); return 2; }
  const reuse = o.reuse ? readReuse(o.reuse) : null;

  let embedBatch;
  let model;
  if (o.embedUrl) {
    const token = env[EMBED_API.tokenEnv];
    if (typeof token !== 'string' || !token) { log(`FAIL env ${EMBED_API.tokenEnv} is not set (the token is read from env only)`); return 2; }
    embedBatch = urlEmbedder(o.embedUrl, token, fetchImpl);
    model = EMBED.model;
  } else if (o.stub) {
    const m = await import(pathToFileURL(path.resolve(o.stub)).href);
    embedBatch = m.default;
    model = typeof m.model === 'string' ? m.model : 'stub';
  } else if (o.fake) {
    embedBatch = async (texts) => texts.map((t) => fakeEmbed(t, { dims: EMBED.dims, tokenize }));
    model = FAKE_MODEL;
  } else {
    model = reuse.model;
    if (typeof model !== 'string') { log(`FAIL --no-network: no usable model in ${DATA_FILES.calibration} / ${DATA_FILES.queryVectors} of the reuse dir (missing or disagreeing)`); return 4; }
  }
  if (o.noNetwork) embedBatch = async () => { throw new Error('--no-network: the embedder must not be called'); };

  // (a) index
  const { index, counts } = buildIndex(JSON.parse(fs.readFileSync(src, 'utf8')));
  const bookById = new Map(index.books.map((b) => [b.id, b]));
  const passageTexts = index.passages.map((p) => passageEmbedText(p, bookById.get(p.bookId)));
  log(`index: books=${index.books.length} passages=${counts.passages} journalExcluded=${counts.journalExcluded}`);

  // candidates first (no vectors needed), so the budget estimate covers the whole run
  const topics = mineTopics(index, tokenize);
  const candidates = buildCandidates(index, topics);
  const checkQs = [...CHECK_QUESTIONS.map((c) => c.q), ...NAMED_CHECK_QUESTIONS.map((c) => c.q)];
  const queries = [...new Set([...TOPICAL_PROBES, ...OFF_TOPIC_PROBES, ...checkQs, ...candidates.map((c) => c.q)])];

  // FIX 2: what is reused, what still needs the embedder (the estimate and the budget cover ONLY the latter)
  const reuseBlocker = passagesReuseBlocker(reuse, index, model);
  const reusePassages = reuseBlocker === '';
  const qvecs = new Map();   // query text -> vector (reused or embedded once)
  if (reuse && reuse.model === model) for (const q of queries) if (reuse.queries.has(q)) qvecs.set(q, reuse.queries.get(q));
  if (reuse) log(`reuse: dir model ${reuse.model === model ? 'matches' : 'differs/absent'}; passages ${reusePassages ? 'REUSED (' + reuse.vectors.count + ')' : 'need embedding (' + reuseBlocker + ')'}; queries reused ${qvecs.size}/${queries.length}`);
  const todoPassages = reusePassages ? [] : passageTexts;
  const todoQueries = queries.filter((q) => !qvecs.has(q));
  if (o.noNetwork && (todoPassages.length || todoQueries.length)) {
    log(`FAIL --no-network: ${todoPassages.length} passages and ${todoQueries.length} queries would need embedding; nothing written (run once with --embed-url and --reuse to embed only these)`);
    return 4;
  }
  const chars = todoPassages.reduce((n, t) => n + t.length, 0) + todoQueries.reduce((n, t) => n + t.length, 0);
  const est = estimateNeurons(chars);
  log(`budget: model=${model} texts=${todoPassages.length + todoQueries.length} chars=${chars} estTokens=${est.tokens} estNeurons=${est.neurons} budget=${o.budget} freePerDay=${EMBED.freeNeuronsPerDay} price=${EMBED.neuronsPerMInputTokens}/M-tokens`);
  if (est.neurons > o.budget) { log(`FAIL estimate ${est.neurons} neurons is over the budget ${o.budget}; nothing was embedded`); return 3; }

  let sentChars = 0;
  let requests = 0;
  async function embedAll(texts) {
    const out = [];
    for (let i = 0; i < texts.length; i += EMBED.batch) {
      const batch = texts.slice(i, i + EMBED.batch).map((t) => t.slice(0, EMBED.maxTextChars));
      const vecs = await embedBatch(batch);
      requests++;
      sentChars += batch.reduce((n, t) => n + t.length, 0);
      if (!Array.isArray(vecs) || vecs.length !== batch.length || vecs.some((v) => !Array.isArray(v) || v.length !== EMBED.dims)) {
        throw new Error(`embedder returned the wrong shape for batch ${i / EMBED.batch} (want ${batch.length} x ${EMBED.dims})`);
      }
      out.push(...vecs);
    }
    return out;
  }

  // (b) + (c) passages -> packed int8 (FIX 2: or the reused .bin, byte for byte)
  const bin = reusePassages ? reuse.bin : packVectors(await embedAll(passageTexts), { ids: index.passages.map((p) => p.id) });
  const vectors = unpackVectors(bin);
  if (!vectors) throw new Error('pack/unpack failed');
  log(`vectors: count=${vectors.count} dims=${vectors.dims} bytes=${bin.length}${reusePassages ? ' (reused)' : ''}`);

  // (d) calibration
  const embedQueries = async (list) => { const todo = [...new Set(list)].filter((q) => !qvecs.has(q)); const vs = await embedAll(todo); todo.forEach((q, k) => qvecs.set(q, vs[k])); return list.map((q) => qvecs.get(q)); };
  await embedQueries(todoQueries);   // FIX 2: every missing query in as few batches as possible (none when all are reused)
  const best = async (list) => (await embedQueries(list)).map((q) => { const c = cosineAll(q, vectors); let m = -1; for (const x of c) if (x > m) m = x; return m; });
  const offBest = await best(OFF_TOPIC_PROBES);
  const topBest = await best(TOPICAL_PROBES);
  await embedQueries(checkQs);
  const d = deriveMinCosine(offBest, topBest);
  const calibration = {
    model, dims: EMBED.dims, minCosine: d ? d.minCosine : null, offTopicMax: d ? d.offTopicMax : null, topicalMin: d ? d.topicalMin : null,
    overlap: d ? d.overlap : null, counts: { offTopic: offBest.length, topical: topBest.length, topicalMissed: d ? d.missedTopical : null },
    generatedAt: new Date().toISOString(),
  };
  const r4 = (x) => (typeof x === 'number' ? x.toFixed(4) : String(x));
  log(`calibration: minCosine=${r4(calibration.minCosine)} offTopicMax=${r4(calibration.offTopicMax)} topicalMin=${r4(calibration.topicalMin)} overlap=${calibration.overlap} topicalMissed=${calibration.counts.topicalMissed}/${topBest.length}`);
  const floor = semanticFloor(calibration);
  if (floor === null) log(`calibration: semantic OFF for this data (model ${model} is not ${EMBED.model} or no floor) -> pool verified with BM25 only`);

  // (e) suggestion pool: every candidate through the function's own retrieval
  const cq = await embedQueries(candidates.map((c) => c.q));
  const idxOf = new Map(index.passages.map((p, i) => [p.id, i]));
  const pool = [];
  const reasons = {};
  candidates.forEach((c, k) => {
    const queryVec = Float32Array.from(cq[k]);
    const result = hybridSearch(index, c.q, { queryVec, vectors, minCosine: floor });
    const cos = floor !== null ? cosineAll(queryVec, vectors) : null;
    const v = verifyCandidate(c, result, {
      stemsOf: topics.stemsOf,
      isSetAnswer: (q) => matchSetAnswer(q, { index }) !== null,
      cosOf: cos ? (id) => cos[idxOf.get(id)] : undefined,
      minCos: floor === null ? undefined : floor,
    });
    reasons[`${c.kind}:${v.reason}`] = (reasons[`${c.kind}:${v.reason}`] || 0) + 1;
    if (v.ok) pool.push({ q: c.q, kind: c.kind, topic: c.topic, hits: v.hits });
  });
  const kinds = {};
  for (const p of pool) kinds[p.kind] = (kinds[p.kind] || 0) + 1;
  const suggestions = { generatedAt: new Date().toISOString(), model, kinds, pool };
  log(`suggestions: candidates=${candidates.length} pool=${pool.length} kinds=${JSON.stringify(kinds)} outcomes=${JSON.stringify(reasons)}`);
  if (pool.length < SUGGEST.poolMin) log(`WARN pool ${pool.length} is under SUGGEST.poolMin ${SUGGEST.poolMin} (nothing hand-added)`);

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outs[0], JSON.stringify(index));
  fs.writeFileSync(outs[1], bin);
  fs.writeFileSync(outs[2], JSON.stringify(calibration, null, 1));
  fs.writeFileSync(outs[3], JSON.stringify(suggestions, null, 1));
  const qlist = queries.filter((q) => qvecs.has(q));   // this run's queries only (reused + embedded)
  fs.writeFileSync(outs[4], JSON.stringify({ model, dims: EMBED.dims, queries: qlist, packed: base64FromBytes(packVectors(qlist.map((q) => qvecs.get(q)), { ids: qlist })) }));
  const used = estimateNeurons(sentChars);
  log(`embedded: requests=${requests} chars=${sentChars} tokens~${used.tokens} neurons~${used.neurons} (of ${EMBED.freeNeuronsPerDay}/day free; reused passages ${reusePassages ? vectors.count : 0}, reused queries ${queries.length - todoQueries.length})`);
  log(`wrote ${outs.map((f) => path.basename(f)).join(', ')}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(`FAIL ${String(e && e.message).split('\n')[0]}`); process.exit(1); });
}
