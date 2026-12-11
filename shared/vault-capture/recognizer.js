// shared/vault-capture/recognizer.js : the Vinyl Vault shelf-photo recognizer core (t947u stage 1). ES module, no window/DOM/Node globals.
// recognize(image) = sleeve finder (classical, many candidate quads) -> warp every candidate to a square -> CHEAP verify with the thumbnail descriptor against the catalog index
//   -> embed only the best few with the injected model -> fused (embedding + thumbnail) nearest neighbours -> overlap suppression
//   -> per sleeve {box, quad, candidates[top 5], confidence, status}. Weak/unknown sleeves may use the injected OCR + live catalog TEXT search.
// PRIVACY CONTRACT (asserted by checks/t947u-capture-contract.mjs with an instrumented fetch): the only network calls this file can make are catalog TEXT queries
// (artist/album words) and public artwork GETs for candidate albums. No photo pixel, crop, embedding or OCR image is ever placed in a request or passed to any fetch.
// DISCLOSURE for the stage-2 UI: when a sleeve is weak/unknown, the OCR text read from the photo leaves the device inside the iTunes search URL (itunes.apple.com/search?term=...).
//   That is TEXT only (cover words), never pixels; show this to the user before enabling the live lookup.
// Everything the core needs is injected: { embedder, index, finder?, ocr?(cropImage)->text, fetchFn?, decodeImage?(ArrayBuffer)->{data,width,height}, now? }.
import { findSleeveCandidates } from './finder.js';
import { warpQuadToSquare, quadBBox, quadIoU } from './geometry.js';
import { searchIndex, searchThumb } from './index.js';
import { thumbDescriptor } from './descriptor.js';
import { itunesSearchAlbums, textSim } from './catalog.js';

export const RECOGNIZER_DEFAULTS = Object.freeze({
  maxCandidates: 40,       // finder quads considered (cheap: warp + thumbnail only)
  maxEmbed: 16,            // finder quads that reach the neural model (the cost knob; round 3 on DEV: 12 -> 16, +1.1 pt top-1, ~+19% box CPU)
  maxEmbedCap: 0, budgetMinScore: 0.15,   // adaptive embed budget: up to maxEmbedCap quads with finder score >= budgetMinScore (0 = fixed budget, round-3 behaviour)
  chooseIoU: 0.6,         // a quad overlapping an already chosen one this much is not embedded again
  orderMix: 0.8,           // ordering of quads for the model: (1-mix)*thumbnail evidence + mix*finder score
  tThumbMin: 0.3,          // a quad whose best thumbnail match is below this never reaches the model
  cropSize: 224, inset: 0.02,
  tRing: 0, tRingAccept: 0,   // t976u r7 RING BAR: a candidate from the lattice extension ring (c.ring) is kept only if fused s1 >= tRing AND s1 + wMargin*(s1-s2) >= tRingAccept (both 0 = off = round 6). A ring candidate failing it is DROPPED (not kept, not 'check', not unknown)
  tCheck: 0, maxCheck: 8,  // t976u: a scored box below the accept bar but with fused top-1 >= tCheck is reported as status 'check' (0 = off, round-4 behaviour); at most maxCheck
  viewMask: null,          // t976u: which index views are searched (null = all; e.g. [0,1] = the round-4 views of a round-5 index)
  wThumb: 0.5,             // fusion weight of the thumbnail cosine next to the embedding cosine
  tAccept: 0.9,            // accept score (s1 + wMargin * margin) needed to call a candidate a sleeve of a known album (round 3 on DEV)
  tConfident: 0.95, tMargin: 0.05,   // confident = fused score high AND clear of the runner-up
  tFloor: 0.6,              // ...but never below this fused score, however clear the margin (round 3)
  wMargin: 3,              // accept score = s1 + wMargin * (s1 - s2): a clear winner may sit lower, a near-tie must sit higher (round 3, chosen on DEV)
  wText: 0.1, ocrMargin: 0.1,   // OCR tie-break: only when ocr is injected and a kept sleeve's winner is within ocrMargin of the runner-up, each top-k score
                                // gains wText * textSim(cover text, artist + album). NOT tuned: the offline DEV harness wires no OCR.
  rerankInsets: Object.freeze([]), rerankMargin: 0.1, maxRerank: 4,   // multi-crop rerank: up to maxRerank near-tie candidates (margin < rerankMargin) are re-embedded at
                                // these extra insets and their averaged embedding re-searched (off when empty; chosen on DEV)
  unknownMargin: 0.05,     // a kept sleeve whose winner is this close to the runner-up is reported 'unknown' (its suggestions are still offered)
  overlapIoU: 0.3,         // two kept sleeves may overlap less than this (stacks overlap a little)
  sameIdIoU: 0.12,         // two candidates with the SAME top-1 album and any real overlap are one sleeve
  unknownMinLook: 0.6, unknownMinScore: 0.7, maxUnknown: 3,   // a below-threshold quad this "sleeve-like" (finder appearance + score) is offered as an unknown album
  tLive: 0.8,              // live-searched artwork must embed this close to the crop to be offered
  topK: 5, liveQueries: 3, liveResults: 6,
  debug: false,
});

