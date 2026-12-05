// shared/zp-chat-member.js (t839u; invite-link users added Dec 5 2026, Blake OK 12:17 PM ET, card t842s3962) — the ONE adapter from the
// access checks to the chat gate's MEMBERSHIP_CHECK hook. memberAllowed(request, env) -> { allowed: boolean }. Allowed when EITHER
//   (1) shared/zp-membership.js checkAccess says ok:true, i.e. exactly what the notes gate (functions/api/zp-notes.js) accepts: a verified
//       member token (cookie or Authorization: Bearer; HMAC, expiry, mode, canceled / refunded / revoked status and pwVersion via the member
//       store) or the 24-hour trial token; OR
//   (2) shared/zp-accept-gate.js acceptanceOf says ok:true: a valid invite / acceptance cookie (the ONE check functions/api/zp-library.js uses;
//       the cookie name, token kinds, signature and 24 h expiry are owned there, never retyped here), so an invite-link user gets the chat too.
// Anonymous, forged, expired, wrong-kind, wrong-secret cookies and any throw are a denial. The result carries no reason, token or email.
// Imported only by shared/zp-chat-gate.js (Pages functions); zp-accept-gate.js is already in the functions closure (zp-library); no window globals.
import { checkAccess } from './zp-membership.js';
import { acceptanceOf } from './zp-accept-gate.js';

export async function memberAllowed(request, env) {
  try {
    const r = await checkAccess(request, env);
    if (r && r.ok === true) return { allowed: true };
  } catch (_) {
    // a failing member check does not decide alone: the acceptance cookie below may still allow (the library does the same); no detail kept
  }
  try {
    const a = await acceptanceOf(request, env);
    return { allowed: !!a && a.ok === true };
  } catch (_) {
    return { allowed: false };
  }
}
