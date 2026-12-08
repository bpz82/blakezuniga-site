/*
 * functions/api/zp-apply.js (t715u, Blake t715u: apply form BACKEND SHELL; t717u: real sending behind ZP_MAIL.sending).
 * Cloudflare Pages Function at /api/zp-apply. Owns: the request gate (method, origin, content type, size, JSON), the server-side
 * validation call (the same code the form runs, so a hand-crafted POST cannot bypass the client) and the send branch.
 *
 * SENDING OFF (ZP_MAIL.sending false; no longer the shipped state since t640u): the function answers exactly as it did in t715u. It never reads env.
 *   ZP_APPLY_API.stub = true -> 200 { ok:true, mocked:true }. stub = false -> 501 { ok:false, error:'not wired' }.
 * SENDING ON (ZP_MAIL.sending true, the shipped state since t640u, AND the key shape and the token secret are in env): the applicant gets the
 *   Email 1, 'application received' (pt836u; was the 24-hour access email) (shared/zp-deliver.js: checkEmail, renderer, live mode: to the applicant from ZP_MAIL.fromLive; test mode
 *   when live is false: redirect to the test address; sendMail). The response is the same generic 200
 *   whether or not a mail went out, except a provider failure, which is 503 { ok:false, error:'try again' } (the application must
 *   not be silently lost). If sending is on but the secrets are missing, the answer is 503 { ok:false, error:'try again' }.
 *
 * NOT BUILT (TODO list, in the order they must land; each is a separate reviewed step):
 *   - verifyMx: Cloudflare DNS-over-HTTPS MX lookup for the email domain, before any send (fail closed: no MX = reject)
 *   (DONE Dec 6 2026: the application is stored, shared/zp-applications.js; the owner is told and approves from functions/api/zp-approve.js)
 *   - per-IP rate limit and Turnstile
 *   - single-use access-token store (the token is stateless today: see shared/zp-access-token.js)
 *   - SMS consent logging with timestamp and IP
 */
import { validateSubmission, VALIDATION_MESSAGES, ZP_APPLY_LIMITS } from '../../shared/zp-apply-validate.js';
import { checkEmail } from '../../shared/zp-email-check.js';
import { ZP_MAIL } from '../../shared/zp-mail.js';
import { highlightQuote } from '../_lib/zp-highlight-alt.js';
import { sendReady, loadTemplateFromAssets, deliverApplicationReceived, deliverOwnerNotice } from '../../shared/zp-deliver.js';
import { saveApplication } from '../../shared/zp-applications.js';
import { TEMPLATE_PATH } from '../../emails/zp-application-received.render.mjs';

// The stub flag. true = mocked success, nothing else (only read when sending is off). false = 501 (not wired, only when sending is off). Pop out by leaving this true.
// With ZP_MAIL.sending on and the secrets present, the real send runs and this flag is not read.
export const ZP_APPLY_API = Object.freeze({ stub: true });

// Server copy (the function's own words, not the form's). Exported: the gate strings (notWired .. generic) are the ONE copy that
// functions/api/zp-invite.js imports; it keeps only its own invite-specific strings.
export const COPY = Object.freeze({
  mocked: 'Thanks. We got your request and will be in touch.',
  notWired: 'not wired',
  methodNotAllowed: 'method not allowed',
  forbidden: 'forbidden',
  unsupportedType: 'send JSON',
  tooLarge: 'request too large',
  badJson: 'could not read that request',
  generic: 'Something went wrong. Please try again.',
  tryAgain: 'try again',
});

const HEADERS_BASE = Object.freeze({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
// exported (t716u) so functions/api/zp-invite.js reuses the same JSON reply and body cap; not a route (only onRequest* are routes)
export const reply = (status, body, extra) => new Response(JSON.stringify(body), { status, headers: { ...HEADERS_BASE, ...(extra || {}) } });

// Mail-domain MX check. STUB: returns 'skipped' and makes no network call. TODO: Cloudflare DNS-over-HTTPS MX lookup before any send
// (fail closed: a domain with no MX record is rejected). Not called yet.
export async function verifyMx(domain) {
  return 'skipped';
}

// Read the body up to the cap; a longer body stops the read (never buffered whole). Returns the text, or null when over the cap.
export async function readCapped(request, cap) {
  const declared = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declared) && declared > cap) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > cap) { reader.cancel(); return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.byteLength; }
  return new TextDecoder().decode(all);
}

