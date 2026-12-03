/*
 * POST /api/zp-mock-pay {session: 'cs_mock_...'} (WB-38, preview only). MOCK MODE ONLY (404 otherwise, and 404 when PAY.enabled is
 * false). Stands in for "the customer paid on Stripe": the mock provider builds a Stripe-format checkout.session.completed event
 * signed with the Stripe header scheme, and it is delivered in-process to the SAME webhook handler Stripe calls
 * (./zp-webhook.js onRequestPost: same verifier, same mapper, same store writes). 200 {session_id, url} -> the success page.
 */
import { LIMITS, PAY, PATHS, resolveMode } from '../../shared/zp-pay-config.js';
import { isSessionId, payEvent } from '../../shared/zp-pay-provider-mock.js';
import { errorResponse, fail, hostOf, json, modeInvalid, notFound, readJson } from '../_lib/zp-pay-wire.js';
import { onRequestPost as deliverWebhook } from './zp-webhook.js';

export async function onRequestPost({ request, env }) {
  if (!PAY.enabled) return notFound(env);
  if (modeInvalid(env)) return fail(env, 503);
  if (resolveMode(env) !== 'mock') return notFound(env);
  const b = await readJson(request, LIMITS.mockPayBodyBytes);
  if (b.status) return fail(env, b.status);
  if (!isSessionId(b.value.session)) return fail(env, 400);
  let ev;
  try { ev = await payEvent(env, b.value.session, Date.now(), hostOf(request)); } catch (e) { return errorResponse(env, e); }
  const hook = await deliverWebhook({
    request: new Request(new URL('/api/zp-webhook', request.url), { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': ev.header }, body: ev.rawBody }),
    env,
  });
  if (hook.status !== 200) return fail(env, 502);
  return json(env, 200, { session_id: ev.paidSessionId, url: PATHS.success + '?session_id=' + encodeURIComponent(ev.paidSessionId) });
}
