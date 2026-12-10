// t970u-zp-tile-return (Blake t969u test, Dec 10 2026, bug 1: "when I hit back it goes to the old site with the small squares").
// Cause: the ZP tile opened the production ZP landing, whose back arrow is a hard-coded link to the LIVE blakezuniga.com. The tile now carries ?return=<this origin>
// on the named test host only (shared/zp-home.js zpTileUrl, TEST-LINK ONLY, retire after launch); production behaviour is byte-for-byte unchanged.
// Rows (Node, no browser): zpTileUrl on blakezuniga.com / www / no loc / unknown host == ZP_HOME.landingUrl exactly; on the test host == preview ZP landing + ?return=<encoded origin>;
// widgets.js's real ZP tile def uses it (imported under three fake locations); the preview ZP origin string is typed once in the source tree (shared/zp-home.js).
// Optional root: argv[2] or $CHECK_ROOT, else the repo root (run it on a git export of the old tree to see it fail). Exits nonzero on fail.
// Evidence: checks/logs-t970u/t970u-zp-tile-return-before-5a75155.log (4 fail: feature absent), -before-8c2a5fe.log (2 fail: 7b/7c edge cases) / -after.log (PASS).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(here, '..'));
let bad = 0, n = 0;
const t = (name, ok, extra) => { n++; if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !extra ? '' : '  -> ' + extra)); };
const imp = (f, q = '') => import(pathToFileURL(path.join(root, f)).href + q);
const PREVIEW_ZP = 'https://zp-morning-t970u.bz-zp-test.pages.dev';
const TEST_HOST = 'morning-t969u.bz-zp-test.pages.dev';
const TEST_ORIGIN = 'https://' + TEST_HOST;
const mkLoc = (origin) => ({ origin, hostname: new URL(origin).hostname, href: origin + '/' });

let ZP_HOME = null, zpTileUrl = null;
try { ({ ZP_HOME, zpTileUrl } = await imp('shared/zp-home.js')); } catch (e) { t('0. shared/zp-home.js imports', false, String(e && e.message)); }
t('1. shared/zp-home.js exports zpTileUrl as a function', typeof zpTileUrl === 'function');
const LANDING = 'https://zp.blakezuniga.com/zuniga-philosophy/';
t('2. ZP_HOME.landingUrl is still exactly the production landing (unchanged)', !!ZP_HOME && ZP_HOME.landingUrl === LANDING, ZP_HOME && ZP_HOME.landingUrl);
if (typeof zpTileUrl === 'function') {
  for (const o of ['https://blakezuniga.com', 'https://www.blakezuniga.com'])
    t('3. production origin ' + o + ' -> exactly landingUrl, no param', zpTileUrl(mkLoc(o)) === LANDING, zpTileUrl(mkLoc(o)));
  t('4. no loc (Node / workers) -> exactly landingUrl', zpTileUrl() === LANDING && zpTileUrl(null) === LANDING && zpTileUrl({}) === LANDING);
  for (const o of ['https://example.com', 'https://launch-t965u.bz-zp-test.pages.dev', 'http://localhost:8080', 'https://evil.' + TEST_HOST])
    t('5. unknown host ' + o + ' -> exactly landingUrl, no param', zpTileUrl(mkLoc(o)) === LANDING, zpTileUrl(mkLoc(o)));
  const u = zpTileUrl(mkLoc(TEST_ORIGIN));
  t('6. test host -> preview ZP landing + ?return=<encodeURIComponent(origin)>', u === PREVIEW_ZP + '/zuniga-philosophy/?return=' + encodeURIComponent(TEST_ORIGIN), u);
  let back = ''; try { back = new URL(u).searchParams.get('return'); } catch (_) {}
  t('7. the return param round-trips to the test origin', back === TEST_ORIGIN, back);
  const tryUrl = (o) => { try { return zpTileUrl({ hostname: TEST_HOST, origin: o }); } catch (e) { return 'THROWS ' + e.name; } };
  t('7b. test host + lone-surrogate origin (encodeURIComponent would throw) -> landingUrl, never throws', tryUrl('https://x\ud800') === LANDING, tryUrl('https://x\ud800'));
  t('7c. test host + empty origin -> landingUrl, no empty ?return=', tryUrl('') === LANDING, tryUrl(''));
}
// widgets.js: the REAL ZP tile def, evaluated (import-time) under three fake locations
const hrefUnder = async (loc, tag) => {
  if (loc) globalThis.location = loc; else delete globalThis.location;
  try { const { widgets } = await imp('widgets.js', '?loc=' + tag); const z = widgets.find((w) => w.id === 'zuniga-philosophy'); return z ? z.href : '(no zp tile)'; }
  catch (e) { return 'import failed: ' + (e && e.message); }
  finally { delete globalThis.location; }
};
const hTest = await hrefUnder(mkLoc(TEST_ORIGIN), 'test'), hProd = await hrefUnder(mkLoc('https://blakezuniga.com'), 'prod'), hNone = await hrefUnder(null, 'none');
t('8. widgets.js ZP tile on the test host carries the preview landing + ?return=<test origin>', hTest === PREVIEW_ZP + '/zuniga-philosophy/?return=' + encodeURIComponent(TEST_ORIGIN), hTest);
t('9. widgets.js ZP tile on blakezuniga.com is exactly today\'s landingUrl', hProd === LANDING, hProd);
t('10. widgets.js ZP tile with no location is exactly today\'s landingUrl', hNone === LANDING, hNone);
try {
  const { widgets } = await imp('widgets.js', '?loc=same'); const z = widgets.find((w) => w.id === 'zuniga-philosophy');
  t('11. the ZP tile is still a same-tab link (sameTab true), one ZP tile', z && z.sameTab === true && widgets.filter((w) => w.id === 'zuniga-philosophy').length === 1);
} catch (e) { t('11. widgets.js imports', false, String(e && e.message)); }
// the preview origin string is typed once in the source tree (excluding checks/ , logs, node_modules, .git)
const hits = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (['.git', 'node_modules', 'checks', 'vendor', 'logs', 'proofs'].includes(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(js|mjs|html|json|css)$/.test(e.name)) { const c = (fs.readFileSync(p, 'utf8').match(/zp-morning-t970u/g) || []).length; if (c) hits.push(path.relative(root, p) + 'x' + c); }
  }
})(root);
t('12. the preview ZP origin is typed once, in shared/test-return.js only (t971u: the table moved there)', hits.length === 1 && hits[0] === 'shared/test-return.js' + 'x1', hits.join(', ') || 'not found');
const zsrc = fs.existsSync(path.join(root, 'shared/zp-home.js')) ? fs.readFileSync(path.join(root, 'shared/zp-home.js'), 'utf8') : '';
t('13. shared/zp-home.js marks the table TEST-LINK ONLY and does not import zp-routes.js', /TEST-LINK ONLY, inert on blakezuniga\.com, retire after launch/.test(zsrc) && !/zp-routes/.test(zsrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')));
console.log(bad ? 'FAIL t970u-zp-tile-return (' + bad + ' of ' + n + ' rows failing)' : 'PASS t970u-zp-tile-return (' + n + ' rows)');
process.exit(bad ? 1 : 0);
