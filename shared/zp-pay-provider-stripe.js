/*
 * shared/zp-pay-provider-stripe.js (WB-38, preview only). The REAL Stripe provider: plain fetch to https://api.stripe.com/v1
 * (form-encoded, 'Authorization: Bearer ' + env.STRIPE_SECRET_KEY). fetch is injectable (deps.fetch) so proofs use a fake; no npm.
 * Same interface as shared/zp-pay-provider-mock.js (one interface, two implementations; which one runs = PAY.mode / ZP_PAY_MODE):
 *   createCheckoutSession(env, {plan, origin, email?}, deps?) -> {id, url}
 *   retrieveSession(env, id, deps?) -> {paid, plan, email, customer, mode, created, livemode, amountTotal, currency, clientReferenceId}
 *   sessionMatchesPlan(session, plan) -> true only when amount_total === amountCents, currency (lowercased) === plan.currency and
 *       client_reference_id starts with CLIENT_REF_PREFIX (zp-pay5 F3; claim -> 403 and webhook -> ignored otherwise). In
 *       subscription mode the session amount_total is the first invoice total, so it must equal the monthly amount.
 *   verifyWebhook(rawBody, signatureHeader, env, now?) -> parsed event, or throws PayError(400 | 503)
 *   eventToMembership(event) -> {key, keys, record} | null
 *
 * PRICES (STEP 1): each plan's Stripe Price is found by its lookup key (PLANS[plan].lookupKey in shared/zp-pay-config.js:
 *   GET /v1/prices?lookup_keys[]=<key>&active=true&expand[]=data.product) and VERIFIED against the config before any session:
 *   exactly one Price, livemode === the key's mode, active, the same lookup key, unit_amount === amountCents, currency, and the interval
 *   (monthly: recurring.interval 'month', interval_count 1) or one_time (lifetime: recurring null). Any mismatch or a missing
 *   Price -> PayError(503, code 'price-mismatch'): no session, no inline price_data fallback. The Session then uses
 *   line_items[0][price] = <resolved id>, quantity 1. The module-level cache holds the resolved Price ID only (never an amount).
 *
 * Checkout Session: mode 'subscription' (monthly) or 'payment' (lifetime), success_url <origin>/zp-member/success/?session_id={CHECKOUT_SESSION_ID},
 * cancel_url <origin>/zuniga-philosophy/?checkout=cancelled, allow_promotion_codes false, client_reference_id, customer_email when
 * given, metadata {plan} (+ applicant_email for a pay-link checkout, t925u H1). NO payment_method_types parameter: Stripe's dynamic payment methods then offer cards plus Apple Pay /
 * Google Pay / Link on hosted Checkout automatically (turn them on in Dashboard > Settings > Payment methods). Apple Pay on
 * Stripe-HOSTED Checkout needs no Apple Pay domain verification (the page is on checkout.stripe.com).
 * The origin is the REQUEST URL's origin (functions/api/zp-checkout.js) and must pass originAllowed(origin, 'stripe').
 * MODE (guard, t911u): keyMode(env key) is the ONE reader of the key prefixes: sk_/rk_ + test_ -> 'test', live_ -> 'live' (live keys
 * only while PAY.allowLive is true). The expected livemode = (keyMode === 'live'). A Price, a Checkout Session and a retrieved session
 * must carry exactly that livemode (a live key never uses a test object and vice versa; checkout 503 price-mismatch / 403, claim 403).
 * A webhook event must carry the livemode of the env key; with no usable STRIPE_SECRET_KEY the webhook answers 503 (fail closed: the
 * mode cannot be known). Mock mode is unchanged: mock events are livemode false only.
 * Webhook verification = the Stripe scheme exactly: header 't=<unix ts>,v1=<hex HMAC-SHA256(secret, "<ts>.<raw body>")>' (several
 * v1 allowed), |now - t| <= TTL.webhookToleranceS (300 s), constant-time compare, THEN JSON.parse. The secret is the whole
 * whsec_... string as UTF-8 (Stripe's documented key). The mock provider uses THESE functions.
 */
import { CLIENT_REF_PREFIX, ENV_NAMES, PAY, PATHS, TTL, cancelPathOk, originAllowed, planById, resolveMode } from './zp-pay-config.js';
import { membershipOf } from './zp-member-store.js';
import { concat, hexDecode, hmacSha256, randomHex, timingSafeEqual, utf8, utf8Decode } from './zp-crypto.js';

export const STRIPE_API = 'https://api.stripe.com/v1';

