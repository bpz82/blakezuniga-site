/*
 * functions/api/zp-pay.js (t775u, Blake: the Email 2 pay buttons carry a SIGNED PAY TOKEN per plan). Cloudflare Pages Function at /api/zp-pay.
 *
 * GET /api/zp-pay?p=<pay token>  ->  302 Location = the Checkout url for the TOKEN'S plan (Stripe https url, or the relative mock checkout)
 *   The token (shared/zp-access-token.js verifyPayToken) is signed, carries the plan inside the signature and lives TTL.payLinkS (30 days).
 *   It unlocks ONLY this: a checkout for its own plan. Not the notes page, not member pages, not POST /api/zp-checkout.
 *   Gate order, fail closed: PAY.enabled else 404; ZP_PAY_MODE invalid -> 503; non-GET -> 405 (Allow: GET); cross-site Origin -> 403;
 *   missing / short secret, bad / forged / expired / wrong-kind token, or a plan-like URL param that differs from the token's plan, or a
 *   repeated p -> the by-invitation page (shared/zp-accept-gate.js invitationResponse: 403, no-store, noindex, no price, no token echo).
 *   The session is created by the SAME provider code as zp-checkout (functions/_lib/zp-pay-wire.js providerFor); origin = the request URL's
 *   origin (originAllowed). t925u: a token that carries the applicant's email (new tokens) passes it to Stripe as customer_email (Checkout shows it, locked) and
 * metadata[applicant_email], and an email that already belongs to an ACTIVE member gets the already-a-member page and NO session (H3); an old token
 * (hash only) behaves as before. cancel_url = the payer's own pay link, so cancel is a retry.
 *   The token is never logged or echoed.
 */
import { PAY, PAY_LINK_PARAM, originAllowed, resolveMode } from '../../shared/zp-pay-config.js';
import { ZP_MAIL } from '../../shared/zp-mail.js';
import { invitationResponse } from '../../shared/zp-accept-gate.js';
import { payTokenPath, verifyPayToken } from '../../shared/zp-access-token.js';
import { ALREADY_MEMBER_COPY, isActiveMember } from '../../shared/zp-member-store.js';
import { errorResponse, fail, modeInvalid, notFound, providerFor } from '../_lib/zp-pay-wire.js';

async function handleGet(request, env) {
  if (!PAY.enabled) return notFound(env);
  if (modeInvalid(env)) return fail(env, 503);
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin !== null && origin !== url.origin) return fail(env, 403);

  const secret = env && typeof env === 'object' ? env[ZP_MAIL.envTokenSecretName] : undefined;
  const tokens = url.searchParams.getAll(PAY_LINK_PARAM);
  if (tokens.length !== 1) return invitationResponse();
  const v = await verifyPayToken(tokens[0], secret, Math.floor(Date.now() / 1000));
  if (!v.ok) return invitationResponse();
  const plan = v.payload.pl;
  for (const [k, val] of url.searchParams) if (/plan/i.test(k) && val !== plan) return invitationResponse(); // a swapped plan never starts the other checkout

  if (!originAllowed(url.origin, resolveMode(env))) return fail(env, 403);
  const applicant = v.payload.e;   // t925u: the applicant's email (tokens signed before t925u have none: no guard, no email, exactly as before)
  try {
    if (applicant && (await isActiveMember(env, applicant))) return invitationResponse({ note: ALREADY_MEMBER_COPY });   // H3: no session for an active member
    const s = await providerFor(env).createCheckoutSession(env, { plan, origin: url.origin, cancelPath: payTokenPath(tokens[0]), ...(applicant ? { email: applicant, applicantEmail: applicant } : {}) });
    const h = new Headers({ Location: s.url, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' });
    if (resolveMode(env) === 'mock') h.set('X-ZP-Pay-Mode', 'mock');
    return new Response(null, { status: 302, headers: h });
  } catch (e) {
    return errorResponse(env, e);
  }
}

export async function onRequestGet(context) {
  try { return await handleGet(context.request, context.env); } catch (e) { return errorResponse(context.env, e); }
}

// every other method: 405 with Allow: GET (404 first when payments are switched off)
export async function onRequest({ env }) {
  if (!PAY.enabled) return notFound(env);
  const r = fail(env, 405);
  r.headers.set('Allow', 'GET');
  return r;
}
