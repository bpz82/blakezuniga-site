// t1017u-first-paint (Blake t1017u, Dec 14 2026, speed round item 6): "First paint on slow networks: stop the 4 stylesheets from blocking drawing where that is safe, and preload what is critical."
// Browser check (software GL), the REAL page. A tiny server holds the four stylesheets (harness.css, chrome.css, amp-chrome.css, amp-transit.css) back for 2.5 s each (a slow network) and
// logs every request time; everything else is served at once.
//   a. the scene module does not wait for the stylesheets: window.__zgBoot exists (the module's first statement ran) at least 700 ms BEFORE the last stylesheet is delivered
//      (before this change a parser-inserted module script waited for every pending stylesheet, so the whole boot started after the CSS)
//   b. nothing unstyled ever shows while a sheet is pending: #hud, #mode, #flip, #zg-explore, #zg-home, #joy and #right (body.touch shows the last two before chrome.css can hide them) are visibility:hidden until all four sheets have applied
//   c. once the sheets arrive they apply: html gets .zg-css, all four sheets are in document.styleSheets, and the elements are styled (chrome.css makes #zg-explore position:fixed; #hud shows)
//   e. a stylesheet that fails to load never leaves the page hidden (404 for amp-transit.css: .zg-css still arrives)
//   f. chrome.css held back 22 s (longer than the 8 s failsafe): when the failsafe has fired (html.zg-css, the other styled elements show) #joy and #right are STILL hidden (they only hide behind chrome.css); once chrome.css arrives html.zg-chrome is set and they follow its rules
// CHECK_ROOT=<dir> runs against another tree (the fail-before run points at the previous commit: (a) fails, the boot starts after the CSS).
// Exit 0 = PASS, 1 = FAIL, 3 = ENV.
import { TREE, serve, launch, PHONE, env } from './t1017u-browser.mjs';

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const CSS = ['harness.css', 'chrome.css', 'amp-chrome.css', 'amp-transit.css'], HOLD = 2500;
const browser = await launch();
const vis = (page) => page.evaluate(() => Object.fromEntries(['hud', 'mode', 'flip', 'zg-explore', 'zg-home', 'joy', 'right'].map((id) => { const e = document.getElementById(id); return [id, e ? getComputedStyle(e).visibility : 'missing']; })));
try {
  // ---- a-d: slow stylesheets ----
  const log = []; const srv = await serve(TREE, { delay: Object.fromEntries(CSS.map((c) => [c, HOLD])), log });
  const ctx = await browser.newContext(PHONE); const page = await ctx.newPage();
  const t0 = Date.now(); const reqs = []; page.on('request', (r) => reqs.push({ t: Date.now() - t0, u: new URL(r.url()).pathname }));
  const done = {}; page.on('requestfinished', (r) => { const p = new URL(r.url()).pathname.slice(1); if (CSS.includes(p)) done[p] = Date.now() - t0; });
  await page.goto(srv.url, { waitUntil: 'commit' });
  let bootAt = -1; for (let i = 0; i < 400 && bootAt < 0; i++) { const has = await page.evaluate(() => !!window.__zgBoot).catch(() => false); if (has) bootAt = Date.now() - t0; else await page.waitForTimeout(25); }
  if (bootAt < 0) env('the scene module never started');
  const pending = await vis(page);
  for (let i = 0; i < 400 && Object.keys(done).length < 4; i++) await page.waitForTimeout(50);
  const lastCss = Math.max(...Object.values(done), 0);
  ok(Object.keys(done).length === 4, `a. all four stylesheets were delivered (${Object.keys(done).length})`);
  ok(bootAt >= 0 && bootAt <= lastCss - 700, `a. the module started at ${bootAt} ms, the last stylesheet arrived at ${lastCss} ms (want the module >= 700 ms earlier)`);
  const early = bootAt < lastCss ? pending : null;
  ok(early && Object.values(early).every((v) => v === 'hidden'), `b. while the sheets are pending the styled elements are hidden: ${JSON.stringify(pending)}`);
  await page.waitForFunction(() => document.documentElement.classList.contains('zg-css'), null, { timeout: 15000 }).catch(() => { });
  await page.waitForFunction(() => getComputedStyle(document.getElementById('zg-explore')).position === 'fixed', null, { timeout: 10000 }).catch(() => { });   // ready signal (was a fixed 300 ms pause): chrome.css has styled the page
  const after = await page.evaluate(() => ({ cls: document.documentElement.classList.contains('zg-css'), sheets: [...document.styleSheets].map((s) => (s.href || '').split('/').pop()), explorePos: getComputedStyle(document.getElementById('zg-explore')).position, hud: getComputedStyle(document.getElementById('hud')).visibility }));
  ok(after.cls && CSS.every((c) => after.sheets.includes(c)), `c. after delivery html.zg-css is set and all four sheets applied (${after.sheets.join(',')})`);
  ok(after.explorePos === 'fixed' && after.hud === 'visible', `c. styled: #zg-explore position ${after.explorePos}, #hud ${after.hud}`);
  await ctx.close(); srv.close();

  // ---- e: a stylesheet that fails ----
  const srv2 = await serve(TREE, { delay: { 'amp-transit.css': 0 } });
  const ctx2 = await browser.newContext(PHONE); const page2 = await ctx2.newPage();
  await page2.route('**/amp-transit.css', (r) => r.fulfill({ status: 404, body: 'nf' }));
  await page2.goto(srv2.url, { waitUntil: 'commit' });
  const gotCls = await page2.waitForFunction(() => document.documentElement.classList.contains('zg-css'), null, { timeout: 30000 }).then(() => true).catch(() => false);
  ok(gotCls, 'e. one stylesheet 404s: html.zg-css still arrives (the page never stays hidden)');
  await ctx2.close(); srv2.close();

  // ---- f: chrome.css later than the 8 s failsafe ----
  const srv3 = await serve(TREE, { delay: { 'chrome.css': 22000 } });
  const ctx3 = await browser.newContext(PHONE); const page3 = await ctx3.newPage();
  await page3.goto(srv3.url, { waitUntil: 'commit' });
  const t3 = Date.now();
  await page3.waitForFunction(() => document.documentElement.classList.contains('zg-css'), null, { timeout: 20000, polling: 100 }).catch(() => { });
  const failsafeAt = Date.now() - t3;
  const mid = await page3.evaluate(() => ({ css: document.documentElement.classList.contains('zg-css'), chrome: document.documentElement.classList.contains('zg-chrome'), sheet: [...document.styleSheets].some((s) => (s.href || '').endsWith('/chrome.css')), joy: getComputedStyle(document.getElementById('joy')).visibility, right: getComputedStyle(document.getElementById('right')).visibility, hud: getComputedStyle(document.getElementById('hud')).visibility }));
  ok(mid.css && !mid.chrome && !mid.sheet && failsafeAt >= 7000, `f. the 8 s failsafe fired (${failsafeAt} ms) while chrome.css is still pending: ${JSON.stringify(mid)}`);
  ok(mid.joy === 'hidden' && mid.right === 'hidden', `f. #joy / #right stay hidden after the failsafe until chrome.css applies (joy ${mid.joy}, right ${mid.right})`);
  await page3.waitForFunction(() => document.documentElement.classList.contains('zg-chrome'), null, { timeout: 30000 }).catch(() => { });
  const late = await page3.evaluate(() => ({ chrome: document.documentElement.classList.contains('zg-chrome'), sheet: [...document.styleSheets].some((s) => (s.href || '').endsWith('/chrome.css')), joy: getComputedStyle(document.getElementById('joy')).visibility, joyDisp: getComputedStyle(document.getElementById('joy')).display }));
  ok(late.chrome && late.sheet && late.joy === 'visible', `f. once chrome.css applied the controls follow it (zg-chrome ${late.chrome}, sheet ${late.sheet}, joy visibility ${late.joy}, display ${late.joyDisp})`);
  await ctx3.close(); srv3.close();
} finally { await browser.close(); }
console.log(fails ? `FAIL: ${fails} assertion(s)` : 'PASS: t1017u-first-paint');
process.exit(fails ? 1 : 0);
