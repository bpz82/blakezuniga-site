/*
 * shared/zp-member-store.js (WB-38, preview only; t789u-t793u accounts). OWNS the membership + account record store. One interface:
 *   const store = openStore(env); await store.get(key) -> object|null; await store.put(key, object, { ttlS? }); await store.has(key) -> bool;
 *   store.durable -> true only when backed by KV.
 * Backing: the Workers KV namespace bound as env.ZP_MEMBERS (config ENV_NAMES.membersKv) when present; otherwise an in-memory Map that
 * lives only as long as one isolate. The Map is NOT durable (lost on redeploy / isolate recycle, not shared between isolates or
 * edge locations): fine for the mock / preview flow, NOT for real members, passwords or single-use marks. Bind a KV namespace before going real.
 * Keys (the membership ones are written by functions/api/zp-webhook.js; the account ones by shared/zp-signin.js):
 *   cus:<customer id>  {plan, email, status, createdAt, lastEventId, sessionId, mode}   (the record the notes gate reads; the ONE source of "is a paid member")
 *   cs:<session id>    same record, keyed by the Checkout Session
 *   evt:<event id>     {at}  idempotency marker: an event id is applied once
 *   em:<email>         {customerId}  t789u: the paid-member INDEX (normalised email -> customer id). Written by linkPayment() below (via applyMembership: the webhook AND the claim)
 *                      in the same pass that writes cus: / cs:. Never holds a password.
 *   acct:<email>       t793u: THE ACCOUNT, keyed by the normalised EMAIL: {email, approvedAt?, approvedKind?, name?, pw?, pwVersion, customerId?, plan?}
 *                      pw = {alg:'pbkdf2-sha256', iter, salt, hash, setAt} (shared/zp-password.js). The webhook NEVER touches pw / pwVersion.
 *   ph:<email hash>    {at}  "this approved email has a password" marker, keyed by the token's 16-hex email hash (the notes page knows only the hash)
 *   used:<jti>         {at}  single-use mark of a sign-in link, written with a TTL = the token life
 *   rl:<kind>:<hash>   t797s: sign-in / link rate-limit counters {t:[ms]}, ttlS = the window (rateStore below); durable stores only
 * ttlS: KV expirationTtl (KV needs >= 60 s); the memory store enforces the expiry itself. NOT ATOMIC: get-then-put can race (KV is eventually consistent).
 */
import { ENV_NAMES } from './zp-pay-config.js';

const memory = new Map();
const memoryExp = new Map();   // key -> epoch ms after which the memory entry is gone

// ONE normaliser for every email key and for the token's email hash (zp-access-token.js emailHash): trimmed, lower case
export const normEmail = (email) => String(email === undefined || email === null ? '' : email).trim().toLowerCase();

export const acctKey = (email) => 'acct:' + normEmail(email);
export const emKey = (email) => 'em:' + normEmail(email);
export const phKey = (hash) => 'ph:' + hash;
export const usedKey = (jti) => 'used:' + jti;

function kvStore(kv) {
  return {
    durable: true,
    async get(key) {
      const v = await kv.get(key);
      if (v == null) return null;
      try { return JSON.parse(v); } catch (_) { return null; }
    },
    async put(key, value, opts) {
      const ttl = opts && Number.isFinite(opts.ttlS) ? { expirationTtl: Math.max(60, Math.ceil(opts.ttlS)) } : undefined;
      if (ttl) await kv.put(key, JSON.stringify(value), ttl); else await kv.put(key, JSON.stringify(value));
    },
    async has(key) { return (await kv.get(key)) != null; },
  };
}

const live = (key) => {
  if (!memory.has(key)) return false;
  const e = memoryExp.get(key);
  if (e !== undefined && Date.now() >= e) { memory.delete(key); memoryExp.delete(key); return false; }
  return true;
};

const memoryStore = {
  durable: false,
  async get(key) { return live(key) ? JSON.parse(memory.get(key)) : null; },
  async put(key, value, opts) {
    memory.set(key, JSON.stringify(value));
    if (opts && Number.isFinite(opts.ttlS)) memoryExp.set(key, Date.now() + opts.ttlS * 1000); else memoryExp.delete(key);
  },
  async has(key) { return live(key); },
};

