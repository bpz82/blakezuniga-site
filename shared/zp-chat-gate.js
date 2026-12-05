// shared/zp-chat-gate.js (t721u) — the access gate for the ZP notes chat. FAIL CLOSED: default deny.
// Allowed only when:
//   (a) env.ZP_CHAT_PREVIEW_OPEN === '1' (a non-secret, preview-only switch; never set it on the real site), OR
//   (b) MEMBERSHIP_CHECK is wired and says allowed.
//
import { memberAllowed } from './zp-chat-member.js';

// MEMBERSHIP HOOK (the one place a membership check plugs in). WIRED (t839u) to shared/zp-chat-member.js memberAllowed, the one adapter over
// shared/zp-membership.js checkAccess (the same member session the notes page uses). Signature:
//   async (request: Request, env: object) => { allowed: boolean }
// A thrown error or any value other than {allowed:true} is a denial.
export const MEMBERSHIP_CHECK = memberAllowed;

// Returns {allowed, reason}. membership is injectable for tests; the default is the hook above.
export async function checkAccess(request, env, membership = MEMBERSHIP_CHECK) {
  if (env && env.ZP_CHAT_PREVIEW_OPEN === '1') return { allowed: true, reason: 'preview-open' };
  if (typeof membership === 'function') {
    try {
      const r = await membership(request, env);
      if (r && r.allowed === true) return { allowed: true, reason: 'member' };
    } catch (_) {
      // a failing membership check denies; the detail is not shown
    }
  }
  return { allowed: false, reason: 'no-access' };
}
