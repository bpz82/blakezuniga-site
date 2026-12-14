// t547u-slideshow-featured (Blake t547u / t549u, 8:08 AM ET Nov 29 2026):
// Batch one — 29 featured photos always play first on the Precious Memories
// home slideshow, still randomized, on EVERY pass; the rest follow, also
// reshuffled each pass. Photos 119–121 (headphones, headphones-1, headphones-2)
// are dropped from the manifest only (image files kept). Clicking the panel
// opens the film browser on the full remaining list, not only featured.
// Runs: Node, no browser, no deps. Runtime < 1 s. Exit 0 = PASS, 1 = FAIL.
// MEASUREMENT CHANGE (t549u): catalog 164→161; featured is the 29 batch-one
// ids; every pass is featured-first (the previous later-pass full mix is retired);
// film-browser scroll list = every remaining photo. Dummy picks stay check-only.
// MEASUREMENT CHANGE (t1003u, Blake's OK by name 9:01 PM ET Dec 13 2026): Blake cut 38 photos in the
// layout editor; catalog 161→123; featured 29→25 (batch one minus 2g0a5683, cole-martin, cole-ryu,
// thomas-57c133, which are among the 38). Only those numbers/lists moved: BATCH_ONE stays Blake's
// original 29 (history), FEATURED_NOW is the live 25 in the same order, CUT_FEATURED the 4 gone.
// Every other assertion is unchanged and equally strict. Fail-before/pass-after: checks/logs/t547u-*-t1003u-*.log.
// Evidence, logs under /workspace/website/slideshow-featured-notes/logs/ and checks/logs/:
//   every-pass rule fail-before (0f62bfb tree): t547u-slideshow-featured-t549u-before.log -> FAIL
//   after this change:                          t547u-slideshow-featured-t549u-after.log  -> PASS
import { readFileSync, existsSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => readFileSync(path.join(root, p), 'utf8');
let fails = 0;
const t = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const info = (s) => console.log(`     ${s}`);

const manPath = 'photo-tv/photos.json';
const helperPath = 'photo-tv/slideshow-order.js';
const tvPath = 'photo-tv/photo-tv.js';
const fbPath = 'photo-tv/film-browser.js';

// Dummy picks for helper tests only (still in the remaining catalog). Never a substitute for the live featured list.
const DUMMY = ['2g0a5608', 'blake-8376b-00', 'acoustic-cb', 'amp-1', 'back', 'band-c'];
const DUMMY_UNKNOWN = 'not-a-real-photo-t547u';
const OLD_SHUFFLE = 'const order = photos.map((_, i) => i); for (let i = order.length - 1; i > 0; i--)';

// Blake t549u batch one, contact-sheet numbers, in the order he sent them.
const BATCH_ONE = [
  '2g0a5608', '2g0a5636', '2g0a5683', 'acoustic-cb', 'back', 'bz-uglee',
  'coleclear', 'cole-martin', 'cole-ryu', 'blake-8376b-16',
  'f87a8451', 'f87a7985', 'f87a8565',
  'ct-yarmouth-gig-iconic-cole-1', 'ct-yarmouth-gig-iconic-cole-2',
  'ct-yarmouth-gig-mic-stand-view', 'ct-yarmouth-gig-peoples-view-of-cole-2',
  'ediwnas-with-jonny-1', 'img-5918', 'red-guin-3', 'red-guin-1', 'blake-img-2307',
  'sagg-ris-1', 'trio-bros-1', 'blake-img-6882', 'thomas-57c133',
  'ir2a9046', 'maine-local-living-bros-5', 'vert-red-and-white-guits',
];
const CUT_FEATURED = ['2g0a5683', 'cole-martin', 'cole-ryu', 'thomas-57c133'];
const FEATURED_NOW = BATCH_ONE.filter((id) => !CUT_FEATURED.includes(id));
const REMOVED = [
  { id: 'headphones', tv: 'photo-tv/photos/tv/headphones.webp', full: 'photo-tv/photos/full/headphones.webp' },
  { id: 'headphones-1', tv: 'photo-tv/photos/tv/headphones-1.webp', full: 'photo-tv/photos/full/headphones-1.webp' },
  { id: 'headphones-2', tv: 'photo-tv/photos/tv/headphones-2.webp', full: 'photo-tv/photos/full/headphones-2.webp' },
];
const EXPECT_COUNT = 123;
const EXPECT_FEATURED = 25;

function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

let man = null;
try { man = JSON.parse(rd(manPath)); } catch (e) { t('photos.json parses', false, String(e)); }
t('photos.json parses as an object', !!(man && typeof man === 'object' && !Array.isArray(man)));
const photos = man && Array.isArray(man.photos) ? man.photos : [];
const n = photos.length;
t('photos.json lists 123 slideshow photos (count field and array)', n === EXPECT_COUNT && man && man.count === EXPECT_COUNT, `len ${n} count ${man && man.count}`);
const ids = photos.map((p) => p && p.id);
t('every photo has a unique id', ids.length === n && new Set(ids).size === n && n === EXPECT_COUNT);
t('dummy check picks still exist in the manifest', DUMMY.every((id) => ids.includes(id)), DUMMY.filter((id) => !ids.includes(id)).join(','));
t('featured ids all exist in the remaining photos', FEATURED_NOW.every((id) => ids.includes(id)), FEATURED_NOW.filter((id) => !ids.includes(id)).join(','));
t('the 4 cut batch-one ids (t1003u) are not in the manifest', CUT_FEATURED.every((id) => !ids.includes(id)), CUT_FEATURED.filter((id) => ids.includes(id)).join(','));

const removedIds = REMOVED.map((r) => r.id);
t('removed photos 119–121 are not in the manifest', removedIds.every((id) => !ids.includes(id)), removedIds.filter((id) => ids.includes(id)).join(','));
for (const r of REMOVED) {
  t(`removed ${r.id}: tv and full image files still on disk (not deleted)`, existsSync(path.join(root, r.tv)) && existsSync(path.join(root, r.full)), `${r.tv} ${r.full}`);
}

const featuredOk = man && Array.isArray(man.featured);
t('photos.json has a featured array of 25 ids (batch one minus the 4 cut)', featuredOk && man.featured.length === EXPECT_FEATURED, featuredOk ? `length ${man.featured.length}` : `missing`);
if (featuredOk) {
  const unknown = man.featured.filter((id) => !ids.includes(id));
  const dups = man.featured.filter((id, i) => man.featured.indexOf(id) !== i);
  t('live featured ids are all known and unique', unknown.length === 0 && dups.length === 0, `unknown ${unknown.join(',') || 'none'} dups ${dups.join(',') || 'none'}`);
  t('live featured list is exactly Blake’s batch-one ids minus the 4 cut, in the order he sent',
    man.featured.length === FEATURED_NOW.length && man.featured.every((id, i) => id === FEATURED_NOW[i]));
  info(`live featured count: ${man.featured.length}`);
}

const helperAbs = path.join(root, helperPath);
t('photo-tv/slideshow-order.js exists', existsSync(helperAbs));

let helper = null;
if (existsSync(helperAbs)) {
  try {
    helper = await import(pathToFileURL(helperAbs).href + '?t=' + Date.now());
  } catch (e) {
    t('slideshow-order.js imports in Node (no browser, no THREE)', false, String(e));
  }
}
t('helper exports buildSlideshowOrder and createSlideshowQueue', !!(helper && typeof helper.buildSlideshowOrder === 'function' && typeof helper.createSlideshowQueue === 'function'));

if (helper && typeof helper.buildSlideshowOrder === 'function') {
  const { buildSlideshowOrder, createSlideshowQueue } = helper;
  const sameArr = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const isPerm = (order, len) => Array.isArray(order) && order.length === len && new Set(order).size === len && order.every((i) => Number.isInteger(i) && i >= 0 && i < len);
  const startsFeatured = (order, featIdx) => order.slice(0, featIdx.length).every((i) => featIdx.includes(i)) && new Set(order.slice(0, featIdx.length)).size === featIdx.length && featIdx.every((i) => order.slice(0, featIdx.length).includes(i)) && order.slice(featIdx.length).every((i) => !featIdx.includes(i)) && order.slice(featIdx.length).length === n - featIdx.length;

  const emptyA = buildSlideshowOrder(photos, [], { pass: 'first', random: lcg(1) });
  const emptyB = buildSlideshowOrder(photos, null, { pass: 'first', random: lcg(1) });
  const emptyC = buildSlideshowOrder(photos, undefined, { pass: 'first', random: lcg(1) });
  t('empty featured, first pass: permutation of all photos', isPerm(emptyA, n));
  t('empty / null / missing featured with the same seed match (full shuffle)', sameArr(emptyA, emptyB) && sameArr(emptyA, emptyC));
  const emptyLater = buildSlideshowOrder(photos, [], { pass: 'later', random: lcg(1) });
  t('empty featured, later pass: same full shuffle as first (no featured split)', sameArr(emptyA, emptyLater));
  const emptyOtherSeed = buildSlideshowOrder(photos, [], { pass: 'first', random: lcg(2) });
  t('different seeds produce different full shuffles', !sameArr(emptyA, emptyOtherSeed) && isPerm(emptyOtherSeed, n));

  const featIds = [...DUMMY, DUMMY_UNKNOWN, 'amp-1'];
  const first = buildSlideshowOrder(photos, featIds, { pass: 'first', random: lcg(7) });
  const featIdx = DUMMY.map((id) => ids.indexOf(id));
  t('dummy first pass is a full permutation', isPerm(first, n));
  t('dummy first pass starts with a permutation of the 6 dummy picks (unknown and dups skipped)', startsFeatured(first, featIdx));
  t(`dummy first pass remainder is a permutation of the other ${n - 6} photos`, first.slice(6).length === n - 6 && first.slice(6).every((i) => !featIdx.includes(i)));
  const firstSameSeed = buildSlideshowOrder(photos, featIds, { pass: 'first', random: lcg(7) });
  t('dummy first pass is deterministic for a given seed', sameArr(first, firstSameSeed));
  const firstOther = buildSlideshowOrder(photos, featIds, { pass: 'first', random: lcg(8) });
  t('dummy first pass still pins the same 6, but in a different shuffle, with another seed', isPerm(firstOther, n) && startsFeatured(firstOther, featIdx) && !sameArr(first.slice(0, 6), firstOther.slice(0, 6)));

  // t549u every-pass rule: later passes are featured-first too, not a full mix.
  const later = buildSlideshowOrder(photos, featIds, { pass: 'later', random: lcg(7) });
  t('dummy later pass is a full permutation', isPerm(later, n));
  t('every-pass rule: later pass with the same seed is featured-first, identical to the first pass', sameArr(later, first) && startsFeatured(later, featIdx));
  const later9 = buildSlideshowOrder(photos, featIds, { pass: 'later', random: lcg(9) });
  const first9 = buildSlideshowOrder(photos, featIds, { pass: 'first', random: lcg(9) });
  const mixedSeed9 = buildSlideshowOrder(photos, [], { pass: 'first', random: lcg(9) });
  t('every-pass rule: later pass matches first-pass featured-first, and is not a full-list mix', sameArr(later9, first9) && startsFeatured(later9, featIdx) && !sameArr(later9, mixedSeed9));

  if (typeof createSlideshowQueue === 'function') {
    const qEmpty = createSlideshowQueue(photos, [], lcg(11));
    const firstPassEmpty = [];
    for (let i = 0; i < n; i++) firstPassEmpty.push(qEmpty.nextIndex());
    const secondPassEmpty = [];
    for (let i = 0; i < n; i++) secondPassEmpty.push(qEmpty.nextIndex());
    t('empty featured queue: first pass is a permutation of all', isPerm(firstPassEmpty, n));
    t('empty featured queue: second pass repeats the same order', sameArr(firstPassEmpty, secondPassEmpty));

    const q = createSlideshowQueue(photos, featIds, lcg(13));
    const pass1 = [];
    for (let i = 0; i < n; i++) pass1.push(q.nextIndex());
    const pass2 = [];
    for (let i = 0; i < n; i++) pass2.push(q.nextIndex());
    const pass3 = [];
    for (let i = 0; i < n; i++) pass3.push(q.nextIndex());
    t('dummy queue first pass: featured 6 then the rest', isPerm(pass1, n) && startsFeatured(pass1, featIdx));
    t('every-pass rule: dummy queue later passes still start with the 6 featured, then the rest',
      isPerm(pass2, n) && isPerm(pass3, n) && startsFeatured(pass2, featIdx) && startsFeatured(pass3, featIdx));
    t('every-pass rule: later passes reshuffle (pass 2 ≠ pass 1, pass 3 ≠ pass 2)', !sameArr(pass1, pass2) && !sameArr(pass2, pass3));
    info(`dummy first-pass ids: ${pass1.slice(0, 6).map((i) => ids[i]).join(', ')}`);

    const liveIdx = FEATURED_NOW.map((id) => ids.indexOf(id)).filter((i) => i >= 0);
    if (liveIdx.length === EXPECT_FEATURED && n === EXPECT_COUNT) {
      const qLive = createSlideshowQueue(photos, FEATURED_NOW, lcg(17));
      const live1 = [];
      for (let i = 0; i < n; i++) live1.push(qLive.nextIndex());
      const live2 = [];
      for (let i = 0; i < n; i++) live2.push(qLive.nextIndex());
      t('live batch-one queue: every pass starts with a shuffle of the 25, then the other 98',
        isPerm(live1, n) && startsFeatured(live1, liveIdx) && isPerm(live2, n) && startsFeatured(live2, liveIdx) && !sameArr(live1, live2));
      info(`live first-pass featured ids: ${live1.slice(0, 25).map((i) => ids[i]).join(', ')}`);
    }
  }
}

let tvSrc = '', fbSrc = '';
try { tvSrc = rd(tvPath); } catch (e) { t('photo-tv.js is readable', false, String(e)); }
try { fbSrc = rd(fbPath); } catch (e) { t('film-browser.js is readable', false, String(e)); }
t('photo-tv.js is readable', tvSrc.length > 0);
t('film-browser.js is readable', fbSrc.length > 0);
if (tvSrc) {
  t('photo-tv.js imports the slideshow-order helper',
    /import\s*\{[^}]*createSlideshowQueue[^}]*\}\s*from\s*['"]\.\/slideshow-order\.js['"]/.test(tvSrc)
    || /import\s*\{[^}]*buildSlideshowOrder[^}]*\}\s*from\s*['"]\.\/slideshow-order\.js['"]/.test(tvSrc));
  t('photo-tv.js no longer uses the old inline Fisher-Yates as the cycle order', !tvSrc.includes(OLD_SHUFFLE));
  t('photo-tv.js reads man.featured for the cycle', /man\.featured/.test(tvSrc) && /createSlideshowQueue\s*\(/.test(tvSrc));
  t('photo-tv.js still loads the photos manifest and filters to p.tv + p.id',
    /man\s*&&\s*man\.photos/.test(tvSrc) && /p\.tv/.test(tvSrc));
  t('click opens the film browser with the full manifest photos list, not featured or the cycle queue',
    /openFilmBrowser\(\s*\{\s*photos\s*,\s*startIndex/.test(tvSrc)
    && !/openFilmBrowser\([^;]*featuredIds/.test(tvSrc)
    && !/openFilmBrowser\([^;]*queue/.test(tvSrc));
}
if (fbSrc) {
  t('film-browser walks every photo in the list it was given (N = photos.length, wrap)',
    /const N = photos\.length/.test(fbSrc)
    && /function go\(d\) \{\s*if \(!closed\) show\(idx \+ d/.test(fbSrc)
    && /idx = \(\(i % N\) \+ N\) % N/.test(fbSrc));
  t('film-browser count label is index in that full list', /count\.textContent = `\$\{idx \+ 1\} \/ \$\{N\}`/.test(fbSrc));
}
// Reachability: every remaining manifest id is in the list the browser would receive (same filter as photo-tv.js).
const browserList = photos.filter((p) => p && p.tv && p.id);
const browserIds = new Set(browserList.map((p) => p.id));
t('film-browser scroll list includes every remaining slideshow photo (123), including all 25 featured',
  browserList.length === EXPECT_COUNT && FEATURED_NOW.every((id) => browserIds.has(id)) && removedIds.every((id) => !browserIds.has(id)));

if (fails) {
  console.log(`FAIL ${fails} assertion(s)`);
  process.exit(1);
}
console.log('PASS');
