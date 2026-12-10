// t971u-vv-tile-return (Blake t969u test, Dec 10 2026: "On that test site, vinyl vault doesn't work").
// Cause: commit 33eec18 made the VV tile a same-tab link to https://vault.blakezuniga.com/, and that host does not resolve yet (Cloudflare DoH: NXDOMAIN, Status 3; the vault CNAME is not approved).
// Fix: shared/test-return.js (the ONE owner of "named test host -> preview app + ?return=<origin>", TEST-LINK ONLY) gives vvTileUrl(loc); zpTileUrl delegates to the same function.
// Rows (Node, no browser): vvTileUrl on blakezuniga.com / www / no loc / unknown host / constructor / __proto__ == exactly https://vault.blakezuniga.com/;
// on the test host == the VV preview origin + /?return=<encoded origin>; empty origin / lone surrogate -> production, never throws; the real widgets.js VV tile def uses it
// (imported under three fake locations, sameTab kept, one tile); the preview VV origin and the production VV URL are each typed once in the tree; zpTileUrl still delegates.
// Optional root: argv[2] or $CHECK_ROOT, else the repo root (run it on a git export of the old tree to see it fail). Exits nonzero on fail.
// Evidence: checks/logs-t971u/t971u-vv-tile-return-before-c950209.log / -after.log.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(here, '..'));
let bad = 0, n = 0;
const t = (name, ok, extra) => { n++; if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !extra ? '' : '  -> ' + extra)); };
const imp = (f, q = '') => import(pathToFileURL(path.join(root, f)).href + q);
const PROD = 'https://vault.blakezuniga.com/';
const PREVIEW_VV = 'https://vv-morning-t971u.vinyl-vault-preview.pages.dev';
const TEST_HOST = 'morning-t969u.bz-zp-test.pages.dev';
const TEST_ORIGIN = 'https://' + TEST_HOST;
const mkLoc = (origin) => ({ origin, hostname: new URL(origin).hostname, href: origin + '/' });

