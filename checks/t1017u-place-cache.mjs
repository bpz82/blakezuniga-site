// t1017u-place-cache (Blake t1017u, Dec 14 2026, speed round item 4): "Cache or precompute the amp placement search per screen size, so no long tasks happen during the amp fade-in."
// Behaviour check, Node only: the REAL shared/place-cache.js (the one owner of "remember a finished search result") is driven the way the page drives it. The page-level proof
// (a second load of the real page skips the search and lands the amp on the same spot) is checks/t1017u-amp-place-cache-page.mjs.
//   a. digest: the same inputs give the same key; changing ANY single input (screen width / height, one float in the amp's box, one footprint point, one rule number, the search code
//      text) gives a different key; object key order does not matter; typed arrays and arrays of the same numbers agree; 0.1 + 0.2 and 0.3 are different keys (no rounding)
//   b. get after put returns an equal value; mutating what get returned never changes the stored answer (a caller cannot corrupt the cache)
//   c. persists: a second cache over the same storage (a second page load) hits; one more screen size is a miss
//   d. keeps the newest `max` entries (LRU: a get refreshes an entry)
//   e. never throws: corrupt JSON in storage, a storage whose getItem or setItem throws (private mode / quota), a value that cannot be cloned, no storage at all
// CHECK_ROOT=<dir> runs against another tree (the fail-before run points at the previous commit, which has no shared/place-cache.js: the import fails, exit 1).
// Exit 0 = PASS, 1 = FAIL.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.env.CHECK_ROOT || path.join(here, '..'));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

let C;
try { C = await import(pathToFileURL(path.join(root, 'shared', 'place-cache.js')).href); }
catch (e) { console.log('FAIL shared/place-cache.js cannot be imported: ' + (e && e.message)); process.exit(1); }
const { digest, createPlaceCache } = C;
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m }; };

const base = () => ({ code: 'abc123', W: 390, H: 844, touch: true, floorY: 0, bb: [-30.5, 0, -90.25, 32.5, 12, 40.125], fp: [[0, 1], [2, 3], [4, 5]], lb: new Float64Array([1.5, 2.5, 3.5]), rule: { gapMaxL: 0.35, K: [1, 1.1, 1.2] } });
const k0 = digest(base());
ok(digest(base()) === k0, 'a. the same inputs give the same key');
const variants = {
  'screen width': (o) => { o.W = 391; }, 'screen height': (o) => { o.H = 845; }, 'touch': (o) => { o.touch = false; }, 'one float of the amp box': (o) => { o.lb[1] += 1e-9; },
  'one footprint point': (o) => { o.fp[2][1] = 5.0001; }, 'the guitar bbox': (o) => { o.bb[5] += 1e-7; }, 'one rule number': (o) => { o.rule.K[2] = 1.21; }, 'the search code text': (o) => { o.code = 'abc124'; },
  'floor height': (o) => { o.floorY = 1e-12; }, 'an extra field': (o) => { o.extra = 1; },
};
for (const [name, f] of Object.entries(variants)) { const o = base(); f(o); ok(digest(o) !== k0, `a. changing ${name} changes the key`); }
{ const o = base(); const re = { rule: o.rule, lb: o.lb, fp: o.fp, bb: o.bb, floorY: 0, touch: true, H: 844, W: 390, code: 'abc123' }; ok(digest(re) === k0, 'a. object key order does not matter'); }
ok(digest({ a: new Float64Array([1, 2, 3]) }) === digest({ a: [1, 2, 3] }), 'a. a typed array and an array of the same numbers agree');
ok(digest({ a: 0.1 + 0.2 }) !== digest({ a: 0.3 }), 'a. 0.1 + 0.2 and 0.3 are different keys (nothing is rounded)');
ok(digest({ a: 1 }) !== digest({ a: '1' }) && digest({ a: [1, 2] }) !== digest({ a: [12] }), 'a. 1 vs "1" and [1,2] vs [12] are different keys');

{ const c = createPlaceCache({ storage: mem(), max: 8 }); const v = { out: { r: { position: { x: 1.5, y: 0, z: -2 } }, k: 1.4 }, place: { version: 'amp9 place v9' } };
  c.put('k', v); const g = c.get('k');
  ok(JSON.stringify(g) === JSON.stringify(v), 'b. get after put returns an equal value');
  g.out.r.position.x = 999; ok(c.get('k').out.r.position.x === 1.5, 'b. mutating what get returned never changes the stored answer');
  v.out.k = 7; ok(c.get('k').out.k === 1.4, 'b. mutating the object that was put never changes the stored answer');
  ok(c.get('missing') === undefined, 'b. a miss is undefined');
}
{ const st = mem(); const a = createPlaceCache({ storage: st, name: 'n', max: 8 }); a.put('390x844', { out: { k: 1 } });
  const b = createPlaceCache({ storage: st, name: 'n', max: 8 });   // a second page load
  ok(b.get('390x844') && b.get('390x844').out.k === 1, 'c. a second cache over the same storage (a second load) hits');
  ok(b.get('393x852') === undefined, 'c. another screen size is a miss');
}
{ const st = mem(); const c = createPlaceCache({ storage: st, name: 'n', max: 3 });
  for (const k of ['a', 'b', 'c']) c.put(k, { v: k });
  c.get('a');   // refresh a: b is now the oldest
  c.put('d', { v: 'd' });
  ok(c.get('b') === undefined && c.get('a') && c.get('c') && c.get('d'), 'd. keeps the newest `max` entries; a get refreshes (b, the oldest unused, was dropped)');
  const again = createPlaceCache({ storage: st, name: 'n', max: 3 });
  ok(again.get('b') === undefined && again.get('d'), 'd. the stored copy is trimmed too');
}
{ const st = mem(); st._m.set('n', '{not json'); const c = createPlaceCache({ storage: st, name: 'n' }); let t = true; try { t = c.get('x') === undefined; c.put('x', { a: 1 }); t = t && c.get('x').a === 1; } catch (_) { t = false; }
  ok(t, 'e. corrupt JSON in storage is ignored (starts empty, still works)');
  const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } }; const c2 = createPlaceCache({ storage: bad }); let t2 = true;
  try { c2.put('x', { a: 2 }); t2 = c2.get('x').a === 2; } catch (_) { t2 = false; }
  ok(t2, 'e. storage that throws (private mode / quota): no throw, the in-memory copy still serves this page');
  const c3 = createPlaceCache({}); let t3 = true; try { c3.put('x', { a: 3 }); t3 = c3.get('x').a === 3; } catch (_) { t3 = false; }
  ok(t3, 'e. no storage at all: in-memory only');
  const cyc = {}; cyc.self = cyc; const c4 = createPlaceCache({ storage: mem() }); let t4 = true; try { c4.put('x', cyc); t4 = c4.get('x') === undefined; } catch (_) { t4 = false; }
  ok(t4, 'e. a value that cannot be cloned is simply not cached');
}
console.log(fails ? `FAIL: ${fails} assertion(s)` : 'PASS: t1017u-place-cache');
process.exit(fails ? 1 : 0);
