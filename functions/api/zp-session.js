/*
 * GET /api/zp-session (WB-38, preview only). For the UI: {member:false} or {member:true, kind, plan, expiresAt, master}. Never returns the
 * token (it stays in the HttpOnly cookie). Same check as the notes gate (shared/zp-membership.js checkAccess).
 */
import { checkAccess } from '../../shared/zp-membership.js';
import { isMasterAccess } from '../../shared/zp-master.js';
import { fail, json, modeInvalid } from '../_lib/zp-pay-wire.js';

export async function onRequestGet({ request, env }) {
  if (modeInvalid(env)) return fail(env, 503);
  const a = await checkAccess(request, env);
  return json(env, 200, a.ok ? { member: true, kind: a.kind, plan: a.plan, expiresAt: a.expiresAt, master: isMasterAccess(a) } : { member: false });
}
