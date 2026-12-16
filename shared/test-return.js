/*
 * shared/test-return.js (t971u, Blake t969u test Dec 10 2026: "On that test site, vinyl vault doesn't work").
 * The ONE owner of "on a named TEST host, a home tile opens a preview copy of its app with ?return=<this origin>" (TEST-LINK ONLY, retire after launch).
 * Browser and Worker safe ESM: no DOM, no node: imports, no side effects.
 *   previewTileUrl(app, loc, productionUrl)  productionUrl unchanged unless loc.hostname is a listed test host (and loc.origin is usable); never throws
 *   vvTileUrl(loc)                           the Vinyl Vault tile href (VV_URL everywhere except a named test host)
 * Readers: shared/zp-home.js (zpTileUrl) and widgets.js (the VV tile).
 */

// Test host -> preview origin per app. The only place the preview origins are typed.
const PREVIEWS = Object.freeze({
  zp: 'https://zp-morning-t970u.bz-zp-test.pages.dev',
  vv: 'https://vv-morning-t971u.vinyl-vault-preview.pages.dev',
});
const TEST_PREVIEW = Object.freeze({
  'morning-t969u.bz-zp-test.pages.dev': PREVIEWS,
  'speed-fixes-t1017.bz-zp-test.pages.dev': PREVIEWS,   // t1017u speed-round test link: its ZP / VV tiles open the same previews, whose back arrow returns here
});

// t1017u: is this a named TEST host? (the highlight tool loads only here; the live site is never on this list)
export function isTestHost(hostname) { return typeof hostname === 'string' && Object.prototype.hasOwnProperty.call(TEST_PREVIEW, hostname); }

const VV_URL = 'https://vault.blakezuniga.com/';   // the production Vinyl Vault (typed once)

// Production URL, no loc (Node, workers), unknown host, empty/odd origin or lone surrogate: productionUrl exactly (no param).
// A listed test host: <preview origin><productionUrl's path>?return=<encodeURIComponent(this page's origin)>.
export function previewTileUrl(app, loc, productionUrl) {
  try {
    const host = loc && typeof loc.hostname === 'string' ? loc.hostname : '';
    const row = Object.prototype.hasOwnProperty.call(TEST_PREVIEW, host) ? TEST_PREVIEW[host] : null;
    const prev = row && Object.prototype.hasOwnProperty.call(row, app) ? row[app] : '';
    if (!prev || typeof loc.origin !== 'string' || !loc.origin) return productionUrl;
    return prev + new URL(productionUrl).pathname + '?return=' + encodeURIComponent(loc.origin);
  } catch (_) { return productionUrl; }
}

export function vvTileUrl(loc) { return previewTileUrl('vv', loc, VV_URL); }
