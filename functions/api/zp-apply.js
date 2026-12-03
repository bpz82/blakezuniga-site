/*
 * functions/api/zp-apply.js (t715u, Blake t715u: apply form BACKEND SHELL, preview only). Cloudflare Pages Function at /api/zp-apply.
 * Owns: the request gate (method, origin, content type, size, JSON) and the server-side validation call. Validation is the same code the
 * form runs (shared/zp-apply-validate.js + shared/zp-email-check.js), so a hand-crafted POST cannot bypass the client.
 *
 * POP OUT / STATE: ZP_APPLY_API.stub = true (below) => the function answers 200 { ok:true, mocked:true } and NOTHING ELSE HAPPENS:
 * no fetch(), no bindings read, no store, no email, no SMS, no logging of the submission. stub = false => 501 { ok:false,
 * error:'not wired' } (fail closed: the real send path does not exist yet).
 *
 * NOT BUILT (TODO list, in the order they must land; each is a separate reviewed step):
 *   - verifyMx: Cloudflare DNS-over-HTTPS MX lookup for the email domain, before any send (fail closed: no MX = reject)
 *   - Resend send of the 24-hour email (key from the environment binding, never in code or in a file)
 *   - store the application (D1 or KV), with the consent text and the time
 *   - per-IP rate limit
 *   - access-token creation for the welcome page (the 24 hours start when it is used)
 *   - SMS consent logging with timestamp and IP
 */
import { validateSubmission, VALIDATION_MESSAGES, ZP_APPLY_LIMITS } from '../../shared/zp-apply-validate.js';
import { checkEmail } from '../../shared/zp-email-check.js';

// The stub flag. true = mocked success, nothing else. false = 501 (not wired). Pop out by leaving this true.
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

async function handlePost(request) {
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

  // REAL FLOW (not built; t716u note). With stub false, the steps will be, in this order, and each one is a separate reviewed change:
  //   1. verifyMx(domain) for the applicant's email domain (fail closed)
  //   2. store the application (D1 or KV), then personalFields(values) from shared/zp-email-personalize.js gives
  //      { first_name, full_name, personal_line } for THAT applicant only (the form fields name / paragraph are the inputs)
  //   3. buildAccessEmail(template, 'access', values) from emails/zp-24h-access.render.mjs gives the HTML (escaped, one layout)
  //   4. send it through Resend with the key from the environment binding (never in code)
  // The stub answers the generic mocked success above: it renders nothing, echoes nothing, sends nothing.
  if (ZP_APPLY_API.stub) return reply(200, { ok: true, mocked: true, message: COPY.mocked });
  return reply(501, { ok: false, error: COPY.notWired });
}

// POST: the application. Any thrown error answers a generic 500 (no stack, no detail).
export async function onRequestPost(context) {
  try {
    return await handlePost(context.request);
  } catch (_) {
    return reply(500, { ok: false, error: COPY.generic });
  }
}

// Every other method: 405 with Allow: POST.
export async function onRequest() {
  return reply(405, { ok: false, error: COPY.methodNotAllowed }, { Allow: 'POST' });
}
