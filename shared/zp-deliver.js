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
 *   deliverInvites({ entries, note, env, template, fetchImpl, now, pause })   -> [{ email, status:'sent'|'rejected'|'failed', reason?, suggestion? }]
 *
 * Nothing returned here ever contains a token, a link, the key, the template or the body. Errors are short generic codes.
 */
import { ZP_MAIL, sendMail, planMessage, keyLooksOk } from './zp-mail.js';
import { secretOk, signAccessToken, tokenLink, welcomeUrl, idempotencyKeyFor } from './zp-access-token.js';
import { checkEmail } from './zp-email-check.js';
import { buildAccessEmail, buildAccessText, subjectFor } from '../emails/zp-24h-access.render.mjs';
import { ZP_HERO } from './zp-hero.js';

// the sending gate. Reads env only after the one switch is on (no env read at all while sending is off).
export function sendReady(env) {
  if (!ZP_MAIL.sending) return false;
  if (!env || typeof env !== 'object') return false;
  return keyLooksOk(env[ZP_MAIL.envKeyName]) && secretOk(env[ZP_MAIL.envTokenSecretName]);
}

// The template is a static file of this same site: read it through the Pages ASSETS binding (no outside call). null = unavailable.
export async function loadTemplateFromAssets(env, origin) {
  try {
    const binding = env && typeof env === 'object' ? env[ZP_MAIL.assetsBindingName] : undefined;
    if (!binding || typeof binding.fetch !== 'function') return null;
    const res = await binding.fetch(new URL(ZP_MAIL.templatePath, origin));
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

  const link = tokenLink(token);
  const shown = { name: a.name, email: addr.email, paragraph: a.paragraph };
  const opts = {
    note,
    welcomeUrl: welcomeUrl(),
    heroUrl: ZP_MAIL.linkOrigin + '/' + ZP_HERO.path,   // t718u: the hero GIF on the link origin (the email must load it from outside)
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
