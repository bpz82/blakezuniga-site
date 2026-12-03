/*
 * shared/zp-access-prices.js (t728u, Blake t728u correction (7): NO PRICES before the email). THE ONE OWNER of the price numbers and the
 * price sentences. Readers: emails/zp-24h-access.render.mjs (the email's price line) and zuniga-philosophy/welcome/index.html (after the
 * email, its offer line). The landing page, the apply form and the server answers the applicant reads never import this file
 * (proof-zp-no-price.mjs walks the landing page's import closure and asserts it holds no price text).
 * The amounts come from shared/zp-pay-config.js (PLANS), the one owner of every price (proof-zp-price-owner.mjs).
 * The trial length still comes from shared/zp-access-offer.js (ZP_OFFER.trialHours).
 */
import { ZP_OFFER } from './zp-access-offer.js';
import { PLANS } from './zp-pay-config.js';

// Combined preview: the amounts have ONE owner, shared/zp-pay-config.js PLANS (amountCents). The names below are views of it (US dollars),
// kept so every caller of ZP_PRICE / pricingLine / priceOfferLine works unchanged. No price literal lives in this file.
export const ZP_PRICE = Object.freeze({
  lifetimeUsd: PLANS.lifetime.amountCents / 100,
  monthlyUsd: PLANS.monthly.amountCents / 100,
});

// The email's price strip (one line).
export function pricingLine(p = ZP_PRICE) {
  return `Lifetime membership $${p.lifetimeUsd} · Monthly $${p.monthlyUsd}`;
}

// The full offer sentence with the prices (the welcome page, after the email).
export function priceOfferLine(p = ZP_PRICE, o = ZP_OFFER) {
  return `Test it out for ${o.trialHours} hours, see if it's useful to you. If you like it, lifetime membership is $${p.lifetimeUsd}, and monthly is $${p.monthlyUsd}.`;
}
