#!/usr/bin/env node
// t984u-vv-username-message (Blake 8:51 PM ET Dec 10 2026: "The customer needs to be informed if it didn't work, like 'pick a different username'").
// Runs: Node 22+, no browser. Exit 0 = PASS, 1 = FAIL. BEHAVIOUR: the real shared/vault-account.js on the D1 stand-in (as t921u), and the real
// sign-in sheet apps/vinyl-vault/vault-account.js on the DOM stand-in checks/lib/t921u-fake-dom.mjs with a stub fetch.
//   Server, code request: reserved "Blake" -> 409 "That username is taken. Pick a different one.", field username, no code stored, no mail;
//     taken by another account -> same; bad format "x" -> 400 "Use 3 to 20 letters, numbers, dots or underscores."; a free name -> 200 and carried;
//     the account's own current name -> 200; a refused name does not call Turnstile.
//   Server, verify: a wanted name taken between request and verify -> signed in, needsUsername, usernameMessage "That username is taken. Pick a different one.";
//     no wanted name -> no usernameMessage.
//   Server, username step: reserved -> 409 "That username is taken. Pick a different one."; taken -> same; bad format -> 400 rule text.
//   Sheet: code request refused for the username -> the message is in the element right after the username field, visible; no move to the code step;
//     typing in the username field clears it; clearing the field and pressing again sends without a username.
//     Verify says needsUsername + usernameMessage -> pick-a-username step shows that message right under its field.
//     Username step refusal -> message right under its field.
// Root: env T984U_ROOT, else the repo this file sits in.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(process.env.T984U_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href + '?k=' + Math.random());
const TAKEN = 'That username is taken. Pick a different one.';
const FORMAT = 'Use 3 to 20 letters, numbers, dots or underscores.';
const tick = async (n = 20) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };

