#!/usr/bin/env node
// t981u-vv-tick-guard (Blake 7:15 PM ET Dec 10 2026: "Yes, add the tick-the-box-first guard").
// Runs: Node 22+, no browser. Exit 0 = PASS, 1 = FAIL.
// Behaviour: in the REAL sign-in sheet (apps/vinyl-vault/vault-account.js) on the DOM stand-in checks/lib/t921u-fake-dom.mjs,
//   with a stub window.turnstile and a stub fetch that records /api/vault/* calls:
//   (1) sitekey set, no Turnstile token, email typed, "Email me a code": NO POST /api/vault/code; the sheet message is exactly
//       "Tick the box first" and visible; the button is usable afterwards (not disabled).
//   (1b) the same via Enter in the email field.
//   (2) the stub Turnstile callback then fires with a token, press again: exactly one POST /api/vault/code carrying that token.
//   (3) no sitekey configured: pressing sends the request as before (no guard).
//   (4) /api/vault/me not answered yet: pressing sends NO request while it waits; once me answers with a sitekey and the box
//       is unticked, still no request and "Tick the box first"; after ticking, one request with the token.
//   (4b) same early press when me answers with no sitekey: the waiting press then sends as before.
//   (5) /api/vault/me fails (503, or network error): pressing sends NO request, message "Tick the box first", button usable.
//   (6) /api/vault/me never answers: a press gives up after about 4 s, sends NO request, message "Tick the box first", button usable.
//   (7) the server refuses the code request (400): the sheet shows the server's message (never silent).
// Root: env T981U_ROOT, else the repo this file sits in.
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(process.env.T981U_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const tick = async (n = 20) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };

const { install } = await import(pathToFileURL(path.join(ROOT, 'checks/lib/t921u-fake-dom.mjs')).href);

