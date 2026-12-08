/*
 * shared/zp-owner.js (Blake Dec 6 2026). SERVER-SIDE ONLY. THE ONE owner-notification owner: who gets the "new application" email, its subject and
 * plain-text copy, and the tiny owner-only approve page (functions/api/zp-approve.js serves it). Plain text and a minimal HTML twin (the same
 * text, escaped, inside <pre>; no styling). The applicant never sees any of this.
 *
 * ADDRESS: OWNER.email is Blake's own address, the one the code already names as his in shared/zp-mail.js (ZP_MAIL.testRecipients[0], the
 *   provider account owner). It is typed here on purpose and NOT read from the mail test list: that list is a test-mode guard, this is the one
 *   owner-notice address. OWNER.envOverride (a Pages var NAME, ZP_OWNER_EMAIL) replaces it when it holds a valid address (checkEmail ok);
 *   the test site sets it to delivered@resend.dev. An invalid override is ignored (the default stands).
 */
import { checkEmail } from './zp-email-check.js';
import { firstName } from './zp-email-personalize.js';
import { escapeHtml } from '../emails/zp-24h-access.render.mjs';   // the ONE html escaper of the email renderers

export const OWNER = Object.freeze({
  email: 'bpz82bear@gmail.com',
  envOverride: 'ZP_OWNER_EMAIL',
  subjectBase: 'New Zuniga Philosophy application',
  timeZone: 'America/New_York',
  timeLabel: 'ET',
  linkNote: 'The link works once and expires in 7 days.',
  noLink: 'Approve link unavailable (server not configured).',
});

// the address the notice goes to for this deployment
export function ownerAddress(env) {
  const o = env && typeof env === 'object' ? env[OWNER.envOverride] : undefined;
  if (typeof o === 'string') {
    const c = checkEmail(o);
    if (c.ok) return c.email;
  }
  return OWNER.email;
}

// 'New Zuniga Philosophy application: Alex' (first name), or the bare base when the name has no usable first name
export function subject(name) {
  const f = firstName(name, '');
  return f && f !== 'there' ? OWNER.subjectBase + ': ' + f : OWNER.subjectBase;
}

// '2026-12-06 14:21 ET' (ISO order, New York clock). iso = an ISO timestamp.
export function etTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: OWNER.timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} ${OWNER.timeLabel}`;
}

// the plain-text notice. approveUrl = the signed link, or null/'' when the server has no approve secret.
export function text(app, approveUrl) {
  return [
    'Name: ' + app.name,
    'Email: ' + app.email,
    'Phone: ' + app.phone,
    '',
    app.paragraph,
    '',
    'Received: ' + etTime(app.createdAt),
    '',
    approveUrl ? 'Approve: ' + approveUrl : OWNER.noLink,
    ...(approveUrl ? [OWNER.linkNote] : []),
    '',
  ].join('\n');
}
// the HTML twin: the same text, escaped, in <pre>. No styling.
export function html(app, approveUrl) {
  return '<pre>' + escapeHtml(text(app, approveUrl)) + '</pre>';
}

// ---- the approve page (GET shows the application and ONE post form; POST answers a one-line message). Plain, system font, no external asset.
export const PAGE = Object.freeze({
  csp: "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  button: 'Approve and send Email 2',
  invalid: 'This approve link is not valid or has expired.',
  busy: 'Approval is already in progress.',
  notConfigured: 'Approve is not available (server not configured).',
  failed: 'Email 2 could not be sent. Try again.',
  badRequest: 'Request not accepted.',
  approved: (email) => 'Approved. Email 2 was sent to ' + email + '.',
  already: (iso) => 'Already approved on ' + etTime(iso) + '.',
});
const CSS = 'body{font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:24px;max-width:640px}pre{white-space:pre-wrap;font:inherit}button{font:inherit;padding:10px 16px}';
const shell = (body) => '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Zuniga Philosophy</title><style>' + CSS + '</style></head><body>' + body + '</body></html>';
export const messagePage = (line) => shell('<p>' + escapeHtml(line) + '</p>');
// the confirm page: the applicant's fields (escaped) and ONE form posting the token back
export function approvePage(app, token) {
  const fields = 'Name: ' + app.name + '\nEmail: ' + app.email + '\nPhone: ' + app.phone + '\n\n' + app.paragraph;
  return shell('<pre>' + escapeHtml(fields) + '</pre><form method="post"><input type="hidden" name="t" value="' + escapeHtml(token) + '"><button type="submit">' + escapeHtml(PAGE.button) + '</button></form>');
}
