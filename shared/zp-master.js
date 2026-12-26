// shared/zp-master.js — the ONE master-account rule for the signed-in ZP member session.
import { checkAccess } from './zp-membership.js';
import { normEmail } from './zp-member-store.js';

export const MASTER_EMAIL = 'bpzuniga82@gmail.com';
export const isMasterEmail = (email) => normEmail(email) === MASTER_EMAIL;
export const isMasterAccess = (access) => Boolean(access && access.ok && access.kind === 'member' && isMasterEmail(access.email));

// Any absent, invalid, non-member, non-master, or failed access check is not master.
export async function masterAccess(request, env) {
  const access = await checkAccess(request, env);
  return isMasterAccess(access) ? access : null;
}
