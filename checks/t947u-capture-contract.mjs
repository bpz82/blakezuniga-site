// t947u-capture-contract (Blake t947u 7:50 PM ET Dec 9 2026: Vinyl Vault phase 2 shelf-photo capture, stage 1: the recognizer core). PREVIEW ONLY.
// Runs: Node 22+, no browser, no model download, no network. ~3 s. Exit 0 = PASS, 1 = FAIL. BEHAVIOUR: the real shared/vault-capture/*.js on a synthetic scene
// (flat block-pattern squares standing in for sleeves) with a deterministic fake embedder and an INSTRUMENTED fetch.
// Protects: (1) result shape {sleeves[{box,quad,candidates<=5 {source,id,artist,album,artworkUrl,score},confidence 0..1,status,via}],timing,stats}; (2) candidates sorted by score,
// confidence monotone in (best score, margin); (3) known albums are found, boxes land on the squares; (4) NO network call when the index match is confident, and the global
// fetch is never touched; (5) unknown album (not in the index): no OCR/fetch -> status 'unknown' + 'type-it', never a confident wrong answer; with OCR + live catalog text search
// -> offered as 'check' via 'live-text'; (6) PRIVACY: every request the core makes is a plain text GET (no body, no binary, no data:/blob: URL), and the photo's pixels never appear
// in any request; (7) offline / failing fetch cannot crash it; (8) index serialise/parse round trip and views; (9) importing the modules creates no globals.
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const finish = () => { console.log(fails ? `FAIL t947u-capture-contract (${fails} failing)` : 'PASS t947u-capture-contract'); process.exit(fails ? 1 : 0); };
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

const globalsBefore = new Set(Object.getOwnPropertyNames(globalThis));
let R, X, I, D, G, F, W;
try {
  [R, I, D, G, W] = await Promise.all([imp('shared/vault-capture/recognizer.js'), imp('shared/vault-capture/index.js'), imp('shared/vault-capture/descriptor.js'), imp('shared/vault-capture/geometry.js'), imp('shared/vault-capture/finder.js')]);
  X = await imp('shared/vault-capture/catalog.js'); F = await imp('checks/lib/t947u-fakes.mjs');
} catch (e) { t('the recognizer modules load', false, String(e && e.message).slice(0, 200)); finish(); }
const newGlobals = Object.getOwnPropertyNames(globalThis).filter((k) => !globalsBefore.has(k));
t('importing shared/vault-capture/* creates no globals (new-globals=0)', newGlobals.length === 0, newGlobals.join(','));

// ---- build a fake index of 40 albums from block patterns ----
const N = 40, pats = Array.from({ length: N + 2 }, (_, k) => F.pattern(k + 1));
const albums = pats.slice(0, N).map((p, k) => { const im = F.patternImage(p); return { meta: { id: 'fake:' + k, source: 'fake', artist: 'Artist ' + k, album: 'Album ' + k, year: 1970, artworkUrl: 'https://example.invalid/art/' + k + '.jpg' }, views: [{ vec: F.gridVec(im), thumb: D.thumbDescriptor(im) }, { vec: F.gridVec(im), thumb: D.thumbDescriptor(im) }] }; });
const ser = I.serializeIndex(albums, { model: 'fake-grid', dim: 48, thumbDim: D.THUMB_T * D.THUMB_T * 3 });
t('index round trip: count, views, sizes', ser.metaJson.count === N && ser.metaJson.views === 2 && ser.bin.byteLength === N * 2 * 8 + N * 2 * 48 + N * 2 * D.THUMB_T * D.THUMB_T * 3);
const index = I.parseIndex(ser.metaJson, ser.bin);
{ // every album finds itself as top-1 from its own (quantised) descriptors
  let self = 0; for (let k = 0; k < N; k++) { const im = F.patternImage(pats[k]), top = I.searchIndex(index, { vec: F.gridVec(im), thumb: D.thumbDescriptor(im) }, 5); if (top[0].i === k && top[0].score >= top[1].score) self++; }
  t('index search: each album is its own nearest neighbour', self === N, self + '/' + N);
  const bad = (() => { try { I.parseIndex({ ...ser.metaJson, count: N + 1 }, ser.bin); return false; } catch { return true; } })();
  t('a corrupt index (count mismatch) is rejected, not misread', bad);
}

