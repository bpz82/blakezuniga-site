#!/usr/bin/env node
// tools/zp-chat-deploy-data.mjs (t737u) — builds ALL private chat data at deploy time into <out-dir> (never committed):
//   notes-index.json   (tools/build-zp-notes-index.mjs buildIndex, same code)
//   notes-vectors.bin  (every passage embedded with EMBED.model, packed int8: shared/zp-chat-embed.js format)
//   calibration.json   ({model, dims, minCosine, offTopicMax, topicalMin, overlap, counts}; probes: shared/zp-chat-calibration-probes.js)
//   suggestions.json   ({generatedAt, model, kinds, pool:[{q, kind, topic, hits}]}: questions only, each VERIFIED against the
//                       notes with the same hybridSearch the function uses; rules in shared/zp-chat-suggest.js)
//   query-vectors.json ({model, dims, queries:[q...], packed:<base64 packVectors>}: the vectors of every probe, check question,
//                       eval question (t754u, tools/zp-chat-eval-questions.mjs) and pool candidate, so checks/t737u-zp-chat-real.mjs runs on the real data with NO network; never staged)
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
// t756u (library exclusions, shared/zp-library-exclusions.js; buildIndex drops those books, the data is FILTERED not rebuilt):
//   SUBSET reuse    when the new index is not identical but EVERY new passage id exists in the previous index (and the previous
//                   vectors are bound to the previous index, same model and dims), notes-vectors.bin is built by SELECTING the
//                   stored rows (byte for byte, in the new order; new header count + idsHash). A passage whose text or embed text
//                   changed is embedded (reported), never silently mixed. Any new id the previous index lacks: not a subset,
//                   the old behaviour (embed everything).
//   --skip-unstored-candidates  (only with --no-network) drop pool candidates whose vector is not stored instead of failing (reported).
//   --no-eval-queries  skip the eval questions for this run (nothing else changes; embed their vectors later with --reuse).
//   GUARD (exit 5, nothing written): no pool or calibration question may name an excluded title or a person who has no kept book.
// t759u (the anchor rule, shared/zp-chat-retrieval.js deriveAnchorRule; the guard, shared/zp-chat-guard.js):
//   anchors.bin          packed int8 vectors of the topical probes, then the OFF-TOPIC probes the guard lets through
//                        (bound to the probe texts by idsHash; calibration.json holds the same count and hash)
//   calibration.json     also holds minCosine (the fitted passage floor), anchorMargin (0), topicalKeep (0.95), the anchor
//                        record and the counts. Probes are leave-one-out (a probe never anchors itself).
//   --skip-unstored-candidates also skips (and lists) a NAMED / CHECK question with no stored vector (the Seneca time
//                        question until WEBSITE embeds it); it is never a calibration anchor or a pool candidate.
//   Query vectors go through the stored int8 form before any cosine, and report fields are rounded to 1e-6, so a fresh
//   embed and a --reuse run write the same calibration.json (checks/t754u-zp-chat-eval-tool.mjs row (b)).
// "embedded: ... neurons~N" is what this run actually sent (0 when everything was reused).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const imp = (rel) => import(pathToFileURL(path.join(HERE, '..', rel)).href);
const { buildIndex, exclusionReport } = await import(pathToFileURL(path.join(HERE, 'build-zp-notes-index.mjs')).href);
const { ZP_EXCLUDED_BOOKS, normalizeTitle } = await imp('shared/zp-library-exclusions.js');
const { EMBED, EMBED_API, packVectors, unpackVectors, vectorAt, idsHash, cosineAll, estimateNeurons, fakeEmbed, base64FromBytes, bytesFromBase64 } = await imp('shared/zp-chat-embed.js');
const { tokenize, hybridSearch, semanticFloor, deriveAnchorRule, anchorsBound, DATA_FILES, HYBRID: HYB } = await imp('shared/zp-chat-retrieval.js');
const { guardReason } = await imp('shared/zp-chat-guard.js');
const { SUGGEST, mineTopics, buildCandidates, verifyCandidate } = await imp('shared/zp-chat-suggest.js');
const { TOPICAL_PROBES, OFF_TOPIC_PROBES, CHECK_QUESTIONS, NAMED_CHECK_QUESTIONS } = await imp('shared/zp-chat-calibration-probes.js');
const { matchSetAnswer } = await imp('shared/zp-chat-setanswers.js');
const { loadEvalQuestions } = await imp('tools/zp-chat-eval-questions.mjs');

export const FAKE_MODEL = 'fake-hash';
const RETRY = Object.freeze({ attempts: 4, baseMs: 1000 });

