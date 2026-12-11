// t921u-vault-login (Blake GO 10:13 PM ET Dec 8 2026: Vinyl Vault community, phase 1 piece 1: email-code login + username).
// Runs: Node 22+, no browser, no deps. Runtime ~2 s. Exit 0 = PASS, 1 = FAIL. BEHAVIOUR, not spelling: it runs the real shared/vault-account.js,
// shared/rate-limit.js, shared/turnstile.js and shared/zp-mail.js against a D1 stand-in on node:sqlite (checks/lib/t921u-d1-shim.mjs) with the REAL
// migrations/vault/0001_accounts.sql applied, an injected fetch (Turnstile + Resend) and an injected clock; and the real Pages Functions with Request objects.
// Protects: neutral reply for known/unknown email; code stored only as HMAC; 10 min expiry; 5 wrong tries burn a code; single use; newer code supersedes;
// 3/email + 10/IP per 15 min and 5 sign-ups/IP/hour (429 + Retry-After); Turnstile fail 403 and missing secret fails closed; missing/short VAULT_TOKEN_SECRET
// 503; session cookie flags + only a hash stored; logout kills the session; username rules, reserved list, case-insensitive uniqueness incl. a race;
// auth_log append-only (module text + database triggers + row count only grows, hashes only); preview outbox only with BOTH flags; Resend sent as the Vault
// sender and the code in no log line; ZP callers of zp-mail.js byte-for-byte unchanged (compared with the adopted f888d50 copy); Functions reject cross-origin
// POST, wrong content type, oversized body, and answer a clean 503 on a D1 outage.
// Evidence (new check: FAIL before, PASS after): checks/logs/t921u-vault-login-before.log (pristine export of 9c3ebd3, exit 1),
//   checks/logs/t921u-vault-login-after.log (this commit, exit 0).
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const finish = () => { console.log(fails ? `FAIL t921u-vault-login (${fails} failing)` : 'PASS t921u-vault-login'); process.exit(fails ? 1 : 0); };
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

// ---- load the real modules (a missing file is a FAIL, not a crash) ----
let V, RL, TS, ZM, Shim, Fcode, Fverify, Fuser, Fme, Flogout;
try {
  [V, RL, TS, ZM, Shim] = await Promise.all([imp('shared/vault-account.js'), imp('shared/rate-limit.js'), imp('shared/turnstile.js'), imp('shared/zp-mail.js'), imp('checks/lib/t921u-d1-shim.mjs')]);
  [Fcode, Fverify, Fuser, Fme, Flogout] = await Promise.all(['code', 'verify', 'username', 'me', 'logout'].map((n) => imp(`functions/api/vault/${n}.js`)));
} catch (e) {
  t('the Vault modules, shim and Pages Functions load', false, String(e && e.message).slice(0, 160));
  finish();
}
const MIGRATION = path.join(ROOT, 'migrations/vault/0001_accounts.sql');
t('migration file exists with the six tables', (() => { try { const s = readFileSync(MIGRATION, 'utf8'); return ['users', 'sessions', 'login_codes', 'auth_log', 'rate_limits', 'mail_outbox'].every((n) => new RegExp('CREATE TABLE ' + n + ' ').test(s)); } catch (_) { return false; } })());

// ---- console spy: nothing in these modules may log anything ----
const logged = [];
for (const m of ['log', 'info', 'warn', 'error', 'debug']) console[m] = ((orig) => (...a) => { if (!String(a[0]).startsWith('PASS ') && !String(a[0]).startsWith('FAIL ')) logged.push(a.map(String).join(' ')); orig(...a); })(console[m].bind(console));

// ---- fakes ----
const SECRET = 'vault-test-secret-0123456789-abcdefghij';          // 39 chars
const RESEND_KEY = 're_' + 'k'.repeat(24);
const TS_SECRET = 'not-the-test-secret-0123456789';
const clock = { t: Date.UTC(2026, 11, 9, 12, 0, 0) };
const now = () => clock.t;
const advance = (ms) => { clock.t += ms; };

function world(envExtra = {}, { turnstile = true } = {}) {
  const db = Shim.createD1Shim(MIGRATION);
  const calls = { resend: [], turnstile: [], other: [] };
  const fetchImpl = async (url, init) => {
    if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
      const form = init.body instanceof URLSearchParams ? init.body : new URLSearchParams(String(init.body));
      calls.turnstile.push({ secret: form.get('secret'), response: form.get('response') });
      const tok = form.get('response');
      if (tok === 'down') throw new Error('network');
      return new Response(JSON.stringify({ success: tok === 'good' }), { status: 200 });
    }
    if (url === 'https://api.resend.com/emails') {
      calls.resend.push({ headers: init.headers, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ id: 'em_' + calls.resend.length }), { status: 200 });
    }
    calls.other.push(String(url));
    return new Response('{}', { status: 404 });
  };
  const env = { VAULT_TOKEN_SECRET: SECRET, RESEND_API_KEY: RESEND_KEY, ...(turnstile ? { TURNSTILE_SECRET: TS_SECRET } : {}), TURNSTILE_SITEKEY: '1x00000000000000000000AA', ...envExtra };
  const base = { env, db, fetchImpl, now };
  const w = {
    db, env, calls, fetchImpl,
    code: (email, extra = {}) => V.requestCode({ ...base, email, turnstileToken: 'good', ip: '203.0.113.1', ...extra }),
    verify: (email, code, extra = {}) => V.verifyCode({ ...base, email, code, ip: '203.0.113.1', ...extra }),
    claim: (session, username) => V.claimUsername({ ...base, session, username }),
    me: (session) => V.me({ ...base, session }),
    logout: (session) => V.logout({ ...base, session }),
    mailedCode: () => { const m = calls.resend.length ? calls.resend[calls.resend.length - 1].body.text : (db.all('SELECT body FROM mail_outbox ORDER BY id DESC LIMIT 1')[0] || {}).body; return m ? (/\b(\d{6})\b/.exec(m) || [])[1] : undefined; },
  };
  // sign in a brand-new or known email end to end -> { session, res }
  w.signIn = async (email, extra = {}) => {
    const r = await w.code(email, extra);
    if (r.status !== 200) return { r };
    const v = await w.verify(email, w.mailedCode(), extra);
    const m = /vv_session=([A-Za-z0-9_-]{43})/.exec(v.setCookie || '');
    return { r, v, session: m && m[1] };
  };
  return w;
}
const count = (db, table) => db.all(`SELECT COUNT(*) AS n FROM ${table}`)[0].n;