// ---- scene: three squares: album 3, album 17 (both known) and a pattern that is NOT in the index (unknown) ----
const W0 = 640, H0 = 480;
const sq = [{ x: 40, y: 60, size: 170, pat: pats[3] }, { x: 250, y: 90, size: 170, pat: pats[17] }, { x: 440, y: 270, size: 170, pat: pats[N] }];
const scene = F.drawScene(W0, H0, sq, 7);
const hits = (q, s) => G.quadIoU(q, [[s.x, s.y], [s.x + s.size, s.y], [s.x + s.size, s.y + s.size], [s.x, s.y + s.size]], 3);
const embedder = F.fakeEmbedder();
let globalFetchCalls = 0; const realFetch = globalThis.fetch; globalThis.fetch = (...a) => { globalFetchCalls++; return realFetch(...a); };

// (A) known-only scene, with ocr + fetchFn injected: a confident index match must not touch the network
const known = F.drawScene(W0, H0, sq.slice(0, 2), 7), spyA = F.instrumentedFetch({}); let ocrCalls = 0;
const recA = R.createRecognizer({ embedder, index, fetchFn: spyA.fn, ocr: async () => { ocrCalls++; return 'x'; }, decodeImage: async () => null });
const A = await recA.recognize(known);
t('result shape: sleeves[], timing, stats', Array.isArray(A.sleeves) && ['findMs', 'warpMs', 'embedMs', 'matchMs', 'ocrMs', 'totalMs'].every((k) => typeof A.timing[k] === 'number') && typeof A.stats.candidates === 'number' && typeof A.stats.networkCalls === 'number');
const shapeOK = A.sleeves.every((s) => Array.isArray(s.box) && s.box.length === 4 && s.box.every(Number.isFinite) && Array.isArray(s.quad) && s.quad.length === 4 && Array.isArray(s.candidates) && s.candidates.length <= 5
  && s.candidates.every((c) => ['source', 'id', 'artist', 'album', 'artworkUrl', 'score'].every((k) => k in c) && typeof c.score === 'number') && typeof s.confidence === 'number' && s.confidence >= 0 && s.confidence <= 1 && ['confident', 'check', 'unknown'].includes(s.status) && ['index', 'live-text', 'none'].includes(s.via));
t('every sleeve has box, quad, <=5 candidates {source,id,artist,album,artworkUrl,score}, confidence 0..1, status, via', A.sleeves.length > 0 && shapeOK);
t('candidates are sorted by score (best first)', A.sleeves.every((s) => s.candidates.every((c, i) => i === 0 || s.candidates[i - 1].score >= c.score)));
const got3 = A.sleeves.find((s) => s.candidates[0] && s.candidates[0].id === 'fake:3'), got17 = A.sleeves.find((s) => s.candidates[0] && s.candidates[0].id === 'fake:17');
t('known album 3 is found and its box sits on the square', !!got3 && hits(got3.quad, sq[0]) > 0.8, got3 ? 'iou ' + hits(got3.quad, sq[0]).toFixed(2) : 'not found');
t('known album 17 is found and its box sits on the square', !!got17 && hits(got17.quad, sq[1]) > 0.8, got17 ? 'iou ' + hits(got17.quad, sq[1]).toFixed(2) : 'not found');
t('exactly the two known sleeves are reported (no false sleeves on the table)', A.sleeves.length === 2, 'n=' + A.sleeves.length);
t('NO network call and NO OCR when the index match is confident', spyA.log.length === 0 && A.stats.networkCalls === 0 && ocrCalls === 0 && globalFetchCalls === 0, 'calls=' + spyA.log.length + ' ocr=' + ocrCalls + ' global=' + globalFetchCalls);
t('the model runs once per photo on a bounded batch (<= maxEmbed crops)', embedder.calls.batches === 1 && embedder.calls.images <= R.RECOGNIZER_DEFAULTS.maxEmbed, JSON.stringify(embedder.calls));

