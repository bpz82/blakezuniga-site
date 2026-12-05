/*
 * shared/zp-origin.js (Blake OK 9:48 AM ET Dec 5 2026: the zp-origin fix).
 * The ONE typist of the production zp origin. Browser and Worker safe ESM: no imports, no DOM, no side effects.
 * Readers: shared/zp-home.js (the main site's ZP tile + zp host routing, which therefore never loads the mail module) and
 * shared/zp-mail.js (ZP_MAIL.linkOriginLive, which the pay return-origin list reuses). Nothing else types this string.
 */
export const ZP_ORIGIN = 'https://zp.blakezuniga.com';