async function handlePost(request, env) {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin !== null && origin !== url.origin) return reply(403, { ok: false, error: COPY.forbidden });

  const type = (request.headers.get('Content-Type') || '').toLowerCase();
  if (!/^application\/json(\s*;|$)/.test(type)) return reply(415, { ok: false, error: COPY.unsupportedType });

  const text = await readCapped(request, ZP_APPLY_LIMITS.bodyMaxBytes);
  if (text === null) return reply(413, { ok: false, error: COPY.tooLarge });

  let body;
  try { body = JSON.parse(text); } catch (_) { return reply(400, { ok: false, error: COPY.badJson }); }

  // email gate first: the same checkEmail() the form uses. A known typo (e.g. alex@gmail.con) is refused with its suggestion.
  const emailGate = body && typeof body === 'object' && typeof body.email === 'string' ? checkEmail(body.email) : null;
  if (emailGate && !emailGate.ok && emailGate.suggestion) {
    return reply(422, { ok: false, errors: { email: VALIDATION_MESSAGES.emailTypo }, field: 'email', suggestion: emailGate.suggestion });
  }

  const result = validateSubmission(body);
  if (result.bot) return reply(200, { ok: true, mocked: true, message: COPY.mocked });   // honeypot: same answer as a success, nothing done
  if (!result.ok) {
    return reply(422, { ok: false, errors: result.errors, ...(result.suggestion ? { field: result.suggestion.field, suggestion: result.suggestion.value } : {}) });
  }

  // SENDING OFF: the t715u answer, unchanged. Nothing is read from env, nothing is sent.
  if (!ZP_MAIL.sending) {
    if (ZP_APPLY_API.stub) return reply(200, { ok: true, mocked: true, message: COPY.mocked });
    return reply(501, { ok: false, error: COPY.notWired });
  }
  // SENDING ON but the key or the token secret is missing: fail closed (no store exists, so a 200 would lose the application).
  if (!sendReady(env)) return reply(503, { ok: false, error: COPY.tryAgain });

  // SENDING ON: (1) store the application FIRST (shared/zp-applications.js; a store that is not durable or fails = 503 and NO email: the application
  // must not be lost), (2) Email 1, 'application received' (pt836u) to the applicant, (3) the owner notice with the approve link (Blake Dec 6 2026).
  // The owner notice failing never reaches the applicant (still 200; one count line in the log, no address). Email 1 failing is the same 503 as before
  // (the record stays 'pending'). The 24-hour access email is retired: Email 2 goes out only from the owner's Approve (functions/api/zp-approve.js).
  // verifyMx is not called yet.
  const siteOrigin = url.origin;
  const template = await loadTemplateFromAssets(env, siteOrigin, TEMPLATE_PATH);
  if (!template) return reply(503, { ok: false, error: COPY.tryAgain });
  const v = result.values;
  const now = Math.floor(Date.now() / 1000);
  const saved = await saveApplication(env, v, now);
  if (!saved.ok) return reply(503, { ok: false, error: COPY.tryAgain });
  const out = await deliverApplicationReceived({
    applicant: { email: v.email, name: v.name || '' },
    env,
    template,
    highlightText: await highlightQuote(),   // pt880u: the quote for the img alt, from the PRIVATE library (never in a site file)
  });
  if (!out.ok) return reply(503, { ok: false, error: COPY.tryAgain });
  const application = { id: saved.id, name: v.name, email: v.email, phone: v.phone, paragraph: v.paragraph, createdAt: new Date(now * 1000).toISOString() };
  const notice = await deliverOwnerNotice({ application, env, origin: siteOrigin, now });
  if (!notice.ok) console.warn('zp-apply: owner notice not sent (1)');
  return reply(200, { ok: true, message: COPY.mocked });
}

// POST: the application. Any thrown error answers a generic 500 (no stack, no detail).
export async function onRequestPost(context) {
  try {
    return await handlePost(context.request, context.env);
  } catch (_) {
    return reply(500, { ok: false, error: COPY.generic });
  }
}

// Every other method: 405 with Allow: POST.
export async function onRequest() {
  return reply(405, { ok: false, error: COPY.methodNotAllowed }, { Allow: 'POST' });
}