let vvTileUrl = null, previewTileUrl = null;
try { ({ vvTileUrl, previewTileUrl } = await imp('shared/test-return.js')); } catch (e) { t('0. shared/test-return.js imports', false, String(e && e.message)); }
t('1. shared/test-return.js exports vvTileUrl and previewTileUrl as functions', typeof vvTileUrl === 'function' && typeof previewTileUrl === 'function');
if (typeof vvTileUrl === 'function') {
  for (const o of ['https://blakezuniga.com', 'https://www.blakezuniga.com'])
    t('2. production origin ' + o + ' -> exactly ' + PROD, vvTileUrl(mkLoc(o)) === PROD, vvTileUrl(mkLoc(o)));
  t('3. no loc (Node / workers) -> exactly production', vvTileUrl() === PROD && vvTileUrl(null) === PROD && vvTileUrl({}) === PROD);
  for (const o of ['https://example.com', 'https://launch-t965u.bz-zp-test.pages.dev', 'http://localhost:8080', 'https://evil.' + TEST_HOST])
    t('4. unknown host ' + o + ' -> exactly production', vvTileUrl(mkLoc(o)) === PROD, vvTileUrl(mkLoc(o)));
  for (const h of ['constructor', '__proto__', 'hasOwnProperty', 'toString'])
    t('5. prototype-name host ' + h + ' -> exactly production', vvTileUrl({ hostname: h, origin: 'https://' + h }) === PROD, vvTileUrl({ hostname: h, origin: 'https://' + h }));
  const u = vvTileUrl(mkLoc(TEST_ORIGIN));
  t('6. test host -> preview VV + /?return=<encodeURIComponent(origin)>', u === PREVIEW_VV + '/?return=' + encodeURIComponent(TEST_ORIGIN), u);
  let back = ''; try { back = new URL(u).searchParams.get('return'); } catch (_) {}
  t('7. the return param round-trips to the test origin', back === TEST_ORIGIN, back);
  const tryUrl = (o) => { try { return vvTileUrl({ hostname: TEST_HOST, origin: o }); } catch (e) { return 'THROWS ' + e.name; } };
  t('8. test host + lone-surrogate origin -> production, never throws', tryUrl('https://x\ud800') === PROD, tryUrl('https://x\ud800'));
  t('9. test host + empty origin -> production, no empty ?return=', tryUrl('') === PROD, tryUrl(''));
  t('9b. test host + non-string origin -> production', tryUrl(undefined) === PROD);
}
const hrefUnder = async (loc, tag) => {
  if (loc) globalThis.location = loc; else delete globalThis.location;
  try { const { widgets } = await imp('widgets.js', '?loc=' + tag); const z = widgets.find((w) => w.id === 'vinyl-vault'); return z ? z.href : '(no vv tile)'; }
  catch (e) { return 'import failed: ' + (e && e.message); }
  finally { delete globalThis.location; }
};
const hTest = await hrefUnder(mkLoc(TEST_ORIGIN), 'test'), hProd = await hrefUnder(mkLoc('https://blakezuniga.com'), 'prod'), hNone = await hrefUnder(null, 'none');
t('10. widgets.js VV tile on the test host carries the preview VV + ?return=<test origin>', hTest === PREVIEW_VV + '/?return=' + encodeURIComponent(TEST_ORIGIN), hTest);
t('11. widgets.js VV tile on blakezuniga.com is exactly ' + PROD, hProd === PROD, hProd);
t('12. widgets.js VV tile with no location is exactly ' + PROD, hNone === PROD, hNone);
try {
  const { widgets } = await imp('widgets.js', '?loc=same'); const z = widgets.find((w) => w.id === 'vinyl-vault');
  t('13. the VV tile is still a same-tab link (sameTab true), panel full, one VV tile', z && z.sameTab === true && z.panel === 'full' && widgets.filter((w) => w.id === 'vinyl-vault').length === 1);
} catch (e) { t('13. widgets.js imports', false, String(e && e.message)); }
const wsrc = fs.readFileSync(path.join(root, 'widgets.js'), 'utf8');
t('14. widgets.js uses vvTileUrl for the VV href and no longer types the vault URL', /href:\s*vvTileUrl\(globalThis\.location\)/.test(wsrc) && !/vault\.blakezuniga\.com/.test(wsrc.replace(/\/\/.*$/gm, '')));
const count = (re) => { const hits = []; (function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (['.git', 'node_modules', 'checks', 'vendor', 'logs', 'proofs'].includes(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(js|mjs|html|json|css)$/.test(e.name)) { const c = (fs.readFileSync(p, 'utf8').match(re) || []).length; if (c) hits.push(path.relative(root, p) + 'x' + c); }
  }
})(root); return hits; };
const h1 = count(/vv-morning-t971u/g), h2 = count(/'https:\/\/vault\.blakezuniga\.com\/'/g);
t('15. the preview VV origin is typed once, in shared/test-return.js only', h1.join() === 'shared/test-return.jsx1', h1.join(', ') || 'not found');
t('16. the production VV URL literal is typed once, in shared/test-return.js only', h2.join() === 'shared/test-return.jsx1', h2.join(', ') || 'not found');
try {
  const { zpTileUrl } = await imp('shared/zp-home.js');
  const z = zpTileUrl(mkLoc(TEST_ORIGIN));
  t('17. zpTileUrl unchanged (test host -> preview ZP landing + ?return=, prod -> landing)', z === 'https://zp-morning-t970u.bz-zp-test.pages.dev/zuniga-philosophy/?return=' + encodeURIComponent(TEST_ORIGIN) && zpTileUrl(mkLoc('https://blakezuniga.com')) === 'https://zp.blakezuniga.com/zuniga-philosophy/', z);
} catch (e) { t('17. zp-home imports', false, String(e && e.message)); }
const zsrc = fs.readFileSync(path.join(root, 'shared/zp-home.js'), 'utf8');
t('18. zp-home.js delegates to previewTileUrl (no second copy of the table)', /previewTileUrl\(/.test(zsrc) && !/zp-morning-t970u/.test(zsrc));
console.log(bad ? 'FAIL t971u-vv-tile-return (' + bad + ' of ' + n + ' rows failing)' : 'PASS t971u-vv-tile-return (' + n + ' rows)');
process.exit(bad ? 1 : 0);