// ================= 1. neutral reply, code stored only as an HMAC, mailed as the Vault sender =================
{
  const w = world();
  const unknown = await w.code('new.person@example.org');
  const first = await w.signIn('known@example.org');
  const known = await w.code('known@example.org');
  t('requestCode: the same neutral 200 body for an unknown and a known email', unknown.status === 200 && known.status === 200 && JSON.stringify(unknown.body) === JSON.stringify(known.body) && unknown.body.message === 'If that email can sign in, a code is on its way.', JSON.stringify(unknown.body));
  t('requestCode: a bad address is a 400 (typo gets a suggestion), never a 200', (await w.code('nope')).status === 400 && (await w.code('a@gmial.com')).body.suggestion === 'a@gmail.com');
  const code = w.mailedCode();
  const rows = w.db.all('SELECT * FROM login_codes');
  t('code: 6 digits mailed', /^\d{6}$/.test(code || ''));
  t('code: stored only as an HMAC (64 hex), the digits are in no login_codes column', rows.length >= 3 && rows.every((r) => /^[0-9a-f]{64}$/.test(r.code_hmac) && !Object.values(r).some((v) => String(v) === code && true) && r.code_hmac !== code));
  t('code: expiry is exactly 10 minutes after creation', rows.every((r) => r.expires_at - r.created_at === 600000));
  const m = w.calls.resend[w.calls.resend.length - 1];
  t('mail: sent through zp-mail to Resend as "Vinyl Vault <vault@updates.blakezuniga.com>", subject "Your Vinyl Vault code"', m && m.body.from === 'Vinyl Vault <vault@updates.blakezuniga.com>' && m.body.subject === 'Your Vinyl Vault code' && m.body.to[0] === 'known@example.org' && /Bearer re_/.test(m.headers.Authorization));
  t('mail: the code is in the mail body only', m && m.body.text.includes(code) && !JSON.stringify(m.headers).includes(code));
  t('mail: preview outbox NOT used without the preview flags', count(w.db, 'mail_outbox') === 0);
  void first;
}

// ================= 2. verify: expiry, 5 tries burn, single use, supersede =================
{
  const w = world();
  await w.code('a@example.org');
  const c1 = w.mailedCode();
  advance(10 * 60 * 1000 - 1);
  const ok = await w.verify('a@example.org', c1);
  t('verify: still good 1 ms before 10 minutes', ok.status === 200 && ok.body.signedIn === true);
  t('verify: single use (the same code again is a generic 400)', (await w.verify('a@example.org', c1)).status === 400);

  await w.code('b@example.org'); const c2 = w.mailedCode();
  advance(10 * 60 * 1000);
  const late = await w.verify('b@example.org', c2);
  t('verify: expired at 10 minutes (generic 400)', late.status === 400 && late.body.message === V.COPY.badCode && !late.setCookie);

  await w.code('c@example.org'); const c3 = w.mailedCode();
  const wrong = c3 === '000000' ? '111111' : '000000';
  const outs = [];
  for (let i = 0; i < 5; i++) outs.push((await w.verify('c@example.org', wrong)).status);
  const afterBurn = await w.verify('c@example.org', c3);
  t('verify: 5 wrong tries are 400 and burn the code (the right code then fails)', outs.every((s) => s === 400) && afterBurn.status === 400 && !afterBurn.setCookie);
  await w.code('d@example.org'); const c4 = w.mailedCode();
  for (let i = 0; i < 4; i++) await w.verify('d@example.org', c4 === '000000' ? '111111' : '000000');
  t('verify: the 5th try can still be the right one', (await w.verify('d@example.org', c4)).status === 200);

  await w.code('e@example.org'); const old = w.mailedCode();
  advance(1000);
  await w.code('e@example.org'); let neu = w.mailedCode();
  if (neu === old) neu = old;   // astronomically unlikely; the superseded test below still holds
  t('verify: an older unused code is superseded by a newer request', (await w.verify('e@example.org', old)).status === (old === neu ? 200 : 400));
  t('verify: the newest code works', (await w.verify('e@example.org', neu)).status === 200);

  t('verify: malformed code / email is a generic 400', (await w.verify('e@example.org', '12345')).status === 400 && (await w.verify('e@example.org', 'abcdef')).status === 400 && (await w.verify('x', '123456')).status === 400);
  // parallel guesses cannot exceed the 5 tries
  await w.code('f@example.org'); const c5 = w.mailedCode();
  const wr = c5 === '000000' ? '111111' : '000000';
  await Promise.all(Array.from({ length: 8 }, () => w.verify('f@example.org', wr)));
  t('verify: 8 parallel wrong guesses charge at most 5 tries and burn the code', w.db.all("SELECT tries FROM login_codes ORDER BY id DESC LIMIT 1")[0].tries === 5 && (await w.verify('f@example.org', c5)).status === 400);
}

// ================= 3. code is uniform 6 digits (shape, leading zeros possible) =================
{
  const w = world();
  const seen = new Set();
  let all6 = true;
  for (let i = 0; i < 40; i++) { advance(16 * 60 * 1000); await w.code(`u${i}@example.org`, { ip: '198.51.100.' + (i + 1) }); const c = w.mailedCode(); all6 = all6 && /^\d{6}$/.test(c || ''); seen.add(c); }
  t('code: 40 requests give 40 six-digit codes with no repeats', all6 && seen.size >= 39);
}