export class PayError extends Error {
  constructor(status, message, code) { super(message); this.status = status; if (code) this.code = code; }
}

export const keyMode = (k) => (typeof k !== 'string' ? null : /^(sk|rk)_test_/.test(k) ? 'test' : /^(sk|rk)_live_/.test(k) ? 'live' : null);
export const isTestKey = (k) => keyMode(k) === 'test';
const keyOk = (k) => isTestKey(k) || (PAY.allowLive === true && keyMode(k) === 'live');
function stripeKey(env) {
  const k = env ? env[ENV_NAMES.stripeSecretKey] : undefined;
  if (typeof k !== 'string' || !k) throw new PayError(503, ENV_NAMES.stripeSecretKey + ' missing');
  if (!keyOk(k)) throw new PayError(503, ENV_NAMES.stripeSecretKey + ' refused: not an accepted Stripe key');
  return k;
}
function assertStripe(env) {
  if (resolveMode(env) !== 'stripe') throw new PayError(500, 'stripe provider used outside stripe mode');
}
const sessionIdOk = (id) => typeof id === 'string' && (/^cs_test_[A-Za-z0-9]{8,250}$/.test(id) || (PAY.allowLive === true && /^cs_live_[A-Za-z0-9]{8,250}$/.test(id)));
export const isSessionId = sessionIdOk;
const priceIdOk = (id) => typeof id === 'string' && /^price_[A-Za-z0-9_]{1,250}$/.test(id);

/* ---------------- prices: lookup by key, verify against the config, cache the ID ---------------- */
const priceCache = new Map(); // mode + plan lookupKey -> resolved Price id (ids only; a cache of ids, never of amounts)
export function _resetPriceCacheForTests() { priceCache.clear(); }

// pure: null when the Stripe Price matches the plan in the config, else a short reason (never a key, never the whole object)
export function priceMismatch(plan, p, live = false) {
  if (!plan || !p || typeof p !== 'object' || p.object !== 'price') return 'not a price';
  if (!priceIdOk(p.id)) return 'id';
  if (p.livemode !== (live === true)) return 'livemode';
  if (p.active !== true) return 'inactive';
  if (p.lookup_key !== plan.lookupKey) return 'lookup key';
  if (p.unit_amount !== plan.amountCents) return 'amount';
  if (p.currency !== plan.currency) return 'currency';
  if (plan.recurring) {
    if (p.type !== 'recurring' || !p.recurring || typeof p.recurring !== 'object') return 'type';
    if (p.recurring.interval !== plan.recurring) return 'interval';
    if (p.recurring.interval_count !== 1) return 'interval_count';
  } else if (p.type !== 'one_time' || p.recurring != null) {
    return 'one_time';
  }
  return null;
}

// the Price id for a plan: cached, else GET by lookup key + verify (any failure -> PayError 503 'price-mismatch', no session)
export async function resolvePrice(key, plan, f) {
  const live = keyMode(key) === 'live';
  const ck = (live ? 'live:' : 'test:') + plan.lookupKey;
  const cached = priceCache.get(ck);
  if (cached) return cached;
  const q = new URLSearchParams();
  q.append('lookup_keys[]', plan.lookupKey);
  q.set('active', 'true');
  q.append('expand[]', 'data.product');
  const res = await f(STRIPE_API + '/prices?' + q.toString(), { method: 'GET', headers: { Authorization: 'Bearer ' + key } });
  const j = await stripeJson(res);
  if (!Array.isArray(j.data) || j.data.length !== 1) throw new PayError(503, 'price missing or ambiguous', 'price-mismatch');
  const why = priceMismatch(plan, j.data[0], live);
  if (why) throw new PayError(503, 'price mismatch: ' + why, 'price-mismatch');
  priceCache.set(ck, j.data[0].id);
  return j.data[0].id;
}

// the Checkout Session form (pure). priceId = the verified Stripe Price id (no inline price_data)
export function checkoutForm(plan, origin, email, ref, priceId, cancelPath, applicantEmail) {
  const p = planById(plan);
  if (!p || !priceIdOk(priceId)) throw new PayError(503, 'no verified price', 'price-mismatch');
  const f = new URLSearchParams();
  f.set('mode', p.mode);
  f.set('line_items[0][price]', priceId);
  f.set('line_items[0][quantity]', '1');
  f.set('success_url', origin + PATHS.success + '?session_id={CHECKOUT_SESSION_ID}');
  f.set('cancel_url', origin + (cancelPath === undefined ? PATHS.cancel : cancelPath));
  f.set('client_reference_id', ref);
  f.set('allow_promotion_codes', 'false');
  f.set('metadata[plan]', p.id);
  if (p.mode === 'subscription') f.set('subscription_data[metadata][plan]', p.id);
  else { f.set('customer_creation', 'always'); f.set('payment_intent_data[metadata][plan]', p.id); }
  if (email) f.set('customer_email', email);
  if (applicantEmail) f.set('metadata[applicant_email]', applicantEmail);   // t925u (H1): the email the pay link was issued to; the webhook / claim link it to the customer too
  return f;
}

