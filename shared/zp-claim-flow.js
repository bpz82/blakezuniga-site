/*
 * shared/zp-claim-flow.js (t925u, H2). THE ONE owner of what the payment SUCCESS page does with GET /api/zp-claim: which answers are retried, the
 * backoff, which state each answer means, and the NEW copy of the two failure states. Pure and browser-safe (no DOM, no globals: fetch and sleep are
 * injected) so Node tests it and zp-member/zp-member.js (the success page) only paints the state.
 *
 * STATES (claimState):
 *   'in'          200 {member:true}                         -> "You're in." (the only state that strips ?session_id= from the address bar)
 *   'confirming'  402 (not paid yet), 5xx, a network error,  -> retried automatically (CLAIM_FLOW.delaysMs, 5 tries over ~30 s), then shown with a
 *                 or a 200 that is not {member:true}           Retry button: the payment may well have gone through, so the copy says "don't pay again"
 *   'cannot'      400 / 403 / 404 / 410                      -> not retried: "could not be confirmed" + "don't pay again, reply to your email"
 * The session id is NEVER stripped on 'confirming' or 'cannot' (a refresh or the Retry button can claim again).
 */
export const CLAIM_PATH = '/api/zp-claim';

export const CLAIM_FLOW = Object.freeze({
  delaysMs: Object.freeze([3000, 6000, 9000, 12000]),   // waits between 5 tries = 30 s in all
  cannotStatuses: Object.freeze([400, 403, 404, 410]),
  copy: Object.freeze({
    confirming: 'We’re confirming your payment with Stripe. If you were charged, it went through: please don’t pay again.',
    confirmingMore: 'Press Retry, or come back to this page in a minute. You can also sign in from the Zuniga Philosophy page with the email you paid with.',
    retry: 'Retry',
    cannotMore: 'Please don’t pay again. Reply to the email we sent you and we’ll sort it out.',
  }),
});

// claimState(status, body) -> 'in' | 'confirming' | 'cannot'. status: the HTTP status, or null for a network error; body: the parsed JSON or null.
export function claimState(status, body) {
  if (status === 200 && body && body.member === true) return 'in';
  if (CLAIM_FLOW.cannotStatuses.includes(status)) return 'cannot';
  return 'confirming';
}

// claimOnce(id, fetchImpl) -> { state, body, status }. Never throws.
export async function claimOnce(id, fetchImpl) {
  let status = null, body = null;
  try {
    const res = await fetchImpl(CLAIM_PATH + '?session_id=' + encodeURIComponent(id), { credentials: 'same-origin' });
    status = res.status;
    if (res.ok) { try { body = await res.json(); } catch (_) { body = null; } }
  } catch (_) { status = null; body = null; }
  return { state: claimState(status, body), body, status };
}

// claimWithRetry({ id, fetchImpl, sleep, onWait }) -> the last claimOnce result. Retries only 'confirming'; onWait(result) is called before each wait (the page
// shows the confirming copy while it waits). sleep(ms) is injected (tests pass an instant one).
export async function claimWithRetry({ id, fetchImpl, sleep, onWait } = {}) {
  let r = await claimOnce(id, fetchImpl);
  for (const ms of CLAIM_FLOW.delaysMs) {
    if (r.state !== 'confirming') break;
    if (onWait) onWait(r);
    await sleep(ms);
    r = await claimOnce(id, fetchImpl);
  }
  return r;
}
