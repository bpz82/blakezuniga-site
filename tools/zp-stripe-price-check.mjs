#!/usr/bin/env node
// tools/zp-stripe-price-check.mjs (WB-38, dev tool, NOT deployed code). READ-ONLY: GETs the two Stripe Prices by lookup key and
// compares them with the one config (shared/zp-pay-config.js PLANS) with the SAME verifier the checkout uses
// (shared/zp-pay-provider-stripe.js priceMismatch). No POST, no session, no write anywhere.
//   STRIPE_SECRET_KEY_TEST=sk_test_... node tools/zp-stripe-price-check.mjs      (STRIPE_SECRET_KEY is the fallback name)
// Refuses any key that is not sk_test_ / rk_test_ (nothing is sent). Prints PASS/FAIL per plan with the Price id and amount, and the
// key PREFIX and LENGTH only, never the key. Exit 0 only if both plans match.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENV_NAMES, PLANS } from '../shared/zp-pay-config.js';
import { STRIPE_API, isTestKey, priceMismatch } from '../shared/zp-pay-provider-stripe.js';

// which key is used: the TEST name first, then the Pages-style name
export function pickKey(env) {
  const e = env || {};
  if (e[ENV_NAMES.stripeSecretKeyTest]) return { name: ENV_NAMES.stripeSecretKeyTest, key: e[ENV_NAMES.stripeSecretKeyTest] };
  if (e[ENV_NAMES.stripeSecretKey]) return { name: ENV_NAMES.stripeSecretKey, key: e[ENV_NAMES.stripeSecretKey] };
  return null;
}

// the only things printed about a key: its test prefix and its length
export const keyDescription = (key) => `key: ${/^(sk|rk)_test_/.exec(key)[0]} (length ${key.length})`;

export async function runPriceCheck(env, { fetch: doFetch = globalThis.fetch, log = (l) => console.log(l) } = {}) {
  const picked = pickKey(env);
  if (!picked) {
    log(`FAIL no key: set ${ENV_NAMES.stripeSecretKeyTest} (or ${ENV_NAMES.stripeSecretKey}) to a TEST key; nothing was sent`);
    return 1;
  }
  if (!isTestKey(picked.key)) {
    log(`FAIL refused: ${picked.name} is not a test key (sk_test_ / rk_test_); nothing was sent`);
    return 1;
  }
  log(`${keyDescription(picked.key)} from ${picked.name}`);
  let code = 0;
  for (const plan of Object.values(PLANS)) {
    try {
      const q = new URLSearchParams();
      q.append('lookup_keys[]', plan.lookupKey);
      q.set('active', 'true');
      q.append('expand[]', 'data.product');
      const res = await doFetch(STRIPE_API + '/prices?' + q.toString(), { method: 'GET', headers: { Authorization: 'Bearer ' + picked.key } });
      let j = null;
      try { j = await res.json(); } catch (_) { j = null; }
      if (!res.ok || !j || typeof j !== 'object') { log(`FAIL ${plan.lookupKey} Stripe answered ${res.status}`); code = 1; continue; }
      const list = Array.isArray(j.data) ? j.data : [];
      if (list.length !== 1) { log(`FAIL ${plan.lookupKey} found ${list.length} active price(s) for this lookup key (want exactly 1)`); code = 1; continue; }
      const why = priceMismatch(plan, list[0]);
      if (why) { log(`FAIL ${plan.lookupKey} ${list[0].id} mismatch on ${why} (config ${plan.amountCents} ${plan.currency}, ${plan.recurring ? 'recurring ' + plan.recurring : 'one_time'})`); code = 1; continue; }
      log(`PASS ${plan.lookupKey} ${list[0].id} unit_amount ${list[0].unit_amount} ${list[0].currency} ${plan.recurring ? 'recurring ' + plan.recurring : 'one_time'} (config ${plan.amountCents} ${plan.currency})`);
    } catch (_) {
      log(`FAIL ${plan.lookupKey} request failed`);
      code = 1;
    }
  }
  return code;
}

const isMain = !!process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) process.exit(await runPriceCheck(process.env));
