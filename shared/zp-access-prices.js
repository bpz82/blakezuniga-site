/*
 * shared/zp-access-prices.js (t728u, Blake t728u correction (7): NO PRICES before the email). THE ONE OWNER of the price numbers and the
 * price sentences. Readers: emails/zp-24h-access.render.mjs (the email's price line) and zuniga-philosophy/welcome/index.html (after the
 * email, its offer line). The landing page, the apply form and the server answers the applicant reads never import this file
 * (proof-zp-no-price.mjs walks the landing page's import closure and asserts it holds no price text).
 * The trial length still comes from shared/zp-access-offer.js (ZP_OFFER.trialHours).
 */
import { ZP_OFFER } from './zp-access-offer.js';

export const ZP_PRICE = Object.freeze({
  lifetimeUsd: 500,      // US dollars
  monthlyUsd: 100,       // US dollars
});

// The email's price strip (one line).
export function pricingLine(p = ZP_PRICE) {
  return `Lifetime membership $${p.lifetimeUsd} · Monthly $${p.monthlyUsd}`;
}

// The full offer sentence with the prices (the welcome page, after the email).
export function priceOfferLine(p = ZP_PRICE, o = ZP_OFFER) {
  return `Test it out for ${o.trialHours} hours, see if it's useful to you. If you like it, lifetime membership is $${p.lifetimeUsd}, and monthly is $${p.monthlyUsd}.`;
}
