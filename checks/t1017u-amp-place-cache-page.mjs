// t1017u-amp-place-cache-page (Blake t1017u, Dec 14 2026, speed round item 4): "Cache or precompute the amp placement search per screen size, so no long tasks happen during the amp fade-in."
// Browser check (software GL), the REAL page, two loads of the same origin with the browser storage carried over (a returning visitor), plus a resize round trip.
//   a. first load (empty storage): the search runs in slices (AMP8.placeSlices >= 3, placeBusyMs > 20) and the amp lands somewhere (window.__ampPlace v9, position finite)
//   b. second load (same screen size, storage kept): window.__ampPlace.cached === true and the search work is gone: <= 10 slices (the cache hits) and <= 120 ms and <= 10% of the first load's
//      search time (measured on this box, 3 runs: first load 57-68 slices / 1147-1446 ms, second load 5-7 slices / 27-53 ms: that is the cache key's own cost, a guitar bounding box per lookup)
//   c. the second load puts the amp on EXACTLY the same spot, yaw and home pull-back as the first (a cached answer is the searched answer, not an approximation)
//   d. a different screen size is a miss (the search runs: cached false, searchMs > 0) and gives its own answer; going back to the first size hits again with the first answer
//   f. the guitar moved in Y only (same x/z footprint): a miss; back at rest: a hit with the first answer
//   e. a different screen size / the search code are part of the key (see t1017u-place-cache for the key's unit tests): the 844x390 answer differs from the 390x844 answer
// CHECK_ROOT=<dir> runs against another tree (the fail-before run points at the previous commit: (b) fails, the second load searches again).
// Exit 0 = PASS, 1 = FAIL, 3 = ENV.
import { TREE, serve, launch, bootedPage, PHONE, stillScene } from './t1017u-browser.mjs';

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const srv = await serve(TREE); const browser = await launch();
const grab = (page) => page.evaluate(() => { const p = window.__ampPlace || {}, a = window.__amp8 || {}, h = window.__amp9Home || {};
  return { version: p.version, used: p.used, cached: !!p.cached, searchMs: p.searchMs, x: p.position && p.position.x, z: p.position && p.position.z, yaw: p.rotation && p.rotation.y, homeK: p.homeK, ox: p.ox, oz: p.oz, slices: a.placeSlices, busy: Math.round(a.placeBusyMs), hk: h.homeK, view: p.view && (p.view.w + 'x' + p.view.h) }; });