export function openStore(env) {
  const kv = env && env[ENV_NAMES.membersKv];
  return kv && typeof kv.get === 'function' && typeof kv.put === 'function' ? kvStore(kv) : memoryStore;
}

// ---- rate-limit counters (t797s) ----
// rateStore(store, kind, { limit, windowMs }) -> the { check, peek, record } hook shared/zp-chat-limits.js createLimiter takes as limits.store (ONE limiter,
// no second implementation). Counters live in the SAME store as the accounts: key rl:<kind>:<sha-256(key) first 16 hex> (the caller's key is already an email
// hash or an IP; neither is stored raw), value {t:[hit times in ms]}, ttlS = the window. Only meaningful when store.durable; shared/zp-signin.js
// uses the in-memory limiter otherwise. HONEST LIMIT: KV is eventually consistent and get-then-put is not atomic, so concurrent requests and other
// edge locations can undercount: this is a durable brake that survives a redeploy, not a perfect global quota.
const hex16 = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
export const rlKey = async (kind, key) => 'rl:' + kind + ':' + (await hex16(String(key || 'unknown').slice(0, 64)));
export function rateStore(store, kind, { limit, windowMs }) {
  const load = async (k, now) => {
    const rec = await store.get(k);
    return (rec && Array.isArray(rec.t) ? rec.t.filter((x) => Number.isFinite(x) && x > now - windowMs) : []);
  };
  const save = (k, t) => store.put(k, { t }, { ttlS: windowMs / 1000 });
  const decide = async (key, now, write) => {
    const k = await rlKey(kind, key);
    const t = await load(k, now);
    if (t.length >= limit) return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((t[0] + windowMs - now) / 1000)), reason: 'minute' };
    if (write) await save(k, [...t, now].slice(-limit));
    return { allowed: true, retryAfterSec: 0, reason: 'ok' };
  };
  return {
    check: (key, now) => decide(key, now, true),
    peek: (key, now) => decide(key, now, false),
    async record(key, now) { const k = await rlKey(kind, key); await save(k, [...(await load(k, now)), now].slice(-limit)); },
  };
}

// ---- accounts ----
export const getAccount = (store, email) => store.get(acctKey(email));
export const putAccount = (store, email, acct) => store.put(acctKey(email), { ...acct, email: normEmail(email) });

// memberOf(store, email) -> { active, customerId, plan, status }. ONLY a cus: record with status 'active' counts (canceled / refunded /
// revoked / past_due / unknown = not a member). The cus: record is the one source of the status; acct: only caches the plan.
export async function memberOf(store, email) {
  const none = { active: false, customerId: null, plan: null, status: null };
  const idx = await store.get(emKey(email));
  if (!idx || typeof idx.customerId !== 'string' || !idx.customerId) return none;
  const rec = await store.get('cus:' + idx.customerId);
  if (!rec) return { ...none, customerId: idx.customerId };
  return { active: rec.status === 'active', customerId: idx.customerId, plan: rec.plan || null, status: rec.status || null };
}

// t925u (H3): the ONE line shown / returned when a payment is refused because the email already belongs to an ACTIVE member (monthly or lifetime)
export const ALREADY_MEMBER_COPY = 'You’re already a member, so we won’t start a second payment. Sign in below to open the notes. Changing from Monthly to Lifetime isn’t available yet.';

// t925u (H3): does this email already belong to an ACTIVE member? (the guard of /api/zp-pay and /api/zp-checkout; a store error propagates: fail closed)
export async function isActiveMember(env, email) {
  const e = normEmail(email);
  return !!e && (await memberOf(openStore(env), e)).active;
}

// t925u: THE ONE membership record shape (webhook event AND claim both build it here). keys = cus:<customer> (when known) + cs:<session>.
// applicantEmail (H1): the email the pay link was issued to (metadata[applicant_email] set by /api/zp-pay); linked to the same customer as the Checkout email.
export function membershipOf({ sessionId, customer, plan, email, applicantEmail, createdMs } = {}) {
  const keys = [typeof customer === 'string' && customer ? 'cus:' + customer : null, 'cs:' + sessionId].filter(Boolean);
  const ae = typeof applicantEmail === 'string' ? normEmail(applicantEmail) : '';
  return { key: keys[0], keys, record: { plan, email: email || null, status: 'active', createdAt: typeof createdMs === 'number' ? createdMs : null, sessionId }, ...(ae ? { applicantEmail: ae } : {}) };
}

