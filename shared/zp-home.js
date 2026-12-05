/*
 * shared/zp-home.js (operator ask 'ZP button -> zp host', Blake pt832u Dec 5 2026; routing scope Blake t833u/t834u).
 * The ONE owner of (1) where the Zuniga Philosophy tile on the main site sends people (the zp host's landing page) and
 * (2) which paths the zp host serves at all: the ZP route table and the pure routeFor(url).
 * Browser and Worker safe ESM: no DOM, no Cloudflare, no node: imports, no side effects.
 *   ZP_HOME    { origin, landingPath, landingUrl }; origin is read from ZP_MAIL.linkOriginLive (shared/zp-mail.js owns the host string)
 *   ZP_ROUTES  { mainOrigin, exact, prefixes } frozen. Anything on the zp host that matches neither is redirected to the main site.
 *   routeFor(urlString, method = 'GET') -> { action: 'next' } | { action: 'redirect', status, location }
 * Policy: other hosts -> next. zp root '/' -> 302 landing (GET/HEAD). Allowed path (any method; the Stripe webhook is POST) -> next.
 * Anything else: GET/HEAD -> 301, any other method -> 308 (the method and body survive), to mainOrigin + the same path + the same query.
 * Matching is on the URL-parsed pathname (dot segments already resolved), case-sensitive, prefix entries end in '/' or '-' so a look-alike
 * ('/zp-memberx/', '/zuniga-philosophy-evil/') never matches. Derived from a static crawl of the ZP pages, JS/CSS imports, emails and functions
 * (checks/proof-zp-button.mjs repeats that crawl on every run and fails if a needed file is not allowed here).
 * Readers: widgets.js (the ZP tile href) and functions/_middleware.js (the Pages adapter).
 */
import { ZP_MAIL } from './zp-mail.js';

const origin = ZP_MAIL.linkOriginLive;
const landingPath = '/zuniga-philosophy/';

export const ZP_HOME = Object.freeze({ origin, landingPath, landingUrl: origin + landingPath });

export const ZP_ROUTES = Object.freeze({
  mainOrigin: 'https://blakezuniga.com', // redirect target for every non-ZP path; the one typed copy in this module family (also listed inside ORIGINS.exact in shared/zp-pay-config.js)
  exact: Object.freeze([
    '/zuniga-philosophy',     // clean URL without the slash: Pages answers 308 to the landing directory
    '/zp-chat',               // same, for the chat page (zp-chat/index.html)
    '/shared/assets.js',      // zuniga-philosophy/zp-font.js imports it
    '/shared/device.js',      // zuniga-philosophy/zp-landing.js imports it
    '/shared/gold-title.js',  // zp-landing.js imports it (the gold title scene)
    '/shared/math.js',        // shared/orbit.js imports it
    '/shared/orbit.js',       // zuniga-philosophy/zp-orbit.js imports it
    '/shared/site-gold.js',   // shared/gold-title.js imports it
    '/shared/skin.js',        // zp-landing.js imports it
    '/shared/stage.js',       // zuniga-philosophy/zp-scene.js imports it
  ]),
  prefixes: Object.freeze([
    landingPath,              // the landing page directory: index.html, its JS/CSS and icon (same value as ZP_HOME.landingPath, not retyped)
    '/zp-member/',            // notes app, success, mock-checkout, member css/js; functions/zp-member/_middleware.js gates it
    '/zp-chat/',              // the chat page
    '/api/zp-',               // every functions/api/zp-*.js (and nothing else lives in functions/api); includes the Stripe webhook
    '/shared/zp-',            // zp-*.js and zp-*.css modules the ZP pages import (zp-chat-ui.js/.css, zp-theme.js, ...)
    '/assets/fonts/',         // Zuniga Mission woff2 (landing preload) and typeface json (gold-title.js)
    '/assets/email/',         // email hero GIFs, poster, signature: mail clients load them from the link origin (zp-hero.js, render modules)
    '/emails/zp-',            // ZP email templates (clean URLs read via ASSETS: ZP_MAIL.templatePath, SIGNIN.templatePath) and previews
  ]),
});

const NEXT = Object.freeze({ action: 'next' });
const isRead = (m) => m === 'GET' || m === 'HEAD';

export function routeFor(urlString, method = 'GET') {
  let u;
  try { u = new URL(String(urlString)); } catch (_) { return NEXT; } // junk in: fail open (the static site answers)
  if (u.origin !== ZP_HOME.origin) return NEXT;                        // any other host, scheme or port is untouched
  const m = String(method || 'GET').toUpperCase();
  const p = u.pathname;
  if (p === '/' && isRead(m)) return Object.freeze({ action: 'redirect', status: 302, location: ZP_HOME.landingUrl });
  if (ZP_ROUTES.exact.includes(p) || ZP_ROUTES.prefixes.some((x) => p.startsWith(x))) return NEXT;
  // href minus origin keeps the path and the query byte for byte (including an empty '?')
  return Object.freeze({ action: 'redirect', status: isRead(m) ? 301 : 308, location: ZP_ROUTES.mainOrigin + u.href.slice(u.origin.length) });
}
