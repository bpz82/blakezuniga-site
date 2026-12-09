/*
 * shared/rate-limit.js (t921u, Vinyl Vault community piece 1). THE ONE owner of the sliding-window limiter and of every limit number
 * the Vault account flow uses. Second use of the idea in shared/ZP's sign-in limiter (zp-signin.js / zp-chat-limits.js), so it is extracted
 * here; the ZP branch can later switch to it (.vv-notes/PROPOSED-zp-signin-rate-limit.diff). Pure ESM (Workers + Node 22): no DOM, no
 * console, no imports, env only through arguments.
 *
 * limiter = createLimiter({ store, now? })
 *   limiter.check(rule, key) -> { allowed, retryAfterSec }   records the hit when allowed (one atomic step in the D1 store)
 *   limiter.peek(rule, key)  -> { allowed, retryAfterSec }   decides without recording
 *   limiter.record(rule, key)                                  records a hit without deciding (failure-only counters)
 *   rule  = one entry of RATE_LIMITS ({ limit, windowMs }); key = any short string (callers pass an HMAC, never an address or an IP)
 * STORES (the pluggable part): { hit(bucket, limit, windowMs, nowMs, mode) -> { allowed, retryAfterSec } }, mode 'check' | 'peek' | 'record'.
 *   createMemoryStore()  per isolate, for tests and local runs: NOT a global quota.
 *   createD1Store(db)    the rate_limits table (migrations/vault/0001_accounts.sql): one row per hit, so the limit is GLOBAL across isolates.
 *                        The check is ONE conditional INSERT ... WHERE (count of live rows) < limit, so two requests at once cannot both pass the last slot.
 * A store that throws makes the limiter throw: the caller (vault-account.js) turns that into a clean 503 (fail closed, never "allow").
 */

const MIN = 60 * 1000;

// ONE frozen config: every limit number of the Vault account flow lives here and nowhere else.
export const RATE_LIMITS = Object.freeze({
  codePerEmail: Object.freeze({ limit: 3, windowMs: 15 * MIN }),     // code requests per email (same as the ZP sign-in links)
  codePerIp: Object.freeze({ limit: 10, windowMs: 15 * MIN }),       // code requests per client IP (same as the ZP sign-in links)
  signupPerIp: Object.freeze({ limit: 5, windowMs: 60 * MIN }),      // new accounts per client IP per hour
  // community (piece 2). Keys are the user id. An account is "new" for its first 24 hours (communityNewAccountMs).
  commentPerHour: Object.freeze({ limit: 10, windowMs: 60 * MIN }),            // comments per user per hour
  commentNewAccount: Object.freeze({ limit: 3, windowMs: 24 * 60 * MIN }),     // comments in an account's first 24 h
  ratingPerHour: Object.freeze({ limit: 120, windowMs: 60 * MIN }),            // ratings (and changes of mind) per user per hour
  reportNewAccount: Object.freeze({ limit: 3, windowMs: 24 * 60 * MIN }),      // reports in an account's first 24 h
  reportPerDay: Object.freeze({ limit: 20, windowMs: 24 * 60 * MIN }),         // reports per user per day once the account is older
  communityNewAccountMs: 24 * 60 * MIN,                                        // how long an account counts as new (also: first-comment hold)
  verifyTriesPerCode: 5,                                             // wrong tries that burn one code (a count, not a time span: the code row holds it)
  maxBuckets: 5000,                                                  // memory store only: most buckets held at once, oldest dropped first
});

const secs = (ms) => Math.max(1, Math.ceil(ms / 1000));

export function createMemoryStore() {
  const buckets = new Map();   // bucket -> ascending hit times (ms)
  return {
    async hit(bucket, limit, windowMs, nowMs, mode = 'check') {
      let arr = buckets.get(bucket);
      if (!arr) { arr = []; buckets.set(bucket, arr); }
      let k = 0;
      while (k < arr.length && arr[k] <= nowMs - windowMs) k++;
      if (k) arr.splice(0, k);
      const allowed = arr.length < limit;
      const retryAfterSec = allowed ? 0 : secs(arr[0] + windowMs - nowMs);
      if (mode === 'record' || (mode === 'check' && allowed)) arr.push(nowMs);
      if (!arr.length) buckets.delete(bucket);
      while (buckets.size > RATE_LIMITS.maxBuckets) buckets.delete(buckets.keys().next().value);
      return { allowed, retryAfterSec };
    },
  };
}

// db: a D1 binding (prepare().bind().run()/first()). Rate-limit rows are counters, not logs: expired rows of the bucket are deleted as it is used.
export function createD1Store(db) {
  return {
    async hit(bucket, limit, windowMs, nowMs, mode = 'check') {
      const since = nowMs - windowMs;
      await db.prepare('DELETE FROM rate_limits WHERE k = ?1 AND at <= ?2').bind(bucket, since).run();
      if (mode === 'record') {
        await db.prepare('INSERT INTO rate_limits (k, at) VALUES (?1, ?2)').bind(bucket, nowMs).run();
        return { allowed: true, retryAfterSec: 0 };
      }
      if (mode === 'check') {
        const r = await db.prepare('INSERT INTO rate_limits (k, at) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM rate_limits WHERE k = ?1 AND at > ?3) < ?4')
          .bind(bucket, nowMs, since, limit).run();
        if (r && r.meta && r.meta.changes > 0) return { allowed: true, retryAfterSec: 0 };
      } else {
        const c = await db.prepare('SELECT COUNT(*) AS n FROM rate_limits WHERE k = ?1 AND at > ?2').bind(bucket, since).first();
        if (!c || c.n < limit) return { allowed: true, retryAfterSec: 0 };
      }
      const o = await db.prepare('SELECT MIN(at) AS first FROM rate_limits WHERE k = ?1 AND at > ?2').bind(bucket, since).first();
      return { allowed: false, retryAfterSec: secs((o && Number.isFinite(o.first) ? o.first : nowMs) + windowMs - nowMs) };
    },
  };
}

export function createLimiter({ store, now = () => Date.now() } = {}) {
  if (!store || typeof store.hit !== 'function') throw new TypeError('rate-limit: a store with hit() is required');
  const run = (mode) => (rule, key) => {
    if (!rule || !Number.isInteger(rule.limit) || !Number.isInteger(rule.windowMs)) throw new TypeError('rate-limit: rule must come from RATE_LIMITS');
    // the bucket is limit/span + key; callers also prefix the key with the rule name, so two rules never share a counter
    return store.hit(rule.limit + '/' + rule.windowMs + ':' + String(key), rule.limit, rule.windowMs, now(), mode);
  };
  return { check: run('check'), peek: run('peek'), record: run('record') };
}