const insetQuad = (q, f) => { const cx = q.reduce((s, p) => s + p[0], 0) / 4, cy = q.reduce((s, p) => s + p[1], 0) / 4; return q.map(([x, y]) => [cx + (x - cx) * (1 - 2 * f), cy + (y - cy) * (1 - 2 * f)]); };
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Monotone in (best fused score, margin over the runner-up). 0..1. Exported so tests can assert the ordering contract. */
export function confidenceOf(s1, s2, cfg = RECOGNIZER_DEFAULTS) {
  return clamp01(0.7 * clamp01((s1 - cfg.tAccept) / (cfg.tConfident - cfg.tAccept + 0.1)) + 0.3 * clamp01((s1 - s2) / (cfg.tMargin * 2.5)));
}

const ringGateOn = (cfg) => cfg.tRing > 0 || cfg.tRingAccept > 0;

/** Pure: which warped candidates reach the model. pre: [{c:{quad,score,look}, ts (best thumbnail cosine)}]. Best (thumbnail evidence + finder score) first,
 * near-duplicates of an already chosen quad skipped, at most cfg.maxEmbed. Exported so the offline tuner replays exactly this code. */
export function chooseForEmbed(pre, cfg = RECOGNIZER_DEFAULTS) {
  if (ringGateOn(cfg) && pre.some((x) => x.c.ring)) {   // t976u r7: ring candidates never displace non-ring ones. Non-ring choice = EXACTLY round 6 on the non-ring set; ring crops then fill what is left of the budget (<= max(maxEmbed, maxEmbedCap))
    const base = chooseForEmbed(pre.filter((x) => !x.c.ring), cfg), cap = Math.max(cfg.maxEmbed, cfg.maxEmbedCap || 0), plausible = (x) => x.c.score >= cfg.budgetMinScore;
    const rank = (x) => (1 - cfg.orderMix) * x.ts + cfg.orderMix * Math.min(1, x.c.score), rings = pre.filter((x) => x.c.ring && x.ts >= cfg.tThumbMin).sort((a, b) => (plausible(b) - plausible(a)) || rank(b) - rank(a)), out = [...base];
    for (const x of rings) { if (out.length >= cap) break; if (out.some((k) => quadIoU(x.c.quad, k.c.quad, 4) >= cfg.chooseIoU)) continue; out.push(x); }
    return out;
  }
  const rank = (x) => (1 - cfg.orderMix) * x.ts + cfg.orderMix * Math.min(1, x.c.score), order = pre.filter((x) => x.ts >= cfg.tThumbMin).sort((a, b) => rank(b) - rank(a)), chosen = [];
  // adaptive budget (t976u): a real photo holds 20-24 sleeves, a fixed 16 can never reach them all. The budget follows how many DISTINCT plausible quads the finder
  // sees (finder score >= budgetMinScore), never below maxEmbed and never above maxEmbedCap (the CPU bound). maxEmbedCap <= maxEmbed switches this off.
  const cap = Math.max(cfg.maxEmbed, cfg.maxEmbedCap || 0), distinct = [];
  if (cap <= cfg.maxEmbed) {   // fixed budget (round 3), unchanged: the first maxEmbed distinct quads in mixed-rank order
    for (const x of order) { if (distinct.length >= cfg.maxEmbed) break; if (distinct.some((k) => quadIoU(x.c.quad, k.c.quad, 4) >= cfg.chooseIoU)) continue; distinct.push(x); }
    return distinct;
  }
  // adaptive budget (GPT review t976u): dedup the WHOLE list (the finder caps it at maxCandidates), count the DISTINCT plausible quads (finder score >= budgetMinScore) in it,
  // and select plausible quads first, so low-score junk ranked above them cannot take their slots. maxEmbedCap bounds how many are embedded (CPU).
  const plausibleFirst = [...order.filter((x) => x.c.score >= cfg.budgetMinScore), ...order.filter((x) => !(x.c.score >= cfg.budgetMinScore))];   // plausible quads win an overlap against junk
  for (const x of plausibleFirst) { if (distinct.some((k) => quadIoU(x.c.quad, k.c.quad, 4) >= cfg.chooseIoU)) continue; distinct.push(x); }
  const plausible = distinct.filter((x) => x.c.score >= cfg.budgetMinScore), rest = distinct.filter((x) => !(x.c.score >= cfg.budgetMinScore));
  const budget = Math.min(cap, Math.max(cfg.maxEmbed, plausible.length));
  for (const x of [...plausible, ...rest]) { if (chosen.length >= budget) break; chosen.push(x); }
  return chosen;
}

