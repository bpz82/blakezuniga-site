/*
 * shared/vault-account.js (t921u, Vinyl Vault community phase 1, piece 1: email-code login + username). THE ONE owner of the Vault account flow:
 * codes, sessions, usernames, the append-only auth_log and the preview outbox. Pure ESM (Workers + Node 22): env only through arguments, never
 * throws to the caller, never logs a value (this file has no console). Storage: Cloudflare D1 (binding VAULT_DB), schema in migrations/vault/0001_accounts.sql.
 * The Pages Functions (functions/api/vault/*.js) are thin wires: HTTP shape in functions/_lib/vault-wire.js, every decision here.
 *
 * Uses: shared/zp-crypto.js (hmacSha256, hex, b64url, timingSafeEqual, randomHex), shared/zp-email-check.js (checkEmail), shared/zp-mail.js (sendMail,
 * the ONE mail path; the Vault sender is ZP_MAIL.senders.vault), shared/rate-limit.js (limits), shared/turnstile.js (bot check).
 *
 * Every operation takes ONE object: { env, ...input, db?, fetchImpl?, now?, store? } and returns { status, body, setCookie?, retryAfterS? }.
 *   env.VAULT_TOKEN_SECRET  32+ chars (Pages secret). Missing/short = every operation answers 503 (fail closed). It keys every hash below.
 *   env.VAULT_DB            the D1 binding (db overrides it for tests).   env.TURNSTILE_SECRET / TURNSTILE_SITEKEY: shared/turnstile.js / returned by me().
 *   env.RESEND_API_KEY      read by shared/zp-mail.js only.
 *   PREVIEW OUTBOX: when env.VAULT_PREVIEW === '1' AND env.VAULT_MAIL_OUTBOX === '1' (BOTH, exactly the string '1') the code mail is NOT sent: it is written to
 *   the D1 table mail_outbox through shared/zp-mail.js (opts.transport, so every address/header check still runs). No HTTP route reads that table; the operator
 *   uses `wrangler d1 execute`. With either flag missing the mail goes to Resend as vault@updates.blakezuniga.com and nothing is written to mail_outbox.
 *   The production Pages project must NOT set VAULT_PREVIEW or VAULT_MAIL_OUTBOX (it also makes the Turnstile TEST secret acceptable: shared/turnstile.js).
 *
 * WHAT IS STORED: codes only as HMAC(secret, email_hash|code); sessions only as HMAC(secret, id) (the cookie holds the id); auth_log only email/IP hashes.
 * Rotating VAULT_TOKEN_SECRET therefore signs everybody out and invalidates pending codes (users and usernames are untouched).
 */
import { b64url, hex, hmacSha256, randomHex, timingSafeEqual } from './zp-crypto.js';
import { checkEmail } from './zp-email-check.js';
import { sendMail } from './zp-mail.js';
import { RATE_LIMITS, createD1Store, createLimiter } from './rate-limit.js';
import { verifyTurnstile } from './turnstile.js';

export const VAULT = Object.freeze({
  envSecretName: 'VAULT_TOKEN_SECRET',
  envDbName: 'VAULT_DB',
  envSiteKeyName: 'TURNSTILE_SITEKEY',
  envPreviewFlag: 'VAULT_PREVIEW',
  envOutboxFlag: 'VAULT_MAIL_OUTBOX',
  secretMinChars: 32,
  codeDigits: 6,
  codeTtlMs: 10 * 60 * 1000,
  sessionMaxAgeS: 60 * 24 * 60 * 60,         // 60 days
  cookieName: 'vv_session',
  mailSender: 'vault',                       // a key of ZP_MAIL.senders
  mailSubject: 'Your Vinyl Vault code',
  usernameMin: 3,
  usernameMax: 20,
  emailMaxChars: 254,
  bodyMaxBytes: 2048,                        // read by the wire
});

// ONE frozen reserved list (lower-case).
export const RESERVED_USERNAMES = Object.freeze(['blake', 'blakezuniga', 'admin', 'api', 'vault', 'zp', 'zuniga', 'support', 'help', 'root', 'mod', 'me', 'r', 'login', 'signin', 'signup', 'settings']);

// the ONE copy of every server sentence
export const COPY = Object.freeze({
  neutral: 'If that email can sign in, a code is on its way.',
  badRequest: 'Please check that and try again.',
  badCode: "That code didn't work. Check it or ask for a new one.",
  tooMany: 'Too many tries. Please wait a while and try again.',
  humanFailed: 'Please complete the check and try again.',
  unavailable: 'Sign-in is unavailable right now. Please try again later.',
  notSignedIn: 'Please sign in first.',
  badUsername: 'Use 3 to 20 letters, numbers, dots or underscores.',
  nameTaken: 'That name is taken. Try another.',
  nameHave: 'This account already has a name.',
  usernameTaken: 'That username is taken. Pick a different one.',   // t984u (Blake 8:51 PM Dec 10): reserved or taken, without saying why
});

