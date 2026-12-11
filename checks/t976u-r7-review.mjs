// t976u-r7-review (round 7 review fixes). SYNTHETIC only (stub embedder, no photos, no model). Node 22+. Exit 0 = PASS.
//   (A) photo ids are validated at the exported boundary: folds(), runLoo and tuneLoop (tune and exclude) accept only unique INTEGERS; strings ('1' vs 1), duplicates, non-integers and empty lists are refused; the five numeric defaults still work; checkTuneSet still refuses a mixed CLI tune set
//   (B) recognizer stats.ringEmbedded counts the EXTRA rerank crops of a ring candidate (one ring candidate at two extra insets = 3 crops embedded, 3 counted), non-ring reranks add nothing to it
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const throws = async (f) => { try { await f(); return false; } catch { return true; } };

// ---- (A) photo-id validation ----
{
  const Loo = await imp('tools/vv-capture/real-loo.mjs'), Tune = await imp('tools/vv-capture/real-tune.mjs');
  const grid = { base: { config: {}, finder: {} }, stages: [] }, bads = { mixed: [1, '1', 2], strings: ['1', '2'], dup: [1, 1, 2], frac: [1, 2.5], empty: [], nan: [1, NaN] };
  for (const [k, v] of Object.entries(bads)) {
    t('(A) folds refuses ' + k + ' ' + JSON.stringify(v), await throws(() => Loo.folds(v)));
    t('(A) runLoo refuses ' + k, await throws(() => Loo.runLoo({ photos: v, grid, tune: async () => ({ config: {}, finderOptions: {} }), score: async () => ({ counts: {}, falseSleeves: 0 }) })));
    t('(A) tuneLoop refuses a ' + k + ' tune set', await throws(() => Tune.tuneLoop({ tune: v, grid, evaluate: async () => { throw new Error('should not evaluate'); } })));
  }
  t("(A) tuneLoop refuses exclude '1' with tune [1,2] (the string must not slip past the leakage test)", await throws(() => Tune.tuneLoop({ tune: [1, 2], exclude: '1', grid, evaluate: async () => ({}) })));
  t('(A) tuneLoop refuses exclude 1.5', await throws(() => Tune.tuneLoop({ tune: [2, 3], exclude: 1.5, grid, evaluate: async () => ({}) })));
  const f = Loo.folds();
  t('(A) the five numeric defaults still give 5 folds, each photo tested once, never in its own tune set', f.length === 5 && f.every((x) => x.tune.length === 4 && !x.tune.includes(x.test)) && new Set(f.map((x) => x.test)).size === 5);
  const ok = await Tune.tuneLoop({ tune: [2, 3, 4, 5], exclude: 1, grid }).then(() => true, () => false);
  t('(A) tuneLoop accepts integer tune + integer exclude (empty grid, no evaluation)', ok);
  t('(A) checkTuneSet still refuses a mixed CLI tune set and accepts 1,2,3 and 4,5', /mix/.test(Tune.checkTuneSet([1, 4]) || '') && Tune.checkTuneSet([1, 2, 3]) === null && Tune.checkTuneSet([4, 5]) === null);
}

// ---- (B) ringEmbedded counts the extra rerank crops ----
{
  const G = await imp('shared/vault-capture/geometry.js'), F = await imp('checks/lib/t947u-fakes.mjs'), I = await imp('shared/vault-capture/index.js'), D = await imp('shared/vault-capture/descriptor.js'), R = await imp('shared/vault-capture/recognizer.js');
  void G;
  const pats = Array.from({ length: 4 }, (_, k) => F.pattern(k + 1)), im = F.patternImage(pats[0]);
  const view = () => ({ vec: F.gridVec(im), thumb: D.thumbDescriptor(im) });
  // two albums with IDENTICAL views: s1 == s2 for any crop, so the candidate is always a near-tie and gets reranked
  const albums = [0, 1].map((k) => ({ meta: { id: 'fake:' + k, source: 'fake', artist: 'A' + k, album: 'B' + k, year: 1970, artworkUrl: 'https://example.invalid/a/' + k + '.jpg' }, views: [view(), view()] }));
  const ser = I.serializeIndex(albums, { model: 'fake-grid', dim: 48, thumbDim: D.THUMB_T * D.THUMB_T * 3 }), index = I.parseIndex(ser.metaJson, ser.bin);
  const scene = F.drawScene(400, 400, [{ x: 100, y: 100, size: 200, pat: pats[0] }], 3), quad = [[100, 100], [300, 100], [300, 300], [100, 300]];
  const run = async (ring) => { const emb = F.fakeEmbedder(), out = await R.createRecognizer({ embedder: emb, index, finder: () => [{ quad, score: 0.9, look: 0.9, ...(ring ? { ring: true } : {}) }], config: { rerankInsets: [0.03, 0.06], rerankMargin: 1, maxRerank: 3 } }).recognize(scene); return { emb: emb.calls.images, st: out.stats }; };
  const ring = await run(true), plain = await run(false);
  t('(B) fixture: one candidate reranked at two extra insets embeds 3 crops (ring and non-ring)', ring.emb === 3 && plain.emb === 3 && ring.st.embedded === 3, 'ring ' + ring.emb + ' plain ' + plain.emb);
  t('(B) ring candidate: stats.ringEmbedded counts all 3 crops (first + 2 rerank), not 1', ring.st.ringEmbedded === 3, 'ringEmbedded ' + ring.st.ringEmbedded);
  t('(B) non-ring candidate: ringEmbedded stays 0 through a rerank', plain.st.ringEmbedded === 0, 'ringEmbedded ' + plain.st.ringEmbedded);
}

console.log(fails ? `\n${fails} FAIL` : '\nALL PASS');
process.exit(fails ? 1 : 0);
