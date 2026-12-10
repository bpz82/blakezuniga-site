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
import { previewTileUrl } from './test-return.js';

const origin = ZP_ORIGIN;
const landingPath = '/zuniga-philosophy/';

export const ZP_HOME = Object.freeze({ origin, landingPath, landingUrl: origin + landingPath });

// t970u/t971u: the tile href. Production origin, no loc or any unknown host: exactly ZP_HOME.landingUrl (no param); a listed test host
// (shared/test-return.js owns the table, TEST-LINK ONLY, inert on blakezuniga.com, retire after launch): the preview ZP landing + ?return=<this origin>.
export function zpTileUrl(loc) { return previewTileUrl('zp', loc, ZP_HOME.landingUrl); }