const res = (status, body, extra = {}) => ({ status, body, ...extra });
const unavailable = () => res(503, { ok: false, message: COPY.unavailable });
const badRequest = () => res(400, { ok: false, message: COPY.badRequest });

export const outboxEnabled = (env) => !!env && typeof env === 'object' && env[VAULT.envPreviewFlag] === '1' && env[VAULT.envOutboxFlag] === '1';

// ---- pure helpers (exported for the checks and the wire) ----
export function normalizeUsername(raw) {
  if (typeof raw !== 'string') return { ok: false, reason: 'shape' };
  const u = raw.trim().toLowerCase();
  if (u.length < VAULT.usernameMin || u.length > VAULT.usernameMax || !/^[a-z0-9_.]+$/.test(u)) return { ok: false, reason: 'shape' };
  if (RESERVED_USERNAMES.includes(u)) return { ok: false, reason: 'reserved' };
  return { ok: true, username: u };
}
export const sessionFromCookie = (header) => {
  if (typeof header !== 'string') return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === VAULT.cookieName) {
      const v = part.slice(i + 1).trim();
      return /^[A-Za-z0-9_-]{43}$/.test(v) ? v : null;
    }
  }
  return null;
};
const cookieFor = (id, maxAgeS) => VAULT.cookieName + '=' + id + '; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=' + maxAgeS;
export const isUnique = (e) => /UNIQUE constraint failed/i.test(String((e && e.message) || e));

// uniform 6 digits (rejection sampling: no modulo bias)
function randomCode() {
  const range = 10 ** VAULT.codeDigits, max = Math.floor(0x100000000 / range) * range, b = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(b);
    if (b[0] < max) return String(b[0] % range).padStart(VAULT.codeDigits, '0');
  }
}
const newSessionId = () => { const b = new Uint8Array(32); crypto.getRandomValues(b); return b64url(b); };

// ---- context: secret + db + clock, or null (fail closed) ----
function ctxOf(a) {
  const env = a && a.env && typeof a.env === 'object' ? a.env : null;
  const secret = env ? env[VAULT.envSecretName] : undefined;
  if (typeof secret !== 'string' || secret.length < VAULT.secretMinChars) return null;
  const db = a.db || env[VAULT.envDbName];
  if (!db || typeof db.prepare !== 'function') return null;
  const now = typeof a.now === 'function' ? a.now : () => Date.now();
  const limiter = createLimiter({ store: a.store || createD1Store(db), now });
  return { env, secret, db, now, limiter, fetchImpl: a.fetchImpl };
}
const usernameRefusal = (why) => res(why === 'taken' ? 409 : 400, { ok: false, field: 'username', reason: why, message: why === 'taken' ? COPY.usernameTaken : COPY.badUsername });
const keyed = async (c, tag, value) => hex(await hmacSha256(c.secret, tag + '|' + value));
const emailHashOf = (c, email) => keyed(c, 'vv-email', email);
const sessionHashOf = (c, id) => keyed(c, 'vv-session', id);

