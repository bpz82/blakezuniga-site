/*
 * shared/zp-deliver.js (t717u). SERVER-SIDE ONLY. The ONE send path for the apply form and the admin invite (and the CLI):
 *   check the address (checkEmail) -> sign the token (zp-access-token.js) -> render HTML + text (the renderer) -> plan the
 *   recipient (test mode) -> sendMail (zp-mail.js). functions/api/zp-apply.js, functions/api/zp-invite.js and tools/zp-invite.mjs
 *   import from here; none of them copies this logic.
 *
 * Exports:
 *   sendReady(env)                      true only when ZP_MAIL.sending is true AND the key shape and the token secret are present
 *   loadTemplateFromAssets(env, origin) the static email template, read through the Pages ASSETS binding (same site); null on any failure
 *   deliverEmail({ variant, applicant, note, env, template, fetchImpl, now })  -> { ok, status?, error? }   (one email)
 *   deliverApplicationReceived({ applicant, env, template, fetchImpl, now })  -> { ok, status?, error? }   (Email 1, pt836u: no token, no link, no price)
 *   deliverInvites({ entries, note, env, template, fetchImpl, now, pause })   -> [{ email, status:'sent'|'rejected'|'failed', reason?, suggestion? }]
 *
 * Nothing returned here ever contains a token, a link, the key, the template or the body. Errors are short generic codes.
 */
import { ZP_MAIL, sendMail, planMessage, keyLooksOk, linkOriginFor } from './zp-mail.js';
import { secretOk, signAccessToken, tokenLink, memberHomeUrl, idempotencyKeyFor, signinLink } from './zp-access-token.js';
import { checkEmail } from './zp-email-check.js';
import { buildAccessEmail, buildAccessText, subjectFor } from '../emails/zp-24h-access.render.mjs';
import { buildSigninText, renderSignin, subjectForSignin } from '../emails/zp-signin.render.mjs';
import { ZP_HERO } from './zp-hero.js';
import { renderApplicationReceived, subject as receivedSubject, HERO as RECEIVED_HERO, SIGNATURE as RECEIVED_SIGNATURE } from '../emails/zp-application-received.render.mjs';

// the sending gate. Reads env only after the one switch is on (no env read at all while sending is off); false without the provider key and token secret.
export function sendReady(env) {
  if (!ZP_MAIL.sending) return false;
  if (!env || typeof env !== 'object') return false;
  return keyLooksOk(env[ZP_MAIL.envKeyName]) && secretOk(env[ZP_MAIL.envTokenSecretName]);
}

// The template is a static file of this same site: read it through the Pages ASSETS binding (no outside call). null = unavailable.
export async function loadTemplateFromAssets(env, origin, path = ZP_MAIL.templatePath) {
  try {
    const binding = env && typeof env === 'object' ? env[ZP_MAIL.assetsBindingName] : undefined;
    if (!binding || typeof binding.fetch !== 'function') return null;
    const res = await binding.fetch(new URL(path, origin));
    if (!res || res.status !== 200) return null;
    const html = await res.text();
    return html && html.length <= ZP_MAIL.templateMaxChars ? html : null;
  } catch (_) {
    return null;
  }
}

const fail = (error) => ({ ok: false, error });

// deliverEmail: one access or invite email. applicant uses the form field names: { email, name?, paragraph? }.
export async function deliverEmail({ variant, applicant, note, env, template, fetchImpl, now } = {}) {
  if (!ZP_MAIL.sending) return fail('not_sending');
  if (variant !== 'access' && variant !== 'invite') return fail('variant');
  if (typeof template !== 'string' || !template) return fail('template');
  const a = applicant && typeof applicant === 'object' ? applicant : {};
  // the typo guard, server-side on every send path: a known typo or a bad address is never sent
  const addr = checkEmail(a.email);
  if (!addr.ok) return fail('address');

  const secret = env && typeof env === 'object' ? env[ZP_MAIL.envTokenSecretName] : undefined;
  let token;
  try {
    token = await signAccessToken({ email: addr.email, name: a.name, kind: variant, now: Number.isInteger(now) ? now : Math.floor(Date.now() / 1000) }, secret);
  } catch (_) {
    return fail('not_configured');
  }

  const link = tokenLink(token, env);
  const shown = { name: a.name, email: addr.email, paragraph: a.paragraph };
  const opts = {
    note,
    welcomeUrl: memberHomeUrl(env),   // the email template's {{welcome_url}} placeholder name is kept; its value is the member landing page
    heroUrl: linkOriginFor(env) + '/' + ZP_HERO.path,   // t718u: the hero GIF on the link origin (the email must load it from outside)
    testBanner: ZP_MAIL.live ? undefined : addr.email,   // test mode: the banner names the address the mail was meant for
    ...(variant === 'access' ? { accessUrl: link } : { inviteUrl: link }),
  };
  let html, text;
  try {
    html = buildAccessEmail(template, variant, shown, opts);
    text = buildAccessText(variant, shown, opts);
  } catch (_) {
    return fail('render');
  }
  const planned = planMessage(addr.email, subjectFor(variant));
  const out = await sendMail({
    to: planned.to,
    subject: planned.subject,
    html,
    text,
    idempotencyKey: await idempotencyKeyFor(variant, token),
  }, env, { fetchImpl });
  return out.ok ? { ok: true, status: out.status } : { ok: false, status: out.status, error: out.error };
}