// ================= 4. rate limits =================
{
  const w = world();
  const r = [];
  for (let i = 0; i < 4; i++) r.push(await w.code('lim@example.org', { ip: '203.0.113.' + (10 + i) }));
  t('rate: 3 code requests per email per 15 min, the 4th is 429 with Retry-After', r.slice(0, 3).every((x) => x.status === 200) && r[3].status === 429 && r[3].retryAfterS > 0 && r[3].retryAfterS <= 900, `${r.map((x) => x.status)} retry ${r[3].retryAfterS}`);
  t('rate: a blocked request sends no mail and stores no code', w.calls.resend.length === 3 && count(w.db, 'login_codes') === 3);
  advance(15 * 60 * 1000);
  t('rate: the window slides (allowed again after 15 min)', (await w.code('lim@example.org')).status === 200);
  const w2 = world();
  const s = [];
  for (let i = 0; i < 11; i++) s.push((await w2.code(`ip${i}@example.org`, { ip: '203.0.113.99' })).status);
  t('rate: 10 code requests per IP per 15 min, the 11th is 429', s.slice(0, 10).every((x) => x === 200) && s[10] === 429, String(s));
  t('rate: another IP is not affected', (await w2.code('other@example.org', { ip: '203.0.113.100' })).status === 200);
  // signup per IP per hour
  const w3 = world();
  const outs = [];
  for (let i = 0; i < 6; i++) { advance(16 * 60 * 1000 > 0 ? 6 * 60 * 1000 : 0); const x = await w3.signIn(`su${i}@example.org`, { ip: '203.0.113.50' }); outs.push(x.v ? x.v.status : x.r.status); }
  t('rate: 5 new accounts per IP per hour, the 6th sign-up is 429', outs.slice(0, 5).every((x) => x === 200) && outs[5] === 429, String(outs));
  const known = await w3.signIn('su0@example.org', { ip: '203.0.113.50' });
  t('rate: an existing account can still sign in from that IP (not a sign-up)', known.v && known.v.status === 200);
  // limiter units
  const cfg = RL.RATE_LIMITS;
  t('rate: ONE frozen config with 3/15min, 10/15min, 5/hour, 5 tries', Object.isFrozen(cfg) && cfg.codePerEmail.limit === 3 && cfg.codePerEmail.windowMs === 900000 && cfg.codePerIp.limit === 10 && cfg.signupPerIp.limit === 5 && cfg.signupPerIp.windowMs === 3600000 && cfg.verifyTriesPerCode === 5 && Object.isFrozen(cfg.codePerEmail));
  const w4 = world();
  const lim = RL.createLimiter({ store: RL.createD1Store(w4.db), now });
  const par = await Promise.all(Array.from({ length: 6 }, () => lim.check(cfg.codePerEmail, 'parallel')));
  t('rate: D1 store, 6 parallel checks against limit 3 let exactly 3 through', par.filter((x) => x.allowed).length === 3);
  const mem = RL.createLimiter({ store: RL.createMemoryStore(), now });
  const mres = []; for (let i = 0; i < 4; i++) mres.push((await mem.check(cfg.codePerEmail, 'k')).allowed);
  advance(15 * 60 * 1000);
  t('rate: memory store gives the same decisions and slides', String(mres) === 'true,true,true,false' && (await mem.check(cfg.codePerEmail, 'k')).allowed);
  const pk = await mem.peek(cfg.codePerEmail, 'p1'); await mem.peek(cfg.codePerEmail, 'p1'); await mem.peek(cfg.codePerEmail, 'p1'); await mem.peek(cfg.codePerEmail, 'p1');
  t('rate: peek never records', pk.allowed && (await mem.peek(cfg.codePerEmail, 'p1')).allowed);
  let threw = false; try { RL.createLimiter({ store: { hit: async () => { throw new Error('x'); } } }).check(cfg.codePerEmail, 'z').catch(() => { threw = true; }); await new Promise((r) => setTimeout(r, 5)); } catch (_) { threw = true; }
  t('rate: a failing store makes check reject (callers answer 503, never "allow")', threw);
}

// ================= 5. Turnstile and secrets =================
{
  const w = world();
  const bad = await w.code('t@example.org', { turnstileToken: 'bad' });
  t('turnstile: a failed check is 403 and no code is made or mailed', bad.status === 403 && count(w.db, 'login_codes') === 0 && w.calls.resend.length === 0);
  t('turnstile: the secret and token are POSTed to Siteverify', w.calls.turnstile[0].secret === TS_SECRET && w.calls.turnstile[0].response === 'bad');
  t('turnstile: no token at all is 403', (await w.code('t@example.org', { turnstileToken: undefined })).status === 403);
  t('turnstile: Cloudflare unreachable is a clean 503 (not an allow)', (await w.code('t@example.org', { turnstileToken: 'down' })).status === 503);

  const wm = world({}, { turnstile: false });
  const miss = await wm.code('t@example.org');
  t('turnstile: secret missing fails CLOSED (503, no Siteverify call, no mail)', miss.status === 503 && wm.calls.turnstile.length === 0 && wm.calls.resend.length === 0);
  const direct = await TS.verifyTurnstile({ token: 'good', env: {}, fetchImpl: async () => { throw new Error('must not be called'); } });
  t('turnstile.verifyTurnstile: missing secret -> { ok:false, reason:"secret_missing" } without a fetch', direct.ok === false && direct.reason === 'secret_missing');
  const TEST = TS.TURNSTILE.testSecret;
  t('turnstile: the official TEST secret is Cloudflare\'s public always-pass value', TEST === '1x0000000000000000000000000000000AA');
  const prodTest = world({ TURNSTILE_SECRET: TEST });
  t('turnstile: the TEST secret is refused outside the preview (503)', (await prodTest.code('t@example.org')).status === 503 && prodTest.calls.turnstile.length === 0);
  const prevTest = world({ TURNSTILE_SECRET: TEST, VAULT_PREVIEW: '1', VAULT_MAIL_OUTBOX: '1' });
  t('turnstile: the TEST secret works when VAULT_PREVIEW === "1"', (await prevTest.code('t@example.org')).status === 200 && prevTest.calls.turnstile[0].secret === TEST);
  const prevOnly = world({ TURNSTILE_SECRET: TEST, VAULT_PREVIEW: 'true' });
  t('turnstile: VAULT_PREVIEW must be exactly "1" ("true" does not count)', (await prevOnly.code('t@example.org')).status === 503);
  t('turnstile: no real-looking secret or key literal in shared/turnstile.js', !/(0x4[A-Za-z0-9_-]{18,}|[A-Za-z0-9_-]{35}AA)/.test(readFileSync(path.join(ROOT, 'shared/turnstile.js'), 'utf8').replace(TEST, '')));

  for (const [label, secret] of [['missing', undefined], ['31 chars', 'x'.repeat(31)], ['empty', '']]) {
    const e = world(); const env = { ...e.env }; if (secret === undefined) delete env.VAULT_TOKEN_SECRET; else env.VAULT_TOKEN_SECRET = secret;
    const base = { env, db: e.db, fetchImpl: e.fetchImpl, now };
    const rs = [await V.requestCode({ ...base, email: 'a@example.org', turnstileToken: 'good' }), await V.verifyCode({ ...base, email: 'a@example.org', code: '123456' }), await V.claimUsername({ ...base, session: 'x'.repeat(43), username: 'abc' }), await V.me({ ...base, session: null }), await V.logout({ ...base, session: null })];
    t(`secret ${label}: every operation is a 503 (fail closed), nothing sent or stored`, rs.every((r) => r.status === 503 && !r.setCookie) && e.calls.resend.length === 0 && e.calls.turnstile.length === 0 && count(e.db, 'login_codes') === 0);
  }
  const e32 = world({ VAULT_TOKEN_SECRET: 'y'.repeat(32) });
  t('secret: exactly 32 chars is accepted', (await e32.code('a@example.org')).status === 200);
  const nodb = await V.requestCode({ env: { VAULT_TOKEN_SECRET: SECRET, TURNSTILE_SECRET: TS_SECRET }, email: 'a@example.org', turnstileToken: 'good', fetchImpl: world().fetchImpl });
  t('no VAULT_DB binding is a clean 503', nodb.status === 503);
  const dead = world(); dead.db.down = true;
  t('D1 down: every operation is a clean 503 and never throws', [await dead.code('a@example.org'), await dead.verify('a@example.org', '123456'), await dead.claim('s'.repeat(43), 'abc'), await dead.me(null), await dead.logout('s'.repeat(43))].every((r) => r.status === 503));
  const mailDown = world();
  mailDown.fetchImpl = undefined;
  const w5 = world();
  const failingResend = async (url, init) => (url.includes('resend') ? new Response('{}', { status: 500 }) : w5.fetchImpl(url, init));
  const r500 = await V.requestCode({ env: w5.env, db: w5.db, fetchImpl: failingResend, now, email: 'a@example.org', turnstileToken: 'good', ip: '1.1.1.1' });
  t('mail provider failure is a clean 503 and is logged as code_send_failed', r500.status === 503 && w5.db.all("SELECT * FROM auth_log WHERE event = 'code_send_failed'").length === 1);
  const nokey = world(); delete nokey.env.RESEND_API_KEY;
  t('production mail path without RESEND_API_KEY is a clean 503 (no outbox fallback)', (await nokey.code('a@example.org')).status === 503 && count(nokey.db, 'mail_outbox') === 0);
}