async function stripeJson(res) {
  let j = null;
  try { j = await res.json(); } catch (_) { j = null; }
  if (!res.ok || !j || typeof j !== 'object') throw new PayError(502, 'stripe api error ' + res.status);
  return j;
}

// t775u: cancelPath (optional) returns the payer to their own pay link (retry, not a dead page). Only PATHS.payLink?<param>=<token> is allowed.
// (the validator, cancelPathOk, is owned by shared/zp-pay-config.js since t776u)

export async function createCheckoutSession(env, { plan, origin, email, cancelPath, applicantEmail } = {}, deps = {}) {
  assertStripe(env);
  const p = planById(plan);
  if (!p) throw new PayError(400, 'unknown plan');
  if (cancelPath !== undefined && !cancelPathOk(cancelPath)) throw new PayError(400, 'bad cancel path');
  if (!originAllowed(origin, 'stripe')) throw new PayError(403, 'origin not allowed');
  const key = stripeKey(env);
  const f = deps.fetch || globalThis.fetch;
  const priceId = await resolvePrice(key, p, f);
  const res = await f(STRIPE_API + '/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: checkoutForm(plan, origin, email, CLIENT_REF_PREFIX + randomHex(12), priceId, cancelPath, applicantEmail).toString(),
  });
  const j = await stripeJson(res);
  if (j.livemode !== (keyMode(key) === 'live')) throw new PayError(403, 'session livemode does not match the key');
  if (typeof j.id !== 'string' || typeof j.url !== 'string' || !j.url.startsWith(PATHS.stripeCheckoutPrefix)) throw new PayError(502, 'unexpected checkout session');
  return { id: j.id, url: j.url };
}

export async function retrieveSession(env, id, deps = {}) {
  assertStripe(env);
  if (!sessionIdOk(id)) throw new PayError(400, 'bad session id');
  const key = stripeKey(env);
  const f = deps.fetch || globalThis.fetch;
  const s = await stripeJson(await f(STRIPE_API + '/checkout/sessions/' + encodeURIComponent(id), { method: 'GET', headers: { Authorization: 'Bearer ' + key } }));
  if (s.livemode !== (keyMode(key) === 'live')) throw new PayError(403, 'session livemode does not match the key');
  return {
    paid: s.payment_status === 'paid' && s.status === 'complete',
    plan: s.metadata && typeof s.metadata.plan === 'string' ? s.metadata.plan : null,
    email: (s.customer_details && s.customer_details.email) || s.customer_email || null,
    customer: typeof s.customer === 'string' ? s.customer : null,
    mode: s.mode,
    created: s.created,
    livemode: s.livemode === true,
    amountTotal: s.amount_total,
    currency: s.currency,
    clientReferenceId: s.client_reference_id,
    applicantEmail: s.metadata && typeof s.metadata.applicant_email === 'string' ? s.metadata.applicant_email : null,
  };
}

// pure (the ONE amount / currency / reference check, used by the claim and by eventToMembership). Accepts the Stripe object
// (amount_total, currency, client_reference_id) or the retrieveSession shape (amountTotal, currency, clientReferenceId).
export function sessionMatchesPlan(o, plan) {
  const p = typeof plan === 'string' ? planById(plan) : plan;
  if (!o || typeof o !== 'object' || !p) return false;
  const amount = 'amountTotal' in o ? o.amountTotal : o.amount_total;
  const ref = 'clientReferenceId' in o ? o.clientReferenceId : o.client_reference_id;
  return Number.isInteger(amount) && amount === p.amountCents
    && typeof o.currency === 'string' && o.currency.toLowerCase() === p.currency
    && typeof ref === 'string' && ref.length > CLIENT_REF_PREFIX.length && ref.startsWith(CLIENT_REF_PREFIX);
}

/* ---------------- Stripe webhook signature scheme (the ONE owner; the mock provider uses these) ---------------- */
const asBytes = (raw) => (raw instanceof Uint8Array ? raw : utf8(raw));
export const signedPayload = (ts, raw) => concat(utf8(String(ts) + '.'), asBytes(raw));

