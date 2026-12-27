/*
 * shared/zp-pay-config.js (WB-38, Blake 9:18 PM ET Dec 2 2026; preview only). THE ONE FILE for every Zuniga Philosophy price, plan,
 * pay flag, env var NAME, cookie name, TTL and limit. No secrets live here (only the NAMES of the Pages secrets). Safe to import from
 * the browser (shared/zp-join.js, zp-member/zp-member.js read the plan table and the display strings) and from Pages Functions.
 *
 * Prices: $100 a month (subscription) and $500 lifetime (one-time); they replace every earlier ZP price idea. The Stripe Checkout Session
 * uses the Stripe Price that carries the plan's lookupKey (created once per Stripe mode, test and live, with the same lookup keys); shared/zp-pay-provider-stripe.js fetches it
 * by lookup key and VERIFIES its amount / currency / interval / livemode against amountCents here before any session is created.
 * The lookupKey is an ID (a name), never an amount. Display strings ('$100 a month', 'Join Monthly - $100', ...) are derived from
 * amountCents by priceLabel / joinLabel only.
 *
 * POP-OUT SWITCHES (edit this file):
 *   PAY.enabled  false => the Join buttons do not mount and /api/zp-checkout, /api/zp-webhook, /api/zp-claim, /api/zp-mock-pay
 *                return 404. The notes gate (/api/zp-notes, /api/zp-session) keeps working for trial and existing member tokens.
 *   PAY.mode     'mock' (default: the mock Stripe layer, no keys, no money) | 'stripe' (real Stripe API; test or live, see allowLive). The Pages env
 *                var ZP_PAY_MODE may override it, but ONLY to exactly 'mock' or 'stripe'; any other set value ('Stripe', 'stripe ',
 *                'MOCK', ...) is 'invalid' and every pay + gate route answers 503 (fail closed, zp-pay5 F1a).
 *   Mock mode's public MOCK_ONLY secrets (shared/zp-pay-provider-mock.js) are used ONLY when the request host is a dev host
 *                (isMockOnlyDevHost: ORIGINS.mockOnlyDev); on any other host mock mode needs ZP_TOKEN_SECRET / STRIPE_WEBHOOK_SECRET.
 *   PAY.allowLive true => in stripe mode accepts sk_test_ / rk_test_ AND sk_live_ / rk_live_ keys (t911u, Blake: live payments on).
 *                false => test keys only (a live key gets 503). Deliberately not an env var. When true the MODE comes from the key in
 *                env.STRIPE_SECRET_KEY and every Price, Checkout Session and webhook event must carry the SAME livemode (fail closed;
 *                shared/zp-pay-provider-stripe.js keyMode is the one reader of the key prefixes).
 */
import { ZP_MAIL } from './zp-mail.js'; // combined preview: the name of the token-signing secret has ONE owner, ZP_MAIL.envTokenSecretName

export const PAY = Object.freeze({ enabled: true, mode: 'mock', allowLive: true });

export const PRODUCT_NAME = 'Zuniga Philosophy';

export const PLANS = Object.freeze({
  monthly: Object.freeze({ id: 'monthly', label: 'Monthly', amountCents: 10000, currency: 'usd', recurring: 'month', mode: 'subscription', lookupKey: 'zp_monthly' }),
  lifetime: Object.freeze({ id: 'lifetime', label: 'Lifetime', amountCents: 50000, currency: 'usd', recurring: null, mode: 'payment', lookupKey: 'zp_lifetime' }),
});

// The Stripe events the webhook endpoint must be created with (enabled_events). The handler maps exactly these (see
// eventToMembership in shared/zp-pay-provider-stripe.js; proof-zp-pay checks the two agree).
export const WEBHOOK_EVENTS = Object.freeze([
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'invoice.paid',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'charge.refunded',
]);

