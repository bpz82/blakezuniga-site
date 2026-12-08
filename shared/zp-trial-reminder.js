/*
 * shared/zp-trial-reminder.js (pt880u, Blake Dec 8 2026: the hour-20 trial-ending email). SERVER-SIDE ONLY. THE ONE owner of: when the reminder goes,
 * how it is scheduled through the provider (Resend scheduled send, free plan, shared/zp-mail.js sendMail scheduledAt), where its provider id is kept,
 * and how it is cancelled when the person pays. No new service, no cron: the provider holds the send.
 *
 * WHEN: at APPROVE time (functions/api/zp-approve.js) the 24 h token is signed with exp = approve time + trial hours (shared/zp-access-token.js); the
 *   reminder is scheduled for exp - ZP_OFFER.reminderHoursBefore hours (hour 20). The token itself is untouched.
 * TEST CLOCK: a plain (non-secret) Pages var named TRIAL_REMINDER.testSecondsEnvName. ONLY when present and a whole number 1..testMaxSeconds the reminder
 *   is scheduled that many seconds after approval instead. The production stage (tools/stage-zp-chat-preview.sh) never sets it.
 * RECORD: KV key 'trialrem:' + normalised email (the webhook only knows the email) = { id (provider email id), appId, at }, ttl recordTtlS. Its
 *   existence = "already scheduled": a re-approve never schedules a second one. Provider Idempotency-Key 'zp-trial-ending:' + application id too.
 * PAID: a person who is already an active member at approve time gets none; a payment recorded later cancels it (best effort, never throws).
 */
import { ZP_MAIL, sendMail, planMessage, cancelScheduled } from './zp-mail.js';
import { ZP_OFFER } from './zp-access-offer.js';
import { ZP_TOKEN, signPayToken, payTokenPath } from './zp-access-token.js';
import { checkEmail } from './zp-email-check.js';
import { openStore, memberOf, normEmail } from './zp-member-store.js';
import { linkBase, nowOf } from './zp-deliver.js';
import { ownerAddress } from './zp-owner.js';
import { renderTrialEnding, buildTrialEndingText, subject } from '../emails/zp-trial-ending.render.mjs';
import { HERO as RECEIVED_HERO, SIGNATURE as RECEIVED_SIGNATURE } from '../emails/zp-application-received.render.mjs';

export const TRIAL_REMINDER = Object.freeze({
  testSecondsEnvName: 'ZP_TRIAL_REMIND_TEST_S',   // the ONE place this var name is typed
  testMaxSeconds: 86400,
  idempotencyPrefix: 'zp-trial-ending:',
  recordPrefix: 'trialrem:',
  recordTtlS: 3 * 86400,
});

export const reminderKey = (email) => TRIAL_REMINDER.recordPrefix + normEmail(email);

// seconds-since-epoch the reminder goes out: exp - lead hours, or approve + N seconds when the test var is a whole number 1..max
export function reminderTimeS(expS, nowS, env) {
  const v = env && typeof env === 'object' ? env[TRIAL_REMINDER.testSecondsEnvName] : undefined;
  if (typeof v === 'string' && /^[1-9][0-9]{0,5}$/.test(v) && Number(v) <= TRIAL_REMINDER.testMaxSeconds) return nowS + Number(v);
  return expS - ZP_OFFER.reminderHoursBefore * 3600;
}

// scheduleTrialReminder({ application, env, origin, template, fetchImpl, now }) -> { ok, skipped?, error? }. Never throws.
export async function scheduleTrialReminder({ application, env, origin, template, fetchImpl, now } = {}) {
  try {
    if (!ZP_MAIL.sending) return { ok: false, error: 'not_sending' };
    const a = application && typeof application === 'object' ? application : {};
    const addr = checkEmail(a.email);
    if (!addr.ok || typeof template !== 'string' || !template) return { ok: false, error: 'input' };
    const store = openStore(env);
    if (await store.get(reminderKey(addr.email))) return { ok: true, skipped: 'already' };
    if ((await memberOf(store, addr.email)).active) return { ok: true, skipped: 'paid' };
    const at = nowOf(now);
    const secret = env[ZP_MAIL.envTokenSecretName];
    const base = linkBase(env, origin);
    const pay = async (plan) => base + payTokenPath(await signPayToken({ email: addr.email, name: a.name, plan, now: at }, secret));
    const opts = { payUrls: { monthly: await pay('monthly'), lifetime: await pay('lifetime') }, heroUrl: base + '/' + RECEIVED_HERO.path, signatureUrl: base + '/' + RECEIVED_SIGNATURE.path };
    const html = renderTrialEnding(template, { name: a.name }, opts);
    const text = buildTrialEndingText(template, { name: a.name }, opts);
    const planned = planMessage(addr.email, subject());
    const when = reminderTimeS(at + ZP_TOKEN.ttlSeconds, at, env);
    const out = await sendMail({ to: planned.to, subject: planned.subject, html, text, idempotencyKey: TRIAL_REMINDER.idempotencyPrefix + a.id, replyTo: ownerAddress(env), scheduledAt: new Date(when * 1000) }, env, { fetchImpl });
    if (!out.ok) return { ok: false, error: out.error };
    if (out.id) await store.put(reminderKey(addr.email), { id: out.id, appId: a.id, at }, { ttlS: TRIAL_REMINDER.recordTtlS });
    return { ok: true, id: out.id };
  } catch (_) {
    return { ok: false, error: 'failed' };
  }
}

// cancelTrialReminder(env, email, { fetchImpl }) -> { ok, skipped? }. Best effort: never throws, never fails the caller (the webhook).
export async function cancelTrialReminder(env, email, { fetchImpl } = {}) {
  try {
    const store = openStore(env);
    const rec = await store.get(reminderKey(email));
    if (!rec || typeof rec.id !== 'string') return { ok: true, skipped: 'none' };
    const out = await cancelScheduled(rec.id, env, { fetchImpl });
    return { ok: out.ok };
  } catch (_) {
    return { ok: false };
  }
}
