/*
 * shared/zp-pay-provider-mock.js (WB-38, preview only). The MOCK Stripe layer: same interface as shared/zp-pay-provider-stripe.js,
 * no keys, no network, no money. It refuses to run unless the pay mode (shared/zp-pay-config.js resolveMode) is 'mock'.
 *   createCheckoutSession(env, {plan, origin, cancelPath?}) -> {id: 'cs_mock_<payload>.<sig>', url: '/zp-member/mock-checkout/?session=<id>&plan=<plan>'}
 *       t776u: an optional cancelPath (validated by cancelPathOk, shared/zp-pay-config.js; invalid -> PayError 400) adds ONE query param
 *       &<PAY_CANCEL_PARAM>=<encoded pay link>, so Cancel on the mock page returns the payer to their own pay link (like Stripe's cancel_url).
 *       a signed, stateless mock session (payload {p: plan, n: nonce, iat, paid: 0}); the plan in the url is for display only.
 *   retrieveSession(env, id) -> verifies the signature, reports the paid flag (the PAID id is a different signed id, see payEvent).
 *   payEvent(env, id, now?) -> {paidSessionId, rawBody, header}: a REAL Stripe-format checkout.session.completed event, signed with
 *       the Stripe header scheme (signedPayload + 't=<ts>,v1=<hex>') using the mock webhook secret. functions/api/zp-mock-pay.js
 *       hands it to the SAME webhook handler (functions/api/zp-webhook.js onRequestPost), so verifyWebhook -> verifyStripeSignature
 *       and eventToMembership below are the Stripe provider's own functions (re-exported, not copied).
 * Loud: mock responses carry 'X-ZP-Pay-Mode: mock' (functions/_lib/zp-pay-wire.js) and the mock checkout page shows a TEST MODE banner.
 * The two MOCK_ONLY constants below are not secrets: they are public, fixed and only ever usable in mock mode (both getters refuse
 * otherwise). Real secrets are Pages secrets named in ENV_NAMES (shared/zp-pay-config.js).
 * HOST (zp-pay5 F1b): the public constants are used ONLY for a dev host (isMockOnlyDevHost in shared/zp-pay-config.js: localhost /
 * 127.0.0.1, i.e. the local dev server and the proofs). On any other host mock mode signs and verifies its sessions and webhook
 * events with env.STRIPE_WEBHOOK_SECRET (mockSigningSecret below, the ONE chooser of the mock signing secret), else 503. The token
 * secret is chosen by shared/zp-membership.js tokenSecret(env, host). Every entry point takes the request host:
 *   createCheckoutSession(env, {plan, origin}) (host = the origin's hostname), retrieveSession(env, id, deps, host),
 *   payEvent(env, id, now, host), verifyWebhook(raw, header, env, now, host).
 */
import { CLIENT_REF_PREFIX, ENV_NAMES, PAY_CANCEL_PARAM, PLANS, PATHS, TTL, cancelPathOk, isMockOnlyDevHost, originAllowed, planById, resolveMode } from './zp-pay-config.js';
import { b64url, b64urlDecode, hex, hmacSha256, randomHex, timingSafeEqual, utf8Decode } from './zp-crypto.js';
import { PayError, eventToMembership, sessionMatchesPlan, signedPayload, verifyStripeSignature } from './zp-pay-provider-stripe.js';

export { eventToMembership, sessionMatchesPlan, verifyStripeSignature };

const MOCK_ONLY_SECRET = 'zp-MOCK-ONLY-token-secret-public-not-for-stripe-mode-1';
const MOCK_ONLY_WEBHOOK_SECRET = 'zp-MOCK-ONLY-webhook-secret-public-not-for-stripe-mode-1';

function assertMock(env) {
  if (resolveMode(env) !== 'mock') throw new PayError(500, 'mock provider refused: pay mode is not mock');
}
export function mockOnlySecret(env) { assertMock(env); return MOCK_ONLY_SECRET; }
export function mockWebhookSecret(env) { assertMock(env); return MOCK_ONLY_WEBHOOK_SECRET; }
// the ONE chooser of the mock signing secret (sessions + webhook events) for a request host: dev host -> the public constant;
// any other host -> env.STRIPE_WEBHOOK_SECRET; missing -> PayError 503 (fail closed, nothing signed or accepted)
export function mockSigningSecret(env, host) {
  assertMock(env);
  if (isMockOnlyDevHost(host)) return MOCK_ONLY_WEBHOOK_SECRET;
  const s = env ? env[ENV_NAMES.stripeWebhookSecret] : undefined;
  if (typeof s !== 'string' || !s) throw new PayError(503, ENV_NAMES.stripeWebhookSecret + ' missing (mock mode on a non-dev host)');
  return s;
}
// the session key: the dev host keeps the original MOCK_ONLY_SECRET (local flow unchanged); other hosts use the env webhook secret
const sessionKey = (env, host) => (isMockOnlyDevHost(host) ? MOCK_ONLY_SECRET : mockSigningSecret(env, host));
const hostOf = (origin) => { try { return new URL(origin).hostname; } catch (_) { return ''; } };

