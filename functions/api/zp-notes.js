/*
 * GET /api/zp-notes (WB-38, preview only). The notes gate: checkAccess FIRST (shared/zp-membership.js: member or trial token from
 * the HttpOnly cookie or 'Authorization: Bearer'); only then the notes. 401 no / bad / expired token, 403 membership canceled /
 * refunded / revoked (KV bound), 503 misconfigured. The notes live only in functions/_lib/zp-notes-data.js (imported only here), so
 * no static file carries them. Works whether or not PAY.enabled (trial tokens keep working when the pay insert is popped out).
 */
import { checkAccess } from '../../shared/zp-membership.js';
import { fail, json, modeInvalid } from '../_lib/zp-pay-wire.js';
import { ZP_NOTES_SAMPLE } from '../_lib/zp-notes-data.js';

export async function onRequestGet({ request, env }) {
  if (modeInvalid(env)) return fail(env, 503);
  const a = await checkAccess(request, env);
  if (!a.ok) return fail(env, a.status);
  return json(env, 200, ZP_NOTES_SAMPLE);
}