// ================= 6. session cookie, me, logout =================
{
  const w = world();
  const x = await w.signIn('s@example.org');
  const ck = x.v.setCookie;
  t('session: cookie is HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=5184000 (60 days)', /^vv_session=[A-Za-z0-9_-]{43}; HttpOnly; Secure; SameSite=Lax; Path=\/; Max-Age=5184000$/.test(ck), ck);
  const rows = JSON.stringify(w.db.all('SELECT * FROM sessions'));
  t('session: only a hash is stored (the cookie id is in no sessions column)', x.session && !rows.includes(x.session) && /^[0-9a-f]{64}$/.test(w.db.all('SELECT id_hash FROM sessions')[0].id_hash));
  t('session: expires 60 days after creation', w.db.all('SELECT expires_at - created_at AS d FROM sessions')[0].d === 5184000000);
  const m1 = await w.me(x.session);
  t('me: signed in -> { signedIn:true, username:null, sitekey }', m1.status === 200 && m1.body.signedIn === true && m1.body.username === null && m1.body.sitekey === '1x00000000000000000000AA');
  t('me: no cookie -> 200 { signedIn:false }', (await w.me(null)).body.signedIn === false);
  t('me: a random id is signed out', (await w.me('A'.repeat(43))).body.signedIn === false);
  t('verify: a new user got a permanent usr_ id and role member', /^usr_[0-9a-f]{32}$/.test(w.db.all('SELECT id FROM users')[0].id) && w.db.all('SELECT role FROM users')[0].role === 'member' && x.v.body.created === true && x.v.body.needsUsername === true);
  const lo = await w.logout(x.session);
  t('logout: 200, cookie cleared (Max-Age=0), the session row is gone', lo.status === 200 && /Max-Age=0/.test(lo.setCookie) && count(w.db, 'sessions') === 0);
  t('logout: the old cookie no longer signs in', (await w.me(x.session)).body.signedIn === false);
  t('logout: without a session is still a clean 200', (await w.logout(null)).status === 200);
  advance(61 * 24 * 3600 * 1000);
  const y = await w.signIn('s@example.org');
  advance(59 * 24 * 3600 * 1000);
  const aLive = (await w.me(y.session)).body.signedIn;
  advance(2 * 24 * 3600 * 1000);
  t('session: valid at 59 days, expired after 60', aLive === true && (await w.me(y.session)).body.signedIn === false);
  const z = await w.signIn('s@example.org', { ip: '203.0.113.77' });
  t('verify: an existing user signs in without a second user row', z.v.body.created === false && count(w.db, 'users') === 1);
}

