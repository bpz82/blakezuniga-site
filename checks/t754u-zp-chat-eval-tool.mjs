#!/usr/bin/env node
// t754u-zp-chat-eval-tool: offline proof that tools/zp-chat-deploy-data.mjs embeds and stores the EVAL questions
// (checks/fixtures/zp-chat-eval via tools/zp-chat-eval-questions.mjs) WITHOUT letting them touch calibration or the pool.
// Node only, NO network, invented fixture notes (checks/fixtures/zp-chat-semantic.fixture.json) + the concept stub.
//   (a) --reuse + --no-network with an eval question that is NOT stored yet -> exit 4, nothing written (fails closed)
//   (b) everything stored -> --reuse --no-network reuses all: exit 0, requests=0, neurons~0
//   (c) calibration.json and the suggestion pool are the same whether or not the eval questions are included
//   (d) every eval question's vector is stored; none of them is a calibration probe or in the pool
//   (e) with --embed-stub only the NEW eval question is embedded (one request, its chars)
//   (f) the runner (checks/t754u-zp-chat-eval.mjs) on that stub data: real rows run, report written, no note text printed
// Usage: node checks/t754u-zp-chat-eval-tool.mjs   (exit 0 = PASS, 1 = FAIL)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const FIXTURE = path.join(HERE, 'fixtures', 'zp-chat-semantic.fixture.json');
const STUB = path.join(HERE, 'fixtures', 'zp-chat-embed-stub.mjs');
const rel = (p) => pathToFileURL(path.join(ROOT, p)).href;