async function sheet({ sitekey, meDelayMs = 0, meFail = 0, codeFail = false }) {
  const calls = [];
  const { document } = install();
  let cb = null;
  globalThis.window.turnstile = {
    render: (el, o) => { cb = o.callback; return 1; },
    reset: () => {}, remove: () => {},
  };
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ url: u, method: init.method || 'GET', body, at: Date.now() });   // t981u r3: at = when the request started
    if (u.endsWith('/api/vault/me') && meDelayMs) await new Promise((r) => setTimeout(r, meDelayMs));
    if (u.endsWith('/api/vault/me') && meFail === 'throw') throw new TypeError('network');
    if (u.endsWith('/api/vault/me') && meFail) return new Response(JSON.stringify({ ok: false }), { status: meFail, headers: { 'Content-Type': 'application/json' } });
    if (u.endsWith('/api/vault/me')) return new Response(JSON.stringify({ ok: true, signedIn: false, username: null, sitekey }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (u.endsWith('/api/vault/code') && codeFail) return new Response(JSON.stringify({ ok: false, message: 'Use 3 to 20 letters, numbers, dots or underscores.' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    if (u.endsWith('/api/vault/code')) return new Response(JSON.stringify({ ok: true, message: 'sent' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    return new Response('{}', { status: 404 });
  };
  const host = document.createElement('div');
  document.head.append(host);
  const mod = await import(pathToFileURL(path.join(ROOT, 'apps/vinyl-vault/vault-account.js')).href + '?k=' + Math.random());
  mod.openSignIn(host, { title: 'Sign in to rate & comment' });
  await tick(40);
  const all = host.all(() => true);
  const email = all.find((e) => e.tagName === 'INPUT' && (e.attrs.type === 'email' || e.type === 'email'));
  const go = all.find((e) => e.tagName === 'BUTTON' && /vv-sh-primary/.test(e.className));
  const msg = all.find((e) => e.tagName === 'P' && e.has('vv-y'));
  const codePosts = () => calls.filter((c) => c.url.endsWith('/api/vault/code') && c.method === 'POST');
  const meCalls = () => calls.filter((c) => c.url.endsWith('/api/vault/me'));
  return { host, email, go, msg, codePosts, meCalls, pass: (tok) => cb && cb(tok), rendered: () => cb !== null };
}

// (1) sitekey, unticked
{
  const s = await sheet({ sitekey: '0xSITEKEY' });
  t('setup: email field, button and message found; widget rendered', !!s.email && !!s.go && !!s.msg && s.rendered());
  s.email.value = 'bpz82bear+guard@example.com';
  await s.go.click(); await tick(30);
  t('(1) unticked: no POST /api/vault/code', s.codePosts().length === 0, 'posts=' + s.codePosts().length);
  t('(1) unticked: message is "Tick the box first" and visible', s.msg.textContent === 'Tick the box first' && !s.msg.hidden, JSON.stringify(s.msg.textContent));
  t('(1) unticked: button usable afterwards', !s.go.disabled);
  // (1b) Enter
  await s.email.dispatch('keydown', { key: 'Enter' }); await tick(30);
  t('(1b) Enter, unticked: still no POST, same message', s.codePosts().length === 0 && s.msg.textContent === 'Tick the box first', 'posts=' + s.codePosts().length);
  // (2) tick, press again
  s.pass('TOK-123');
  await s.go.click(); await tick(30);
  const p = s.codePosts();
  t('(2) ticked: exactly one POST /api/vault/code carrying the token', p.length === 1 && p[0].body && p[0].body.turnstileToken === 'TOK-123', 'posts=' + p.length + ' token=' + (p[0] && p[0].body && p[0].body.turnstileToken));
}
// (3) no sitekey
{
  const s = await sheet({ sitekey: '' });
  s.email.value = 'bpz82bear+guard@example.com';
  await s.go.click(); await tick(30);
  t('(3) no sitekey: request sent as before', s.codePosts().length === 1, 'posts=' + s.codePosts().length);
}
// (4) me not answered yet (review round 1 finding): the press waits for the answer; then the guard applies
{
  const s = await sheet({ sitekey: '0xSITEKEY', meDelayMs: 1500 });
  s.email.value = 'bpz82bear+guard@example.com';
  await s.go.click(); await tick(30);
  t('(4) before /api/vault/me answers: no POST /api/vault/code', s.codePosts().length === 0, 'posts=' + s.codePosts().length);
  await new Promise((r) => setTimeout(r, 1900)); await tick(40);
  t('(4) me answered with a sitekey, box unticked: still no POST, message "Tick the box first", button usable', s.codePosts().length === 0 && s.msg.textContent === 'Tick the box first' && !s.go.disabled, 'posts=' + s.codePosts().length + ' msg=' + JSON.stringify(s.msg.textContent));
  s.pass('TOK-LATE');
  await s.go.click(); await tick(30);
  const p = s.codePosts();
  t('(4) after the box is ticked: one POST carrying the token', p.length === 1 && p[0].body && p[0].body.turnstileToken === 'TOK-LATE', 'posts=' + p.length);
}
{
  const s = await sheet({ sitekey: '', meDelayMs: 1500 });
  s.email.value = 'bpz82bear+guard@example.com';
  await s.go.click(); await tick(30);
  const waited = s.codePosts().length === 0 || (s.meCalls().length === 1 && s.codePosts()[0].at - s.meCalls()[0].at >= 1400);
  t('(4b) the early press sent nothing before me answered (any POST starts only after the delayed me answer)', waited, 'posts=' + s.codePosts().length + (s.codePosts().length ? ' post-minus-me-start ms=' + (s.codePosts()[0].at - s.meCalls()[0].at) : ''));
  await new Promise((r) => setTimeout(r, 1900)); await tick(40);
  t('(4b) me answered with no sitekey: the waiting press sends the request as before', s.codePosts().length === 1, 'posts=' + s.codePosts().length);
}
// (5) me fails
for (const f of [503, 'throw']) {
  const s = await sheet({ sitekey: '0xSITEKEY', meFail: f });
  await tick(40);
  s.email.value = 'bpz82bear+guard@example.com';
  await s.go.click(); await tick(30);
  t(`(5) me fails (${f}): no POST, "Tick the box first", button usable`, s.codePosts().length === 0 && s.msg.textContent === 'Tick the box first' && !s.go.disabled, 'posts=' + s.codePosts().length + ' msg=' + JSON.stringify(s.msg.textContent));
}
// (6) me never answers
{
  const s = await sheet({ sitekey: '0xSITEKEY', meDelayMs: 60000 });
  s.email.value = 'bpz82bear+guard@example.com';
  const t0 = Date.now();
  await s.go.click(); await tick(30);
  const dt = Date.now() - t0;
  t('(6) me never answers: press ends after ~4 s (not hung), no POST, "Tick the box first", button usable', dt >= 3500 && dt < 8000 && s.codePosts().length === 0 && s.msg.textContent === 'Tick the box first' && !s.go.disabled, 'ms=' + dt + ' posts=' + s.codePosts().length + ' msg=' + JSON.stringify(s.msg.textContent) + ' disabled=' + s.go.disabled);
}
// (7) server refuses: message shown
{
  const s = await sheet({ sitekey: '', codeFail: true });
  s.email.value = 'bpz82bear+guard@example.com';
  await s.go.click(); await tick(30);
  t('(7) server refuses the code request (400): the sheet shows the server message', s.codePosts().length === 1 && s.msg.textContent === 'Use 3 to 20 letters, numbers, dots or underscores.' && !s.msg.hidden, JSON.stringify(s.msg.textContent));
}
console.log(fails ? `FAIL t981u-vv-tick-guard (${fails} failing)` : 'PASS t981u-vv-tick-guard');
process.exit(fails ? 1 : 0);
