/*
 * GET /api/zp-claim?session_id=<Checkout Session id> (WB-38, preview only). JSON for fetch use (zp-member/success/ calls it):
 * the provider must report the session PAID (stripe mode: GET /v1/checkout/sessions/<id> with the secret key; mock mode: the signed
 * mock id), plan known and matching the session mode, created within TTL.claimWindowS; then a member access token is issued and set
 * as the HttpOnly cookie (shared/zp-membership.js cookieHeader). 200 {member:true, plan, expiresAt}; the token is never in the body.
 * Not paid -> 402; bad id / wrong mode's id -> 400; too old -> 410; secrets missing -> 503. 404 when PAY.enabled is false.
 * zp-pay5: amount_total / currency / client_reference_id must match the plan (sessionMatchesPlan) -> else 403; an invalid
 * ZP_PAY_MODE -> 503; the request host goes to the provider and the token issuer (public mock secrets on dev hosts only).
 */
import { LIMITS, PAY, TTL, planById, resolveMode } from '../../shared/zp-pay-config.js';
import { cookieHeader, issueAccessToken } from '../../shared/zp-membership.js';
import { allowCookieHeader } from '../../shared/zp-accept-gate.js';
import { allowFor, pwvOf } from '../../shared/zp-signin.js';
import { applyMembership, membershipOf, openStore } from '../../shared/zp-member-store.js';
import { errorResponse, fail, hostOf, json, modeInvalid, notFound, providerFor } from '../_lib/zp-pay-wire.js';

export async function onRequestGet({ request, env }) {
  if (!PAY.enabled) return notFound(env);
  if (modeInvalid(env)) return fail(env, 503);
  const host = hostOf(request);
  const id = new URL(request.url).searchParams.get('session_id');
  const P = providerFor(env);
  if (!id || id.length > LIMITS.sessionIdMaxChars || !P.isSessionId(id)) return fail(env, 400);
  let s;
  try { s = await P.retrieveSession(env, id, undefined, host); } catch (e) { return errorResponse(env, e); }
  if (!s.paid) return json(env, 402, { member: false, error: 'not paid' });
  const plan = planById(s.plan);
  if (!plan || s.mode !== plan.mode) return fail(env, 400);
  if (!P.sessionMatchesPlan(s, plan)) return fail(env, 403);
  const nowS = Math.floor(Date.now() / 1000);
  if (!Number.isInteger(s.created) || nowS - s.created > TTL.claimWindowS) return fail(env, 410);
  // t925u (M1): the claim writes the SAME records the webhook writes (cus:/cs:/em:/acct, both emails), through the ONE shared function; idempotent, never reactivates a
  // canceled/refunded record, never touches pw. Best effort: a store error must not stop the cookie (the webhook still arrives).
  try { await applyMembership(openStore(env), membershipOf({ sessionId: id, customer: s.customer, plan: plan.id, email: s.email, applicantEmail: s.applicantEmail, createdMs: s.created * 1000 }), { mode: resolveMode(env), created: s.created, noRevive: true, alwaysLink: true }); } catch (_) { /* cookie still issued */ }
  let token;
  try {
    token = await issueAccessToken(env, { kind: 'member', plan: plan.id, email: s.email || undefined, sub: s.customer || undefined, pwv: await pwvOf(env, s.email || ''), host });
  } catch (_) {
    return fail(env, 503);
  }
  const maxAge = TTL.memberS[plan.id];
  const cookies = [cookieHeader(token, maxAge)];
  // t792u: a payer whose account has NO password yet (e.g. invited by the older invite variant) gets the short password marker, so the notes page
  // prompts them to create one. An account that already has a password (set at approval) gets nothing extra.
  try { const a = await allowFor({ env, email: s.email || '', customerId: s.customer || '' }); if (a) cookies.push(allowCookieHeader(a.token, a.maxAgeS)); } catch (_) { /* no marker: the member session still works */ }
  return json(env, 200, { member: true, plan: plan.id, expiresAt: (nowS + maxAge) * 1000 }, { 'Set-Cookie': cookies });
}
