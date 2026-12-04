/*
 * shared/zp-signin-paths.js (t792u, preview only). THE ONE owner of the three sign-in API paths. Browser-safe and tiny ON PURPOSE: the public cover
 * imports the sign-in form (shared/zp-signin-form.js), and the cover's import closure must not reach any pay file or route, so the paths
 * live in this file and not with the pay settings. Used by the form, the notes page's password step and the Pages Functions' docs.
 */
export const SIGNIN_PATHS = Object.freeze({
  signin: '/api/zp-signin',          // POST {email, password} -> the session (functions/api/zp-signin.js)
  link: '/api/zp-signin-link',       // POST {email} -> the emailed link for a first or forgotten password (functions/api/zp-signin-link.js)
  password: '/api/zp-password',      // GET the notes page's password state; POST {email?, password, confirm} (functions/api/zp-password.js)
});
