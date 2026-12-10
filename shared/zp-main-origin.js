/*
 * shared/zp-main-origin.js (t952u). The ONE typist of the main site's origin (the redirect target of the zp host routing and the target of the back button).
 * Browser and Worker safe ESM: no imports, no DOM, no side effects. Split out of shared/zp-routes.js so the landing page's static closure
 * (shared/zp-back-home.js reads it) never loads the ZP route table (its member and pay paths stay out of the public cover).
 * Readers: shared/zp-routes.js (ZP_ROUTES.mainOrigin, same value), shared/zp-back-home.js. Nothing else types this string.
 */
export const MAIN_ORIGIN = 'https://blakezuniga.com';

/*
 * t970u (Blake Dec 10 2026: the back arrow on a main-site test link went to the live site). returnOriginFrom(raw) -> a validated ORIGIN string or null.
 * The main site's ZP tile opens the landing as <zp landing>?return=<origin of the page with the tile>. Strict allowlist, https only, no credentials, no port:
 * blakezuniga.com, www.blakezuniga.com, bz-zp-test.pages.dev and *.bz-zp-test.pages.dev, bz-zp-preview.pages.dev and *.bz-zp-preview.pages.dev.
 * Returns ONLY url.origin (never a path, query or hash), so it can never be an open redirect. Pure: no DOM, no storage, no imports.
 */
const RETURN_HOSTS = ['blakezuniga.com', 'www.blakezuniga.com'];
const RETURN_SUFFIXES = ['bz-zp-test.pages.dev', 'bz-zp-preview.pages.dev'];
export function returnOriginFrom(raw) {
  try {
    if (typeof raw !== 'string' || !raw || raw.length > 300 || raw !== raw.trim()) return null;
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    const h = u.hostname;
    const good = RETURN_HOSTS.includes(h) || RETURN_SUFFIXES.some((x) => h === x || h.endsWith('.' + x));
    return good && u.origin !== 'null' ? u.origin : null;
  } catch (_) { return null; }
}