/** Pure: index status of a kept sleeve. */
export function statusOf(s, cfg = RECOGNIZER_DEFAULTS) { if (s.weak) return 'check'; if (s.s1 - s.s2 < cfg.unknownMargin && s.s1 < cfg.tConfident) return 'unknown'; return s.s1 >= cfg.tConfident && s.s1 - s.s2 >= cfg.tMargin ? 'confident' : 'check'; }

/** Pure: which embedded candidates become known-album sleeves (kept) and which strong-looking quads become unknown-album sleeves.
 * scored: [{...pre item, top:[{i,score}], s1, s2}]. Exported so the offline tuner replays exactly this code. */
export function decideSleeves(pre, allScored, cfg = RECOGNIZER_DEFAULTS) {
  // t976u r7 ring bar: an extension-ring candidate must clear its own, stricter bar on the recognizer's score; one that fails is dropped from EVERY pass below (kept, check, unknown)
  const ringOn = ringGateOn(cfg), ringFails = (x) => ringOn && !!x.c.ring && !(x.s1 >= cfg.tRing && x.s1 + cfg.wMargin * (x.s1 - x.s2) >= cfg.tRingAccept);
  const scored = ringOn ? allScored.filter((x) => !ringFails(x)) : allScored;
  const kept = [], acc = (x) => (x.s1 < cfg.tFloor ? -Infinity : x.s1 + cfg.wMargin * (x.s1 - x.s2));
  const dupOfKept = (s) => kept.some((k) => { const iou = quadIoU(s.c.quad, k.c.quad, 4); return iou >= cfg.overlapIoU || (iou >= cfg.sameIdIoU && k.top[0].i === s.top[0].i); });   // ONE duplicate rule for the accept pass and the tCheck pass
  for (const s of scored.filter((x) => acc(x) >= cfg.tAccept).sort((a, b) => acc(b) - acc(a))) {
    if (!dupOfKept(s)) kept.push(s);
  }
  // t976u "found but dropped": a real box whose best album is decent but misses the accept bar (a near-tie, a dim sleeve) is reported for the user to CHECK instead of vanishing
  // (it costs one false sleeve only when the box is not a sleeve). tCheck 0 = off (round 4). Weak sleeves are always status 'check', never 'confident'.
  if (cfg.tCheck > 0) {
    let weak = 0;
    for (const s of scored.filter((x) => !kept.includes(x) && x.s1 >= cfg.tCheck).sort((a, b) => b.s1 - a.s1)) {
      if (weak >= cfg.maxCheck) break;
      if (dupOfKept(s)) continue;
      kept.push({ ...s, weak: true }); weak++;   // a COPY: the caller's scored objects are never flagged, so replaying the same input (the tuner) gives the same status every time
    }
  }
  // unknown (not-in-index) sleeves: a strong-looking quad that matched nothing well (embedded below the accept bar, or never worth a model run because
  // no catalog thumbnail resembles it) and overlaps nothing already kept. Capped so a cluttered table cannot flood the review list.
  const unknown = [], scoredOf = new Map(scored.map((x) => [x.i, x]));
  for (const x of pre.filter((p) => { const sc = scoredOf.get(p.i); return !(ringOn && p.c.ring) && (!sc || acc(sc) < cfg.tAccept) && p.c.look >= cfg.unknownMinLook && p.c.score >= cfg.unknownMinScore; }).sort((a, b) => b.c.score - a.c.score)) {
    if (unknown.length >= cfg.maxUnknown) break;
    if (![...kept, ...unknown].some((k) => quadIoU(x.c.quad, k.c.quad, 4) >= 0.1)) unknown.push({ ...x, vec: scoredOf.get(x.i)?.vec || null, top: scoredOf.get(x.i)?.top || null });
  }
  return { kept, unknown };
}

