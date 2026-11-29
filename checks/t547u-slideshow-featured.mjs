// t547u-slideshow-featured (Blake t547u, 7:50 AM ET Nov 29 2026): Blake picks 12–15
// photos that cycle first on the Precious Memories home slideshow, still in random
// order; the rest follow after, also random.
// Runs: Node, no browser, no deps. Runtime < 1 s. Exit 0 = PASS, 1 = FAIL.
// Protects: photo-tv/photos.json has a featured id list (empty means today's
// behavior: one full shuffle, then that order repeats); a pure helper builds
// first-pass order as shuffled featured + shuffled rest, and later-pass order as
// a full mix; photo-tv.js uses that helper for the cycle; unknown / duplicate
// featured ids are skipped; dummy picks are used only in this check, never
// written to the manifest.
// Evidence (new check: FAIL before, PASS after), logs under
// /workspace/website/slideshow-featured-notes/logs/ and checks/logs/:
//   before (untouched 40a2fc2 tree): t547u-slideshow-featured-before.log -> FAIL
//   after  (this change):            t547u-slideshow-featured-after.log  -> PASS
import { readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => readFileSync(path.join(root, p), 'utf8');
let fails = 0;
const t = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const info = (s) => console.log(`     ${s}`);

const manPath = 'photo-tv/photos.json';
const helperPath = 'photo-tv/slideshow-order.js';
const tvPath = 'photo-tv/photo-tv.js';

// Dummy picks for the check only (real ids from the 164, plus a fake and a dup).
// Never written to photos.json.
const DUMMY = ['2g0a5608', 'blake-8376b-00', 'acoustic-cb', 'amp-1', 'back', 'band-c'];
const DUMMY_UNKNOWN = 'not-a-real-photo-t547u';
const OLD_SHUFFLE = 'const order = photos.map((_, i) => i); for (let i = order.length - 1; i > 0; i--)';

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
t('photos.json lists 164 slideshow photos', photos.length === 164, `${photos.length}`);
const ids = photos.map((p) => p && p.id);
t('every photo has a unique id', ids.length === 164 && new Set(ids).size === 164);
t('dummy check picks exist in the manifest', DUMMY.every((id) => ids.includes(id)), DUMMY.filter((id) => !ids.includes(id)).join(','));

const featuredOk = man && Array.isArray(man.featured);
t('photos.json has a featured array', featuredOk, featuredOk ? `length ${man.featured.length}` : `missing (type ${man && man.featured})`);
if (featuredOk) {
  const unknown = man.featured.filter((id) => !ids.includes(id));
  const dups = man.featured.filter((id, i) => man.featured.indexOf(id) !== i);
  t('live featured ids are all known photo ids (empty is ok)', unknown.length === 0, unknown.join(','));
  t('live featured ids are unique and not longer than the photo list', dups.length === 0 && man.featured.length <= photos.length, `dups ${dups.join(',') || 'none'} length ${man.featured.length}`);
  info(`live featured count: ${man.featured.length} (empty means the first-cycle list is not set yet)`);
}

const helperAbs = path.join(root, helperPath);
t('photo-tv/slideshow-order.js exists', existsSync(helperAbs));

let helper = null;
if (existsSync(helperAbs)) {
  try {
    helper = await import(pathToFileURL(helperAbs).href);
  } catch (e) {
    t('slideshow-order.js imports in Node (no browser, no THREE)', false, String(e));
  }
}
t('helper exports buildSlideshowOrder and createSlideshowQueue', !!(helper && typeof helper.buildSlideshowOrder === 'function' && typeof helper.createSlideshowQueue === 'function'));

if (helper && typeof helper.buildSlideshowOrder === 'function') {
  const { buildSlideshowOrder, createSlideshowQueue } = helper;
  const sameArr = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const isPerm = (order, n) => Array.isArray(order) && order.length === n && new Set(order).size === n && order.every((i) => Number.isInteger(i) && i >= 0 && i < n);

  const allIdx = photos.map((_, i) => i);
  const emptyA = buildSlideshowOrder(photos, [], { pass: 'first', random: lcg(1) });
  const emptyB = buildSlideshowOrder(photos, null, { pass: 'first', random: lcg(1) });
  const emptyC = buildSlideshowOrder(photos, undefined, { pass: 'first', random: lcg(1) });
  t('empty featured, first pass: permutation of all photos', isPerm(emptyA, 164));
  t('empty / null / missing featured with the same seed match (full shuffle)', sameArr(emptyA, emptyB) && sameArr(emptyA, emptyC));
  const emptyLater = buildSlideshowOrder(photos, [], { pass: 'later', random: lcg(1) });
  t('empty featured, later pass: same full shuffle as first (no featured split)', sameArr(emptyA, emptyLater));
  const emptyOtherSeed = buildSlideshowOrder(photos, [], { pass: 'first', random: lcg(2) });
  t('different seeds produce different full shuffles', !sameArr(emptyA, emptyOtherSeed) && isPerm(emptyOtherSeed, 164));

  const featIds = [...DUMMY, DUMMY_UNKNOWN, 'amp-1']; // unknown + duplicate
  const first = buildSlideshowOrder(photos, featIds, { pass: 'first', random: lcg(7) });
  const featIdx = DUMMY.map((id) => ids.indexOf(id));
  t('dummy first pass is a full permutation', isPerm(first, 164));
  t('dummy first pass starts with a permutation of the 6 dummy picks (unknown and dups skipped)',
    first.slice(0, 6).every((i) => featIdx.includes(i)) && new Set(first.slice(0, 6)).size === 6 && featIdx.every((i) => first.slice(0, 6).includes(i)));
  t('dummy first pass remainder is a permutation of the other 158 photos',
    first.slice(6).every((i) => !featIdx.includes(i)) && first.slice(6).length === 158);
  const firstSameSeed = buildSlideshowOrder(photos, featIds, { pass: 'first', random: lcg(7) });
  t('dummy first pass is deterministic for a given seed', sameArr(first, firstSameSeed));
  const firstOther = buildSlideshowOrder(photos, featIds, { pass: 'first', random: lcg(8) });
  t('dummy first pass still pins the same 6, but in a different shuffle, with another seed',
    isPerm(firstOther, 164) && firstOther.slice(0, 6).every((i) => featIdx.includes(i)) && !sameArr(first.slice(0, 6), firstOther.slice(0, 6)));

  const later = buildSlideshowOrder(photos, featIds, { pass: 'later', random: lcg(7) });
  t('dummy later pass is a full permutation (everything mixed)', isPerm(later, 164));
  t('dummy later pass with the first-pass seed is the full-list shuffle, not featured-first',
    sameArr(later, emptyA) === false && !first.slice(0, 6).every((i, k) => later[k] === i) && sameArr(later, buildSlideshowOrder(photos, [], { pass: 'first', random: lcg(7) })));
  // later pass must ignore featured: same as shuffling all with that seed
  const mixedSeed9 = buildSlideshowOrder(photos, [], { pass: 'first', random: lcg(9) });
  const later9 = buildSlideshowOrder(photos, featIds, { pass: 'later', random: lcg(9) });
  t('later pass ignores featured ids (matches an all-photo shuffle with the same seed)', sameArr(later9, mixedSeed9));

  if (typeof createSlideshowQueue === 'function') {
    const qEmpty = createSlideshowQueue(photos, [], lcg(11));
    const firstPassEmpty = [];
    for (let i = 0; i < 164; i++) firstPassEmpty.push(qEmpty.nextIndex());
    const secondPassEmpty = [];
    for (let i = 0; i < 164; i++) secondPassEmpty.push(qEmpty.nextIndex());
    t('empty featured queue: first pass is a permutation of all', isPerm(firstPassEmpty, 164));
    t('empty featured queue: second pass repeats the same order (behavior unchanged)', sameArr(firstPassEmpty, secondPassEmpty));

    const q = createSlideshowQueue(photos, featIds, lcg(13));
    const pass1 = [];
    for (let i = 0; i < 164; i++) pass1.push(q.nextIndex());
    const pass2 = [];
    for (let i = 0; i < 164; i++) pass2.push(q.nextIndex());
    const pass3 = [];
    for (let i = 0; i < 164; i++) pass3.push(q.nextIndex());
    t('dummy queue first pass: featured 6 then the rest', isPerm(pass1, 164) && pass1.slice(0, 6).every((i) => featIdx.includes(i)) && pass1.slice(6).every((i) => !featIdx.includes(i)));
    t('dummy queue later passes: full mix, not featured-first, and not a repeat of pass 1',
      isPerm(pass2, 164) && isPerm(pass3, 164) && !pass2.slice(0, 6).every((i) => featIdx.includes(i)) && !sameArr(pass1, pass2));
    t('dummy queue later passes reshuffle again rather than repeating the second pass', !sameArr(pass2, pass3));
    info(`dummy first-pass ids: ${pass1.slice(0, 6).map((i) => ids[i]).join(', ')}`);
  }
}

let tvSrc = '';
try { tvSrc = rd(tvPath); } catch (e) { t('photo-tv.js is readable', false, String(e)); }
t('photo-tv.js is readable', tvSrc.length > 0);
if (tvSrc) {
  t('photo-tv.js imports the slideshow-order helper',
    /import\s*\{[^}]*createSlideshowQueue[^}]*\}\s*from\s*['"]\.\/slideshow-order\.js['"]/.test(tvSrc)
    || /import\s*\{[^}]*buildSlideshowOrder[^}]*\}\s*from\s*['"]\.\/slideshow-order\.js['"]/.test(tvSrc));
  t('photo-tv.js no longer uses the old inline Fisher-Yates as the cycle order', !tvSrc.includes(OLD_SHUFFLE));
  t('photo-tv.js reads man.featured for the cycle', /man\.featured/.test(tvSrc) && /createSlideshowQueue\s*\(/.test(tvSrc));
  t('photo-tv.js still loads the photos manifest and filters to p.tv + p.id',
    /man\s*&&\s*man\.photos/.test(tvSrc) && /p\.tv/.test(tvSrc));
}

if (fails) {
  console.log(`FAIL ${fails} assertion(s)`);
  process.exit(1);
}
console.log('PASS');
