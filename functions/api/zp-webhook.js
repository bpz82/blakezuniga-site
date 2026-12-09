/*
 * POST /api/zp-webhook (WB-38, preview only). The ONE webhook handler for both modes: Stripe (stripe mode, signed with
 * env.STRIPE_WEBHOOK_SECRET) and the mock layer (functions/api/zp-mock-pay.js calls this same onRequestPost in-process).
 * Raw body (<= LIMITS.webhookBodyBytes) -> providerFor(env).verifyWebhook (the Stripe scheme, shared/zp-pay-provider-stripe.js)
 * -> eventToMembership -> store (shared/zp-member-store.js). Idempotent by event id (evt:<id>). Fail closed:
 *   bad / missing / stale signature, wrong mode, bad body -> 400 and NOTHING is written; secret not configured -> 503;
 *   valid but irrelevant (unknown type, unpaid session) -> 200 {received:true, ignored:true}, nothing written.
 * zp-pay5: an invalid ZP_PAY_MODE -> 503; the request host goes to verifyWebhook (mock: public secret on dev hosts only).
 * ORDER (F4): each record stores lastEventCreated (event.created); an event OLDER than that for a key is not applied to that key
 * (a late invoice.paid after customer.subscription.deleted does not reactivate). Same second = applied (delivery order).
 * Stripe endpoint events to enable: checkout.session.completed, checkout.session.async_payment_succeeded, invoice.paid,
 * customer.subscription.updated, customer.subscription.deleted, charge.refunded. 404 when PAY.enabled is false.
 */
import { LIMITS, PAY, resolveMode } from '../../shared/zp-pay-config.js';
import { applyMembership, emailsOf, openStore } from '../../shared/zp-member-store.js';
import { fail, hostOf, json, modeInvalid, notFound, providerFor, readBody } from '../_lib/zp-pay-wire.js';

export async function onRequestPost({ request, env }) {
  if (!PAY.enabled) return notFound(env);
  if (modeInvalid(env)) return fail(env, 503);
  const b = await readBody(request, LIMITS.webhookBodyBytes);
  if (b.status) return fail(env, b.status);
  const P = providerFor(env);
  let event;
  try {
    event = await P.verifyWebhook(b.bytes, request.headers.get('stripe-signature'), env, Date.now(), hostOf(request));
  } catch (e) {
    return fail(env, e && e.status === 503 ? 503 : 400);
  }
  const m = P.eventToMembership(event);
  if (!m) return json(env, 200, { received: true, ignored: true });
  const store = openStore(env);
  const created = Number.isInteger(event.created) ? event.created : null;
  try {
    if (await store.has('evt:' + event.id)) return json(env, 200, { received: true, duplicate: true });
    // t925u: the write (cus:/cs: + em:<email> + acct customerId/plan, for the Checkout email AND the applicant email; never pw) is ONE shared function, the claim uses it too
    const { applied, secondActive } = await applyMembership(store, m, { mode: resolveMode(env), eventId: event.id, created });
    if (secondActive) { try { console.warn(JSON.stringify({ evt: 'zp-webhook', secondActiveCustomer: 1 })); } catch (_) { /* counts only, never an address */ } }
    await store.put('evt:' + event.id, { at: Date.now() });
    if (!applied) return json(env, 200, { received: true, ignored: true, stale: true });
  } catch (_) {
    return fail(env, 500); // Stripe retries non-2xx deliveries
  }
  // pt880u: the person paid, so the hour-20 "trial ends" email (scheduled at approve) is cancelled. Best effort: never changes the answer.
  try { const { cancelTrialReminder } = await import('../../shared/zp-trial-reminder.js'); for (const e of emailsOf(m)) await cancelTrialReminder(env, e); } catch (_) { /* never fail the webhook */ }   // t925u: both emails
  return json(env, 200, { received: true });
}
