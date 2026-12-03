#!/usr/bin/env node
// t721u-zp-chat-realnotes: Blake's literal goal as live behaviour on the REAL notes index (private file; SKIPS when absent).
//   (1) "What do the notes say about discipline?" is covered and its hits include a passage that contains "discipline".
//   (2) "What does Seneca say about time?" is NOT covered (no book, author or passage mentions Seneca).
// The index is built with tools/build-zp-notes-index.mjs into a temp dir OUTSIDE the repo and removed after.
// Prints counts, ids and booleans only; never note text. No network.
// Usage: node checks/t721u-zp-chat-realnotes.mjs [root]   (exit 0 = PASS or SKIP, 1 = FAIL); T721U_ROOT / argv[2] runs another tree (fail-before).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = process.argv[2] || process.env.T721U_ROOT || path.resolve(HERE, '..');
const REAL_NOTES = process.env.ZP_NOTES_SOURCE || '/workspace/website/zuniga-philosophy-notes/data/books.clean.json';

if (!fs.existsSync(REAL_NOTES)) {
  console.log(`SKIP t721u-zp-chat-realnotes (private notes file absent)`);
  process.exit(0);
}

let pass = 0;
const failures = [];
function expect(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); } else { failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`); }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't721u-realnotes-'));
try {
  const out = path.join(tmp, 'notes-index.json');
  const built = spawnSync('node', [path.join(ROOT, 'tools', 'build-zp-notes-index.mjs'), REAL_NOTES, out], { encoding: 'utf8', timeout: 120000 });
  expect('real index builds (exit 0)', built.status === 0 && fs.existsSync(out), `exit ${built.status}`);
  const index = JSON.parse(fs.readFileSync(out, 'utf8'));
  const { search } = await import(pathToFileURL(path.join(ROOT, 'shared', 'zp-chat-retrieval.js')).href);
  console.log(`info books ${index.books.length} passages ${index.passages.length}`);
  const textById = new Map(index.passages.map((p) => [p.id, p.text]));

  const r1 = search(index, 'What do the notes say about discipline?');
  const withWord = r1.hits.filter((h) => /\bdiscipline/i.test(textById.get(h.id) || '')).map((h) => h.id);
  console.log(`info q1 covered ${r1.covered} hits ${r1.hits.length} ids-with-discipline ${withWord.join(',') || '-'}`);
  expect('(1) "What do the notes say about discipline?" is covered', r1.covered === true);
  expect('(1) at least one hit passage contains the word discipline (by id)', withWord.length > 0);

  const sen = /seneca/i;
  const anyBook = index.books.some((b) => sen.test(b.title) || sen.test(b.author));
  const anyPass = index.passages.some((p) => sen.test(p.text));
  expect('(2) no book title/author and no passage mentions Seneca', !anyBook && !anyPass, `book ${anyBook} passage ${anyPass}`);
  const r2 = search(index, 'What does Seneca say about time?');
  console.log(`info q2 covered ${r2.covered} hits ${r2.hits.length}`);
  expect('(2) "What does Seneca say about time?" is NOT covered', r2.covered === false);

  // (3) t759u: the same question IS answered from the notes on its topic (time) by the hybrid decision: the input guard, then
  // the meaning signal with the anchors. Row (2) above stays as it is (BM25 search() alone does not cover it). Uses the
  // data dir's own index, vectors and anchors (ZP_CHAT_DATA_DIR, default <root>/zp-chat-data). SKIPS until the vector of
  // the question is stored (WEBSITE embeds it after the tune job; tools/zp-chat-deploy-data.mjs --reuse).
  const DATA_DIR = process.env.ZP_CHAT_DATA_DIR || path.join(ROOT, 'zp-chat-data');
  const rd = (f) => { try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8')); } catch (_) { return null; } };
  const E = await import(pathToFileURL(path.join(ROOT, 'shared', 'zp-chat-embed.js')).href);
  const R = await import(pathToFileURL(path.join(ROOT, 'shared', 'zp-chat-retrieval.js')).href);
  const G = await import(pathToFileURL(path.join(ROOT, 'shared', 'zp-chat-guard.js')).href);
  const dIndex = rd(R.DATA_FILES.index), cal = rd(R.DATA_FILES.calibration), qf = rd(R.DATA_FILES.queryVectors);
  const rdBin = (f) => { try { return E.unpackVectors(new Uint8Array(fs.readFileSync(path.join(DATA_DIR, f)))); } catch (_) { return null; } };
  const vecs = rdBin(R.DATA_FILES.vectorsBin), av = rdBin(R.DATA_FILES.anchorsBin);
  const SENECA = 'What does Seneca say about time?';
  const stored = qf && Array.isArray(qf.queries) && qf.queries.includes(SENECA);
  const floor = R.semanticFloor(cal);
  const bound = cal && cal.anchors && av && R.anchorsBound({ vectors: av, topical: cal.anchors.topical }, cal);
  if (!dIndex || !vecs || floor === null || !bound || !stored) {
    console.log(`SKIP (3) hybrid "${SENECA}" answered from the notes (${!stored ? 'its vector is not stored yet' : 'data absent or not bound'}; tune job pending)`);
  } else {
    const qv = E.vectorAt(E.unpackVectors(E.bytesFromBase64(qf.packed)), qf.queries.indexOf(SENECA));
    const anchors = { vectors: av, topical: cal.anchors.topical };
    const guarded = G.guardReason(SENECA) !== null;
    const res = guarded ? { covered: false, hits: [] } : R.hybridSearch(dIndex, SENECA, { queryVec: qv, vectors: vecs, minCosine: floor, anchors });
    const onTime = res.hits.filter((h) => /\btime/i.test(String(dIndex.passages.find((p) => p.id === h.id)?.text || ''))).length;
    console.log(`info (3) hybrid hits ${res.hits.length}, holding the word time ${onTime}`);
    expect('(3) "What does Seneca say about time?" is answered from the notes (covered, >= 3 hits, at least one hit on time)', res.covered === true && res.hits.length >= 3 && onTime >= 1, `covered ${res.covered} guarded ${guarded}`);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });   // only the temp dir this check created
}
console.log(failures.length ? `FAIL t721u-zp-chat-realnotes (${failures.length} failing, ${pass} passing)` : `PASS t721u-zp-chat-realnotes (${pass} checks)`);
process.exit(failures.length ? 1 : 0);
