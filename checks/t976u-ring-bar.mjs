// t976u-ring-bar (round 7): extension-ring cells are gated on the recognizer's OWN score, the tune can forbid false sleeves outright, and the leave-one-photo-out fold generator never leaks.
// SYNTHETIC / fixture inputs only (never real photos, no model). Node 22+. Exit 0 = PASS.
//   (A) finder: an extension-ring candidate carries ring:true, nothing else changes shape (members and interior cells keep the round-6 keys)
//   (B) recognizer decideSleeves: ring bar (tRing on s1, tRingAccept on s1 + wMargin*(s1-s2)); a failing ring candidate is DROPPED (not kept, not 'check', not unknown); bar off = round 6; non-ring unchanged
//   (C) chooseForEmbed: with the bar on, ring crops never displace non-ring ones and are bounded by maxEmbedCap; bar off = round 6
//   (D) real-tune: --require-zero-false makes a false-sleeve combo INELIGIBLE (not just penalised); tie rule = top-1, fewest ring crops, strictest bar; checkTuneSet keeps refusing a mixed CLI tune set
//   (E) real-loo: every photo tested exactly once, never in its own tune set; pooled sum = sum of folds; tuneLoop throws on leakage
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const tryImp = async (rel) => { try { return await imp(rel); } catch (e) { return { __error: String(e.message || e).split('\n')[0] }; } };
const G = await imp('shared/vault-capture/geometry.js'), F = await imp('checks/lib/t947u-fakes.mjs'), Fi = await imp('shared/vault-capture/finder.js'), R = await imp('shared/vault-capture/recognizer.js');

// ---- (A) finder ring flag ----
{
  const pats = Array.from({ length: 30 }, (_, k) => F.pattern(k + 1)), sq = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) sq.push({ x: 40 + c * 190, y: 40 + r * 190, size: 100, pat: pats[r * 3 + c] });
  const scene = F.drawScene(800, 800, sq, 3), L = { latticeHalf: 0.263 };
  const e0 = Fi.findSleeveCandidates(scene, { lattice: L }), loose = Fi.findSleeveCandidates(scene, { lattice: { ...L, extend: 1, extendActivity: 0 } }), keys = (c) => Object.keys(c).sort().join(',');
  const ring = loose.filter((c) => c.ring === true), rest = loose.filter((c) => c.ring === undefined);
  t('(A) extend 1 with an open activity gate proposes ring cells and EVERY one is flagged ring:true', ring.length >= 1 && loose.length > e0.length, 'ring ' + ring.length + ', total ' + loose.length + ' vs extend-0 ' + e0.length);
  t('(A) ring cells lie outside the member extent (proposed:true, lattice coords given)', ring.every((c) => c.proposed === true && Array.isArray(c.lattice)));
  t('(A) non-ring candidates have NO ring key at all and the same key set as extend 0 (shape byte-identical to round 6)', rest.length > 0 && rest.every((c) => !('ring' in c)) && e0.every((c) => !('ring' in c)) && [...new Set(rest.map(keys))].every((k) => new Set(e0.map(keys)).has(k)), [...new Set(rest.map(keys))].join(' | '));
  t('(A) the extend-0 candidates are unchanged when the ring option is added (same list of lattice cells)', JSON.stringify(e0.filter((c) => !c.proposed).map((c) => c.lattice).sort()) === JSON.stringify(rest.filter((c) => !c.proposed).map((c) => c.lattice).sort()));
}