// (B) confidence ordering contract
{
  const c = R.confidenceOf, d = R.RECOGNIZER_DEFAULTS; let mono = true;
  for (let s1 = 0.5; s1 < 1.6; s1 += 0.05) for (let m = 0; m < 0.3; m += 0.03) { if (c(s1 + 0.05, s1 + 0.05 - m, d) < c(s1, s1 - m, d) - 1e-12) mono = false; if (c(s1, s1 - m - 0.03, d) < c(s1, s1 - m, d) - 1e-12) mono = false; }
  t('confidence is monotone: higher best score or larger margin never lowers it', mono);
  t('confidence stays in 0..1 across extreme inputs', [[-5, -6], [0, 0], [3, 0], [100, -100]].every(([a, b]) => c(a, b, d) >= 0 && c(a, b, d) <= 1));
  const wA = A.sleeves.slice().sort((x, y) => y.candidates[0].score - x.candidates[0].score);
  t('a sleeve with a clear match reports status confident or check, never unknown', A.sleeves.every((s) => s.status !== 'unknown'));
  void wA;
}

// (C) unknown album, no OCR/fetch: type-it fallback, never a confident wrong answer
const spyC = F.instrumentedFetch({}), recC = R.createRecognizer({ embedder: F.fakeEmbedder(), index });
const C = await recC.recognize(scene), unk = C.sleeves.find((s) => hits(s.quad, sq[2]) > 0.7);
t('unknown album: the third square is reported as a sleeve with status unknown + fallback type-it + no candidates', !!unk && unk.status === 'unknown' && unk.fallback === 'type-it' && unk.candidates.length === 0 && unk.confidence === 0, unk ? unk.status : 'no sleeve');
t('unknown album does not disturb the two known sleeves', C.sleeves.filter((s) => s.status !== 'unknown').map((s) => s.candidates[0].id).sort().join() === 'fake:17,fake:3');
t('unknown album with no ocr/fetch injected makes no request', spyC.log.length === 0 && globalFetchCalls === 0);

