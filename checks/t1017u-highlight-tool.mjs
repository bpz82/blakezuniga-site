// t1017u-highlight-tool (Blake approved, Dec 16 2026: "a pixel highlight tool on the test link ... saved as a highlight that records which part he hit and which view he was in").
// TEST-LINK ONLY. Node (a, b) + browser (c, d, e), the REAL page and the REAL shared/highlight.js.
//   a. shared/test-return.js isTestHost: true for the two named test hosts only; production, www, unknown, look-alike hosts, no host are all false
//   b. the ONLY thing that imports shared/highlight.js is the index.html loader, which is gated on isTestHost(location.hostname)
//   c. on the live-style host (127.0.0.1, not a test host): no Highlight pill in the page and shared/highlight.js is never requested
//   d. on the test host (https://speed-fixes-t1017.bz-zp-test.pages.dev, served from this tree): the pill is there; ON, a tap on the guitar saves a record with the 3D part (name/chain/material,
//      guitar-local inches, world point), the view (mode, side, camera pos/dir/fov, viewport) and the screen px; a tap on a page button records the page element and no 3D part
//   e. the highlights survive a reload, Copy output is JSON with them, OFF the overlay is gone (site taps work again), Clear empties them
// CHECK_ROOT=<dir> runs against another tree. Exit 0 = PASS, 1 = FAIL, 3 = ENV.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execSync } from 'node:child_process';
import { TREE, serve, launch, bootedPage } from './t1017u-browser.mjs';

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const TR = await import(pathToFileURL(path.join(TREE, 'shared/test-return.js')).href);
const HOSTS = ['speed-fixes-t1017.bz-zp-test.pages.dev', 'morning-t969u.bz-zp-test.pages.dev'];
ok(HOSTS.every(TR.isTestHost), 'a. both named test hosts are test hosts');
ok(['blakezuniga.com', 'www.blakezuniga.com', 'other.bz-zp-test.pages.dev', HOSTS[0] + '.evil.com', 'evil-' + HOSTS[0], '', undefined, null, '127.0.0.1', 'localhost', 'vault.blakezuniga.com'].every((h) => !TR.isTestHost(h)),
  'a. production, www, vault, unknown, look-alike, empty, localhost and missing hosts are NOT test hosts');
{
  const files = execSync('git ls-files', { cwd: TREE, encoding: 'utf8' }).split('\n').filter((f) => /\.(js|mjs|html)$/.test(f) && !/^(checks|tools|vendor|review\d*)\//.test(f) && f !== 'shared/highlight.js');
  const users = files.filter((f) => /highlight\.js/.test(fs.readFileSync(path.join(TREE, f), 'utf8')));
  ok(users.length === 1 && users[0] === 'index.html', 'b. only index.html mentions shared/highlight.js (' + users.join(', ') + ')');
  const html = fs.readFileSync(path.join(TREE, 'index.html'), 'utf8');
  ok(/isTestHost\(location\.hostname\) \? import\('\.\/shared\/highlight\.js'\)/.test(html), 'b. the loader imports highlight.js only when isTestHost(location.hostname)');
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary' };
const log = []; const srv = await serve(TREE, { log }); const browser = await launch();
try {
  // c. live-style host
  { const { ctx, page } = await bootedPage(browser, { viewport: { width: 1200, height: 800 } }, srv.url);
    ok((await page.locator('#zg-hl-pill').count()) === 0 && !log.some((r) => /highlight\.js/.test(r.url)), 'c. not a test host: no Highlight pill, highlight.js never requested'); await ctx.close(); }
  // d, e. the test host, served from this tree
  const LINK = 'https://' + HOSTS[0] + '/';
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.route(LINK + '**', (route) => {
    let u = decodeURIComponent(new URL(route.request().url()).pathname); if (u.endsWith('/')) u += 'index.html';
    const f = path.join(TREE, u);
    if (!f.startsWith(TREE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: 'nf' });
    route.fulfill({ status: 200, contentType: MIME[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(LINK, { waitUntil: 'load' });
  try { await page.waitForFunction(() => window.__zgBoot && window.__zgBoot.ready && document.body.classList.contains('zg-ready'), null, { timeout: 280000 }); } catch (e) { console.log('ENV page did not boot'); process.exit(3); }
  try { await page.waitForFunction(() => document.body.classList.contains('zg-reveal-done'), null, { timeout: 280000 }); } catch (e) { console.log('ENV intro did not finish'); process.exit(3); }
  await page.waitForSelector('#zg-hl-pill', { timeout: 20000 });
  ok(true, 'd. test host: the Highlight pill is in the page');
  await page.evaluate(() => localStorage.removeItem('zg-highlights-v1'));
  await page.click('#zg-hl-pill button:nth-child(1)');
  ok((await page.locator('#zg-hl-cap').count()) === 1, 'd. ON: the capture overlay is up');
  const spot = await page.evaluate(() => { const d = window.__dbg, v = d.G.getWorldPosition(new d.G.position.constructor()).project(d.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; });
  await page.mouse.click(spot.x, spot.y);
  const recs = () => page.evaluate(() => JSON.parse(localStorage.getItem('zg-highlights-v1') || '[]'));
  let a = await recs(); const r = a[0];
  ok(a.length === 1 && r && Math.abs(r.px.x - Math.round(spot.x)) <= 1 && r.viewport.w === 1200 && r.viewport.h === 800, 'd. one highlight saved with the screen px and viewport');
  ok(r && r.view && typeof r.view.mode === 'string' && r.view.mode !== '' && r.view.side === 0 && r.view.cameraPos.length === 3 && r.view.cameraDir.length === 3 && r.view.fov > 0, 'd. it records the view (mode ' + (r && r.view && r.view.mode) + ', side, camera pos/dir/fov)');
  ok(r && r.hit === 'canvas' && r.part && r.part.owner && r.part.guitarLocalIn && r.part.guitarLocalIn.length === 3 && r.part.worldPoint.length === 3 && (r.part.name || r.part.chain.length || r.part.material), 'd. a tap on the guitar records the 3D part: ' + (r && r.part && JSON.stringify({ owner: r.part.owner, chain: r.part.chain, name: r.part.name, material: r.part.material, local: r.part.guitarLocalIn })));
  const hb = await page.evaluate(() => { const cap = document.getElementById('zg-hl-cap'); cap.style.pointerEvents = 'none'; try { for (const b of document.querySelectorAll('button, a, [role=button]')) { if (b.closest('#zg-hl-pill')) continue; const q = b.getBoundingClientRect(); if (q.width < 8 || q.height < 8) continue; const x = q.left + q.width / 2, y = q.top + q.height / 2; const e = document.elementFromPoint(x, y); if (e && (e === b || b.contains(e))) return { x, y, id: b.id || b.tagName.toLowerCase() }; } return null; } finally { cap.style.pointerEvents = ''; } });
  ok(!!hb, 'd. a visible page button exists to tap');
  if (hb) { await page.mouse.click(hb.x, hb.y); a = await recs(); const b2 = a[1];
    ok(a.length === 2 && b2 && b2.part === null && b2.hit && b2.hit !== 'canvas' && b2.hit.length > 0, 'd. a tap on the page button #' + hb.id + ' records the page element and no 3D part (' + (b2 && b2.hit) + ')'); }
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 180000 }); await page.waitForSelector('#zg-hl-pill', { timeout: 120000 });
  ok((await recs()).length === a.length, 'e. highlights survive a reload');
  const txt = await (async () => { await page.click('#zg-hl-pill button:nth-child(2)'); return page.evaluate(() => navigator.clipboard.readText()); })();
  let j = null; try { j = JSON.parse(txt); } catch (_) { }
  ok(j && j.site === HOSTS[0] && j.highlights.length === a.length, 'e. Copy puts JSON with every highlight on the clipboard');
  await page.click('#zg-hl-pill button:nth-child(1)'); ok((await page.locator('#zg-hl-cap').count()) === 1, 'e. ON again after the reload'); await page.click('#zg-hl-pill button:nth-child(1)');
  ok((await page.locator('#zg-hl-cap').count()) === 0, 'e. OFF: the overlay is gone, the site gets its taps again');
  page.on('dialog', (d) => d.accept()); await page.click('#zg-hl-pill button:nth-child(3)');
  ok((await recs()).length === 0, 'e. Clear empties the saved highlights');
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs[0] : ''));
  await ctx.close();
} finally { await browser.close().catch(() => { }); srv.close(); }
console.log(fails ? 'FAIL' : 'PASS'); process.exit(fails ? 1 : 0);
