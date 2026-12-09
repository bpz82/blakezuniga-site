// checks/lib/t921u-vault-world.mjs (t921u). NOT a check: the test world for the piece-2 community check. A D1 stand-in (node:sqlite, BOTH real migrations applied),
// an injected clock, an injected fetch (Turnstile + Resend), and real sign-in through shared/vault-account.js (code mailed, code verified, session cookie read back),
// so every user in a test holds a real session the real modules look up. Every SQL statement and every batch is recorded for the check's own assertions.
import { pathToFileURL } from 'node:url';
import path from 'node:path';

export async function makeWorld(ROOT, clock) {
  const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
  const [V, Shim] = await Promise.all([imp('shared/vault-account.js'), imp('checks/lib/t921u-d1-shim.mjs')]);
  const db = Shim.createD1Shim([path.join(ROOT, 'migrations/vault/0001_accounts.sql'), path.join(ROOT, 'migrations/vault/0002_community.sql')]);
  const sql = [], batches = [];
  const prepare = db.prepare.bind(db), batch = db.batch.bind(db);
  db.prepare = (s) => { sql.push(s); return prepare(s); };
  db.batch = (stmts) => { batches.push(stmts.map((x) => x.sql)); return batch(stmts); };
  const SECRET = 'vault-test-secret-0123456789-abcdefghij';
  const env = { VAULT_TOKEN_SECRET: SECRET, RESEND_API_KEY: 're_' + 'k'.repeat(24), TURNSTILE_SECRET: 'not-the-test-secret-0123456789', TURNSTILE_SITEKEY: '1x00000000000000000000AA' };
  const mails = [];
  const fetchImpl = async (url, init) => {
    if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') return new Response(JSON.stringify({ success: true }), { status: 200 });
    if (url === 'https://api.resend.com/emails') { mails.push(JSON.parse(init.body)); return new Response(JSON.stringify({ id: 'em_' + mails.length }), { status: 200 }); }
    return new Response('{}', { status: 404 });
  };
  const now = () => clock.t;
  const base = { env, db, fetchImpl, now };
  let ipN = 0;
  // a real sign-in end to end -> { session, id, email }. A new client IP each time, so the sign-up limiter of piece 1 never gets in the way.
  async function signIn(email, username) {
    const ip = '198.51.100.' + (++ipN);
    const r = await V.requestCode({ ...base, email, username, turnstileToken: 'good', ip });
    if (r.status !== 200) throw new Error('code request failed ' + r.status);
    const m = /\b(\d{6})\b/.exec(mails[mails.length - 1].text);
    const v = await V.verifyCode({ ...base, email, code: m[1], ip });
    const sid = /vv_session=([A-Za-z0-9_-]{43})/.exec(v.setCookie || '');
    if (!sid) throw new Error('sign-in failed ' + v.status);
    const row = db.all('SELECT id FROM users WHERE email = ?', email.toLowerCase())[0];
    return { session: sid[1], id: row.id, email, username: username || null };
  }
  return { V, db, env, base, sql, batches, mails, signIn, now, SECRET };
}
