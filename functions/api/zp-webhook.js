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
import { linkPayment, openStore } from '../../shared/zp-member-store.js';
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
    let applied = 0;
    for (const k of m.keys) {
      const prev = (await store.get(k)) || {};
      if (Number.isInteger(prev.lastEventCreated) && (created === null || created < prev.lastEventCreated)) continue; // out of order / undated
      await store.put(k, { ...prev, ...m.record, mode: resolveMode(env), lastEventId: event.id, ...(created !== null ? { lastEventCreated: created } : {}) });
      applied++;
    }
    if (applied) await linkPayment(store, m);   // t789u/t793u: the em:<email> index + the account's customerId/plan, in the same pass as cus:/cs: (never touches pw)
    await store.put('evt:' + event.id, { at: Date.now() });
    if (!applied) return json(env, 200, { received: true, ignored: true, stale: true });
  } catch (_) {
    return fail(env, 500); // Stripe retries non-2xx deliveries
  }
  // pt880u: the person paid, so the hour-20 "trial ends" email (scheduled at approve) is cancelled. Best effort: never changes the answer.
  try { if (m.record && typeof m.record.email === 'string') await (await import('../../shared/zp-trial-reminder.js')).cancelTrialReminder(env, m.record.email); } catch (_) { /* never fail the webhook */ }
  return json(env, 200, { received: true });
}
