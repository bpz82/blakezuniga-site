/*
 * shared/zp-main-origin.js (t952u). The ONE typist of the main site's origin (the redirect target of the zp host routing and the target of the back button).
 * Browser and Worker safe ESM: no imports, no DOM, no side effects. Split out of shared/zp-routes.js so the landing page's static closure
 * (shared/zp-back-home.js reads it) never loads the ZP route table (its member and pay paths stay out of the public cover).
 * Readers: shared/zp-routes.js (ZP_ROUTES.mainOrigin, same value), shared/zp-back-home.js. Nothing else types this string.
 */
export const MAIN_ORIGIN = 'https://blakezuniga.com';