// ================= 7. usernames =================
{
  const w = world();
  const A = (await w.signIn('ua@example.org')).session, B = (await w.signIn('ub@example.org', { ip: '203.0.113.2' })).session;
  t('username: not signed in is 401', (await w.claim(null, 'validname')).status === 401 && (await w.claim('Z'.repeat(43), 'validname')).status === 401);
  for (const bad of ['ab', 'a'.repeat(21), 'has space', 'dash-name', 'ünï', 'a/b', '', '   ']) t(`username: "${bad}" is rejected (400)`, (await w.claim(A, bad)).status === 400);
  t('username: 3 and 20 chars are accepted shapes (checked on B later)', V.normalizeUsername('abc').ok && V.normalizeUsername('a'.repeat(20)).ok && V.normalizeUsername('a.b_c9').ok);
  const reserved = ['blake', 'blakezuniga', 'admin', 'api', 'vault', 'zp', 'zuniga', 'support', 'help', 'root', 'mod', 'me', 'r', 'login', 'signin', 'signup', 'settings'];
  t('username: the reserved list is ONE frozen list of the 17 names', Object.isFrozen(V.RESERVED_USERNAMES) && V.RESERVED_USERNAMES.length === 17 && reserved.every((n) => V.RESERVED_USERNAMES.includes(n)));
  const resOut = []; for (const n of reserved) for (const v of [n, n.toUpperCase()]) resOut.push((await w.claim(A, v)).status);
  t('username: all 17 reserved names in any case are refused (409; the 2-3 letter ones fail the length rule first: 400) and nothing is stored', resOut.every((s) => s === 409 || s === 400) && reserved.filter((n) => n.length >= 3).every((n) => resOut[reserved.indexOf(n) * 2] === 409 && resOut[reserved.indexOf(n) * 2 + 1] === 409) && w.db.all('SELECT username FROM users WHERE username IS NOT NULL').length === 0, String(resOut));
  const ok = await w.claim(A, 'Alice_One.9');
  t('username: A claims "Alice_One.9" -> stored lower-cased', ok.status === 200 && ok.body.username === 'alice_one.9' && w.db.all('SELECT username FROM users WHERE username IS NOT NULL')[0].username === 'alice_one.9');
  t('username: B cannot take the same name in another case (409)', (await w.claim(B, 'ALICE_ONE.9')).status === 409 && (await w.claim(B, 'alice_one.9')).status === 409);
  t('username: A cannot change a claimed name (409)', (await w.claim(A, 'second_name')).status === 409);
  t('me: shows the username', (await w.me(A)).body.username === 'alice_one.9' && (await w.me(B)).body.username === null);
  let raw = null; try { w.db.raw.prepare("UPDATE users SET username = 'ALICE_one.9' WHERE email = 'ub@example.org'").run(); } catch (e) { raw = e; }
  t('username: the DATABASE refuses a case-different duplicate (NOCASE UNIQUE)', raw && /UNIQUE/.test(raw.message));
  // race
  const w2 = world();
  const P = (await w2.signIn('p@example.org')).session, Q = (await w2.signIn('q@example.org', { ip: '203.0.113.3' })).session;
  const race = await Promise.all([w2.claim(P, 'Racer'), w2.claim(Q, 'racer')]);
  const codes = race.map((r) => r.status).sort();
  t('username race: two claims for one name, exactly one wins (200) and one loses (409)', codes[0] === 200 && codes[1] === 409 && w2.db.all("SELECT COUNT(*) AS n FROM users WHERE username = 'racer'")[0].n === 1, String(codes));
  // sign-up with a username
  const w3 = world();
  const s1 = await w3.signIn('n1@example.org', { username: 'Fresh_Name' });
  t('sign-up: the typed username is claimed only after the code is proven', s1.v.body.username === 'fresh_name' && s1.v.body.needsUsername === false);
  const pre = await w3.code('n2@example.org', { username: 'Other_Name', ip: '203.0.113.4' });
  t('sign-up: before the code is verified nobody holds the name', pre.status === 200 && w3.db.all("SELECT COUNT(*) AS n FROM users WHERE username = 'other_name'")[0].n === 0);
  const s3 = await w3.signIn('n3@example.org', { username: 'fresh_name', ip: '203.0.113.5' });
  // t984u (Blake 8:51 PM Dec 10): was "a taken name still signs the user in, and asks for another". Now the code request refuses a taken name and says so.
  t('sign-up: a taken name at request time is refused with "That username is taken. Pick a different one." and sends nothing', s3.r.status === 409 && s3.r.body.message === 'That username is taken. Pick a different one.' && s3.r.body.field === 'username' && !s3.v, JSON.stringify([s3.r.status, s3.r.body.message]));
  // t984u (Blake 8:51 PM Dec 10): was t981u "a bad or reserved username at request time no longer blocks the code". Now it is refused, with the reason, and nothing is sent.
  const bad1 = await w3.code('n4@example.org', { username: 'x', ip: '203.0.113.7' }), bad2 = await w3.code('n6@example.org', { username: 'Blake', ip: '203.0.113.8' });
  t('sign-up: a bad-format username at request time is refused with the rule text', bad1.status === 400 && bad1.body.message === 'Use 3 to 20 letters, numbers, dots or underscores.' && bad1.body.field === 'username', JSON.stringify([bad1.status, bad1.body.message]));
  t('sign-up: a reserved username ("Blake") at request time is refused with "That username is taken. Pick a different one."', bad2.status === 409 && bad2.body.message === 'That username is taken. Pick a different one.', JSON.stringify([bad2.status, bad2.body.message]));
  const s5 = await w3.signIn('n5@example.org', { ip: '203.0.113.6' });
  t('sign-up: no username -> signed in, needsUsername true', s5.v.body.needsUsername === true && s5.v.body.username === null);
}