// expectLive: the livemode the event must carry (default false: mock mode and test keys)
export async function verifyStripeSignature(raw, header, secret, now = Date.now(), toleranceS = TTL.webhookToleranceS, expectLive = false) {
  if (typeof secret !== 'string' || !secret) throw new PayError(503, 'webhook secret missing');
  if (typeof header !== 'string' || !header || header.length > 4096) throw new PayError(400, 'no signature');
  let t = null;
  const v1 = [];
  for (const part of header.split(',')) {
    const i = part.indexOf('=');
    if (i < 1) throw new PayError(400, 'malformed signature header');
    const k = part.slice(0, i).trim(), v = part.slice(i + 1).trim();
    if (k === 't') { if (t !== null || !/^\d{1,12}$/.test(v)) throw new PayError(400, 'malformed timestamp'); t = Number(v); }
    else if (k === 'v1') { if (/^[0-9a-f]{64}$/.test(v)) v1.push(hexDecode(v)); }
  }
  if (t === null || v1.length === 0) throw new PayError(400, 'malformed signature header');
  if (Math.abs(Math.floor(now / 1000) - t) > toleranceS) throw new PayError(400, 'timestamp outside tolerance');
  const want = await hmacSha256(secret, signedPayload(t, raw));
  let match = false;
  for (const s of v1) match = timingSafeEqual(s, want) || match; // checks every candidate
  if (!match) throw new PayError(400, 'signature mismatch');
  // ONLY now (the signature is verified) is the body parsed
  let ev;
  try { ev = JSON.parse(utf8Decode(asBytes(raw))); } catch (_) { throw new PayError(400, 'body is not JSON'); }
  if (!ev || typeof ev !== 'object' || typeof ev.id !== 'string' || !/^evt_[A-Za-z0-9_]{1,250}$/.test(ev.id) || typeof ev.type !== 'string' || !ev.data || typeof ev.data.object !== 'object' || !ev.data.object) throw new PayError(400, 'not a Stripe event');
  if (ev.livemode !== (expectLive === true)) throw new PayError(400, 'event livemode does not match the key');
  return ev;
}

export async function verifyWebhook(raw, header, env, now = Date.now()) {
  assertStripe(env);
  const secret = env ? env[ENV_NAMES.stripeWebhookSecret] : undefined;
  if (typeof secret !== 'string' || !secret) throw new PayError(503, ENV_NAMES.stripeWebhookSecret + ' missing');
  const key = stripeKey(env); // no usable key -> 503: the expected livemode is derived from it, so without it nothing is accepted
  return verifyStripeSignature(raw, header, secret, now, TTL.webhookToleranceS, keyMode(key) === 'live');
}

/* ---------------- Stripe event -> membership record (pure; the mock provider uses this too) ---------------- */
const SUB_STATUS = { active: 'active', trialing: 'active', past_due: 'past_due', canceled: 'canceled', unpaid: 'canceled', incomplete_expired: 'canceled', paused: 'canceled' };
const cusKey = (c) => (typeof c === 'string' && c ? 'cus:' + c : null);

// the six event types in WEBHOOK_EVENTS (shared/zp-pay-config.js) are the ONLY ones with a case here
export function eventToMembership(event) {
  const o = event && event.data && event.data.object;
  if (!o || typeof o !== 'object') return null;
  const at = typeof event.created === 'number' ? event.created * 1000 : null;
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const p = planById(o.metadata && o.metadata.plan);
      if (o.payment_status !== 'paid' || !p || o.mode !== p.mode || typeof o.id !== 'string' || !sessionMatchesPlan(o, p)) return null;
      const email = (o.customer_details && o.customer_details.email) || o.customer_email || null;
      return membershipOf({ sessionId: o.id, customer: o.customer, plan: p.id, email, applicantEmail: o.metadata.applicant_email, createdMs: at });   // the ONE record shape (shared/zp-member-store.js)
    }
    case 'invoice.paid': {
      const k = cusKey(o.customer);
      return k ? { key: k, keys: [k], record: { status: 'active' } } : null;
    }
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      const k = cusKey(o.customer);
      const st = event.type.endsWith('.deleted') ? 'canceled' : SUB_STATUS[o.status];
      return k && st ? { key: k, keys: [k], record: { status: st } } : null;
    }
    case 'charge.refunded': {
      const k = cusKey(o.customer);
      return k && o.refunded === true ? { key: k, keys: [k], record: { status: 'refunded' } } : null;
    }
    default:
      return null;
  }
}
