/*
 * POST /api/zp-checkout {plan: 'monthly'|'lifetime', email?} -> 200 {url} (WB-38, preview only).
 * mock mode: url = the mock checkout page (relative); stripe mode: url = Stripe hosted Checkout (https://checkout.stripe.com/...).
 * The return-URL origin is the REQUEST URL's origin and must pass originAllowed (shared/zp-pay-config.js); the client's Origin
 * header and body are never used to build URLs. 404 when PAY.enabled is false.
 * Email: a basic length / one-@ check only. shared/zp-email-check.js (the apply job's checker) does not exist in this tree; on merge
 * it should replace emailLooksOk below (no copy of it is made here).
 */
import { LIMITS, PAY, PATHS, originAllowed, planById, resolveMode } from '../../shared/zp-pay-config.js';
import { acceptanceOf } from '../../shared/zp-accept-gate.js';
import { ALREADY_MEMBER_COPY, isActiveMember } from '../../shared/zp-member-store.js';
import { errorResponse, fail, json, modeInvalid, notFound, providerFor, readJson } from '../_lib/zp-pay-wire.js';

const emailLooksOk = (s) => typeof s === 'string' && s.length >= 3 && s.length <= LIMITS.emailMaxChars && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]+$/.test(s);

export async function onRequestPost({ request, env }) {
  if (!PAY.enabled) return notFound(env);
  if (modeInvalid(env)) return fail(env, 503);
  if (!(await acceptanceOf(request, env)).ok) return fail(env, 403); // Job 4: checkout only after acceptance (shared/zp-accept-gate.js)
  const b = await readJson(request, LIMITS.checkoutBodyBytes);
  if (b.status) return fail(env, b.status);
  const plan = planById(b.value.plan);
  const email = b.value.email == null || b.value.email === '' ? undefined : b.value.email;
  if (!plan || (email !== undefined && !emailLooksOk(email))) return fail(env, 400);
  const origin = new URL(request.url).origin;
  if (!originAllowed(origin, resolveMode(env))) return fail(env, 403);
  try {
    if (email !== undefined && (await isActiveMember(env, email))) return json(env, 409, { error: 'already-member', message: ALREADY_MEMBER_COPY, signIn: PATHS.landing });   // t925u H3: no session for an active member
    const s = await providerFor(env).createCheckoutSession(env, { plan: plan.id, origin, email });
    return json(env, 200, { url: s.url });
  } catch (e) {
    return errorResponse(env, e);
  }
}