const ID_RE = /^cs_mock_([A-Za-z0-9_-]{8,400})\.([A-Za-z0-9_-]{43})$/;
export const isSessionId = (id) => typeof id === 'string' && ID_RE.test(id);

async function signSession(s, key) {
  const body = b64url(JSON.stringify(s));
  return 'cs_mock_' + body + '.' + b64url(await hmacSha256(key, 'cs_mock.' + body));
}
async function readSession(id, key) {
  const m = typeof id === 'string' ? ID_RE.exec(id) : null;
  if (!m) throw new PayError(400, 'bad session id');
  const sig = b64urlDecode(m[2]);
  if (!sig || !timingSafeEqual(sig, await hmacSha256(key, 'cs_mock.' + m[1]))) throw new PayError(400, 'bad session signature');
  let s = null;
  try { s = JSON.parse(utf8Decode(b64urlDecode(m[1]))); } catch (_) { s = null; }
  if (!s || !planById(s.p) || !/^[0-9a-f]{24}$/.test(s.n) || !Number.isInteger(s.iat) || (s.paid !== 0 && s.paid !== 1)) throw new PayError(400, 'bad session');
  return s;
}

export async function createCheckoutSession(env, { plan, origin, cancelPath } = {}, deps = {}) {
  assertMock(env);
  if (!planById(plan)) throw new PayError(400, 'unknown plan');
  if (cancelPath !== undefined && !cancelPathOk(cancelPath)) throw new PayError(400, 'bad cancel path'); // t776u: same validator as Stripe
  if (!originAllowed(origin, 'mock')) throw new PayError(403, 'origin not allowed');
  const key = sessionKey(env, hostOf(origin));
  const now = deps.now || Date.now();
  const id = await signSession({ p: plan, n: randomHex(12), iat: Math.floor(now / 1000), paid: 0 }, key);
  const cancel = cancelPath === undefined ? '' : '&' + PAY_CANCEL_PARAM + '=' + encodeURIComponent(cancelPath); // t776u: Cancel returns to the pay link
  return { id, url: PATHS.mockCheckout + '?session=' + id + '&plan=' + plan + cancel };
}

export async function retrieveSession(env, id, deps = {}, host) {
  assertMock(env);
  const s = await readSession(id, sessionKey(env, host));
  return { paid: s.paid === 1, plan: s.p, email: null, customer: 'cus_mock_' + s.n, mode: PLANS[s.p].mode, created: s.iat, livemode: false, amountTotal: PLANS[s.p].amountCents, currency: PLANS[s.p].currency, clientReferenceId: CLIENT_REF_PREFIX + s.n };
}

export async function payEvent(env, id, now = Date.now(), host) {
  assertMock(env);
  const key = sessionKey(env, host);
  const whSecret = mockSigningSecret(env, host);
  const s = await readSession(id, key);
  const nowS = Math.floor(now / 1000);
  if (s.paid !== 0) throw new PayError(400, 'session already paid');
  if (nowS - s.iat > TTL.claimWindowS) throw new PayError(400, 'session expired');
  const paidSessionId = await signSession({ ...s, paid: 1 }, key);
  const event = {
    id: 'evt_mock_' + randomHex(12),
    object: 'event',
    type: 'checkout.session.completed',
    created: nowS,
    livemode: false,
    data: {
      object: {
        id: paidSessionId,
        object: 'checkout.session',
        mode: PLANS[s.p].mode,
        status: 'complete',
        payment_status: 'paid',
        customer: 'cus_mock_' + s.n,
        customer_details: { email: null },
        amount_total: PLANS[s.p].amountCents,
        currency: PLANS[s.p].currency,
        client_reference_id: CLIENT_REF_PREFIX + s.n,
        metadata: { plan: s.p },
        created: s.iat,
        livemode: false,
      },
    },
  };
  const rawBody = JSON.stringify(event);
  const header = 't=' + nowS + ',v1=' + hex(await hmacSha256(whSecret, signedPayload(nowS, rawBody)));
  return { paidSessionId, rawBody, header };
}

export async function verifyWebhook(raw, header, env, now = Date.now(), host) {
  return verifyStripeSignature(raw, header, mockSigningSecret(env, host), now);
}