// ---- pt836u: EMAIL 1, 'application received', sent when the apply form is submitted. The approved render module owns the words, the template
// path and the subject; this only renders, derives the plain-text part from the rendered HTML (no second copy of the sentences) and sends.
const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#x27;': "'", '&nbsp;': ' ' };
export function textFromHtml(html) {
  const parts = [...String(html).matchAll(/<(h1|p)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map((m) => m[2].replace(/<[^>]*>/g, '').replace(/&(?:amp|lt|gt|quot|#39|#x27|nbsp);/g, (e) => ENTITIES[e]).trim())
    .filter(Boolean);
  return parts.join('\n\n');
}
// one send per address per UTC day (a double tap does not mail twice); the address is lowercased and hashed, never put in the key itself
async function receivedKey(email, now) {
  const day = new Date(Number.isInteger(now) ? now * 1000 : Date.now()).toISOString().slice(0, 10);
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.toLowerCase() + ':' + day)));
  let hex = '';
  for (let i = 0; i < 8; i++) hex += d[i].toString(16).padStart(2, '0');
  return 'zp-received-' + hex;
}
export async function deliverApplicationReceived({ applicant, env, template, fetchImpl, now } = {}) {
  if (!ZP_MAIL.sending) return fail('not_sending');
  if (typeof template !== 'string' || !template) return fail('template');
  const a = applicant && typeof applicant === 'object' ? applicant : {};
  const addr = checkEmail(a.email);   // the same typo guard as every send path
  if (!addr.ok) return fail('address');
  let html, text;
  try {
    const origin = linkOriginFor(env);   // the email loads its images from outside: absolute URLs on the link origin
    html = renderApplicationReceived(template, { name: a.name }, { heroUrl: origin + '/' + RECEIVED_HERO.path, signatureUrl: origin + '/' + RECEIVED_SIGNATURE.path });
    text = textFromHtml(html);
  } catch (_) {
    return fail('render');
  }
  const planned = planMessage(addr.email, receivedSubject());
  const out = await sendMail({ to: planned.to, subject: planned.subject, html, text, idempotencyKey: await receivedKey(addr.email, now) }, env, { fetchImpl });
  return out.ok ? { ok: true, status: out.status } : { ok: false, status: out.status, error: out.error };
}

// deliverInvites: walks the checked list (checkInviteList results) one address at a time. Never in parallel. A pause (ZP_MAIL.minGapMs)
// sits between sends. A rate limit stops the rest of the list: those are marked failed with the same reason (no retry storm).
export async function deliverInvites({ entries, note, env, template, fetchImpl, now, pause } = {}) {
  const wait = pause || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const rows = [];
  let stopped = false;
  let sentOne = false;
  for (const r of entries || []) {
    if (r.status !== 'would-invite') {
      const row = { email: r.email, status: 'rejected', reason: r.reason };
      if (r.suggestion) row.suggestion = r.suggestion;
      rows.push(row);
      continue;
    }
    if (stopped) { rows.push({ email: r.email, status: 'failed', reason: 'rate_limited' }); continue; }
    if (sentOne) await wait(ZP_MAIL.minGapMs);
    sentOne = true;
    const out = await deliverEmail({ variant: 'invite', applicant: { email: r.email, name: r.name }, note, env, template, fetchImpl, now });
    if (out.ok) rows.push({ email: r.email, status: 'sent' });
    else {
      rows.push({ email: r.email, status: 'failed', reason: out.error });
      if (out.error === 'rate_limited') stopped = true;
    }
  }
  return rows;
}

// ---- t792u: the SIGN-IN email (set / forgot password). plan = { to, purpose:'set'|'reset', token } from shared/zp-signin.js requestLink.
// SENDING OFF, or no provider key / token secret in env (sendReady false): the message is only PLANNED: built exactly as it would be sent, kept in a small in-memory ring (PLANNED, newest
// last, never over PLANNED_MAX, per isolate, no HTTP route reads it) so a Node test can read it, and nothing leaves the process (no fetch).
// SENDING ON and ready (the shipped state since t640u, with the Pages secrets present): sendMail, the same planMessage rule as every other message (live: the intended address; test mode: the redirect). Returns { ok, planned? , error? } and never a link or a token.
const PLANNED = [];
const PLANNED_MAX = 20;
export function plannedSignins() { return PLANNED.map((m) => ({ ...m })); }
export function clearPlannedSignins() { PLANNED.length = 0; }

export async function deliverSignin({ plan, env, template, fetchImpl } = {}) {
  if (!plan || typeof plan !== 'object' || typeof template !== 'string' || !template) return fail('template');
  const addr = checkEmail(plan.to);
  if (!addr.ok) return fail('address');
  let link, html, text, subject;
  try {
    link = signinLink(plan.token, env);
    const opts = { link, heroUrl: linkOriginFor(env) + '/' + ZP_HERO.path };
    html = renderSignin(template, plan.purpose, opts);
    text = buildSigninText(plan.purpose, opts);
    subject = subjectForSignin(plan.purpose);
  } catch (_) {
    return fail('render');
  }
  const planned = planMessage(addr.email, subject);
  const msg = { to: planned.to, subject: planned.subject, html, text, idempotencyKey: await idempotencyKeyFor('signin', plan.token) };
  if (!ZP_MAIL.sending || !sendReady(env)) {
    PLANNED.push({ intendedTo: addr.email, purpose: plan.purpose, link, ...msg });
    while (PLANNED.length > PLANNED_MAX) PLANNED.shift();
    return { ok: true, planned: true };
  }
  const out = await sendMail(msg, env, { fetchImpl });
  return out.ok ? { ok: true, status: out.status } : { ok: false, status: out.status, error: out.error };
}