let pass = 0;
const failures = [];
function expect(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); } else { failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`); }
}

let E, R, P, TOOL, L;
try {
  E = await import(rel('shared/zp-chat-embed.js'));
  R = await import(rel('shared/zp-chat-retrieval.js'));
  P = await import(rel('shared/zp-chat-calibration-probes.js'));
  L = await import(rel('tools/zp-chat-eval-questions.mjs'));
  TOOL = await import(rel('tools/zp-chat-deploy-data.mjs'));
} catch (e) {
  expect('modules present (tools/zp-chat-eval-questions.mjs, tools/zp-chat-deploy-data.mjs)', false, String(e.message).split('\n')[0]);
  console.log('FAIL t754u-zp-chat-eval-tool (modules missing)');
  process.exit(1);
}
expect('modules present (tools/zp-chat-eval-questions.mjs, tools/zp-chat-deploy-data.mjs)', true);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't754u-tool-'));
async function quiet(fn) { const lines = []; let r; try { r = await fn(lines); } catch (e) { lines.push('THROW ' + String(e.message).split('\n')[0]); r = -1; } return { r, lines }; }
const run = (argv, evalDir) => quiet((lines) => TOOL.run(argv, { log: (l) => lines.push(String(l)), evalDir }));
const FILES = [R.DATA_FILES.index, R.DATA_FILES.vectorsBin, R.DATA_FILES.calibration, R.DATA_FILES.suggestions, R.DATA_FILES.queryVectors];
const none = (dir) => FILES.every((f) => !fs.existsSync(path.join(dir, f)));
const readJ = (dir, f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const num = (lines, key) => { const m = lines.join('\n').match(new RegExp(`embedded: .*${key}(\\d+)`)); return m ? Number(m[1]) : NaN; };
// int8 values per query (repacking renormalises, so the base64 text may differ while every stored int8 vector is equal)
const sameVecs = (a, b) => { const pa = E.unpackVectors(E.bytesFromBase64(a.packed)); const pb = E.unpackVectors(E.bytesFromBase64(b.packed)); return pa.count === pb.count && pa.data.length === pb.data.length && pa.data.every((x, i) => x === pb.data[i]); };
const stripTime = (o) => JSON.stringify({ ...o, generatedAt: undefined });

const evalAll = await L.loadEvalQuestions();
// a second eval dir: ONE question only (the "eval questions not included" side of (c)), and a third with that one + a NEW one
const D1 = path.join(tmp, 'eval-one');
fs.mkdirSync(D1);
fs.writeFileSync(path.join(D1, 'part-1.json'), JSON.stringify([evalAll[0]]));
const NEWQ = { id: 'zz-001', q: 'a brand new eval question that was never stored anywhere', kind: 'offtopic', expect: 'none' };
const D2 = path.join(tmp, 'eval-new');
fs.mkdirSync(D2);
fs.writeFileSync(path.join(D2, 'part-1.json'), JSON.stringify([...evalAll, NEWQ]));

// A: the full eval set, embedded with the stub
const A = path.join(tmp, 'A');
const ra = await run([FIXTURE, A, '--embed-stub', STUB]);
expect('stub run with every eval question exits 0', ra.r === 0, ra.lines.join(' / '));
const qa = readJ(A, R.DATA_FILES.queryVectors);
const stored = new Set(qa.queries);
// (d)
expect(`(d) query-vectors.json holds a vector for all ${evalAll.length} eval questions`, evalAll.every((r) => stored.has(r.q)));
const packed = E.unpackVectors(E.bytesFromBase64(qa.packed));
expect('(d) the packed vectors match the stored question list (count, dims)', packed && packed.count === qa.queries.length && packed.dims === E.EMBED.dims);
const calA = readJ(A, R.DATA_FILES.calibration);
expect(`(d) calibration counts come from the probe lists only (offTopic ${calA.counts.offTopic} = ${P.OFF_TOPIC_PROBES.length}, topical ${calA.counts.topical} = ${P.TOPICAL_PROBES.length})`, calA.counts.offTopic === P.OFF_TOPIC_PROBES.length && calA.counts.topical === P.TOPICAL_PROBES.length);
const sugA = readJ(A, R.DATA_FILES.suggestions);
const evalSet = new Set(evalAll.map((r) => r.q.toLowerCase()));
expect(`(d) no eval question is in the suggestion pool (${sugA.pool.length} entries)`, !sugA.pool.some((p) => evalSet.has(String(p.q).toLowerCase())));

// (c) calibration + pool identical with one eval question only (generatedAt aside)
const B = path.join(tmp, 'B');
const rb = await run([FIXTURE, B, '--embed-stub', STUB], D1);
expect('(c) stub run with ONE eval question exits 0', rb.r === 0, rb.lines.join(' / '));
const qb = readJ(B, R.DATA_FILES.queryVectors);
expect(`(c) the stored query count differs (${qa.queries.length} vs ${qb.queries.length}): the eval questions were really the only change`, qa.queries.length - qb.queries.length === evalAll.length - 1);
expect('(c) calibration.json identical with or without the eval questions (minCosine, ranges, counts; only generatedAt differs)', stripTime(calA) === stripTime(readJ(B, R.DATA_FILES.calibration)));
expect('(c) the suggestion pool is identical with or without the eval questions', JSON.stringify(sugA.pool) === JSON.stringify(readJ(B, R.DATA_FILES.suggestions).pool));
expect('(c) notes-index.json and notes-vectors.bin identical', fs.readFileSync(path.join(A, R.DATA_FILES.index), 'utf8') === fs.readFileSync(path.join(B, R.DATA_FILES.index), 'utf8') && Buffer.compare(fs.readFileSync(path.join(A, R.DATA_FILES.vectorsBin)), fs.readFileSync(path.join(B, R.DATA_FILES.vectorsBin))) === 0);

// (b) everything stored: full reuse, zero requests
const R1 = path.join(tmp, 'reuse-all');
const r1 = await run([FIXTURE, R1, '--reuse', A, '--no-network']);
expect('(b) --reuse --no-network with every eval vector stored: exit 0', r1.r === 0, r1.lines.join(' / '));
expect('(b) requests=0 and neurons~0 printed', num(r1.lines, 'requests=') === 0 && num(r1.lines, 'neurons~') === 0, r1.lines.filter((l) => /embedded:/.test(l)).join(''));
const q1 = readJ(R1, R.DATA_FILES.queryVectors);
expect('(b) reused: same stored questions and identical packed vectors', JSON.stringify(q1.queries) === JSON.stringify(qa.queries) && sameVecs(q1, qa));
expect('(b) reused: calibration identical (generatedAt aside)', stripTime(readJ(R1, R.DATA_FILES.calibration)) === stripTime(calA));

// (a) an eval question that is NOT stored: --no-network fails closed
const R2 = path.join(tmp, 'reuse-new-nonet');
const r2 = await run([FIXTURE, R2, '--reuse', A, '--no-network'], D2);
expect('(a) --reuse --no-network with 1 unstored eval question: exit 4', r2.r === 4, r2.lines.join(' / '));
expect('(a) nothing written (none of the 5 files, no partial output)', none(R2));
expect('(a) the message names the count (0 passages and 1 queries would need embedding)', r2.lines.some((l) => l.includes('0 passages and 1 queries would need embedding')), r2.lines.join(' / '));

// (e) with the stub embedder: only the new question goes out
const R3 = path.join(tmp, 'reuse-new-stub');
const r3 = await run([FIXTURE, R3, '--embed-stub', STUB, '--reuse', A], D2);
expect('(e) --reuse with the stub and 1 new eval question: exit 0', r3.r === 0, r3.lines.join(' / '));
expect('(e) exactly ONE request, with only the new question (budget line texts=1, chars = its length)', num(r3.lines, 'requests=') === 1 && r3.lines.some((l) => l.startsWith(`budget: model=${E.EMBED.model} texts=1 chars=${NEWQ.q.length} `)), r3.lines.filter((l) => /budget|embedded/.test(l)).join(' / '));
const q3 = readJ(R3, R.DATA_FILES.queryVectors);
expect('(e) the new question is stored and every old vector is unchanged', q3.queries.includes(NEWQ.q) && q3.queries.length === qa.queries.length + 1);
expect('(e) passages reused byte for byte', Buffer.compare(fs.readFileSync(path.join(R3, R.DATA_FILES.vectorsBin)), fs.readFileSync(path.join(A, R.DATA_FILES.vectorsBin))) === 0);

// (f) the runner on this stub data: the real rows run end to end (the stub model is THE model; the fixture index is tiny, so the
// author/book coverage rows and the thresholds are not the point here: this proves the machinery)
const REPORT = path.join(tmp, 'report.json');
const rr = spawnSync(process.execPath, [path.join(HERE, 't754u-zp-chat-eval.mjs'), '--measure'], {
  env: { ...process.env, ZP_CHAT_DATA_DIR: A, EVAL_REPORT: REPORT }, encoding: 'utf8',
});
const out = String(rr.stdout);
expect('(f) runner on stub data: the real rows ran (answered rate, false-cover rate, baseline, worst list for all / dev / holdout)', ['all', 'dev', 'holdout'].every((s) => out.includes(`[${s}] questions`) && out.includes(`[${s}] FALSE-COVER RATE`) && out.includes(`[${s}] BM25-only baseline`)) && /info failures: \d+/.test(out), out.split('\n').filter((l) => /FAIL|SKIP/.test(l)).slice(0, 3).join(' / '));
let rep = null;
try { rep = JSON.parse(fs.readFileSync(REPORT, 'utf8')); } catch (_) { rep = null; }
expect(`(f) EVAL_REPORT written with one row per question (${evalAll.length}), each with id, kind, bestCos, covered, hits, split`, !!rep && rep.rows.length === evalAll.length && rep.rows.every((r) => r.id && r.kind && typeof r.bestCos === 'number' && typeof r.covered === 'boolean' && typeof r.hits === 'number' && (r.split === 'dev' || r.split === 'holdout')));
const fxTexts = (readJ(A, R.DATA_FILES.index).passages || []).map((p) => p.text).filter((t) => t.length >= 20);
expect('(f) the runner output holds no passage text', !fxTexts.some((t) => out.includes(t)));
expect('(f) the two threshold rows per split (x3 splits) are rows (MEASURE or PASS in --measure mode)', (out.match(/^(PASS|MEASURE) threshold \[/gm) || []).length === 6);
const rd = spawnSync(process.execPath, [path.join(HERE, 't754u-zp-chat-eval.mjs')], { env: { ...process.env, ZP_CHAT_DATA_DIR: path.join(tmp, 'no-such-dir') }, encoding: 'utf8' });
expect('(f) runner without the private data: SKIP and the fixture rows decide the exit (0)', rd.status === 0 && /SKIP real rows/.test(String(rd.stdout)), String(rd.stdout).split('\n').filter((l) => /FAIL/.test(l)).join(' / '));

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${failures.length ? 'FAIL' : 'PASS'} t754u-zp-chat-eval-tool ${pass} PASS ${failures.length} FAIL`);
process.exit(failures.length ? 1 : 0);
