// t947u-capture-accuracy (Blake t947u 7:50 PM ET Dec 9 2026; bar from t897u: ">= 95% top-1 correct album per sleeve, < 2 s per photo on a phone"). PREVIEW ONLY.
// Accuracy + speed harness for the REAL recognizer (shared/vault-capture/*: finder + embedder + matcher, the same code the browser runs) on the TEST split of the
// INTERIM SYNTHETIC shelf set (tools/vv-capture/gen-synthetic.mjs). NOT real photos: this score proves nothing about Blake's real shelf photos. The DEV split is the only
// split ever tuned on. Exit 0 = both bars met on this synthetic set, 1 = a bar missed (or modules missing), 2 = ENV (cache/index/photos not built: run the tools, see below).
// Counts a missed sleeve as wrong. A record whose album is in no free catalog (not in the index) can never be a top-1 hit: it is scored in the strict number and listed
// separately; the headline number is "in-index" top-1. Same-artwork editions of the target album count as correct. Time is wall time of recognize() on THIS box
// (native onnxruntime, many cores), which is NOT phone time. Writes checks/logs/t947u-capture-accuracy.log and .json.
// Usage: node checks/t947u-capture-accuracy.mjs [--split test] [--limit N]   (needs <repo>/../cache with synthetic/, catalog/, index/dinov2-small/, models/; build with tools/vv-capture/*)
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { existsSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SPLIT = arg('split', 'test'), LIMIT = Number(arg('limit', 1e9)), MODEL = 'dinov2-small';
const BAR_TOP1 = 95, BAR_MS = 2000;
const lines = []; const out = (...a) => { const s = a.join(' '); lines.push(s); console.log(s); };
const LOGDIR = path.join(ROOT, 'checks/logs'); mkdirSync(LOGDIR, { recursive: true });
const flush = (code) => { writeFileSync(path.join(LOGDIR, 't947u-capture-accuracy.log'), lines.join('\n') + '\n'); process.exit(code); };

let A;
try { A = await import(pathToFileURL(path.join(ROOT, 'tools/vv-capture/node-adapter.mjs')).href); await import(pathToFileURL(path.join(ROOT, 'shared/vault-capture/recognizer.js')).href); }
catch (e) { out('FAIL the recognizer modules / harness adapter do not load:', String(e && e.message).slice(0, 200)); out('FAIL t947u-capture-accuracy'); flush(1); }
const need = ['synthetic/manifest.json', 'catalog/items.json', 'index/' + MODEL + '/vv-index.json', 'index/' + MODEL + '/vv-index.bin', 'index/' + MODEL + '/targets.json'];
const missing = need.filter((f) => !existsSync(path.join(A.CACHE, f)));
if (missing.length) { out('ENV missing from the cache (' + A.CACHE + '):', missing.join(', ')); out('ENV build with: node tools/vv-capture/gen-synthetic.mjs; node tools/vv-capture/gather-deezer.mjs; node tools/vv-capture/build-index.mjs --model ' + MODEL + ' --views 2'); out('ENV t947u-capture-accuracy'); flush(2); }

const dirSize = (d) => { let n = 0; for (const f of readdirSync(d, { withFileTypes: true })) n += f.isDirectory() ? dirSize(path.join(d, f.name)) : statSync(path.join(d, f.name)).size; return n; };
const modelDir = path.join(A.CACHE, 'models/onnx-community/dinov2-small'), modelBytes = existsSync(modelDir) ? dirSize(modelDir) : 0;
const t0 = Date.now(), r = await A.evaluate({ split: SPLIT, model: MODEL, limit: LIMIT });
const idx = A.loadIndexFiles(MODEL), mf = A.loadManifest();
const f1 = (x) => x.toFixed(1);
out('=== INTERIM SYNTHETIC SCORE (generated photos, NOT real shelf photos) ===');
out('SPLIT NOTE: the DEV/TEST split is by PHOTO, not by ALBUM: the same 111 covers appear in both splits, so this measures new photos of known covers, not new albums. build-index drops distractor albums whose artwork is near-identical to a target (DUP filter, embedding cosine >= 0.96), so the index holds no twin edition of a target.');
out('split:', SPLIT, '| generator', mf.version, 'seed', mf.seed, 'manifest', mf.manifestSha256.slice(0, 16), '| photos', r.photos, '| sleeves', r.sleeves, '| model', r.embedderName, '(DINOv2-small q8 + 12x12 colour thumbnail, fused) | index albums', r.indexCount);
out('TOP-1 (in-index records, the headline):', f1(r.inIndexTop1Pct) + '%', '(' + r.inIndexTop1 + '/' + r.inIndexSleeves + ')   bar >=', BAR_TOP1 + '%');
out('TOP-1 (strict: every sleeve, records absent from every free catalog count as wrong):', f1(r.top1Pct) + '%', '(' + r.top1 + '/' + r.sleeves + ')');
out('TOP-5 (in-index):', f1(r.inIndexTop5Pct) + '%', '| sleeve recall (a sleeve was found at its place):', f1(r.recallPct) + '%', '(' + r.found + '/' + r.sleeves + ')', '| false sleeves:', r.falseSleeves, 'of', r.predicted, 'reported');
out('not-in-index records (' + r.unknownSleeves + ' sleeves): flagged unknown / type-it:', r.unknownHandled + '/' + r.unknownSleeves);
out('network calls during the run:', r.networkCalls, '(offline harness: no OCR / live search wired; the live path is covered by the contract check)');
out('SPEED on THIS box (native onnxruntime, multi-core; NOT phone time; excludes JPEG decode): median', r.medianMs, 'ms, p90', r.p90Ms, 'ms per photo | mean stage ms', JSON.stringify(r.meanStageMs), '| bar < ' + BAR_MS + ' ms (box time is optimistic: a phone WASM run is several times slower)');
out('box CPU ms, NOT phone (process user+system CPU per recognize call, all threads incl. onnxruntime; load-robust; informational, not a bar): median', r.medianCpuMs, 'ms, p90', r.p90CpuMs, 'ms per photo');
out('SIZES: model download', (modelBytes / 1e6).toFixed(1), 'MB (onnx weights + config, free Hugging Face CDN or self-host; the weights file is under the 25 MiB Pages cap) | index', idx.binBytes + idx.metaBytes, 'bytes (bin', idx.binBytes, '+ meta', idx.metaBytes + ')');
out('wall time of this run:', ((Date.now() - t0) / 1000).toFixed(0), 's');
out('--- every miss (' + r.misses.length + ') : photo | record | true album => predicted album | score | status | visible fraction ---');
for (const m of r.misses) out(m.photo, '|', m.recordId, '|', m.trueAlbum, '=>', m.predicted, '|', m.score, '|', m.status, '|', 'vis', m.visible, m.inTop5 ? '| true album was in the top 5' : '');
const okAcc = r.inIndexTop1Pct >= BAR_TOP1, okMs = r.medianMs < BAR_MS;
out((okAcc ? 'PASS' : 'FAIL') + ' accuracy bar (in-index top-1 >= ' + BAR_TOP1 + '% on INTERIM SYNTHETIC TEST): ' + f1(r.inIndexTop1Pct) + '%');
out((okMs ? 'PASS' : 'FAIL') + ' box-time speed (NOT phone; native onnxruntime, server CPU) bar (median < ' + BAR_MS + ' ms): ' + r.medianMs + ' ms');
out(okAcc && okMs ? 'PASS t947u-capture-accuracy (INTERIM SYNTHETIC)' : 'FAIL t947u-capture-accuracy (INTERIM SYNTHETIC)');
const json = { label: 'INTERIM SYNTHETIC - not real photos; DEV/TEST split is by PHOTO not by ALBUM (same 111 covers in both); build-index drops distractors near-identical to a target (DUP filter, cosine >= 0.96)', split: SPLIT, generator: mf.version, seed: mf.seed, manifestSha256: mf.manifestSha256, model: r.embedderName, indexAlbums: r.indexCount, photos: r.photos, sleeves: r.sleeves,
  top1InIndexPct: r.inIndexTop1Pct, top1StrictPct: r.top1Pct, top5InIndexPct: r.inIndexTop5Pct, sleeveRecallPct: r.recallPct, falseSleeves: r.falseSleeves, predicted: r.predicted, notInIndexSleeves: r.unknownSleeves, notInIndexFlaggedUnknown: r.unknownHandled,
  medianMs: r.medianMs, p90Ms: r.p90Ms, medianCpuMs: r.medianCpuMs, p90CpuMs: r.p90CpuMs, meanStageMs: r.meanStageMs, boxNote: 'native onnxruntime on a server CPU; NOT phone time', modelBytes, indexBytes: idx.binBytes + idx.metaBytes, bars: { top1: BAR_TOP1, ms: BAR_MS }, pass: okAcc && okMs, misses: r.misses };
writeFileSync(path.join(LOGDIR, 't947u-capture-accuracy.json'), JSON.stringify(json, null, 1));
flush(okAcc && okMs ? 0 : 1);