// ---- (B) decideSleeves ring bar ----
const sq = (k) => { const x = 100 * k; return [[x, 0], [x + 80, 0], [x + 80, 80], [x, 80]]; };   // distinct, non-overlapping quads
const mk = (i, { ring = false, s1, s2, embedded = true, look = 0.9, score = 0.9 }) => { const c = { quad: sq(i), score, look, ...(ring ? { ring: true } : {}) }, pre = { c, i, ts: 0.8 }; return { pre, sc: embedded ? { ...pre, top: [{ i: 100 + i, score: s1 }, { i: 200 + i, score: s2 }], s1, s2 } : null }; };
const items = [
  mk(0, { s1: 0.95, s2: 0.5 }),                           // non-ring, clear winner -> kept
  mk(1, { s1: 0.55, s2: 0.5 }),                           // non-ring, weak -> check (tCheck 0.5)
  mk(2, { ring: true, s1: 0.92, s2: 0.4 }),               // ring that really scores like a catalog cover -> kept under the bar
  mk(3, { ring: true, s1: 0.6, s2: 0.5 }),                // ring floor-like, would be a 'check' sleeve with the bar off
  mk(4, { ring: true, s1: 0.65, s2: 0.6 }),               // ring floor-like, above tCheck
  mk(5, { ring: true, s1: 0.93, s2: 0.9 }),               // ring near-tie: passes tAccept (0.93 + 0.09 = 1.02 >= 0.9) but NOT the ring accept bar
  mk(6, { ring: true, embedded: false }),                 // ring candidate never embedded, sleeve-like: an 'unknown' with the bar off
];
const pre = items.map((x) => x.pre), scored = items.filter((x) => x.sc).map((x) => x.sc);
const base = { ...R.RECOGNIZER_DEFAULTS, tCheck: 0.5, maxCheck: 30, maxUnknown: 3 }, bar = { ...base, tRing: 0.7, tRingAccept: 1.1 };
const ids = (r) => r.kept.map((s) => s.i).sort((a, b) => a - b).join(','), weak = (r) => r.kept.filter((s) => s.weak).map((s) => s.i).sort().join(','), unk = (r) => r.unknown.map((s) => s.i).sort().join(',');
const off = R.decideSleeves(pre, scored, base), on = R.decideSleeves(pre, scored, bar);
t('(B) defaults: tRing and tRingAccept exist and are 0 (off = round 6)', R.RECOGNIZER_DEFAULTS.tRing === 0 && R.RECOGNIZER_DEFAULTS.tRingAccept === 0);
t('(B) bar OFF (round 6): the ring candidates are kept/checked exactly like any other (floor-like rings become weak "check" sleeves, the never-embedded one is "unknown")', ids(off) === '0,1,2,3,4,5' && weak(off) === '1,3,4' && unk(off) === '6', 'kept ' + ids(off) + ' weak ' + weak(off) + ' unknown ' + unk(off));
t('(B) bar OFF result is identical with or without the ring flag present (ring:true changes nothing until a bar is set)', JSON.stringify(off.kept.map((s) => [s.i, !!s.weak])) === JSON.stringify(R.decideSleeves(pre.map((p) => ({ ...p, c: { ...p.c, ring: undefined } })), scored.map((p) => ({ ...p, c: { ...p.c, ring: undefined } })), base).kept.map((s) => [s.i, !!s.weak])));
t('(B) bar ON: the high-scoring ring cell (2) is kept; every failing ring candidate (3, 4, 5) is DROPPED: not kept, not "check" (tCheck does not rescue it)', ids(on) === '0,1,2' && !on.kept.some((s) => [3, 4, 5].includes(s.i)), 'kept ' + ids(on) + ' weak ' + weak(on));
t('(B) bar ON: a ring candidate that fails is not reported unknown either, and the never-embedded ring candidate is not unknown', unk(on) === '', 'unknown ' + unk(on));
t('(B) bar ON: non-ring candidates behave exactly as in round 6 (0 kept, 1 still a weak check)', on.kept.find((s) => s.i === 0) && !on.kept.find((s) => s.i === 0).weak && !!on.kept.find((s) => s.i === 1)?.weak);
t('(B) the ring accept bar alone (tRingAccept) drops the near-tie ring (5) and keeps (2)', (() => { const r = R.decideSleeves(pre, scored, { ...base, tRingAccept: 1.1 }); return r.kept.some((s) => s.i === 2) && !r.kept.some((s) => s.i === 5); })());
t('(B) the s1 bar alone (tRing 0.7) drops the floor-like ring candidates (3, 4) and keeps (2, 5)', (() => { const r = R.decideSleeves(pre, scored, { ...base, tRing: 0.7 }); return r.kept.some((s) => s.i === 2) && r.kept.some((s) => s.i === 5) && !r.kept.some((s) => [3, 4].includes(s.i)); })());

