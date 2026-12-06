/*
 * shared/zp-applications.js (Blake Dec 6 2026, "finish and launch ZP"). SERVER-SIDE ONLY. THE ONE application record: what the apply form
 * stores, how it is keyed, how long it lives, and how it moves from 'pending' to 'approved'. functions/api/zp-apply.js writes it;
 * functions/api/zp-approve.js reads and approves it. Nothing else knows the key shape.
 *
 * Store: shared/zp-member-store.js openStore(env) (the ZP_MEMBERS KV). Key: 'app:' + id. ONE TTL (APPLICATIONS.ttlS, 30 days, from createdAt).
 * Record: { v:1, id, name, email, phone, paragraph, consent, createdAt (ISO), status:'pending'|'approved', approvedAt? (ISO) }.
 *   id = 128 random bits, base64url (22 characters). The consent text is the form's own copy (APPLY_COPY.consent: its one owner).
 * FAIL CLOSED: a store that is not durable (the in-memory Map) is refused: { ok:false, error:'store' }. An application kept only in one
 *   isolate's memory would be lost, so it is never accepted silently.
 * APPROVING LOCK: 'approving:<id>' is a short marker (60 s) that stops a double tap sending Email 2 twice. HONEST LIMIT: KV is eventually
 *   consistent and get-then-put is not atomic, so two taps in different edge locations within about a minute can both pass. Single use is
 *   the status check plus this lock, not a transaction.
 */
import { openStore } from './zp-member-store.js';
import { checkEmail } from './zp-email-check.js';
import { b64url } from './zp-crypto.js';
import { APPLY_COPY } from './zp-apply-form.js';

const TTL_DAYS = 30;   // the ONE record lifetime, in days

export const APPLICATIONS = Object.freeze({
  version: 1,
  keyPrefix: 'app:',
  lockPrefix: 'approving:',
  ttlS: TTL_DAYS * 86400, // the record lifetime in seconds (30 days)
  lockS: 60,              // the double-tap lock (KV's minimum expirationTtl)
  idBytes: 16,            // 128 bits
  statuses: Object.freeze({ pending: 'pending', approved: 'approved' }),
});
const ID_RE = /^[A-Za-z0-9_-]{22}$/;
export const applicationIdOk = (id) => typeof id === 'string' && ID_RE.test(id);
export const applicationKey = (id) => APPLICATIONS.keyPrefix + id;
const iso = (now) => new Date(now * 1000).toISOString();

// saveApplication(env, fields, now) -> { ok:true, id } | { ok:false, error:'store' | 'address' | 'fields' }
// fields = the validated values of shared/zp-apply-validate.js: { name, email, phone, paragraph }. now = whole seconds.
export async function saveApplication(env, fields, now) {
  const f = fields && typeof fields === 'object' ? fields : {};
  const c = checkEmail(f.email);
  if (!c.ok) return { ok: false, error: 'address' };
  if (!Number.isInteger(now) || typeof f.name !== 'string' || typeof f.phone !== 'string' || typeof f.paragraph !== 'string') return { ok: false, error: 'fields' };
  try {
    const store = openStore(env);
    if (!store.durable) return { ok: false, error: 'store' };
    const id = b64url(crypto.getRandomValues(new Uint8Array(APPLICATIONS.idBytes)));
    const record = { v: APPLICATIONS.version, id, name: f.name, email: c.email, phone: f.phone, paragraph: f.paragraph, consent: APPLY_COPY.consent, createdAt: iso(now), status: APPLICATIONS.statuses.pending };
    await store.put(applicationKey(id), record, { ttlS: APPLICATIONS.ttlS });
    return { ok: true, id };
  } catch (_) {
    return { ok: false, error: 'store' };
  }
}

// getApplication(env, id) -> the record, or null (bad id, missing, expired, store error)
export async function getApplication(env, id) {
  if (!applicationIdOk(id)) return null;
  try {
    const r = await openStore(env).get(applicationKey(id));
    return r && r.v === APPLICATIONS.version && r.id === id ? r : null;
  } catch (_) {
    return null;
  }
}

// markApproved(env, id, now) -> { ok:true, application } | { ok:false, error:'missing' | 'status' | 'store' }. Only a 'pending' record is approved.
// The record keeps its original expiry: it is re-put with the time left of the 30 days from createdAt.
export async function markApproved(env, id, now) {
  const rec = await getApplication(env, id);
  if (!rec) return { ok: false, error: 'missing' };
  if (rec.status !== APPLICATIONS.statuses.pending) return { ok: false, error: 'status' };
  const left = Math.max(APPLICATIONS.lockS, Math.floor(Date.parse(rec.createdAt) / 1000) + APPLICATIONS.ttlS - now);
  const next = { ...rec, status: APPLICATIONS.statuses.approved, approvedAt: iso(now) };
  try {
    await openStore(env).put(applicationKey(id), next, { ttlS: left });
    return { ok: true, application: next };
  } catch (_) {
    return { ok: false, error: 'store' };
  }
}

// the double-tap lock. takeApproveLock -> true when this call now holds it (nobody held it in the last lockS seconds); false when someone does.
export async function takeApproveLock(env, id, now) {
  const store = openStore(env);
  const k = APPLICATIONS.lockPrefix + id;
  const cur = await store.get(k);
  if (cur && cur.state === 'busy' && Number.isInteger(cur.at) && cur.at > now - APPLICATIONS.lockS) return false;
  await store.put(k, { state: 'busy', at: now }, { ttlS: APPLICATIONS.lockS });
  return true;
}
// a failed send frees the lock at once (the owner may tap again)
export async function freeApproveLock(env, id) {
  await openStore(env).put(APPLICATIONS.lockPrefix + id, { state: 'free', at: 0 }, { ttlS: APPLICATIONS.lockS });
}