// Pages secrets / bindings, by NAME only (Blake adds the values in the Pages dashboard; nothing is ever written in code)
export const ENV_NAMES = Object.freeze({
  stripeSecretKey: 'STRIPE_SECRET_KEY', // sk_test_... or sk_live_... (stripe mode only; its prefix sets the expected livemode)
  stripeSecretKeyTest: 'STRIPE_SECRET_KEY_TEST', // local dev tools only (tools/zp-stripe-price-check.mjs): preferred over STRIPE_SECRET_KEY
  stripeWebhookSecret: 'STRIPE_WEBHOOK_SECRET', // the endpoint's signing secret, whsec_... (stripe mode only)
  tokenSecret: ZP_MAIL.envTokenSecretName, // the name is typed once, in shared/zp-mail.js. >= TOKEN_SECRET_MIN chars; REQUIRED in stripe mode, optional in mock mode
  membersKv: 'ZP_MEMBERS', // optional KV namespace binding: durable membership records (else in-memory, preview / mock only)
  payMode: 'ZP_PAY_MODE', // optional: exactly 'mock' | 'stripe' (overrides PAY.mode); any other set value -> 'invalid' (503)
});
export const TOKEN_SECRET_MIN = 32;

export const COOKIE_NAME = 'zp_access';

// t775u: the query parameter that carries the signed pay token on PATHS.payLink
export const PAY_LINK_PARAM = 'p';

// every Checkout Session we create carries client_reference_id = CLIENT_REF_PREFIX + random hex; claim and webhook require it
export const CLIENT_REF_PREFIX = 'zp_';

export const TTL = Object.freeze({
  trialS: 24 * 3600, // apply-for-access trial token: 24 h
  memberS: Object.freeze({ monthly: 32 * 86400, lifetime: 365 * 86400 }), // member access token (cookie) lifetime per plan
  claimWindowS: 24 * 3600, // a paid Checkout Session can be claimed for this long after it was created
  webhookToleranceS: 300, // Stripe-Signature timestamp tolerance
  clockSkewS: 60, // token iat may be at most this far in the future
  payLinkS: 30 * 86400, // t775u: the signed PAY token in the Email 2 buttons (one plan, checkout only): 30 days. The ONE place this lifetime is typed
});

export const LIMITS = Object.freeze({
  checkoutBodyBytes: 2048,
  mockPayBodyBytes: 4096,
  webhookBodyBytes: 65536,
  emailMaxChars: 254,
  tokenMaxChars: 2048,
  sessionIdMaxChars: 512,
});

// membership record statuses that deny access when the KV store is bound
export const DENY_STATUSES = Object.freeze(['canceled', 'refunded', 'revoked']);

export const PATHS = Object.freeze({
  landing: '/zuniga-philosophy/',
  cancel: ZP_MAIL.memberHomePath + '?checkout=cancelled', // Job 4 / t787u: back to the member landing (notes) page (behind the gate), not the cover
  success: '/zp-member/success/',
  notes: ZP_MAIL.memberHomePath,   // t787u: the ONE member landing path lives in zp-mail.js
  mockCheckout: '/zp-member/mock-checkout/',
  checkoutApi: '/api/zp-checkout',
  library: '/api/zp-library',   // t803u: the gated notebook data the members page loads (functions/api/zp-library.js); the ONE owner of the path
  libraryEdit: '/api/zp-library-edit', // master publisher writes (functions/api/zp-library-edit.js)
  libraryPrivate: '/api/zp-library-private', // master-only private books/highlights reads + writes (t1303u)
  notebooks: '/api/zp-notebooks', // scanned notebooks: member reads, master-only writes (functions/api/zp-notebooks.js, t1311u)
  payLink: '/api/zp-pay', // t775u: GET <this>?<PAY_LINK_PARAM>=<signed pay token> -> 302 to the checkout of the token's plan (functions/api/zp-pay.js)
  stripeCheckoutPrefix: 'https://checkout.stripe.com/', // the only off-site url a checkout may return (hosted Checkout)
});