// ---- (C) chooseForEmbed: ring crops after non-ring, bounded ----
{
  const prs = [], mkp = (i, ring, score) => ({ c: { quad: sq(i), score, look: 0.9, ...(ring ? { ring: true } : {}) }, i, ts: 0.9 });
  for (let i = 0; i < 3; i++) prs.push(mkp(i, false, 0.4));   // three plausible non-ring quads
  for (let i = 3; i < 8; i++) prs.push(mkp(i, true, 0.95));   // five ring quads that out-rank them
  const cfg = { ...R.RECOGNIZER_DEFAULTS, maxEmbed: 2, maxEmbedCap: 5 }, ringN = (ch) => ch.filter((x) => x.c.ring).length;
  const offC = R.chooseForEmbed(prs, cfg), onC = R.chooseForEmbed(prs, { ...cfg, tRing: 0.7 });
  t('(C) bar OFF (round 6): the high-scoring ring cells take the budget slots (displace non-ring ones)', offC.length === 5 && ringN(offC) >= 3, 'chosen ' + offC.length + ' ring ' + ringN(offC));
  t('(C) bar ON: all 3 non-ring quads are embedded first, ring crops only fill the rest, total <= maxEmbedCap (5): 3 non-ring + 2 ring', onC.length === 5 && ringN(onC) === 2 && onC.filter((x) => !x.c.ring).length === 3, 'chosen ' + onC.length + ' ring ' + ringN(onC));
  const capped = R.chooseForEmbed(prs, { ...cfg, maxEmbedCap: 3, tRing: 0.7 });
  t('(C) bar ON, cap 3: ring crops are bounded (0 ring crops when the cap is used by non-ring quads)', capped.length === 3 && ringN(capped) === 0);
  t('(C) no ring candidate in the list: bar ON and OFF choose identically', JSON.stringify(R.chooseForEmbed(prs.slice(0, 3), cfg).map((x) => x.i)) === JSON.stringify(R.chooseForEmbed(prs.slice(0, 3), { ...cfg, tRing: 0.7 }).map((x) => x.i)));
}

// ---- (D) real-tune: constraint, tie rule, tune-set rule ----
const RT = await tryImp('tools/vv-capture/real-tune.mjs');
if (RT.__error) { for (const n of ['better() is exported', 'tuneLoop refuses a combo with false sleeves', 'tie rule', 'checkTuneSet refuses a mixed set']) t('(D) ' + n, false, 'real-tune.mjs not importable: ' + RT.__error); }
else {
  const grid = { base: { config: {}, finder: { lattice: {} } }, stages: [[{ target: 'lattice', key: 'extendActivity', values: [25, 45, 55] }, { target: 'config', key: 'tRing', values: [0, 0.7] }]] };
  // stub scorer: the loosest gate with the bar off gets MORE hits but 1 false sleeve (penalised objective still wins unconstrained); ring crops fall as the gate tightens
  const stub = async ({ config, finderOptions }) => { const a = finderOptions.lattice.extendActivity, bar = config.tRing > 0, loose = a === 25 && !bar; return { top1: loose ? 61 : 58, top1Pct: 0, top5Pct: 0, recallPct: 0, falseSleeves: loose ? 1 : (a === 35 ? 0 : 0), embedded: [20, 20, 20], ringEmbedded: a === 25 ? [4, 2, 2] : a === 45 ? [1, 1, 1] : [0, 0, 0] }; };
  const free = await RT.tuneLoop({ tune: [1, 2, 3], grid, embedder: null, evaluate: stub }), strict = await RT.tuneLoop({ tune: [1, 2, 3], grid, embedder: null, requireZeroFalse: true, evaluate: stub });
  t('(D) unconstrained: a false sleeve is only PENALISED, so the +3 hit combo (activity 25, bar off, 1 false) still wins the objective', free.finderOptions.lattice.extendActivity === 25 && !free.config.tRing, JSON.stringify([free.finderOptions.lattice.extendActivity, free.config.tRing]));
  t('(D) --require-zero-false: that combo is INELIGIBLE; the choice has 0 false sleeves', strict.trace.filter((r) => r.falseSleeves > 0).every((r) => r.eligible === false) && !(strict.finderOptions.lattice.extendActivity === 25 && !strict.config.tRing), JSON.stringify([strict.finderOptions.lattice.extendActivity, strict.config.tRing]));
  t('(D) tie rule: among eligible equal-top-1 combos, the FEWEST ring crops (activity 55), then the strictest bar (tRing 0.7)', strict.finderOptions.lattice.extendActivity === 55 && strict.config.tRing === 0.7, JSON.stringify([strict.finderOptions.lattice.extendActivity, strict.config.tRing]));
  const none = await RT.tuneLoop({ tune: [1, 2, 3], grid, embedder: null, requireZeroFalse: true, evaluate: async () => ({ top1: 5, falseSleeves: 1, embedded: [1], ringEmbedded: [0] }) }).then(() => 'chosen', (e) => 'threw');
  t('(D) --require-zero-false with NO eligible combination throws instead of returning a false-sleeve config', none === 'threw');
  t('(D) checkTuneSet still refuses a mixed CLI tune set and accepts 1,2,3 and 4,5', !!RT.checkTuneSet([1, 4]) && !!RT.checkTuneSet([3, 4, 5]) && RT.checkTuneSet([1, 2, 3]) === null && RT.checkTuneSet([4, 5]) === null);
  const leak = await RT.tuneLoop({ tune: [1, 2, 3], grid, embedder: null, exclude: 2, evaluate: stub }).then(() => 'ran', (e) => /leakage/.test(e.message) ? 'refused' : 'other');
  t('(D)/(E) tuneLoop with exclude = a photo in the tune set refuses (leakage rule in code)', leak === 'refused');
}

