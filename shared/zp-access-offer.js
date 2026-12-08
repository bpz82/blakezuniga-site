/*
 * shared/zp-access-offer.js (t715u, Blake t715u: 24-hour access offer, preview only; t728u correction (7): NO PRICES before the email).
 * ONE file owns the trial length and the offer sentence the APPLICANT sees before the email. Readers:
 *   - shared/zp-apply-form.js  (the modal shows offerLine(); the submit reads nothing else from here)
 *   - the signed access token (the send path's token module) lasts ZP_OFFER.trialHours
 *   - functions/api/zp-invite.js, shared/zp-invite-list.js (the link lasts ZP_OFFER.trialHours; comments only)
 * The price fields are NOT here: they live in shared/zp-access-prices.js, which only the email renderer and the notes page
 * (after the email) import. This module therefore holds no price number, so the landing page and the apply form never import one.
 * Colours and fonts: shared/zp-theme.js (the one owner).
 */

export const ZP_OFFER = Object.freeze({
  trialHours: 24,        // the 24-hour trial (the one owner of this number)
  reminderHoursBefore: 4, // pt880u: the trial-ending email goes this many hours before the trial ends (hour 20 of 24); the email says "about N hours" from this
});

// The offer sentence shown in the apply modal, before the email (Blake t728u: keep only the non-price part).
export function offerLine(o = ZP_OFFER) {
  return `Test it out for ${o.trialHours} hours, see if it's useful to you.`;
}
