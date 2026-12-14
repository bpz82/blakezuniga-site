// t1017u-test-link-return (Blake t1017u, Dec 14 2026: "deploy a test link ... and make sure back buttons stay on the test link"): on the speed-round test link
// https://speed-fixes-t1017.bz-zp-test.pages.dev the home's Zuniga Philosophy and Vinyl Vault tiles must open the preview apps with ?return=<the test link's origin>, whose back arrow
// (shared/zp-main-origin.js on the ZP side, the vault's return-origin on the VV side: both allow https subdomains of bz-zp-test.pages.dev) then returns to the test link, not to blakezuniga.com.
// Behaviour check, Node only: the REAL shared/test-return.js, shared/zp-home.js and the REAL widgets.js tiles.
//   a. test link host: zpTileUrl / vvTileUrl = <preview origin><landing path>?return=<encoded test-link origin>, and the return value round-trips to exactly the test link's origin
//   b. the earlier test host (morning-t969u) behaves as before
//   c. production (blakezuniga.com, www), an unknown host, a look-alike host (speed-fixes-t1017.bz-zp-test.pages.dev.evil.com, evil-speed-fixes-t1017.bz-zp-test.pages.dev) and a missing
//      location all give the production URL with NO return parameter (the table lists named hosts only, never a pattern)
//   d. the real widgets.js tiles on the test link carry those URLs (the tile defs read the same owner)
// CHECK_ROOT=<dir> runs against another tree (the fail-before run points at the previous commit: (a) fails, the test link is not in the table).
// Exit 0 = PASS, 1 = FAIL.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.env.CHECK_ROOT || path.join(here, '..'));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const imp = (f) => import(pathToFileURL(path.join(root, f)).href);
const TR = await imp('shared/test-return.js'), ZH = await imp('shared/zp-home.js');
const LINK = 'https://speed-fixes-t1017.bz-zp-test.pages.dev', OLD = 'https://morning-t969u.bz-zp-test.pages.dev';
const loc = (origin) => { const u = new URL(origin); return { hostname: u.hostname, origin: u.origin }; };
const PREV_ZP = 'https://zp-morning-t970u.bz-zp-test.pages.dev', PREV_VV = 'https://vv-morning-t971u.vinyl-vault-preview.pages.dev';
const ret = (u) => { try { return new URL(u).searchParams.get('return'); } catch (_) { return null; } };

const z = ZH.zpTileUrl(loc(LINK)), v = TR.vvTileUrl(loc(LINK));
ok(z === PREV_ZP + '/zuniga-philosophy/?return=' + encodeURIComponent(LINK), 'a. test link: the ZP tile opens the preview ZP landing with ?return=<test link> (' + z + ')');
ok(v === PREV_VV + '/?return=' + encodeURIComponent(LINK), 'a. test link: the VV tile opens the preview vault with ?return=<test link> (' + v + ')');
ok(ret(z) === LINK && ret(v) === LINK, 'a. the return value round-trips to exactly the test link origin');
ok(ZH.zpTileUrl(loc(OLD)) === PREV_ZP + '/zuniga-philosophy/?return=' + encodeURIComponent(OLD) && TR.vvTileUrl(loc(OLD)) === PREV_VV + '/?return=' + encodeURIComponent(OLD), 'b. the earlier test host (morning-t969u) behaves as before');
const PROD_ZP = ZH.ZP_HOME.landingUrl, PROD_VV = 'https://vault.blakezuniga.com/';
for (const [name, l] of [['blakezuniga.com', loc('https://blakezuniga.com')], ['www.blakezuniga.com', loc('https://www.blakezuniga.com')], ['unknown host', loc('https://other.bz-zp-test.pages.dev')],
  ['look-alike suffix', loc('https://speed-fixes-t1017.bz-zp-test.pages.dev.evil.com')], ['look-alike prefix', loc('https://evil-speed-fixes-t1017.bz-zp-test.pages.dev')], ['no location', undefined], ['empty origin', { hostname: 'speed-fixes-t1017.bz-zp-test.pages.dev', origin: '' }]]) {
  ok(ZH.zpTileUrl(l) === PROD_ZP && TR.vvTileUrl(l) === PROD_VV, `c. ${name}: production tile URLs, no return parameter`);
}
// d. the real tile defs in widgets.js (globalThis.location is what they read)
{
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { value: { ...loc(LINK), href: LINK + '/' }, configurable: true });
  try {
    const W = await imp('widgets.js'); const hrefs = Object.fromEntries(W.widgets.map((w) => [w.id, w.href]));
    ok(hrefs['zuniga-philosophy'] === z && hrefs['vinyl-vault'] === v, 'd. widgets.js: the ZP and VV tiles on the test link carry the owner\'s URLs (' + (hrefs['zuniga-philosophy'] || 'no ZP tile') + ' / ' + (hrefs['vinyl-vault'] || 'no VV tile') + ')');
  } catch (e) { ok(false, 'd. widgets.js could not be evaluated: ' + e.message); }
  finally { if (saved) Object.defineProperty(globalThis, 'location', saved); else delete globalThis.location; }
}
console.log(fails ? `FAIL: ${fails} assertion(s)` : 'PASS: t1017u-test-link-return');
process.exit(fails ? 1 : 0);