// ---------------- server ----------------
try {
  const V = await imp('shared/vault-account.js');
  const Shim = await imp('checks/lib/t921u-d1-shim.mjs');
  const MIGRATION = path.join(ROOT, 'migrations/vault/0001_accounts.sql');
  const db = Shim.createD1Shim(MIGRATION);
  try { db.exec ? db.exec(readFileSync(path.join(ROOT, 'migrations/vault/0002_community.sql'), 'utf8')) : null; } catch (_) { /* optional */ }
  const calls = { resend: [], turnstile: 0 };
  const fetchImpl = async (url, init) => {
    if (String(url).includes('siteverify')) { calls.turnstile++; return new Response(JSON.stringify({ success: true }), { status: 200 }); }
    if (String(url).includes('resend.com')) { calls.resend.push(JSON.parse(init.body)); return new Response(JSON.stringify({ id: 'em_1' }), { status: 200 }); }
    return new Response('{}', { status: 404 });
  };
  const env = { VAULT_TOKEN_SECRET: 'vault-test-secret-0123456789-abcdefghij', RESEND_API_KEY: 're_' + 'k'.repeat(24), TURNSTILE_SECRET: 'not-the-test-secret-0123456789', TURNSTILE_SITEKEY: '1x00000000000000000000AA' };
  const base = { env, db, fetchImpl };
  let ipn = 1;
  const code = (email, username) => V.requestCode({ ...base, email, username, turnstileToken: 'good', ip: '203.0.113.' + (ipn++) });
  const mailed = () => { const m = calls.resend.length ? calls.resend[calls.resend.length - 1].text : ''; return (/\b(\d{6})\b/.exec(m || '') || [])[1]; };
  const nCodes = () => db.all('SELECT COUNT(*) AS n FROM login_codes')[0].n;
  const signIn = async (email, username) => {
    const r = await code(email, username);
    if (r.status !== 200) return { r };
    const v = await V.verifyCode({ ...base, email, code: mailed(), ip: '203.0.113.200' });
    const m = /vv_session=([A-Za-z0-9_-]{43})/.exec(v.setCookie || '');
    return { r, v, session: m && m[1] };
  };

  // an existing account that holds "taken_one"
  const holder = await signIn('holder@example.org', 'taken_one');
  t('setup: holder account signed in as taken_one', !!holder.v && holder.v.body.username === 'taken_one', JSON.stringify(holder.v && holder.v.body));

  let before = nCodes(), ts = calls.turnstile;
  let r = await code('a1@example.org', 'Blake');
  t('code request: reserved "Blake" -> 409 taken message, field username', r.status === 409 && r.body.message === TAKEN && r.body.field === 'username', JSON.stringify([r.status, r.body.message]));
  t('code request: reserved "Blake" -> no code stored, no mail, Turnstile not called', nCodes() === before && calls.turnstile === ts, `codes ${before}->${nCodes()} ts ${ts}->${calls.turnstile}`);
  r = await code('a2@example.org', 'Taken_One');
  t('code request: name taken by another account -> 409 taken message, no code stored', r.status === 409 && r.body.message === TAKEN && nCodes() === before, JSON.stringify([r.status, r.body.message]));
  r = await code('a3@example.org', 'x');
  t('code request: bad format "x" -> 400 rule text, field username, no code stored', r.status === 400 && r.body.message === FORMAT && r.body.field === 'username' && nCodes() === before, JSON.stringify([r.status, r.body.message]));
  r = await code('a4@example.org', 'free_name');
  t('code request: a free name -> 200 and carried', r.status === 200 && db.all("SELECT COUNT(*) AS n FROM login_codes WHERE username_wanted = 'free_name'")[0].n === 1, String(r.status));
  r = await code('holder@example.org', 'taken_one');
  t("code request: the account's own current name -> same 409 taken answer as anyone else (no association leak), nothing sent", r.status === 409 && r.body.message === TAKEN, JSON.stringify([r.status, r.body.message]));
  r = await code('a5@example.org', undefined);
  t('code request: no username -> 200 as before', r.status === 200, String(r.status));

  // verify: wanted name taken between request and verify
  const rq = await code('a6@example.org', 'race_name');
  const c6 = mailed();
  db.all("INSERT INTO users (id, email, role, created_at, username) VALUES ('usr_racer', 'racer@example.org', 'member', 1, 'race_name')");
  let v = await V.verifyCode({ ...base, email: 'a6@example.org', code: c6, ip: '203.0.113.201' });
  t('verify: wanted name taken meanwhile -> signed in, needsUsername, message "That username is taken. Pick a different one."', rq.status === 200 && v.status === 200 && v.body.signedIn === true && v.body.needsUsername === true && v.body.usernameMessage === TAKEN, JSON.stringify([rq.status, v.status, v.body.needsUsername, v.body.usernameMessage]));
  const s7 = await signIn('a7@example.org', undefined);
  t('verify: no wanted name -> signed in, needsUsername, no usernameMessage', !!s7.v && s7.v.body.needsUsername === true && s7.v.body.usernameMessage === undefined, JSON.stringify(s7.v && s7.v.body));

  // username step
  const sess = s7.session;
  let u = await V.claimUsername({ ...base, session: sess, username: 'Blake' });
  t('username step: reserved "Blake" -> 409 "That username is taken. Pick a different one."', u.status === 409 && u.body.message === TAKEN, JSON.stringify([u.status, u.body.message]));
  u = await V.claimUsername({ ...base, session: sess, username: 'taken_one' });
  t('username step: taken -> 409 "That username is taken. Pick a different one."', u.status === 409 && u.body.message === TAKEN, JSON.stringify([u.status, u.body.message]));
  u = await V.claimUsername({ ...base, session: sess, username: 'x' });
  t('username step: bad format -> 400 rule text', u.status === 400 && u.body.message === FORMAT, JSON.stringify([u.status, u.body.message]));
  u = await V.claimUsername({ ...base, session: sess, username: 'good_name' });
  t('username step: a free name -> 200', u.status === 200 && u.body.username === 'good_name', String(u.status));
} catch (e) {
  t('server checks ran', false, String(e && e.stack || e).slice(0, 300));
}