/** Pure: OCR tie-break. top: [{i, score}] best first; text: words read from the cover. Re-sorted copy with score += wText * textSim(text, artist album). */
export function fuseText(top, text, entries, cfg = RECOGNIZER_DEFAULTS) {
  if (!text || !cfg.wText) return top;
  return top.map((m) => ({ ...m, score: m.score + cfg.wText * textSim(text, entries[m.i].artist + ' ' + entries[m.i].album) })).sort((a, b) => b.score - a.score);
}

export function createRecognizer({ embedder, index, finder = findSleeveCandidates, ocr = null, fetchFn = null, decodeImage = null, now = () => Date.now(), config = {}, finderOptions = {} } = {}) {
  if (!embedder || !index) throw new Error('createRecognizer needs { embedder, index }');
  const cfg = { ...RECOGNIZER_DEFAULTS, ...config }, fopts = { maxCandidates: cfg.maxCandidates, ...finderOptions };
  const cand = (m) => { const e = index.entries[m.i]; return { source: e.source, id: e.id, artist: e.artist, album: e.album, artworkUrl: e.artworkUrl, score: Math.round(m.score * 1e4) / 1e4 }; };

  // unknown / weak sleeve: read the cover text, search the catalog by TEXT, embed the candidates' public artwork, rerank by image similarity
  async function liveLookup(cropImg, qvec, stats) {
    if (!ocr || !fetchFn || !decodeImage) return null;
    const t = now(), text = await ocr(cropImg); stats.ocrMs += now() - t;
    const words = String(text || '').replace(/[^A-Za-z0-9 '&.]+/g, ' ').split(/\s+/).filter((w) => w.length > 1);
    if (words.length < 2) return { text, cands: [] };
    const queries = [words.slice(0, 6).join(' ')]; if (words.length > 6) queries.push(words.slice(0, 3).join(' '));
    const found = new Map();
    for (const q of queries.slice(0, cfg.liveQueries)) {
      stats.networkCalls++;
      try { for (const r of await itunesSearchAlbums(fetchFn, q, { limit: cfg.liveResults })) found.set(r.id, r); } catch { /* offline/blocked: fall through to "type it" */ }
    }
    const list = [...found.values()].slice(0, cfg.liveResults * 2), rerank = [];
    for (const r of list) {
      let decoded = null; try { stats.networkCalls++; const res = await fetchFn(r.artworkUrl, { method: 'GET' }); if (res.ok) decoded = await decodeImage(await res.arrayBuffer()); } catch { decoded = null; }
      if (!decoded) continue;
      const [v] = await embedder.embed([decoded]), th = thumbDescriptor(decoded), c = warpedThumb(cropImg);
      let s = 0, u = 0; const q = qvec; for (let k = 0; k < v.length; k++) s += v[k] * q[k]; for (let k = 0; k < th.length; k++) u += th[k] * c[k];
      rerank.push({ source: r.source, id: r.id, artist: r.artist, album: r.album, artworkUrl: r.artworkUrl, score: Math.round((0.5 * s + 0.5 * u + 0.05 * textSim(text, r.artist + ' ' + r.album)) * 1e4) / 1e4 });
    }
    rerank.sort((a, b) => b.score - a.score);
    return { text, cands: rerank };
  }
  const warpedThumb = (im) => thumbDescriptor(im);

  async function recognize(img) {
    const T0 = now(), stats = { candidates: 0, embedded: 0, networkCalls: 0, ocrMs: 0 }, dbg = cfg.debug ? [] : null;
    let t = now(); const found = finder(img, fopts).slice(0, cfg.maxCandidates); const findMs = now() - t; stats.candidates = found.length;
    // cheap stage: warp + thumbnail verify every candidate
    t = now();
    const pre = found.map((c, i) => { const crop = warpQuadToSquare(img, insetQuad(c.quad, cfg.inset), cfg.cropSize), th = thumbDescriptor(crop), tt = searchThumb(index, th, 1, { views: cfg.viewMask })[0]; return { c, i, crop, th, ts: tt ? tt.score : 0 }; });
    const warpMs = now() - t;
    const chosen = chooseForEmbed(pre, cfg);
    t = now(); const vecs = chosen.length ? await embedder.embed(chosen.map((x) => x.crop)) : []; const embedMs = now() - t; stats.embedded = vecs.length; stats.ringEmbedded = chosen.filter((x) => x.c.ring).length;
    t = now();
    const scored = chosen.map((x, k) => { const top = searchIndex(index, { vec: vecs[k], thumb: x.th }, cfg.topK, { wThumb: cfg.wThumb, views: cfg.viewMask }); return { ...x, vec: vecs[k], top, s1: top[0]?.score ?? 0, s2: top[1]?.score ?? 0 }; });
    if (cfg.rerankInsets.length) {   // near-ties: a few extra crops of the same quad, averaged embedding, search again
      const near = scored.filter((x) => x.s1 - x.s2 < cfg.rerankMargin).sort((a, b) => b.s1 - a.s1).slice(0, cfg.maxRerank);
      if (near.length) {
        const crops = near.flatMap((x) => cfg.rerankInsets.map((f) => warpQuadToSquare(img, insetQuad(x.c.quad, f), cfg.cropSize))), t1 = now(), ev = await embedder.embed(crops), R = cfg.rerankInsets.length;
        stats.embedded += ev.length; stats.ringEmbedded += near.filter((x) => x.c.ring).length * R; stats.rerankMs = now() - t1;
        near.forEach((x, k) => { const v = Float32Array.from(x.vec); for (let r = 0; r < R; r++) { const e = ev[k * R + r]; for (let d = 0; d < v.length; d++) v[d] += e[d]; } for (let d = 0; d < v.length; d++) v[d] /= R + 1; const top = searchIndex(index, { vec: v, thumb: x.th }, cfg.topK, { wThumb: cfg.wThumb, views: cfg.viewMask }); Object.assign(x, { top, s1: top[0]?.score ?? 0, s2: top[1]?.score ?? 0 }); });
      }
    }
    if (dbg) for (const x of pre) { const s = scored.find((y) => y.i === x.i); dbg.push({ ...(x.c.ring ? { ring: true } : {}), quad: x.c.quad, finderScore: x.c.score, look: x.c.look, thumb: x.ts, embedded: !!s, s1: s ? s.s1 : null, top1: s ? s.top[0].i : null, ...(cfg.debug === 'full' ? { th: Array.from(x.th), vec: s ? Array.from(s.vec) : null } : {}) }); }
    const { kept, unknown } = decideSleeves(pre, scored, cfg);
    // OCR tie-break for near-ties only (never for a confident match, so a clear index hit still reads no text and makes no call)
    if (ocr && cfg.wText > 0) for (const s of kept) {
      if (statusOf(s, cfg) === 'confident' || s.s1 - s.s2 >= cfg.ocrMargin) continue;
      try { const t0 = now(), text = await ocr(s.crop); stats.ocrMs += now() - t0; const top = fuseText(s.top, text, index.entries, cfg); if (top !== s.top) { s.top = top; s.s1 = top[0].score; s.s2 = top[1]?.score ?? 0; s.ocrFused = true; } } catch { /* OCR failure: keep the image ranking */ }
    }
    const matchMs = now() - t, sleeves = [];
    for (const s of kept) sleeves.push({ box: quadBBox(s.c.quad).map(Math.round), quad: s.c.quad, candidates: s.top.map(cand), confidence: Math.round(confidenceOf(s.s1, s.s2, cfg) * 1e3) / 1e3, status: s.ocrFused && statusOf(s, cfg) === 'confident' ? 'check' : statusOf(s, cfg), via: s.ocrFused ? 'index+ocr' : 'index', ...(statusOf(s, cfg) === 'unknown' ? { fallback: 'type-it' } : {}) });
    for (const s of unknown) {
      let live = null; try { if (ocr && fetchFn && decodeImage) { const v = s.vec || (await embedder.embed([s.crop]))[0]; live = await liveLookup(s.crop, v, stats); } } catch { live = null; }
      const best = live?.cands?.[0];
      if (best && best.score >= cfg.tLive) sleeves.push({ box: quadBBox(s.c.quad).map(Math.round), quad: s.c.quad, candidates: live.cands.slice(0, cfg.topK), confidence: Math.round(clamp01((best.score - cfg.tLive) / 0.1) * 1e3) / 1e3, status: 'check', via: 'live-text' });
      else sleeves.push({ box: quadBBox(s.c.quad).map(Math.round), quad: s.c.quad, candidates: (s.top || []).map(cand), confidence: 0, status: 'unknown', via: 'none', fallback: 'type-it' });   // low-score suggestions are still offered; the user may tap one or type it
    }
    sleeves.sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]);
    return { sleeves, timing: { findMs, warpMs, embedMs, matchMs, ocrMs: stats.ocrMs, totalMs: now() - T0 }, stats, debug: dbg };
  }
  return { recognize, config: cfg };
}