// (D) unknown album with OCR + live catalog text search: offered as 'check' via live-text; every request is a plain text GET
const ZPAT = pats[N], artBytes = new Uint8Array([1, 2, 3, 4]).buffer, spyD = F.instrumentedFetch({
  'itunes\\.apple\\.com/search': () => F.jsonReply({ results: [{ collectionId: 999, collectionName: 'Album Z', artistName: 'Artist Z', artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/x/100x100bb.jpg', releaseDate: '1971-01-01T00:00:00Z', artistId: 5 }, { collectionId: 998, collectionName: 'Other', artistName: 'Someone', artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/y/100x100bb.jpg' }] }),
  'mzstatic\\.com': (u) => F.bytesReply(u.includes('/x/') ? artBytes : new Uint8Array([9]).buffer),
});
const decode = async (buf) => (new Uint8Array(buf)[0] === 1 ? F.patternImage(ZPAT) : F.patternImage(pats[5]));
const recD = R.createRecognizer({ embedder: F.fakeEmbedder(), index, fetchFn: spyD.fn, ocr: async (crop) => { void crop; return 'ARTIST ZZ ALBUM ZZ stereo'; }, decodeImage: decode });
const Dres = await recD.recognize(scene), live = Dres.sleeves.find((s) => hits(s.quad, sq[2]) > 0.7);
t('unknown album + OCR + live search: offered as check via live-text with the right album first', !!live && live.status === 'check' && live.via === 'live-text' && live.candidates[0].id === 'itunes:999', live ? live.status + '/' + live.via + '/' + (live.candidates[0] || {}).id : 'no sleeve');
t('PRIVACY: every request is a plain GET to a catalog host with no body, no binary, no data:/blob: URL, no photo bytes', spyD.log.length > 0 && spyD.violations.length === 0 && spyD.log.every((c) => c.method === 'GET' && !c.hasBody && /^https:\/\/(itunes\.apple\.com|is\d-ssl\.mzstatic\.com)\//.test(c.url) && c.url.length < 400), spyD.log.map((c) => c.method + ' ' + c.url.slice(0, 60)).join(' | '));
t('the live-search request carries only the cover TEXT (OCR words), not pixels', spyD.log.filter((c) => /search/.test(c.url)).every((c) => /term=ARTIST%20ZZ%20ALBUM%20ZZ/i.test(c.url)));
t('the global fetch was never called by the core', globalFetchCalls === 0);

// (E) privacy tripwire: a core that tried to upload would be caught (the instrumented fetch rejects bodies / non-GET)
{ const s = F.instrumentedFetch({}); let threw = false; try { await s.fn('https://itunes.apple.com/search', { method: 'POST', body: new Uint8Array(10) }); } catch { threw = true; } t('self-test: the instrumented fetch rejects a request that carries a body', threw && s.violations.length === 1); }

// (F) failing / offline fetch cannot crash the recognizer: unknown -> type-it
const bad = async () => { throw new Error('offline'); }, recF = R.createRecognizer({ embedder: F.fakeEmbedder(), index, fetchFn: bad, ocr: async () => 'ARTIST ZZ ALBUM ZZ', decodeImage: decode });
let crashed = false, Fres = null; try { Fres = await recF.recognize(scene); } catch { crashed = true; }
t('offline: a throwing fetch does not crash the recognizer; the unknown sleeve falls back to type-it', !crashed && !!Fres && Fres.sleeves.some((s) => s.status === 'unknown' && s.fallback === 'type-it'));
const empty = await R.createRecognizer({ embedder: F.fakeEmbedder(), index }).recognize(F.drawScene(320, 240, [], 3));
t('a photo with no sleeves returns an empty list, not an error', Array.isArray(empty.sleeves) && empty.sleeves.length === 0);
t('createRecognizer refuses to run without an embedder or index', (() => { try { R.createRecognizer({}); return false; } catch { return true; } })());
t('catalog helpers: text only (no network at import), "Volume 2" is not "Volume One", Santana ~ Carlos Santana but Steely Dan !~ Dan Seals', X.titleNumbers('Volume One') === '1' && X.titleNumbers('Vol. 2') === '2' && X.artistCompatible('Santana', 'Carlos Santana') && !X.artistCompatible('Steely Dan', 'Dan Seals') && X.bestTextMatch([{ album: 'Attention! Black Sabbath! Volume 2', artist: 'Black Sabbath' }], 'Black Sabbath', 'Attention! Black Sabbath Volume One', 0.5, { strict: true }) === null);
// (G) round 3 decision path (pure functions, the same code recognize() runs): OCR text naming the runner-up flips a near-tie but not a clear winner;
// a near-tie is reported 'unknown' under unknownMargin; a clear winner below tAccept is still accepted through the margin term.
try {
  const E = [{ artist: 'Led Zeppelin', album: 'IV' }, { artist: 'Nilsson', album: 'The Point' }], cfg = { ...R.RECOGNIZER_DEFAULTS, wText: 0.1, unknownMargin: 0.05, wMargin: 3, tAccept: 0.9 };
  const tie = R.fuseText([{ i: 1, score: 0.70 }, { i: 0, score: 0.66 }], 'LED ZEPPELIN IV', E, cfg), far = R.fuseText([{ i: 1, score: 0.90 }, { i: 0, score: 0.60 }], 'LED ZEPPELIN IV', E, cfg);
  t('OCR tie-break: cover text flips a near-tie, never a clear winner, and no text changes nothing', tie[0].i === 0 && far[0].i === 1 && R.fuseText([{ i: 1, score: 0.7 }], '', E, cfg)[0].i === 1);
  t('near-tie kept sleeve is reported unknown; a clear one is not', R.statusOf({ s1: 0.8, s2: 0.78 }, cfg) === 'unknown' && R.statusOf({ s1: 0.8, s2: 0.6 }, cfg) === 'check');
  const q = (x) => [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]], mk = (x, s1, s2) => ({ i: x, c: { quad: q(x * 100), score: 0.5, look: 0.5 }, ts: 0.5, top: [{ i: x, score: s1 }], s1, s2 });
  const d = R.decideSleeves([], [mk(0, 0.7, 0.5), mk(1, 0.85, 0.84)], cfg);
  t('margin accept: a clear winner at 0.70 is kept, a near-tie at 0.85 is not', d.kept.length === 1 && d.kept[0].i === 0);
} catch (e) { t('round 3 decision path (fuseText / statusOf / decideSleeves) runs', false, String(e && e.message).slice(0, 120)); }
// (H) round 3 OCR tie-break through recognize() itself (review must-fix): one sleeve whose cover is a 50/50 blend of albums 4 and 34 (a near-tie), plus a clear album-4 sleeve.
// Injected OCR is called for the near-tie only; cover text naming the runner-up reorders the suggestions; with tConfident raised the near-tie is reported unknown + type-it.
{
  const tween = (a, b, w) => a.map((c, i) => c.map((x, ch) => w * x + (1 - w) * b[i][ch]));
  const scene = F.drawScene(640, 480, [{ x: 40, y: 60, size: 170, pat: tween(pats[4], pats[34], 0.5) }, { x: 400, y: 250, size: 170, pat: pats[4] }], 7);
  const q = (x, y) => ({ quad: [[x, y], [x + 170, y], [x + 170, y + 170], [x, y + 170]], score: 0.9, look: 0.9 });
  const run = async (text, cfg = {}) => { let calls = 0; const ocr = text === null ? null : async () => { calls++; return text; };
    const out = await R.createRecognizer({ embedder: F.fakeEmbedder(), index, finder: () => [q(40, 60), q(400, 250)], ocr, config: cfg }).recognize(scene);
    const tie = out.sleeves.find((s) => s.box[0] < 300), clear = out.sleeves.find((s) => s.box[0] >= 300); return { calls, tie, clear }; };
  const none = await run(null), named = await run('Artist 34 Album 34'), unk = await run('Artist 34 Album 34', { tConfident: 1.45 });
  const ids = (s) => (s ? s.candidates.map((c) => c.id) : []);
  t('OCR tie-break: with no OCR the near-tie keeps the image order (album 4 first)', ids(none.tie)[0] === 'fake:4', ids(none.tie).join(','));
  t('OCR tie-break: injected OCR runs once, for the near-tie only, never for the clear album-4 sleeve', named.calls === 1, 'calls=' + named.calls);
  t('OCR tie-break: cover text naming the runner-up reorders the near-tie suggestions (album 34 first) and marks via index+ocr', ids(named.tie)[0] === 'fake:34' && named.tie.via === 'index+ocr', ids(named.tie).join(',') + ' ' + named.tie?.via);
  t('OCR tie-break: the clear sleeve stays confident via index', !!named.clear && named.clear.status === 'confident' && named.clear.via === 'index', named.clear ? named.clear.status + ' ' + named.clear.via : 'missing');
  t('near-tie reported unknown + type-it when its winner is not confident (tConfident 1.45), suggestions still listed runner-up first', !!unk.tie && unk.tie.status === 'unknown' && unk.tie.fallback === 'type-it' && ids(unk.tie)[0] === 'fake:34', unk.tie ? unk.tie.status + ' ' + unk.tie.fallback : 'missing');
}
void W;
globalThis.fetch = realFetch;
finish();