// The text embedded for a passage: its book and author first (so "What is <book> about?" has meaning too), then the note.
export function passageEmbedText(p, book) {
  const skip = SUGGEST.skipBooks.includes(p.bookId);
  const head = !book || skip ? '' : book.author ? `${book.title} by ${book.author}: ` : `${book.title}: `;
  return (head + p.text).slice(0, EMBED.maxTextChars);
}

function parseArgs(argv) {
  const o = { pos: [], embedUrl: null, fake: false, stub: null, budget: EMBED.defaultBudgetNeurons, reuse: null, noNetwork: false, noEval: false, skipUnstored: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--embed-url') o.embedUrl = argv[++i];
    else if (a === '--reuse') o.reuse = argv[++i];
    else if (a === '--no-network') o.noNetwork = true;
    else if (a === '--no-eval-queries') o.noEval = true;
    else if (a === '--skip-unstored-candidates') o.skipUnstored = true;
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

// t756u: may the stored rows be SELECTED for this (smaller) index? Returns {ok:false, reason} or
// {ok:true, rows:[previous row index, or -1 when the passage text / embed text changed], selected, changed}.
export function subsetReusePlan(reuse, index, model) {
  const no = (reason) => ({ ok: false, reason });
  if (!reuse) return no('no reuse dir');
  if (reuse.model !== model) return no('model differs/absent');
  if (!reuse.index || !Array.isArray(reuse.index.passages)) return no('no readable index');
  if (!reuse.vectors || !reuse.bin) return no('no readable vectors');
  const v = reuse.vectors;
  if (v.dims !== EMBED.dims) return no('dims differ');
  if (v.count !== reuse.index.passages.length) return no('previous vectors not bound to previous index (count)');
  if (v.idsHash !== idsHashOf(reuse.index)) return no('previous vectors not bound to previous index (idsHash)');
  const at = new Map(reuse.index.passages.map((p, k) => [p.id, k]));
  const prevBook = new Map((reuse.index.books || []).map((b) => [b.id, b]));
  const newBook = new Map(index.books.map((b) => [b.id, b]));
  const missing = index.passages.filter((p) => !at.has(p.id)).length;
  if (missing) return no(`not a subset: ${missing} passage id(s) are not in the previous index`);
  // same size (all ids present) = an EDITED index, not a smaller one: the old behaviour (embed all) applies
  if (index.passages.length >= reuse.index.passages.length) return no('not a smaller passage set (edited index)');
  const rows = index.passages.map((p) => {
    const k = at.get(p.id);
    const q = reuse.index.passages[k];
    const same = q.text === p.text && passageEmbedText(q, prevBook.get(q.bookId)) === passageEmbedText(p, newBook.get(p.bookId));
    return same ? k : -1;
  });
  const changed = rows.filter((k) => k < 0).length;
  return { ok: true, rows, selected: rows.length - changed, changed };
}

// the new .bin: stored rows byte for byte (previous bin `prev`); rows[k] < 0 takes the next packed row of `fresh` (vectors embedded now)
export function assembleSubsetBin(prev, rows, fresh, ids) {
  const HEADER = 16;
  const dims = new DataView(prev.buffer, prev.byteOffset, prev.byteLength).getUint16(6, true);
  const rec = 4 + dims;
  const out = new Uint8Array(HEADER + rows.length * rec);
  out.set(prev.subarray(0, HEADER), 0);
  const dv = new DataView(out.buffer);
  dv.setUint32(8, rows.length, true);
  dv.setUint32(12, idsHash(ids), true);
  let f = 0;
  rows.forEach((k, i) => {
    if (k >= 0) out.set(prev.subarray(HEADER + k * rec, HEADER + (k + 1) * rec), HEADER + i * rec);
    else { const one = packVectors([fresh[f++]], { ids: [] }); out.set(one.subarray(HEADER, HEADER + rec), HEADER + i * rec); }
  });
  return out;
}

// t756u guard: the phrases no generated question may contain: every excluded rule phrase, every removed title, every
// removed / rule-named person who has NO kept book (full name, and the surname when it is >= 5 letters).
export function exclusionGuardTerms(removedBooks, keptBooks) {
  const keptAuthors = new Set(keptBooks.map((b) => normalizeTitle(b.author)).filter(Boolean));
  const terms = new Set();
  for (const r of ZP_EXCLUDED_BOOKS) for (const ph of [...r.startsWith, ...r.contains]) terms.add(ph);
  const people = [];
  for (const b of removedBooks) { terms.add(normalizeTitle(b.title)); if (b.author) people.push(b.author); }
  for (const r of ZP_EXCLUDED_BOOKS) people.push(...r.names);
  for (const name of people) {
    const n = normalizeTitle(name);
    if (!n || keptAuthors.has(n)) continue;
    terms.add(n);
    const last = n.split(' ').pop();
    if (last.length >= 5) terms.add(last);
  }
  terms.delete('');
  return [...terms];
}
// questions that contain a guard term as whole words: [{q, term}]
export function guardViolations(questions, terms) {
  const out = [];
  for (const q of questions) {
    const n = ` ${normalizeTitle(q)} `;
    const term = terms.find((t) => n.includes(` ${t} `));
    if (term) out.push({ q, term });
  }
  return out;
}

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

export async function run(argv, { log = console.log, env = process.env, fetchImpl = globalThis.fetch, evalDir = undefined } = {}) {
  const o = parseArgs(argv);
  const [src, outDir] = o.pos;
  const modes = [Boolean(o.embedUrl), o.fake, Boolean(o.stub)].filter(Boolean).length;
  // FIX 2: --no-network needs --reuse and may run without an embed mode (the model is then the reused one)
  const modesOk = modes === 1 || (modes === 0 && o.noNetwork);
  if (!src || !outDir || !modesOk || (o.noNetwork && !o.reuse) || (o.skipUnstored && !o.noNetwork) || (argv.includes('--reuse') && !o.reuse) || !Number.isFinite(o.budget)) {
    log('usage: zp-chat-deploy-data.mjs <books.clean.json> <out-dir> (--embed-url <url> | --offline-fake | --embed-stub <module>) [--budget-neurons N] [--reuse <dir>] | <books> <out-dir> --reuse <dir> --no-network');
    return 2;
  }
  const outs = [DATA_FILES.index, DATA_FILES.vectorsBin, DATA_FILES.calibration, DATA_FILES.suggestions, DATA_FILES.queryVectors, DATA_FILES.anchorsBin].map((f) => path.join(outDir, f));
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
  for (const l of exclusionReport(counts.exclusion)) log(l);

  // candidates first (no vectors needed), so the budget estimate covers the whole run
  const topics = mineTopics(index, tokenize);
  let candidates = buildCandidates(index, topics);
  let checkQs = [...CHECK_QUESTIONS.map((c) => c.q), ...NAMED_CHECK_QUESTIONS.map((c) => c.q)];
  // t754u: the eval questions (checks/fixtures/zp-chat-eval) are embedded and stored too so checks/t754u-zp-chat-eval.mjs runs with
  // no network. They are ONLY stored: never a calibration probe (the floor comes from the two probe lists alone) and never the pool.
  const evalQs = o.noEval ? [] : (await loadEvalQuestions(evalDir)).map((r) => r.q);
  if (o.noEval) log('eval questions: SKIPPED (--no-eval-queries); embed them later with --reuse');
  let queries = [...new Set([...TOPICAL_PROBES, ...OFF_TOPIC_PROBES, ...checkQs, ...candidates.map((c) => c.q), ...evalQs])];

  // FIX 2: what is reused, what still needs the embedder (the estimate and the budget cover ONLY the latter)
  const reuseBlocker = passagesReuseBlocker(reuse, index, model);
  const reusePassages = reuseBlocker === '';
  const subset = reusePassages || !reuse ? null : subsetReusePlan(reuse, index, model);   // t756u
  const qvecs = new Map();   // query text -> vector (reused or embedded once)
  if (reuse && reuse.model === model) for (const q of queries) if (reuse.queries.has(q)) qvecs.set(q, reuse.queries.get(q));
  if (o.skipUnstored) {
    // t756u: with --no-network, pool candidates whose vector is not stored (mined topics shift when books leave) are DROPPED, not embedded
    const drop = candidates.filter((c) => !qvecs.has(c.q));
    candidates = candidates.filter((c) => qvecs.has(c.q));
    queries = queries.filter((q) => qvecs.has(q) || !drop.some((c) => c.q === q));
    log(`--skip-unstored-candidates: dropped ${drop.length} pool candidate(s) with no stored vector: ${drop.map((c) => JSON.stringify(c.q)).join(' | ')}`);
    // t759u: a NAMED / CHECK question with no stored vector (a new one, e.g. the Seneca time question) is skipped and listed,
    // never embedded silently. It is not a calibration anchor and never a pool candidate, so the rule does not change.
    const dropChecks = checkQs.filter((q) => !qvecs.has(q));
    checkQs = checkQs.filter((q) => qvecs.has(q));
    queries = queries.filter((q) => !dropChecks.includes(q));
    log(`--skip-unstored-candidates: skipped ${dropChecks.length} check question(s) with no stored vector (listed, not embedded): ${dropChecks.map((q) => JSON.stringify(q)).join(' | ')}`);
  }
  if (reuse) log(`reuse: dir model ${reuse.model === model ? 'matches' : 'differs/absent'}; passages ${reusePassages ? 'REUSED (' + reuse.vectors.count + ')' : subset && subset.ok ? 'SUBSET: ' + subset.selected + ' stored rows selected, ' + subset.changed + ' to re-embed (changed text)' : 'need embedding (' + reuseBlocker + '; subset: ' + (subset ? subset.reason : 'n/a') + ')'}; queries reused ${qvecs.size}/${queries.length}`);
  const todoPassages = reusePassages ? [] : subset && subset.ok ? passageTexts.filter((_, k) => subset.rows[k] < 0) : passageTexts;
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
  const ids = index.passages.map((p) => p.id);
  const bin = reusePassages ? reuse.bin
    : subset && subset.ok ? assembleSubsetBin(reuse.bin, subset.rows, await embedAll(todoPassages), ids)
    : packVectors(await embedAll(passageTexts), { ids });
  const vectors = unpackVectors(bin);
  if (!vectors) throw new Error('pack/unpack failed');
  log(`vectors: count=${vectors.count} dims=${vectors.dims} bytes=${bin.length}${reusePassages ? ' (reused)' : subset && subset.ok ? ` (subset: ${subset.selected} selected, ${subset.changed} embedded)` : ''}`);

  // (d) calibration
  // t759u: every query vector goes through the stored int8 form (pack -> unpack) BEFORE any cosine, so a fresh embed and a
  // --reuse run (which reads the stored int8 back) compute the same calibration, floor and pool to the last digit.
  const canonQuery = (v) => vectorAt(unpackVectors(packVectors([Float32Array.from(v)], { ids: [] })), 0);
  const embedQueries = async (list) => { const todo = [...new Set(list)].filter((q) => !qvecs.has(q)); const vs = await embedAll(todo); todo.forEach((q, k) => qvecs.set(q, canonQuery(vs[k]))); return list.map((q) => qvecs.get(q)); };
  await embedQueries(todoQueries);   // FIX 2: every missing query in as few batches as possible (none when all are reused)
  const best = async (list) => (await embedQueries(list)).map((q) => { const c = cosineAll(q, vectors); let m = -1; for (const x of c) if (x > m) m = x; return m; });
  // t759u: the ANCHORS are the topical probes plus the off-topic probes the GUARD lets through (a guarded probe never
  // reaches retrieval, so it must not shape the rule). Packed int8, bound to the probe texts by idsHash.
  const offGuard = OFF_TOPIC_PROBES.filter((q) => guardReason(q) === null);
  const topBest = await best(TOPICAL_PROBES);
  const offBest = await best(offGuard);
  await embedQueries(checkQs);
  const anchorTexts = [...TOPICAL_PROBES, ...offGuard];
  const anchorVecs = await embedQueries(anchorTexts);   // all stored: no network call with --no-network
  const anchorPacked = packVectors(anchorVecs, { ids: anchorTexts });
  const anchorsU = unpackVectors(anchorPacked);
  if (!anchorsU) throw new Error('anchor pack/unpack failed');
  const unit = (v) => { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1; return Float32Array.from(v, (x) => x / s); };
  const anchorAt = (k) => unit(vectorAt(anchorsU, k));
  const top = TOPICAL_PROBES.map((_, k) => anchorAt(k));
  const off = offGuard.map((_, k) => anchorAt(TOPICAL_PROBES.length + k));
  const rule = deriveAnchorRule({ top, off, topBest, offBest });
  const calibration = {
    model, dims: EMBED.dims, minCosine: rule.minCosine, anchorMargin: HYB.anchorMargin, topicalKeep: HYB.topicalKeep,
    anchors: { count: anchorsU.count, topical: TOPICAL_PROBES.length, off: offGuard.length, idsHash: anchorsU.idsHash },
    // report fields rounded like minCosine (1e-6): a fresh embed and a --reuse run agree to float noise (1e-7), never to the file
    offTopicMax: Math.round(Math.max(...offBest) * 1e6) / 1e6, topicalMin: Math.round(Math.min(...topBest) * 1e6) / 1e6, overlap: Math.max(...offBest) >= Math.min(...topBest),
    counts: {
      offTopic: OFF_TOPIC_PROBES.length, offTopicGuarded: OFF_TOPIC_PROBES.length - offGuard.length, offTopicAnchors: offGuard.length,
      topical: TOPICAL_PROBES.length, topicalAccepted: rule.topicalAccepted, topicalKept: rule.topicalKept, offKept: rule.offKept,
    },
    rule: 'nearest anchor: on-topic when the best cosine to a topical probe >= the best cosine to a guard-passed off-topic probe, and the best passage cosine >= minCosine (fitted: topicalKeep of the accepted topical probes keep it)',
    generatedAt: new Date().toISOString(),
  };
  const anchorsObj = { vectors: anchorsU, topical: TOPICAL_PROBES.length };
  log(`calibration: minCosine=${calibration.minCosine} anchors topical ${TOPICAL_PROBES.length} + off-topic ${offGuard.length} (guard removed ${OFF_TOPIC_PROBES.length - offGuard.length}) anchorMargin=${HYB.anchorMargin} topicalKeep=${HYB.topicalKeep}`);
  log(`calibration (LOO on probes): topical accepted ${rule.topicalAccepted}/${TOPICAL_PROBES.length}, kept at floor ${rule.topicalKept}; off-topic passing ${rule.offKept}/${offGuard.length}; anchor binding ${anchorsBound(anchorsObj, calibration) ? 'ok' : 'FAILED'}`);
  const floor = semanticFloor(calibration);
  if (floor === null) log(`calibration: semantic OFF for this data (model ${model} is not ${EMBED.model} or no floor) -> pool verified with BM25 only`);

  // (e) suggestion pool: every candidate through the function's own retrieval
  const cq = await embedQueries(candidates.map((c) => c.q));
  const idxOf = new Map(index.passages.map((p, i) => [p.id, i]));
  const pool = [];
  const reasons = {};
  candidates.forEach((c, k) => {
    const queryVec = Float32Array.from(cq[k]);
    const result = hybridSearch(index, c.q, { queryVec, vectors, minCosine: floor, anchors: floor === null ? null : anchorsObj });
    const cos = floor !== null ? cosineAll(queryVec, vectors) : null;
    const v = verifyCandidate(c, result, {
      stemsOf: topics.stemsOf,
      isSetAnswer: (q) => matchSetAnswer(q, { index }) !== null,
      isGuarded: (q) => guardReason(q) !== null,   // t759u: a guarded question never reaches retrieval, so it is never a pool question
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

  // t756u guard: nothing excluded may be named by a generated question (exit 5, nothing written)
  const terms = exclusionGuardTerms(counts.exclusion.books, index.books);
  const calQs = [...TOPICAL_PROBES, ...OFF_TOPIC_PROBES, ...checkQs];
  const bad = guardViolations([...pool.map((p) => p.q), ...calQs], terms);
  if (bad.length) {
    log(`FAIL exclusion guard: ${bad.length} pool / calibration question(s) name an excluded title or person (nothing written): ${bad.slice(0, 5).map((b) => `"${b.q}" [${b.term}]`).join(' | ')}`);
    return 5;
  }
  log(`exclusion guard: ${pool.length} pool + ${calQs.length} calibration/check questions checked against ${terms.length} terms: none named`);

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outs[0], JSON.stringify(index));
  fs.writeFileSync(outs[1], bin);
  fs.writeFileSync(outs[2], JSON.stringify(calibration, null, 1));
  fs.writeFileSync(outs[3], JSON.stringify(suggestions, null, 1));
  const qlist = queries.filter((q) => qvecs.has(q));   // this run's queries only (reused + embedded)
  fs.writeFileSync(outs[4], JSON.stringify({ model, dims: EMBED.dims, queries: qlist, packed: base64FromBytes(packVectors(qlist.map((q) => qvecs.get(q)), { ids: qlist })) }));
  fs.writeFileSync(outs[5], anchorPacked);
  const used = estimateNeurons(sentChars);
  log(`embedded: requests=${requests} chars=${sentChars} tokens~${used.tokens} neurons~${used.neurons} (of ${EMBED.freeNeuronsPerDay}/day free; reused passages ${reusePassages ? vectors.count : subset && subset.ok ? subset.selected : 0}, reused queries ${queries.length - todoQueries.length})`);
  log(`wrote ${outs.map((f) => path.basename(f)).join(', ')}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(`FAIL ${String(e && e.message).split('\n')[0]}`); process.exit(1); });
}