// every distinct normalised email a payment belongs to: the Checkout email, then the applicant email (H1)
export function emailsOf(m) {
  const out = [];
  for (const e of [m && m.record && m.record.email, m && m.applicantEmail]) {
    const n = typeof e === 'string' ? normEmail(e) : '';
    if (n && !out.includes(n)) out.push(n);
  }
  return out;
}

// linkPayment(store, m): called in the same pass that writes cus: / cs:. m = eventToMembership() / membershipOf() result {keys, record, applicantEmail?}.
// Only a record that carries an email (Checkout or applicant) AND a cus: key (checkout.session.completed / async_payment_succeeded / the claim) writes the
// index and links the account; later events (invoice.paid, canceled, refunded) have no email and only change the cus: record. The account's pw,
// pwVersion, approval fields are copied through untouched (paying later keeps the same password). -> null | { secondActive }: secondActive is true when
// one of the emails was already linked to ANOTHER customer whose cus: record is active (a second paid customer for the same person).
export async function linkPayment(store, m) {
  const emails = emailsOf(m);
  const cus = m && Array.isArray(m.keys) ? m.keys.find((k) => typeof k === 'string' && k.startsWith('cus:')) : null;
  if (!emails.length || !cus) return null;
  const customerId = cus.slice('cus:'.length);
  let secondActive = false;
  for (const email of emails) {
    const old = await store.get(emKey(email));
    if (old && typeof old.customerId === 'string' && old.customerId && old.customerId !== customerId) {
      const rec = await store.get('cus:' + old.customerId);
      if (rec && rec.status === 'active') secondActive = true;
    }
    await store.put(emKey(email), { customerId });
    const prev = (await getAccount(store, email)) || { pwVersion: 0 };
    await putAccount(store, email, { ...prev, customerId, ...(m.record.plan ? { plan: m.record.plan } : {}) });
  }
  return { secondActive };
}

// applyMembership(store, m, { mode, eventId?, created, noRevive?, alwaysLink? }) -> { applied, secondActive }. THE ONE writer of cus: / cs: + the links, used by the
// webhook AND by the claim (t925u M1; the claim passes noRevive + alwaysLink). ORDER (F4): a key whose record carries a NEWER lastEventCreated is skipped
// (created = event.created, or the session's created for the claim; the same second = applied). noRevive: a key whose record already has a status other than
// 'active' is never reactivated. The links are written when the cus: record was applied, or (alwaysLink, the claim) when it was skipped but is active.
export async function applyMembership(store, m, { mode, eventId, created = null, noRevive = false, alwaysLink = false } = {}) {
  let applied = 0, cusApplied = false;
  for (const k of m.keys) {
    const prev = (await store.get(k)) || {};
    if (Number.isInteger(prev.lastEventCreated) && (created === null || created < prev.lastEventCreated)) continue;   // out of order / undated
    if (noRevive && typeof prev.status === 'string' && prev.status !== 'active') continue;
    await store.put(k, { ...prev, ...m.record, mode, ...(eventId ? { lastEventId: eventId } : {}), ...(created !== null ? { lastEventCreated: created } : {}) });
    applied++;
    if (k.startsWith('cus:')) cusApplied = true;
  }
  let link = cusApplied;   // the links follow the CUSTOMER record: a cs: key alone (an older session) never repoints em: at a customer whose record was skipped
  if (!link && alwaysLink) {   // the claim after the webhook / a newer event: link only while that customer is ACTIVE (never repoint em: at a canceled / refunded customer)
    const ck = m.keys.find((k) => k.startsWith('cus:'));
    const rec = ck ? await store.get(ck) : null;
    link = !!rec && rec.status === 'active';
  }
  const linked = link ? await linkPayment(store, m) : null;
  return { applied, secondActive: !!(linked && linked.secondActive) };
}
