// shared/zp-chat-member.js (t839u) — the ONE adapter from the membership check to the chat gate's MEMBERSHIP_CHECK hook.
// memberAllowed(request, env) -> { allowed: boolean }. Allowed only when shared/zp-membership.js checkAccess says ok:true, i.e. exactly
// what the notes gate (functions/api/zp-notes.js) accepts: a verified member token (cookie or Authorization: Bearer; HMAC, expiry, mode,
// canceled / refunded / revoked status and pwVersion via the member store) or the 24-hour trial token. Anything else, and any throw, is a
// denial. The result carries no reason, token or email. Imported only by shared/zp-chat-gate.js (Pages functions); no window globals.
import { checkAccess } from './zp-membership.js';

export async function memberAllowed(request, env) {
  try {
    const r = await checkAccess(request, env);
    return { allowed: !!r && r.ok === true };
  } catch (_) {
    return { allowed: false };
  }
}