// APPEND-ONLY: the only statement against auth_log in this module is this INSERT. A failure to log never breaks the request.
async function logEvent(c, event, f = {}) {
  try {
    await c.db.prepare('INSERT INTO auth_log (at, event, email_hash, user_id, ip_hash, detail) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
      .bind(c.now(), event, f.emailHash || null, f.userId || null, f.ipHash || null, f.detail || null).run();
  } catch (_) { /* logging must never break a request */ }
}

const userBySession = async (c, id) => c.db.prepare(
  'SELECT u.id AS id, u.username AS username, u.role AS role, u.created_at AS createdAt FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id_hash = ?1 AND s.expires_at > ?2',
).bind(await sessionHashOf(c, id), c.now()).first();

// THE one session lookup for every Vault module (shared/vault-community.js uses it; nothing else reads cookies or sessions):
// { c: null } when the service is unusable (no secret / no DB), else { c, user } where user = { id, username, role, createdAt } | null (no / unknown / expired session).
// c is the module context ({ db, now, limiter, secret, env }); a D1 failure throws, so callers keep their own try/catch -> 503.
export async function sessionUser(a = {}) {
  const c = ctxOf(a);
  if (!c) return { c: null, user: null };
  const user = typeof a.session === 'string' && a.session ? await userBySession(c, a.session) : null;
  return { c, user: user || null };
}

// ---------------- requestCode {email, username?, turnstileToken} ----------------
export async function requestCode(a = {}) {
  try {
    const c = ctxOf(a);
    if (!c) return unavailable();
    if (typeof a.email !== 'string' || a.email.length > VAULT.emailMaxChars) return badRequest();
    const ce = checkEmail(a.email);
    if (!ce.ok) return res(400, { ok: false, message: COPY.badRequest, ...(ce.suggestion ? { suggestion: ce.suggestion } : {}) });
    const email = ce.email.toLowerCase();
    let wanted = null;
    if (a.username !== undefined && a.username !== null && a.username !== '') {
      const u = normalizeUsername(a.username);
      // t984u (Blake 8:51 PM Dec 10): the optional sign-up name is checked BEFORE Turnstile, the rate limit and any mail, so a
      // refused name never uses up the human check or sends a code. The answer names the username field; nothing is sent until the
      // person fixes or clears the field (clearing is allowed: the field is optional).
      if (!u.ok) return usernameRefusal(u.reason === 'reserved' ? 'taken' : 'format');
      const holder = await c.db.prepare('SELECT email FROM users WHERE username = ?1').bind(u.username).first();
      if (holder) return usernameRefusal('taken');   // same answer whoever holds it (no email-username association leak); the holder can clear the optional field
      wanted = u.username;
    }
    const ip = typeof a.ip === 'string' && a.ip ? a.ip : 'unknown';
    const [emailHash, ipHash] = [await emailHashOf(c, email), await keyed(c, 'vv-ip', ip)];
    const who = { emailHash, ipHash };

    const t = await verifyTurnstile({ token: a.turnstileToken, ip, env: c.env, fetchImpl: c.fetchImpl });
    if (!t.ok) {
      if (t.reason === 'unavailable' || t.reason === 'secret_missing' || t.reason === 'test_secret') { await logEvent(c, 'turnstile_unavailable', { ...who, detail: t.reason }); return unavailable(); }
      await logEvent(c, 'turnstile_failed', { ...who, detail: t.reason });
      return res(403, { ok: false, message: COPY.humanFailed });
    }

    const blocked = [await c.limiter.check(RATE_LIMITS.codePerEmail, 'codeEmail:' + emailHash), await c.limiter.check(RATE_LIMITS.codePerIp, 'codeIp:' + ipHash)].find((d) => !d.allowed);
    if (blocked) {
      await logEvent(c, 'code_rate_limited', who);
      return res(429, { ok: false, message: COPY.tooMany }, { retryAfterS: blocked.retryAfterSec });
    }

    // the same work for a known and an unknown email: a code is made, stored as an HMAC, and mailed
    const code = randomCode();
    const codeHmac = await keyed(c, 'vv-code', emailHash + '|' + code);
    const nowMs = c.now();
    await c.db.prepare('UPDATE login_codes SET superseded_at = ?1 WHERE email_hash = ?2 AND used_at IS NULL AND superseded_at IS NULL').bind(nowMs, emailHash).run();
    await c.db.prepare('INSERT INTO login_codes (email_hash, code_hmac, username_wanted, created_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(emailHash, codeHmac, wanted, nowMs, nowMs + VAULT.codeTtlMs).run();
    await logEvent(c, 'code_requested', who);

    const minutes = VAULT.codeTtlMs / 60000;
    const text = 'Your Vinyl Vault code is ' + code + '. It works for ' + minutes + ' minutes. If you did not ask for it, you can ignore this email.';
    const html = '<p>Your Vinyl Vault code is <strong>' + code + '</strong>.</p><p>It works for ' + minutes + " minutes. If you did not ask for it, you can ignore this email.</p>";
    const viaOutbox = outboxEnabled(c.env);
    const transport = viaOutbox
      ? async (m) => { await c.db.prepare('INSERT INTO mail_outbox (to_addr, subject, body, at) VALUES (?1, ?2, ?3, ?4)').bind(m.to, m.subject, m.text || m.html, c.now()).run(); return { ok: true }; }
      : undefined;
    const sent = await sendMail({ to: [email], subject: VAULT.mailSubject, html, text, idempotencyKey: 'vv-code-' + randomHex(12) }, c.env,
      { sender: VAULT.mailSender, ...(transport ? { transport } : {}), ...(c.fetchImpl ? { fetchImpl: c.fetchImpl } : {}) });
    if (!sent.ok) { await logEvent(c, 'code_send_failed', { ...who, detail: sent.error }); return unavailable(); }
    await logEvent(c, 'code_sent', { ...who, detail: viaOutbox ? 'outbox' : 'provider' });
    return res(200, { ok: true, message: COPY.neutral });
  } catch (_) {
    return unavailable();
  }
}

// ---------------- verifyCode {email, code} ----------------
export async function verifyCode(a = {}) {
  try {
    const c = ctxOf(a);
    if (!c) return unavailable();
    if (typeof a.email !== 'string' || a.email.length > VAULT.emailMaxChars || typeof a.code !== 'string' || !/^[0-9]{6}$/.test(a.code)) return badRequest();
    const ce = checkEmail(a.email);
    if (!ce.ok) return badRequest();
    const email = ce.email.toLowerCase();
    const ip = typeof a.ip === 'string' && a.ip ? a.ip : 'unknown';
    const emailHash = await emailHashOf(c, email);
    const who = { emailHash, ipHash: await keyed(c, 'vv-ip', ip) };
    const nowMs = c.now();
    const bad = async (detail) => { await logEvent(c, 'verify_fail', { ...who, detail }); return res(400, { ok: false, message: COPY.badCode }); };

    const row = await c.db.prepare(
      'SELECT id, code_hmac, username_wanted FROM login_codes WHERE email_hash = ?1 AND used_at IS NULL AND superseded_at IS NULL AND expires_at > ?2 AND tries < ?3 ORDER BY id DESC LIMIT 1',
    ).bind(emailHash, nowMs, RATE_LIMITS.verifyTriesPerCode).first();
    if (!row) return bad('no_code');
    // the try is charged BEFORE the compare (and only one request can take each slot), so parallel guesses cannot exceed the tries
    const took = await c.db.prepare('UPDATE login_codes SET tries = tries + 1 WHERE id = ?1 AND used_at IS NULL AND tries < ?2').bind(row.id, RATE_LIMITS.verifyTriesPerCode).run();
    if (!took.meta || took.meta.changes !== 1) return bad('no_code');
    const mine = await hmacSha256(c.secret, 'vv-code|' + emailHash + '|' + a.code);
    const theirs = new Uint8Array(32);
    const stored = String(row.code_hmac);
    for (let i = 0; i < 32; i++) theirs[i] = parseInt(stored.slice(i * 2, i * 2 + 2), 16) || 0;
    if (!timingSafeEqual(mine, theirs)) return bad('wrong_code');

    let user = await c.db.prepare('SELECT id, username FROM users WHERE email = ?1').bind(email).first();
    if (!user) {
      const lim = await c.limiter.check(RATE_LIMITS.signupPerIp, 'signupIp:' + who.ipHash);
      if (!lim.allowed) { await logEvent(c, 'signup_rate_limited', who); return res(429, { ok: false, message: COPY.tooMany }, { retryAfterS: lim.retryAfterSec }); }
    }
    const used = await c.db.prepare('UPDATE login_codes SET used_at = ?1 WHERE id = ?2 AND used_at IS NULL').bind(nowMs, row.id).run();
    if (!used.meta || used.meta.changes !== 1) return bad('already_used');

    let created = false;
    if (!user) {
      const id = 'usr_' + randomHex(16);
      try {
        await c.db.prepare('INSERT INTO users (id, email, role, created_at) VALUES (?1, ?2, ?3, ?4)').bind(id, email, 'member', nowMs).run();
        user = { id, username: null };
        created = true;
        await logEvent(c, 'user_created', { ...who, userId: id });
      } catch (e) {
        if (!isUnique(e)) throw e;   // two sign-ins at once for a new email: one creates, the other signs in to it
        user = await c.db.prepare('SELECT id, username FROM users WHERE email = ?1').bind(email).first();
        if (!user) throw e;
      }
    }
    // a name typed at sign-up is claimed only now that the email is proven; a lost race / bad name just leaves the user to pick one
    let usernameProblem = null;   // t984u: why the wanted name was not claimed ('taken' | 'format'), told on the pick-a-username step
    if (!user.username && row.username_wanted) {
      const u = normalizeUsername(row.username_wanted);
      if (u.ok) {
        try {
          const r = await c.db.prepare('UPDATE users SET username = ?1 WHERE id = ?2 AND username IS NULL').bind(u.username, user.id).run();
          if (r.meta && r.meta.changes === 1) { user = { ...user, username: u.username }; await logEvent(c, 'username_claimed', { ...who, userId: user.id, detail: 'signup' }); }
          else {
            // t984u review r2: 0 rows can also mean THIS account got a name meanwhile (another session); re-read before calling it taken
            const again = await c.db.prepare('SELECT username FROM users WHERE id = ?1').bind(user.id).first();
            if (again && again.username) user = { ...user, username: again.username };
            else usernameProblem = 'taken';
          }
        } catch (e) { if (!isUnique(e)) throw e; usernameProblem = 'taken'; }
      } else usernameProblem = u.reason === 'reserved' ? 'taken' : 'format';
      if (!user.username && !usernameProblem) usernameProblem = 'taken';   // the UPDATE matched no row: the name was taken meanwhile
    }

    const sid = newSessionId();
    await c.db.prepare('INSERT INTO sessions (id_hash, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)')
      .bind(await sessionHashOf(c, sid), user.id, nowMs, nowMs + VAULT.sessionMaxAgeS * 1000).run();
    await logEvent(c, 'verify_ok', { ...who, userId: user.id, detail: created ? 'new' : 'existing' });
    try {   // housekeeping (sessions and codes are not logs): drop what has expired
      await c.db.prepare('DELETE FROM sessions WHERE expires_at <= ?1').bind(nowMs).run();
      await c.db.prepare('DELETE FROM login_codes WHERE expires_at <= ?1').bind(nowMs - 24 * 60 * 60 * 1000).run();
    } catch (_) { /* best effort */ }
    return res(200, { ok: true, signedIn: true, username: user.username || null, needsUsername: !user.username, created, ...(usernameProblem && !user.username ? { usernameProblem, usernameMessage: usernameProblem === 'taken' ? COPY.usernameTaken : COPY.badUsername } : {}) },
      { setCookie: cookieFor(sid, VAULT.sessionMaxAgeS) });
  } catch (_) {
    return unavailable();
  }
}

// ---------------- claimUsername {session, username} ----------------
export async function claimUsername(a = {}) {
  try {
    const c = ctxOf(a);
    if (!c) return unavailable();
    if (typeof a.session !== 'string' || !a.session) return res(401, { ok: false, message: COPY.notSignedIn });
    const user = await userBySession(c, a.session);
    if (!user) return res(401, { ok: false, message: COPY.notSignedIn });
    const u = normalizeUsername(a.username);
    if (!u.ok) return u.reason === 'reserved' ? res(409, { ok: false, field: 'username', reason: 'taken', message: COPY.usernameTaken }) : res(400, { ok: false, field: 'username', reason: 'format', message: COPY.badUsername });
    try {
      // the UNIQUE constraint on users.username is the authority: of two simultaneous claims exactly one succeeds
      const r = await c.db.prepare('UPDATE users SET username = ?1 WHERE id = ?2 AND username IS NULL').bind(u.username, user.id).run();
      if (!r.meta || r.meta.changes !== 1) return res(409, { ok: false, message: COPY.nameHave });   // unchanged: the account already has a name
    } catch (e) {
      if (isUnique(e)) { await logEvent(c, 'username_taken', { userId: user.id }); return res(409, { ok: false, field: 'username', reason: 'taken', message: COPY.usernameTaken }); }
      throw e;
    }
    await logEvent(c, 'username_claimed', { userId: user.id, detail: 'claim' });
    return res(200, { ok: true, signedIn: true, username: u.username });
  } catch (_) {
    return unavailable();
  }
}

// ---------------- me {session} ----------------
// 200 {ok, signedIn, username, sitekey}. A 503 (no secret / no DB / DB down) means "the service is not usable": the client then shows nothing new.
export async function me(a = {}) {
  try {
    const c = ctxOf(a);
    if (!c) return unavailable();
    const sitekey = typeof c.env[VAULT.envSiteKeyName] === 'string' ? c.env[VAULT.envSiteKeyName] : '';
    let user = null;
    if (typeof a.session === 'string' && a.session) user = await userBySession(c, a.session);
    else await c.db.prepare('SELECT 1 AS ok').first();   // a cheap "is the database there" ping, so a dead D1 answers 503 even without a session
    return res(200, { ok: true, signedIn: !!user, username: user && user.username ? user.username : null, sitekey });
  } catch (_) {
    return unavailable();
  }
}

// ---------------- logout {session} ----------------
export async function logout(a = {}) {
  try {
    const c = ctxOf(a);
    if (!c) return unavailable();
    if (typeof a.session === 'string' && a.session) {
      const h = await sessionHashOf(c, a.session);
      const user = await c.db.prepare('SELECT user_id FROM sessions WHERE id_hash = ?1').bind(h).first();
      await c.db.prepare('DELETE FROM sessions WHERE id_hash = ?1').bind(h).run();
      if (user) await logEvent(c, 'logout', { userId: user.user_id });
    }
    return res(200, { ok: true, signedIn: false }, { setCookie: cookieFor('', 0) });
  } catch (_) {
    return unavailable();
  }
}
