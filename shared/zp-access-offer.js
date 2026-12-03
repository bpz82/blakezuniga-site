/*
 * shared/zp-access-offer.js (t715u, Blake t715u: 24-hour access offer, preview only). ONE file owns the offer numbers and the offer
 * sentences. Readers (none of them re-types 24 / 500 / 100):
 *   - shared/zp-apply-form.js  (the modal shows offerLine(); the submit reads nothing else from here)
 *   - functions/api/zp-apply.js (the response copy may quote offerLine())
 *   - emails/zp-24h-access.render.mjs (SAMPLE values: trial_hours, pricing_line, brand_gold)
 * cream: the ONE cream text colour (form text, email text, welcome page).
 * brandGold: the ONE brand gold for the apply form and the email. It equals GOLD_TITLE.color in shared/gold-title.js (0xffc04d).
 * gold-title.js is not imported here (it pulls three addons; this file must run in Node and in an email renderer), so the two
 * values are kept equal by a proof (proof-zp-apply-shell.mjs reads both files and compares). Changing one means changing both.
 */

export const ZP_OFFER = Object.freeze({
  trialHours: 24,        // the 24-hour trial
  lifetimeUsd: 500,      // lifetime membership, US dollars
  monthlyUsd: 100,       // monthly, US dollars
  brandGold: '#ffc04d',  // the one brand gold (equals GOLD_TITLE.color, see the note above)
  cream: '#f4f1ea',      // the one cream text colour (the apply form, the email and the welcome page all read it from here)
  dark: '#0b0b0e',       // the one dark stage colour (the gold title GIF / scene background, the welcome page; t718u)
});

// '#rrggbb' + alpha -> 'rgba(r,g,b,a)'. Lets every translucent gold come from brandGold (no re-typed channel values).
export function hexToRgba(hex, a) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error('hexToRgba: need #rrggbb');
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// The exact offer sentence shown in the apply modal (Blake's copy, built from the numbers above).
export function offerLine(o = ZP_OFFER) {
  return `Test it out for ${o.trialHours} hours, see if it's useful to you. If you like it, lifetime membership is $${o.lifetimeUsd}, and monthly is $${o.monthlyUsd}.`;
}

// The short pricing strip used by the email (and anything else that wants the numbers on one line).
export function pricingLine(o = ZP_OFFER) {
  return `Lifetime membership $${o.lifetimeUsd} · Monthly $${o.monthlyUsd}`;
}