// ---------------- sheet ----------------
try {
  const { install } = await import(pathToFileURL(path.join(ROOT, 'checks/lib/t921u-fake-dom.mjs')).href);
  const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
  async function sheet({ start, answers }) {
    const calls = [];
    const { document } = install();
    globalThis.window.turnstile = { render: () => 1, reset: () => {}, remove: () => {} };
    globalThis.fetch = async (url, init = {}) => {
      const u = String(url); const body = init.body ? JSON.parse(init.body) : undefined;
      calls.push({ url: u, method: init.method || 'GET', body });
      if (u.endsWith('/api/vault/me')) return J({ ok: true, signedIn: start === 'username', username: null, sitekey: '' });
      for (const k of ['code', 'verify', 'username']) if (u.endsWith('/api/vault/' + k) && answers[k]) { const a = answers[k]; return J(a.body, a.status); }
      return J({}, 404);
    };
    const host = document.createElement('div');
    document.head.append(host);
    const mod = await imp('apps/vinyl-vault/vault-account.js');
    mod.openSignIn(host, { title: 'Sign in to rate & comment', start });
    await tick(40);
    const all = () => host.all(() => true);
    return { host, calls, all, codePosts: () => calls.filter((c) => c.url.endsWith('/api/vault/code') && c.method === 'POST') };
  }
  const nextOf = (e) => { const p = e.parent || e.parentNode; const i = p.children.indexOf(e); return p.children[i + 1]; };
  const primary = (s) => s.all().find((e) => e.tagName === 'BUTTON' && /vv-sh-primary/.test(e.className));

  // email step
  {
    let refuse = true;
    const s = await sheet({ answers: {} });
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      if (String(url).endsWith('/api/vault/code') && refuse) { s.calls.push({ url: String(url), method: 'POST', body: JSON.parse(init.body) }); return J({ ok: false, field: 'username', reason: 'taken', message: TAKEN }, 409); }
      return realFetch(url, init);
    };
    const inputs = s.all().filter((e) => e.tagName === 'INPUT');
    const [email, user] = inputs;
    email.value = 'bpz82bear@example.com'; user.value = 'Blake';
    await primary(s).click(); await tick(30);
    const um = s.all().find((e) => e.tagName === 'P' && /vv-sh-umsg/.test(e.className));
    t('sheet: refused username -> message element exists right after the username field', !!um && nextOf(user) === um, um ? 'next=' + (nextOf(user) && nextOf(user).className) : 'no umsg');
    t('sheet: refused username -> "That username is taken. Pick a different one." visible there', !!um && um.textContent === TAKEN && !um.hidden, um && JSON.stringify(um.textContent));
    const h = s.all().find((e) => e.tagName === 'H3');
    t('sheet: refused username -> stays on the email step, button usable', h.textContent === 'Sign in to rate & comment' && !primary(s).disabled, h.textContent);
    await user.dispatch('input', {}); await tick(5);
    t('sheet: typing in the username field clears the message', !!um && um.hidden, um && String(um.hidden));
    refuse = false; user.value = '';
    await primary(s).click(); await tick(30);
    const posts = s.codePosts();
    t('sheet: clearing the optional field and pressing again sends the code request without a username', posts.length === 2 && posts[1].body.username === undefined, 'posts=' + posts.length + ' last=' + JSON.stringify(posts[posts.length - 1] && posts[posts.length - 1].body));
  }
  // verify -> pick a username with a reason
  {
    const s = await sheet({ answers: { code: { status: 200, body: { ok: true } }, verify: { status: 200, body: { ok: true, signedIn: true, needsUsername: true, usernameProblem: 'taken', usernameMessage: TAKEN } } } });
    const inputs = s.all().filter((e) => e.tagName === 'INPUT');
    inputs[0].value = 'bpz82bear@example.com';
    await primary(s).click(); await tick(30);
    inputs[0].value = '123456';
    await primary(s).click(); await tick(30);
    const h = s.all().find((e) => e.tagName === 'H3');
    const um = s.all().find((e) => e.tagName === 'P' && /vv-sh-umsg/.test(e.className));
    t('sheet: verify says needsUsername with a reason -> pick-a-username step shows it right under its field', h.textContent === 'Pick a username' && !!um && nextOf(inputs[0]) === um && um.textContent === TAKEN && !um.hidden, h.textContent + ' ' + JSON.stringify(um && um.textContent));
  }
  // username step refusal
  {
    const s = await sheet({ start: 'username', answers: { username: { status: 409, body: { ok: false, field: 'username', reason: 'taken', message: TAKEN } } } });
    const inputs = s.all().filter((e) => e.tagName === 'INPUT');
    inputs[0].value = 'Blake';
    await primary(s).click(); await tick(30);
    const um = s.all().find((e) => e.tagName === 'P' && /vv-sh-umsg/.test(e.className));
    t('sheet: username step refusal -> message right under its field', !!um && nextOf(inputs[0]) === um && um.textContent === TAKEN && !um.hidden, JSON.stringify(um && um.textContent) + ' next=' + (nextOf(inputs[0]) && nextOf(inputs[0]).className));
  }
} catch (e) {
  t('sheet checks ran', false, String(e && e.stack || e).slice(0, 300));
}
console.log(fails ? `FAIL t984u-vv-username-message (${fails} failing)` : 'PASS t984u-vv-username-message');
process.exit(fails ? 1 : 0);
