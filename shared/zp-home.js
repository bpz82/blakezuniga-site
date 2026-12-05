/*
 * shared/zp-home.js (operator ask 'ZP button -> zp host', Blake pt832u Dec 5 2026).
 * The ONE owner of where the Zuniga Philosophy tile on the main site sends people: the zp host's landing page.
 * Browser and Worker safe ESM: no DOM, no Cloudflare, no node: imports, no side effects.
 *   ZP_HOME    { origin, landingPath, landingUrl }; origin is ZP_ORIGIN (shared/zp-origin.js types the host string; no mail module is loaded here)
 * Deliberately holds nothing else: the zp host route table and routeFor() live in shared/zp-routes.js, which imports this file,
 * so widgets.js (the main page closure) reaches only the landing URL and none of the ZP member / pay route strings.
 * Readers: widgets.js (the ZP tile href) and shared/zp-routes.js.
 */
import { ZP_ORIGIN } from './zp-origin.js';

const origin = ZP_ORIGIN;
const landingPath = '/zuniga-philosophy/';

export const ZP_HOME = Object.freeze({ origin, landingPath, landingUrl: origin + landingPath });
