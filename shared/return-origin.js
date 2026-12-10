/*
 * shared/return-origin.js (t971u). returnOriginFrom(raw) -> a validated ORIGIN string or null. Used by shared/vault-back.js (the hosted vault page's back arrow).
 * The logic below is COPIED VERBATIM from the ZP line's shared/zp-main-origin.js (t970u; the VV line and the ZP line are separate deployables, so each owns its file;
 * inside this line this is the one implementation). Keep the allowlist equal to the ZP line's. Pure ESM: no imports, no DOM, no storage, no ZP route tables.
 */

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