// ---- (E) real-loo fold generator ----
const LOO = await tryImp('tools/vv-capture/real-loo.mjs'), NA = await tryImp('tools/vv-capture/node-adapter.mjs');
if (LOO.__error) { for (const n of ['every photo is tested exactly once', 'never in its own tune set', 'pooled sum equals sum of folds', 'runLoo never tunes on the test photo']) t('(E) ' + n, false, 'real-loo.mjs not importable: ' + LOO.__error); }
else {
  const fs = LOO.folds([1, 2, 3, 4, 5]);
  t('(E) 5 folds, every photo tested exactly once', fs.length === 5 && [1, 2, 3, 4, 5].every((p) => fs.filter((f) => f.test === p).length === 1));
  t('(E) a photo is never in its own tune set; each tune set is the other four', fs.every((f) => !f.tune.includes(f.test) && f.tune.length === 4 && [1, 2, 3, 4, 5].every((p) => p === f.test || f.tune.includes(p))));
  const mkc = (n) => ({ sleeves: n + 3, found: n + 2, inIndex: n + 2, inIndexTop1: n, inIndexTop5: n + 1, top1: n, top5: n + 1, foundInIndex: n + 2, notInIndex: 1, notInIndexFlaggedUnknown: 0 }), seen = [];
  const res = await LOO.runLoo({ grid: { base: {} }, embedder: null, tune: async ({ tune, exclude }) => { seen.push({ tune, exclude }); return { config: {}, finderOptions: {} }; }, score: async ({ photos }) => ({ counts: mkc(photos[0] * 2), top1: photos[0] * 2, inIndex: photos[0] * 2 + 2, top1Pct: 0, falseSleeves: 0 }) });
  t('(E) runLoo hands each fold a tune set that excludes the test photo (and says so via exclude)', seen.length === 5 && seen.every((s, k) => s.exclude === k + 1 && !s.tune.includes(s.exclude)));
  const sum = NA.sumCounts(res.folds.map((f) => f.counts));
  t('(E) pooled counts equal the sum of the fold counts (sumCounts) and pooled top-1 = sum of fold hits', JSON.stringify(res.pooled.counts) === JSON.stringify(sum) && res.pooled.top1 === res.folds.reduce((a, f) => a + f.counts.inIndexTop1, 0) && res.pooled.inIndex === res.folds.reduce((a, f) => a + f.counts.inIndex, 0), 'top1 ' + res.pooled.top1 + '/' + res.pooled.inIndex);
}

console.log(fails ? `FAIL t976u-ring-bar (${fails} failing)` : 'PASS t976u-ring-bar'); process.exit(fails ? 1 : 0);
