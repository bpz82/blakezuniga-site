/*
 * shared/zp-home.js (operator ask 'ZP button -> zp host', Blake pt832u Dec 5 2026).
 * The ONE owner of where the Zuniga Philosophy tile on the main site sends people: the zp host's landing page.
 * Browser and Worker safe ESM: no DOM, no Cloudflare, no node: imports, no side effects.
 *   ZP_HOME    { origin, landingPath, landingUrl }; origin is ZP_ORIGIN (shared/zp-origin.js types the host string; no mail module is loaded here)
 * Deliberately holds nothing else: the zp host route table and routeFor() live in shared/zp-routes.js, which imports this file,
 * so widgets.js (the main page closure) reaches only the landing URL and none of the ZP member / pay route strings.
 * t970u: zpTileUrl(loc) is the tile href (landingUrl everywhere except a named test host).
 * Readers: widgets.js (the ZP tile href) and shared/zp-routes.js.
 */
import { ZP_ORIGIN } from './zp-origin.js';

const origin = ZP_ORIGIN;
const landingPath = '/zuniga-philosophy/';

export const ZP_HOME = Object.freeze({ origin, landingPath, landingUrl: origin + landingPath });

// t970u (Blake t969u test, bug 1): TEST-LINK ONLY, inert on blakezuniga.com, retire after launch.
// test host (where the main site preview is served) -> preview ZP origin (a copy of the ZP landing whose back arrow honours ?return=<origin>).
// This is the only place the preview ZP origin is typed.
const TEST_ZP_PREVIEW = Object.freeze({
  'morning-t969u.bz-zp-test.pages.dev': 'https://zp-morning-t970u.bz-zp-test.pages.dev',
});

// The ZP tile href. Production origin, no loc (Node, workers) or any unknown host: exactly ZP_HOME.landingUrl (no param).
// A listed test host: the preview ZP landing plus ?return=<this page's origin> so ZP's back arrow comes back to the test site, not the live one.
export function zpTileUrl(loc) {
  const host = loc && typeof loc.hostname === 'string' ? loc.hostname : '';
  const prev = Object.prototype.hasOwnProperty.call(TEST_ZP_PREVIEW, host) ? TEST_ZP_PREVIEW[host] : '';
  if (!prev || typeof loc.origin !== 'string' || !loc.origin) return ZP_HOME.landingUrl;   // no/empty origin: no ?return=
  try { return prev + landingPath + '?return=' + encodeURIComponent(loc.origin); } catch (_) { return ZP_HOME.landingUrl; }   // lone surrogate: never throw
}