// ================= 8. auth_log: append-only, hashes only, no code =================
{
  const w = world();
  let prev = 0, grows = true;
  const step = () => { const n = count(w.db, 'auth_log'); if (n < prev) grows = false; prev = n; };
  const x = await w.signIn('log@example.org', { username: 'logname' }); step();
  await w.verify('log@example.org', '000000'); step();
  await w.code('log@example.org', { turnstileToken: 'bad' }); step();
  await w.claim(x.session, 'again_name'); step();
  await w.logout(x.session); step();
  for (let i = 0; i < 4; i++) { await w.code('rl@example.org', { ip: '203.0.113.' + (20 + i) }); step(); }
  const ev = new Set(w.db.all('SELECT event FROM auth_log').map((r) => r.event));
  const want = ['code_requested', 'code_sent', 'verify_ok', 'verify_fail', 'user_created', 'username_claimed', 'logout', 'turnstile_failed', 'code_rate_limited'];
  t('auth_log: every consequential action is recorded', want.every((e) => ev.has(e)), [...ev].join(','));
  t('auth_log: the row count only grows', grows && prev > 10);
  const dump = JSON.stringify(w.db.all('SELECT * FROM auth_log'));
  const theCode = w.mailedCode();
  t('auth_log: no address, IP, username text, session id or code in any row (hashes only)', !dump.includes('log@example.org') && !dump.includes('203.0.113') && !dump.includes('logname') && !dump.includes(x.session) && !dump.includes('"' + theCode + '"') && w.db.all('SELECT email_hash FROM auth_log WHERE email_hash IS NOT NULL').every((r) => /^[0-9a-f]{64}$/.test(r.email_hash)));
  let upd = null, del = null;
  try { w.db.raw.prepare("UPDATE auth_log SET event = 'x'").run(); } catch (e) { upd = e; }
  try { w.db.raw.prepare('DELETE FROM auth_log').run(); } catch (e) { del = e; }
  t('auth_log: the database itself refuses UPDATE and DELETE (triggers)', upd && del && /append-only/.test(upd.message + del.message) && count(w.db, 'auth_log') === prev);
  // source scan: no code path may UPDATE/DELETE auth_log (statement text, any file in shared/ or functions/)
  const files = ['shared/vault-account.js', 'shared/rate-limit.js', 'shared/turnstile.js', 'shared/zp-mail.js', ...['code', 'verify', 'username', 'me', 'logout'].map((n) => `functions/api/vault/${n}.js`), 'functions/_lib/vault-wire.js'];
  const offenders = files.filter((f) => { const s = readFileSync(path.join(ROOT, f), 'utf8'); return /\b(UPDATE|DELETE\s+FROM|DROP\s+TABLE|TRUNCATE)\b[^;`'"]*\bauth_log\b/i.test(s) || /\bauth_log\b[^;`'"]*\b(SET|REPLACE)\b/i.test(s); });
  t('auth_log: no UPDATE / DELETE / DROP statement on auth_log anywhere in the modules or Functions', offenders.length === 0, offenders.join(','));
  t('auth_log: the only statement the owner runs on it is INSERT', (readFileSync(path.join(ROOT, 'shared/vault-account.js'), 'utf8').match(/\bauth_log\b/g) || []).length > 0 && [...readFileSync(path.join(ROOT, 'shared/vault-account.js'), 'utf8').matchAll(/(INSERT INTO|UPDATE|DELETE FROM|FROM)\s+auth_log/gi)].every((m) => /INSERT INTO/i.test(m[1])));
}

// ================= 9. preview outbox: only with BOTH flags =================
{
  const both = world({ VAULT_PREVIEW: '1', VAULT_MAIL_OUTBOX: '1' }); delete both.env.RESEND_API_KEY;
  const r = await both.code('o@example.org');
  const row = both.db.all('SELECT * FROM mail_outbox')[0];
  t('outbox: both flags -> NO call to Resend, one mail_outbox row (to, subject, body with the code)', r.status === 200 && both.calls.resend.length === 0 && both.db.all('SELECT * FROM mail_outbox').length === 1 && row.to_addr === 'o@example.org' && row.subject === 'Your Vinyl Vault code' && /\b\d{6}\b/.test(row.body) && row.at === now());
  const v = await both.verify('o@example.org', both.mailedCode());
  t('outbox: the preview sign-in works end to end from the outbox code', v.status === 200 && v.body.signedIn);
  const cases = [['only VAULT_PREVIEW', { VAULT_PREVIEW: '1' }], ['only VAULT_MAIL_OUTBOX', { VAULT_MAIL_OUTBOX: '1' }], ['preview "true" + outbox "1"', { VAULT_PREVIEW: 'true', VAULT_MAIL_OUTBOX: '1' }], ['preview "1" + outbox "true"', { VAULT_PREVIEW: '1', VAULT_MAIL_OUTBOX: 'true' }], ['preview "1" + outbox ""', { VAULT_PREVIEW: '1', VAULT_MAIL_OUTBOX: '' }], ['neither', {}]];
  for (const [label, flags] of cases) {
    const w = world(flags);
    const x = await w.code('o@example.org');
    t(`outbox: ${label} -> mail goes to Resend, mail_outbox stays empty`, x.status === 200 && w.calls.resend.length === 1 && count(w.db, 'mail_outbox') === 0);
  }
  t('outbox: outboxEnabled() needs both flags to be exactly "1"', V.outboxEnabled({ VAULT_PREVIEW: '1', VAULT_MAIL_OUTBOX: '1' }) === true && V.outboxEnabled({ VAULT_PREVIEW: '1' }) === false && V.outboxEnabled({ VAULT_MAIL_OUTBOX: '1' }) === false && V.outboxEnabled(null) === false);
  // the outbox goes through the ONE mail owner: the module has no fetch of its own and writes the table only inside the transport handed to sendMail
  const src = readFileSync(path.join(ROOT, 'shared/vault-account.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  t('outbox: vault-account.js has no fetch() and no provider URL of its own (mail goes through shared/zp-mail.js sendMail)', !/\bfetch\s*\(/.test(src) && !/api\.resend\.com/.test(src) && /sendMail\(/.test(src) && (src.match(/INTO mail_outbox/g) || []).length === 1);
}

// ================= 10. nothing is ever logged; the code never appears in a log line =================
{
  const w = world({ VAULT_PREVIEW: '1', VAULT_MAIL_OUTBOX: '1' });
  const x = await w.signIn('quiet@example.org', { username: 'quiet_one' });
  const c = w.mailedCode();
  t('logs: the three modules wrote nothing to the console during the whole run', logged.length === 0, logged.slice(0, 2).join(' | '));
  t('logs: the code is in no captured console line', !logged.some((l) => l.includes(c)) && x.session);
  for (const f of ['shared/vault-account.js', 'shared/rate-limit.js', 'shared/turnstile.js', 'functions/_lib/vault-wire.js', ...['code', 'verify', 'username', 'me', 'logout'].map((n) => `functions/api/vault/${n}.js`)]) {
    const src = readFileSync(path.join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    t(`logs: ${f} has no console.* / no window or document`, !/\bconsole\s*\./.test(src) && !/\b(window|document|localStorage)\b/.test(src));
  }
}

// ================= 11. zp-mail.js: ZP callers unchanged (compared with the adopted f888d50 copy) =================
{
  const tmp = mkdtempSync(path.join(tmpdir(), 'zpmail-'));
  let OLD = null;
  try {
    for (const f of ['zp-mail.js', 'zp-email-check.js', 'zp-origin.js']) writeFileSync(path.join(tmp, f), execFileSync('git', ['show', `3388f31:shared/${f}`], { cwd: ROOT, maxBuffer: 1 << 22 }));
    OLD = await import(pathToFileURL(path.join(tmp, 'zp-mail.js')).href);
  } catch (e) { t('zp-mail: the adopted f888d50 copy (commit 3388f31) is readable for the comparison', false, String(e.message).slice(0, 100)); }
  if (OLD) {
    const sha = (f) => execFileSync('sha256sum', [f]).toString().split(' ')[0];
    t('zp-mail: ZP_MAIL values other than the added "senders" are identical to the adopted copy', JSON.stringify({ ...ZM.ZP_MAIL, senders: undefined }) === JSON.stringify({ ...OLD.ZP_MAIL, senders: undefined }) && ZM.ZP_MAIL.fromLive === OLD.ZP_MAIL.fromLive && ZM.ZP_MAIL.fromSandbox === OLD.ZP_MAIL.fromSandbox && Object.isFrozen(ZM.ZP_MAIL.senders));
    t('zp-mail: shared/zp-crypto.js, zp-email-check.js, zp-origin.js are byte-identical to the adopted copies', ['zp-crypto.js', 'zp-email-check.js', 'zp-origin.js'].every((f) => readFileSync(path.join(ROOT, 'shared', f)).equals(execFileSync('git', ['show', `3388f31:shared/${f}`], { cwd: ROOT, maxBuffer: 1 << 22 }))));
    void sha;
    const env = { RESEND_API_KEY: RESEND_KEY };
    const msgs = [
      { to: ['member@example.org'], subject: 'Hello', html: '<p>Hi</p>', text: 'Hi', idempotencyKey: 'zp-idem-12345678' },
      { to: ['member@example.org'], subject: 'Hello', html: '<p>Hi</p>', idempotencyKey: 'zp-idem-12345678', replyTo: 'blake@example.org' },
      { to: ['a@gmial.com'], subject: 'Typo', html: '<p>x</p>', idempotencyKey: 'zp-idem-12345678' },
      { to: ['a@example.org', 'b@example.org'], subject: 'Two', html: '<p>x</p>', idempotencyKey: 'zp-idem-12345678' },
      { to: ['a@example.org'], subject: 'Bad key', html: '<p>x</p>', idempotencyKey: 'short' },
      { to: ['a@example.org'], subject: 'x\r\nBcc: z@example.org', html: '<p>x</p>', idempotencyKey: 'zp-idem-12345678' },
      null,
    ];
    let same = true, why = '';
    for (const m of msgs) for (const e of [env, {}, { RESEND_API_KEY: 'nope' }]) {
      const rec = (store) => async (u, i) => { store.push({ u, h: i.headers, b: i.body, m: i.method }); return new Response(JSON.stringify({ id: 'em_1' }), { status: 200 }); };
      const a = [], b = [];
      const ra = await OLD.sendMail(m, e, { fetchImpl: rec(a) });
      const rb = await ZM.sendMail(m, e, { fetchImpl: rec(b) });
      if (JSON.stringify(ra) !== JSON.stringify(rb) || JSON.stringify(a) !== JSON.stringify(b)) { same = false; why = JSON.stringify(m) + ' ' + JSON.stringify(ra) + ' vs ' + JSON.stringify(rb); }
    }
    t('zp-mail: sendMail without the new options returns and sends exactly what the adopted copy does (21 message x key cases, incl. errors)', same, why.slice(0, 200));
    const zpSent = []; await ZM.sendMail(msgs[0], env, { fetchImpl: async (u, i) => { zpSent.push(JSON.parse(i.body)); return new Response('{}', { status: 200 }); } });
    t('zp-mail: a ZP caller is still sent as "Zuniga Philosophy <notes@updates.blakezuniga.com>"', zpSent[0].from === 'Zuniga Philosophy <notes@updates.blakezuniga.com>');
    const vSent = []; await ZM.sendMail(msgs[0], env, { sender: 'vault', fetchImpl: async (u, i) => { vSent.push(JSON.parse(i.body)); return new Response('{}', { status: 200 }); } });
    t('zp-mail: opts.sender "vault" sends as "Vinyl Vault <vault@updates.blakezuniga.com>"', vSent[0].from === 'Vinyl Vault <vault@updates.blakezuniga.com>');
    for (const bad of ['nope', 'constructor', '__proto__', 5, null]) { let called = false; const r = await ZM.sendMail(msgs[0], env, { sender: bad, fetchImpl: async () => { called = true; return new Response('{}'); } }); if (r.ok || r.error !== 'sender' || called) { t(`zp-mail: unknown sender ${String(bad)} is refused before any fetch`, false, JSON.stringify(r)); } }
    t('zp-mail: unknown senders (nope / constructor / __proto__ / 5 / null) are refused with "sender" before any fetch', true);
    let tcalled = null; const tr = await ZM.sendMail(msgs[0], {}, { sender: 'vault', transport: async (m) => { tcalled = m; return { ok: true }; } });
    t('zp-mail: opts.transport replaces the provider call (no key needed) and still gets the checked, normalised message', tr.ok === true && tcalled && tcalled.to === 'member@example.org' && tcalled.from.startsWith('Vinyl Vault'));
    const trBad = await ZM.sendMail({ ...msgs[0], to: ['not an address'] }, {}, { transport: async () => { throw new Error('must not run'); } });
    t('zp-mail: the transport path runs every address/header check first', trBad.ok === false && trBad.error === 'address');
  }
}

// ================= 12. Pages Functions =================
{
  const origFetch = globalThis.fetch;
  const w = world({ VAULT_PREVIEW: '1', VAULT_MAIL_OUTBOX: '1' });
  globalThis.fetch = w.fetchImpl;   // Turnstile uses the global fetch inside a Function
  const ORIGIN = 'https://vinyl-vault-preview.pages.dev';
  const env = { ...w.env, VAULT_DB: w.db };
  const req = (route, { method = 'POST', origin = ORIGIN, ct = 'application/json', body = {}, cookie, raw } = {}) => {
    const h = new Headers(); if (origin !== null) h.set('Origin', origin); if (ct) h.set('Content-Type', ct); if (cookie) h.set('Cookie', cookie); h.set('CF-Connecting-IP', '203.0.113.9');
    const payload = raw !== undefined ? raw : JSON.stringify(body);
    return new Request(ORIGIN + '/api/vault/' + route, { method, headers: h, ...(method === 'GET' || method === 'HEAD' ? {} : { body: payload }) });
  };
  const call = (mod, request, fn = 'onRequestPost') => mod[fn]({ request, env, waitUntil() {} });
  const good = { email: 'fn@example.org', turnstileToken: 'good' };
  const r1 = await call(Fcode, req('code', { body: good }));
  t('Function code: valid same-origin JSON POST -> 200 neutral, no-store, JSON', r1.status === 200 && r1.headers.get('Cache-Control') === 'no-store' && /application\/json/.test(r1.headers.get('Content-Type')) && (await r1.json()).message === V.COPY.neutral);
  const code = w.mailedCode();   // the code for fn@example.org (later requests mail other addresses)
  t('Function code: a cross-origin POST is 403 (nothing stored)', (await call(Fcode, req('code', { body: { ...good, email: 'x1@example.org' }, origin: 'https://evil.example' }))).status === 403);
  t('Function code: a POST with no Origin header is 403', (await call(Fcode, req('code', { body: { ...good, email: 'x2@example.org' }, origin: null }))).status === 403);
  t('Function code: a look-alike origin (same host prefix) is 403', (await call(Fcode, req('code', { body: { ...good, email: 'x3@example.org' }, origin: ORIGIN + '.evil.example' }))).status === 403);
  t('Function code: wrong Content-Type is 415', (await call(Fcode, req('code', { ct: 'text/plain', body: { ...good, email: 'x4@example.org' } }))).status === 415 && (await call(Fcode, req('code', { ct: 'application/x-www-form-urlencoded', raw: 'email=a@example.org' }))).status === 415 && (await call(Fcode, req('code', { ct: null, body: good }))).status === 415);
  t('Function code: a charset on application/json is fine', (await call(Fcode, req('code', { ct: 'application/json; charset=utf-8', body: { ...good, email: 'x5@example.org' } }))).status === 200);
  const big = JSON.stringify({ ...good, email: 'x6@example.org', pad: 'p'.repeat(V.VAULT.bodyMaxBytes + 10) });
  t('Function code: an oversized body (real size, any Content-Length) is 413', (await call(Fcode, req('code', { raw: big }))).status === 413);
  t('Function code: malformed JSON / an array / a non-object is 400', (await call(Fcode, req('code', { raw: '{nope' }))).status === 400 && (await call(Fcode, req('code', { raw: '[1,2]' }))).status === 400 && (await call(Fcode, req('code', { raw: '"x"' }))).status === 400);
  t('Function code: GET is 405 (Allow: POST); me POST is 405 (Allow: GET)', (await call(Fcode, req('code', { method: 'GET' }), 'onRequest')).status === 405 && (await call(Fme, req('me', { method: 'POST' }), 'onRequest')).headers.get('Allow') === 'GET');
  // full flow through the Functions
  const vr = await call(Fverify, req('verify', { body: { email: 'fn@example.org', code } }));
  const setCookie = vr.headers.get('Set-Cookie') || '';
  const sid = (/vv_session=([A-Za-z0-9_-]{43})/.exec(setCookie) || [])[1];
  t('Function verify: sets the session cookie with HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=5184000', vr.status === 200 && /HttpOnly/.test(setCookie) && /Secure/.test(setCookie) && /SameSite=Lax/.test(setCookie) && /Path=\//.test(setCookie) && /Max-Age=5184000/.test(setCookie) && vr.headers.get('Cache-Control') === 'no-store');
  const mr = await call(Fme, req('me', { method: 'GET', origin: null, cookie: `other=1; vv_session=${sid}; x=y` }), 'onRequestGet');
  const mj = await mr.json();
  t('Function me: GET with the cookie -> signedIn, sitekey, no-store', mr.status === 200 && mj.signedIn === true && mj.sitekey === '1x00000000000000000000AA' && mr.headers.get('Cache-Control') === 'no-store');
  t('Function me: a forged / short cookie is signed out, not an error', (await (await call(Fme, req('me', { method: 'GET', origin: null, cookie: 'vv_session=abc' }), 'onRequestGet')).json()).signedIn === false);
  const ur = await call(Fuser, req('username', { body: { username: 'Fn_User' }, cookie: `vv_session=${sid}` }));
  t('Function username: claims through the cookie session', ur.status === 200 && (await ur.json()).username === 'fn_user');
  t('Function username: no cookie is 401', (await call(Fuser, req('username', { body: { username: 'someone' } }))).status === 401);
  t('Function username: a body field named session cannot stand in for the cookie', (await call(Fuser, req('username', { body: { username: 'someone', session: sid } }))).status === 401);
  const lr = await call(Flogout, req('logout', { raw: '', cookie: `vv_session=${sid}` }));
  t('Function logout: cross-origin is 403; same-origin deletes the session and clears the cookie', (await call(Flogout, req('logout', { origin: 'https://evil.example', cookie: `vv_session=${sid}`, raw: '' }))).status === 403 && lr.status === 200 && /Max-Age=0/.test(lr.headers.get('Set-Cookie')) && count(w.db, 'sessions') === 0);
  // outage -> clean 503, never a crash
  const downEnv = { ...env, VAULT_DB: { prepare() { throw new Error('D1 is down'); } } };
  const o1 = await Fcode.onRequestPost({ request: req('code', { body: good }), env: downEnv });
  const o2 = await Fme.onRequestGet({ request: req('me', { method: 'GET', origin: null }), env: downEnv });
  const o3 = await Fverify.onRequestPost({ request: req('verify', { body: { email: 'fn@example.org', code: '123456' } }), env: { ...env, VAULT_DB: undefined } });
  t('Functions: a D1 outage / missing binding is a clean 503 JSON (code, me, verify)', [o1, o2, o3].every((r) => r.status === 503 && /application\/json/.test(r.headers.get('Content-Type')) && r.headers.get('Cache-Control') === 'no-store'));
  const o4 = await Fcode.onRequestPost({ request: req('code', { body: good }), env: { ...env, TURNSTILE_SECRET: undefined } });
  t('Function code: missing Turnstile secret is a clean 503', o4.status === 503);
  const rl = []; for (let i = 0; i < 4; i++) rl.push(await call(Fcode, req('code', { body: { ...good, email: 'rl@example.org' } })));
  t('Function code: 429 carries a Retry-After header', rl[3].status === 429 && Number(rl[3].headers.get('Retry-After')) > 0);
  globalThis.fetch = origFetch;
}

// ================= 13. config files =================
{
  let cfg = '';
  try { cfg = readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8'); } catch (_) { /* below */ }
  const bare = cfg.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  let j = null; try { j = JSON.parse(bare); } catch (_) { /* below */ }
  t('wrangler.jsonc: project vinyl-vault-preview, output ".", D1 VAULT_DB -> vinyl-vault-preview with the REPLACE_AT_DEPLOY placeholder', j && j.name === 'vinyl-vault-preview' && j.pages_build_output_dir === '.' && j.d1_databases[0].binding === 'VAULT_DB' && j.d1_databases[0].database_name === 'vinyl-vault-preview' && j.d1_databases[0].database_id === 'REPLACE_AT_DEPLOY' && j.d1_databases[0].migrations_dir === 'migrations/vault');
  t('wrangler.jsonc: vars are VAULT_PREVIEW "1", VAULT_MAIL_OUTBOX "1" and the Cloudflare always-pass TEST sitekey; no secret in the file', j && j.vars.VAULT_PREVIEW === '1' && j.vars.VAULT_MAIL_OUTBOX === '1' && j.vars.TURNSTILE_SITEKEY === '1x00000000000000000000AA' && !/VAULT_TOKEN_SECRET\s*"|TURNSTILE_SECRET\s*"|RESEND_API_KEY\s*"|re_[A-Za-z0-9]{10}/.test(bare));
  const sql = readFileSync(MIGRATION, 'utf8').split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
  t('migration: additive only (no DROP / ALTER / DELETE / UPDATE) and the lookups are indexed', !/\b(DROP|ALTER|DELETE|UPDATE\s+\w+\s+SET)\b/i.test(sql.replace(/CREATE TRIGGER[\s\S]*?END;/g, '')) && /CREATE INDEX idx_login_codes_email/.test(sql) && /CREATE INDEX idx_rate_limits_k/.test(sql) && /CREATE INDEX idx_sessions_expires/.test(sql));
  let rb = false; try { rb = /DROP TABLE IF EXISTS users/.test(readFileSync(path.join(ROOT, 'migrations/vault/0001_accounts.ROLLBACK.md'), 'utf8')); } catch (_) { /* below */ }
  t('migration: a ROLLBACK note exists next to it (a .md, so wrangler never applies it)', rb);
}

finish();