// t1017u r3 (flaky A: the page's own debounced (250 ms) resize re-place raced the check's manual __ampPlaceApply call: whoever ran first got the miss, the other the hit, so "d. a new size misses" failed on a busy box):
// READY SIGNAL = the page's own re-place for the new size has finished (__ampPlace.moves went up and its view is the new size); that result IS the miss / hit under test. No manual call before it, no fixed pause.
const resizeTo = async (page, w, h) => {
  const before = await page.evaluate(() => (window.__ampPlace || {}).moves || 0);
  await page.setViewportSize({ width: w, height: h });
  await page.waitForFunction(([w, h, before]) => { const p = window.__ampPlace || {}; return (p.moves || 0) > before && p.view && p.view.w === w && p.view.h === h; }, [w, h, before], { timeout: 60000, polling: 100 });
  return grab(page);
};
const same = (a, b) => ['x', 'z', 'yaw', 'homeK', 'ox', 'oz'].every((k) => a[k] === b[k]);
try {
  const one = await bootedPage(browser, PHONE, srv.url, { until: 'done' });
  const r1 = await grab(one.page);
  console.log('first load :', JSON.stringify(r1));
  ok(r1.version === 'amp9 place v9' && Number.isFinite(r1.x) && Number.isFinite(r1.z), 'a. first load: the amp is placed by the v9 search');
  ok(r1.slices >= 3 && r1.busy > 20, `a. first load runs the search in slices (${r1.slices} slices, ${r1.busy} ms of search)`);
  const state = await one.ctx.storageState(); await one.ctx.close();

  const two = await bootedPage(browser, { ...PHONE, storageState: state }, srv.url, { until: 'done' });
  const r2 = await grab(two.page);
  console.log('second load:', JSON.stringify(r2));
  ok(r2.cached === true && r2.slices <= 10 && r2.busy <= 120 && r2.busy <= 0.1 * r1.busy, `b. second load hits the cache: cached=${r2.cached}, ${r2.slices} slices, ${r2.busy} ms of search vs ${r1.busy} ms on the first load (want cached, <= 10 slices, <= 120 ms, <= 10%)`);
  ok(same(r1, r2), 'c. second load puts the amp on exactly the same spot, yaw and home pull-back as the first');

  // d. screen sizes: the page's own re-place hook (refuses only while walking the amp)
  const r3 = await resizeTo(two.page, 844, 390);
  console.log('844x390    :', JSON.stringify(r3));
  ok(r3.cached === false && r3.searchMs > 0 && r3.view === '844x390', `d. a new screen size misses and searches (cached=${r3.cached}, searchMs=${r3.searchMs}, view ${r3.view})`);
  ok(!same(r1, r3), 'e. the landscape answer differs from the portrait answer (the screen size is part of the key)');
  // The page's own re-place runs 250 ms after the resize, which can be BEFORE the layout has settled (then its answer is for the pre-settle inputs and a later call with the settled inputs is a second, different key: seen under load).
  // So the repeat checks use the SETTLED answer: guitar, amp and canvas still, then one manual call (a miss is allowed only if the page's own call used pre-settle inputs), then the call under test.
  const settled = async () => { await stillScene(two.page); await two.page.evaluate(() => window.__ampPlaceApply(true)); return grab(two.page); };
  const s3 = await settled(); await two.page.evaluate(() => window.__ampPlaceApply(true)); const r3b = await grab(two.page); console.log('844x390 settled:', JSON.stringify(s3), 'again:', JSON.stringify(r3b));
  ok(r3b.cached === true && same(s3, r3b) && (!s3.cached || same(r3, s3)), 'd. the same new size again: a hit, the same answer');
  await resizeTo(two.page, 390, 844); const r4 = await settled();
  ok(r4.cached === true && same(r1, r4) && r4.view === '390x844', `d. back to the first size: a hit with the first answer (cached=${r4.cached}, view ${r4.view})`);
  // f. the guitar moved (mid-flip / any Y change with the same x/z footprint): world Y bounds + transformed footprint are in the key, so it must MISS, never reuse the resting answer
  await two.page.evaluate(() => { const G = window.__dbg.G; window.__t1017y0 = G.position.y; G.position.y += 1.5; G.updateMatrixWorld(true); });
  await two.page.evaluate(() => window.__ampPlaceApply(true)); const r5 = await grab(two.page);
  ok(r5.cached === false && r5.searchMs > 0, `f. guitar moved up 1.5 (same x/z): a miss that searches (cached=${r5.cached}, searchMs=${r5.searchMs})`);
  await two.page.evaluate(() => { const G = window.__dbg.G; G.position.y = window.__t1017y0; G.updateMatrixWorld(true); });
  await two.page.evaluate(() => window.__ampPlaceApply(true)); const r6 = await grab(two.page);
  ok(r6.cached === true && same(r1, r6), `f. guitar back at rest: a hit with the resting answer (cached=${r6.cached})`);
  for (const f of [one, two]) if (f.errs.length) { ok(false, 'console / page errors: ' + f.errs[0].slice(0, 140)); break; }
  await two.ctx.close();
} finally { await browser.close(); srv.close(); }
console.log(fails ? `FAIL: ${fails} assertion(s)` : 'PASS: t1017u-amp-place-cache-page');
process.exit(fails ? 1 : 0);