// t776u: the ONE cancel-path validator + the mock checkout's query param that carries it (Cancel = back to the payer's own pay link).
// Only PATHS.payLink?<PAY_LINK_PARAM>=<token> is allowed; the token is base64url + '.' only (no '/', '?', '=', '&', so no second query).
export const PAY_CANCEL_PARAM = 'cancel';
export const cancelPathOk = (c) => typeof c === 'string' && c.length <= 2100 && c.startsWith(PATHS.payLink + '?' + PAY_LINK_PARAM + '=')
  && c.length > (PATHS.payLink + '?' + PAY_LINK_PARAM + '=').length && /^[A-Za-z0-9_\-.]+$/.test(c.slice((PATHS.payLink + '?' + PAY_LINK_PARAM + '=').length));
// pure (browser + Node): the value of the PAY_CANCEL_PARAM query param -> the same-origin path Cancel may go to, else PATHS.cancel
export const safeCancelPath = (value) => (cancelPathOk(value) ? value : PATHS.cancel);

// Return URLs are built from the REQUEST URL's origin (never a client-supplied value) and only for these origins.
export const ORIGINS = Object.freeze({
  exact: Object.freeze(['https://blakezuniga.com', 'https://www.blakezuniga.com', 'https://bz-zp-preview.pages.dev', ZP_MAIL.linkOriginLive]), // go-live production fix (operator-asked): the zp production origin; its ONE owner is shared/zp-mail.js ZP_MAIL.linkOriginLive
  previewHost: 'bz-zp-preview.pages.dev', // + https://<one label>.bz-zp-preview.pages.dev (branch / deployment aliases)
  mockOnlyDev: Object.freeze(['localhost', '127.0.0.1']), // http://<these>[:port], mock mode only (local dev server, proofs)
});

export function originAllowed(origin, mode) {
  if (typeof origin !== 'string') return false;
  if (ORIGINS.exact.includes(origin)) return true;
  let u;
  try { u = new URL(origin); } catch (_) { return false; }
  if (u.origin !== origin) return false;
  if (u.protocol === 'https:' && u.port === '') {
    const label = u.hostname.endsWith('.' + ORIGINS.previewHost) ? u.hostname.slice(0, -ORIGINS.previewHost.length - 1) : null;
    if (label && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) return true;
  }
  return mode === 'mock' && u.protocol === 'http:' && ORIGINS.mockOnlyDev.includes(u.hostname);
}

// The ONE dev-host test (the only reader of ORIGINS.mockOnlyDev besides originAllowed): may the PUBLIC mock-only secrets be used for a
// request to this hostname? true only for the listed hostnames. `undefined` (no host passed: a direct Node call with no request,
// e.g. the proofs and tools) counts as dev; every request path passes new URL(request.url).hostname, which is always a string.
export function isMockOnlyDevHost(host) {
  if (host === undefined) return true;
  return typeof host === 'string' && ORIGINS.mockOnlyDev.includes(host);
}

// the effective mode: env.ZP_PAY_MODE if it is exactly 'mock' or 'stripe'; unset / empty -> PAY.mode; any other value -> 'invalid'
// (no provider runs, every pay + gate route answers 503: functions/_lib/zp-pay-wire.js modeInvalid)
export function resolveMode(env) {
  const v = env ? env[ENV_NAMES.payMode] : undefined;
  if (v === undefined || v === null || v === '') return PAY.mode === 'stripe' ? 'stripe' : 'mock';
  return v === 'stripe' || v === 'mock' ? v : 'invalid';
}

export const planById = (id) => (typeof id === 'string' && Object.prototype.hasOwnProperty.call(PLANS, id) ? PLANS[id] : null);

// the ONE place a price is turned into words
const money = (cents) => '$' + (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export function priceLabel(id) {
  const p = planById(id);
  return p ? money(p.amountCents) + (p.recurring ? ' a ' + p.recurring : ' ' + p.label.toLowerCase()) : '';
}
export function joinLabel(id) {
  const p = planById(id);
  return p ? 'Join ' + p.label + ' - ' + money(p.amountCents) : '';
}
// the bare amount ('$100'): the email's sentence reads it here, so there is no second formatter (Blake t774u; additive)
export function priceAmount(id) {
  const p = planById(id);
  return p ? money(p.amountCents) : '';
}
