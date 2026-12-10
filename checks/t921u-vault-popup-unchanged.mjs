// t921u-vault-popup-unchanged (Blake GO 10:13 PM ET Dec 8 2026: "There are to be no changes to the current one until we thoroughly test and launch").
// Runs: Node 22+, no browser. Runtime ~1 s. Exit 0 = PASS, 1 = FAIL. A faithful behavioural test: the REAL apps/vinyl-vault/vinyl-vault.js is mounted on a minimal DOM
// stand-in (checks/lib/t921u-fake-dom.mjs) with the real records.json, a record is tapped, and the VISIBLE popup tree is serialised. The reference is the file at
// 9c3ebd3 (read with `git show` from this repo; with no git history, e.g. a pristine export, the tree's own file is the reference, so only the "control appears" half can fail).
// Protects: (1) when GET /api/vault/me is missing / 404 / refused / not JSON / not ok (today's GitHub Pages site), the popup (record tap and Discover & Listen,
// all-services and missing-service records) is IDENTICAL to 9c3ebd3, and the only requests are records.json and that one /api/vault/me probe on the first popup
// (none at mount, vault-account.js not requested); (2) only when /api/vault/me answers ok does the popup gain ONE .vv-btn control below the buttons:
// "Sign in to rate & comment" (or "@username"); (3) the lazy sheet (vault-account.js) opens only on tap, uses the existing .vv-* classes, offers the email ->
// 6-digit code (one-time-code, numeric) -> username steps against /api/vault/*, Escape closes the sheet before the popup, and a signed-in popup shows @username.
// PIECE 2 (t921u) extends it as a MEASUREMENT CHANGE (nothing loosened): /api/vault/record is answered separately from /api/vault/me (404 unless a test supplies it), and
// section (2b) asserts the new community section (see below). Fail-before for 2b: checks/logs/t921u-vault-popup-unchanged-p2-before.log (tip 4eb241e); pass-after: ...-p2-after.log.
// Evidence (new check: FAIL before, PASS after): checks/logs/t921u-vault-popup-unchanged-before.log (pristine export of 9c3ebd3, exit 1),
//   checks/logs/t921u-vault-popup-unchanged-after.log (this commit, exit 0).
// MEASUREMENT CHANGE (t936u, Blake Dec 9 2026 "Have + build the UI like h10." / "We don't need delete or report buttons."): the popup's service + Copy buttons are now 44px circles
// (icon only, aria-label = the old button text) in ONE row (.vv-actions replaces the .vv-btns grid), and the sign-in control carries .vv-signin. "Identical to 9c3ebd3" therefore means:
// every byte OUTSIDE that row is identical, and the row says the same thing (same services with the same links, same Copy, same "Not on X" / "only on vinyl" sentences) in the new form.
// Nothing else is loosened. The unknown-class tests also accept classes the lazy modules define in their OWN <style> (vault-community.js, vault-account.js).
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { install, visible } from './lib/t921u-fake-dom.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };

// ---- the two apps: this tree, and the 9c3ebd3 reference ----
const VV = path.join(ROOT, 'apps/vinyl-vault/vinyl-vault.js');
const RECORDS = readFileSync(path.join(ROOT, 'apps/vinyl-vault/records.json'), 'utf8');
let refSrc = null;
try { refSrc = execFileSync('git', ['show', '9c3ebd3:apps/vinyl-vault/vinyl-vault.js'], { cwd: ROOT, maxBuffer: 1 << 24, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (_) { refSrc = null; }
const tmp = mkdtempSync(path.join(tmpdir(), 'vvref-'));
mkdirSync(path.join(tmp, 'apps/vinyl-vault'), { recursive: true });
writeFileSync(path.join(tmp, 'apps/vinyl-vault/vinyl-vault.js'), refSrc !== null ? refSrc : readFileSync(VV));
// no git: this tree's vinyl-vault.js stands in; it imports ./vv-motion.js and lazily loads vault-*.js, so every sibling module goes alongside it
if (refSrc === null) for (const f of readdirSync(path.dirname(VV))) if (f.endsWith('.js') && f !== 'vinyl-vault.js') writeFileSync(path.join(tmp, 'apps/vinyl-vault', f), readFileSync(path.join(path.dirname(VV), f)));
const mine = await import(pathToFileURL(VV).href);
const ref = await import(pathToFileURL(path.join(tmp, 'apps/vinyl-vault/vinyl-vault.js')).href);
t('reference 9c3ebd3 vinyl-vault.js is readable with git (else this tree stands in for it)', refSrc !== null, refSrc === null ? 'no git history here' : '');

const tick = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
const realRandom = Math.random;

// ---- one run: mount an app, tap a record (or Discover), return what a visitor can see ----
async function run(mod, { me, action = 'tap', pick = 0, extra, rec } = {}) {
  Math.random = () => 0.37;                       // identical shuffle / discover pick in every run
  const dom = install({});
  const requests = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    requests.push((init.method || 'GET') + ' ' + u.replace(/^https:\/\/blakezuniga\.com/, ''));
    if (u.endsWith('records.json')) return new Response(RECORDS, { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (u.includes('/api/vault/record')) return rec ? rec(u, init) : new Response('', { status: 404 });   // piece 2: the community read; absent unless a test supplies it
    if (u.includes('/api/vault/')) return extra ? extra(u, init) : me(u, init);
    return new Response('{}', { status: 404 });
  };
  const host = new (dom.document.createElement('div').constructor)('div');
  const h = mod.mountVinylVault(host, { recordsUrl: 'https://blakezuniga.com/apps/vinyl-vault/records.json' });
  await tick();
  const rootEl = host.children.find((c) => c.tagName === 'DIV');
  const atMount = requests.slice();
  const cells = rootEl.all((e) => e.has('vv-cell'));
  if (action === 'tap') await cells[pick].click();
  else await rootEl.all((e) => e.has('vv-disc'))[0].click();
  await tick();
  const pop = rootEl.all((e) => e.has('vv-pop'))[0];
  return { h, dom, host, rootEl, pop, shown: pop ? visible(pop) : '', requests, atMount, cells };
}
const ROW = /<div class="vv-(?:btns|actions)"[^>]*>([\s\S]*?)<\/div>/;
const rowSig = (html) => {
  const row = (html.match(ROW) || [])[1] || '';
  const links = [...row.matchAll(/<a class="vv-btn[^"]*"([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => [(/aria-label="([^"]*)"/.exec(m[1]) || [])[1] || m[2].replace(/<[^>]*>/g, ''), (/href="([^"]*)"/.exec(m[1]) || [])[1], (/target="([^"]*)"/.exec(m[1]) || [])[1], (/rel="([^"]*)"/.exec(m[1]) || [])[1]]);
  const copy = /<button class="vv-btn vv-(?:copy|ico)"[^>]*(?:aria-label="Copy"|>Copy<)/.test(row);
  const sentences = [...row.matchAll(/<p class="vv-only"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => m[1]);
  return JSON.stringify({ links, copy, sentences });
};
// same popup apart from the button row; and the row says the same thing
const eqPop = (a, b) => a.replace(ROW, '<ROW/>') === b.replace(ROW, '<ROW/>') && rowSig(a) === rowSig(b) && a.length > 200 && /<ROW\/>/.test(a.replace(ROW, '<ROW/>'));
const R = (status, body, headers) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });

// ================= (1) the API is absent or unusable: identical to 9c3ebd3 =================
const absent = {
  '404 (GitHub Pages today)': () => R(404, '<html>Not found</html>'),
  'network error': () => { throw new TypeError('Failed to fetch'); },
  '200 but HTML (a dev server)': () => R(200, '<!doctype html><title>x</title>'),
  '503 {ok:false}': () => R(503, { ok: false }),
  '200 {ok:false}': () => R(200, { ok: false }),
  '500 empty': () => R(500, ''),
};
const mix = [['tap', 0], ['tap', 5], ['tap', 40], ['discover', 0]];
let allSame = true, firstDiff = '';
for (const [label, me] of Object.entries(absent)) {
  for (const [action, pick] of mix) {
    const a = await run(ref, { me, action, pick }), b = await run(mine, { me, action, pick });
    const same = eqPop(a.shown, b.shown);
    if (!same && allSame) { allSame = false; firstDiff = `${label} / ${action} ${pick}`; }
    a.h.unmount(); b.h.unmount();
  }
  t(`API ${label}: popup (4 records/modes) is identical to 9c3ebd3`, allSame, firstDiff);
}
{
  const a = await run(ref, { me: absent['404 (GitHub Pages today)'], action: 'tap', pick: 0 }), b = await run(mine, { me: absent['404 (GitHub Pages today)'], action: 'tap', pick: 0 });
  t('API missing: no "Sign in" text anywhere visible in the popup', !/sign in|rate & comment|@/i.test(b.shown.replace(/<[^>]*>/g, ' ')) && eqPop(a.shown, b.shown));
  t('API missing: the mount makes NO /api/vault request and does not fetch vault-account.js', !b.atMount.some((r) => /api\/vault|vault-account/.test(r)) && b.atMount.length === 1 && /records\.json$/.test(b.atMount[0]), b.atMount.join(' | '));
  t('API missing: opening the popup makes exactly ONE extra request (GET /api/vault/me), never vault-account.js', b.requests.filter((r) => /api\/vault/.test(r)).join() === 'GET /api/vault/me' && !b.requests.some((r) => /vault-account/.test(r)) && a.requests.length + 1 === b.requests.length, b.requests.join(' | '));
  const second = b.cells[1]; await second.click(); await tick();
  t('API missing: the probe happens once (a second tap does not repeat it)', b.requests.filter((r) => /api\/vault\/me/.test(r)).length === 1);
  const hiddenCtl = b.pop.all((e) => e.has('vv-spin') && e.textContent === '' ).length;
  void hiddenCtl;
  a.h.unmount(); b.h.unmount();
}

// ================= (2) the API answers: ONE new control, under the buttons =================
try {
  const out = await run(mine, { me: () => R(200, { ok: true, signedIn: false, username: null, sitekey: '1x00000000000000000000AA' }, { 'Content-Type': 'application/json' }) });
  const ctl = out.pop.all((e) => e.tagName === 'BUTTON' && e.textContent === 'Sign in to rate & comment');
  t('API ok, signed out: exactly one "Sign in to rate & comment" button, a .vv-btn, visible', ctl.length === 1 && ctl[0].has('vv-btn') && !ctl[0].hidden);
  const card = out.pop.children[0];
  const idx = (txt) => card.children.findIndex((c) => c instanceof Object && c.textContent === txt);
  const btnsIdx = card.children.findIndex((c) => c.has && c.has('vv-actions'));
  t('API ok: the control sits in the card BELOW the service buttons (.vv-actions) and the Copy button', btnsIdx >= 0 && card.children.indexOf(ctl[0]) > btnsIdx);
  const ref0 = await run(ref, { me: () => R(404, '') });
  const strip = (s) => s.replace(/<button class="vv-btn vv-spin vv-signin"[^>]*>Sign in to rate &amp; comment<\/button>|<button class="vv-btn vv-spin vv-signin"[^>]*>Sign in to rate & comment<\/button>/, '');
  t('API ok: apart from that one control the popup equals 9c3ebd3', eqPop(strip(out.shown), ref0.shown) && out.shown !== strip(out.shown), '');
  void idx;
  ref0.h.unmount(); out.h.unmount();

  const signed = await run(mine, { me: () => R(200, { ok: true, signedIn: true, username: 'blakefan', sitekey: '' }) });
  t('API ok, signed in: the control reads "@blakefan"', signed.pop.all((e) => e.tagName === 'BUTTON' && e.textContent === '@blakefan' && !e.hidden).length === 1);
  const before = signed.requests.length; await signed.pop.all((e) => e.textContent === '@blakefan')[0].click(); await tick();
  t('API ok, signed in: tapping the name opens nothing (piece 2 owns it) and loads no module', signed.rootEl.all((e) => e.getAttribute && e.getAttribute('aria-label') === 'Sign in to Vinyl Vault').length === 0 && signed.requests.length === before);
  signed.h.unmount();
  const nameless = await run(mine, { me: () => R(200, { ok: true, signedIn: true, username: null, sitekey: '' }) });
  t('API ok, signed in without a username: the control reads "Signed in"', nameless.pop.all((e) => e.tagName === 'BUTTON' && e.textContent === 'Signed in' && !e.hidden).length === 1);
  nameless.h.unmount();
} catch (e) { t('section (2) ran to the end', false, String(e && e.message).slice(0, 120)); }

// ================= (2b) piece 2 (t921u, MEASUREMENT CHANGE: this check is extended, nothing loosened): the community section =================
// With /api/vault/me ok but /api/vault/record failing, the popup is the piece-1 popup (control only). With record ok, ONE section appears below the control
// (rating line, ten score buttons, comment box, Post), built only from existing classes, and apart from that control + section the popup equals 9c3ebd3.
try {
  const meOk = () => R(200, { ok: true, signedIn: false, username: null, sitekey: '' });
  const ref0 = await run(ref, { me: () => R(404, '') });
  const stripCtl = (s) => s.replace(/<button class="vv-btn vv-spin vv-signin"[^>]*>Sign in to rate &amp; comment<\/button>|<button class="vv-btn vv-spin vv-signin"[^>]*>Sign in to rate & comment<\/button>/, '');
  const recFail = { '404': () => R(404, ''), '503 {ok:false}': () => R(503, { ok: false }), '200 {ok:false}': () => R(200, { ok: false }), 'network error': () => { throw new TypeError('Failed to fetch'); }, 'not JSON': () => R(200, '<html>') };
  for (const [label, rec] of Object.entries(recFail)) {
    const o = await run(mine, { me: meOk, rec });
    t(`record API ${label}: the popup is the piece-1 popup (control only, no community section visible)`, eqPop(stripCtl(o.shown), ref0.shown) && /rate &amp; comment|rate & comment/.test(o.shown) && !/Add a comment|ratings?<|Be the first/.test(o.shown), '');
    o.h.unmount();
  }
  const summary = { ok: true, record_key: '001', avg: 8.4, count: 37, mine: null, owner: false, commentMax: 500, scoreMin: 1, scoreMax: 10, next: null, comments: [{ id: 'cmt_' + 'a'.repeat(32), username: 'blakefan', at: Date.now() - 3 * 3600e3, body: 'Great <b>record</b>', state: 'visible', mine: false }] };
  const o = await run(mine, { me: meOk, rec: () => R(200, summary) });
  const card = o.pop.children[0];
  const ctlIdx = card.children.findIndex((c) => c.textContent === 'Sign in to rate & comment');
  const secIdx = card.children.findIndex((c) => c.all && c.tagName === 'DIV' && c.has('vv-cm'));
  t('API ok + record ok: ONE community section sits right below the account control and above the hidden copy field', ctlIdx >= 0 && secIdx === ctlIdx + 1 && !card.children[secIdx].hidden);
  const sec = card.children[secIdx];
  t('section: rating line "8.4 / 10 · 37 ratings", ten buttons 1..10, a .vv-cm-field comment box, a Post .vv-cm-btn, the comment as plain text',
    sec.textContent.includes('8.4 / 10 · 37 ratings') && sec.all((e) => e.tagName === 'BUTTON' && /^(?:[1-9]|10)$/.test(e.textContent)).length === 10
    && sec.all((e) => e.tagName === 'INPUT' && e.has('vv-cm-field')).length === 1 && sec.all((e) => e.tagName === 'BUTTON' && e.textContent === 'Post' && e.has('vv-cm-btn')).length === 1
    && sec.textContent.includes('Great <b>record</b>') && sec.all((e) => e.tagName === 'B' && !e.has('vv-cm-big')).length === 0);
  const used = new Set(); const walk = (e) => { for (const c of e.className.split(/\s+/)) if (c) used.add(c); e.children.forEach((k) => k instanceof Object && k.className !== undefined && walk(k)); };
  walk(sec);
  const css = readFileSync(VV, 'utf8').match(/const CSS = `([\s\S]*?)`;/)[1] + (readFileSync(path.join(ROOT, 'apps/vinyl-vault/vault-community.js'), 'utf8').match(/const CSS = `([\s\S]*?)`;/) || [])[1];
  const unknownCls = [...used].filter((c) => !new RegExp('\\.' + c.replace(/[-]/g, '\\-') + '(?![\\w-])').test(css));
  t('section: built only from classes the Vinyl Vault CSS or the module\'s own <style> defines (no undefined class)', unknownCls.length === 0 && used.has('vv-cm-btn') && used.has('vv-cm-field'), unknownCls.join(','));
  const kept = card.children.slice(); card.children = card.children.filter((c) => c !== sec && c.textContent !== 'Sign in to rate & comment');
  t('API ok + record ok: apart from the control, the section and the button row (same content) the popup equals 9c3ebd3', eqPop(visible(o.pop), ref0.shown));
  card.children = kept;
  t('requests: records.json, ONE /api/vault/me, ONE record read for the tapped record, nothing else', o.requests.filter((r) => /api\/vault/.test(r)).join() === 'GET /api/vault/me,GET /api/vault/record?r=' + o.pop.dataset.id, o.requests.join(' | '));
  ref0.h.unmount(); o.h.unmount();
} catch (e) { t('section (2b) ran to the end', false, String(e && e.message).slice(0, 160)); }

// ================= (3) the lazy sign-in sheet =================
try {
  const calls = [];
  const state = { needsUsername: true };
  const api = async (u, init = {}) => {
    const p = u.replace(/^.*\/api\/vault\//, '');
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ p, method: init.method || 'GET', body });
    if (p === 'me') return R(200, { ok: true, signedIn: false, username: null, sitekey: '1x00000000000000000000AA' });
    if (p === 'code') return body.email === 'a@gmial.com' ? R(400, { ok: false, message: 'Please check that and try again.', suggestion: 'a@gmail.com' }) : R(200, { ok: true, message: 'If that email can sign in, a code is on its way.' });
    if (p === 'verify') return body.code === '123456' ? R(200, { ok: true, signedIn: true, username: state.needsUsername ? null : 'oldhand', needsUsername: state.needsUsername }) : R(400, { ok: false, message: "That code didn't work. Check it or ask for a new one." });
    if (p === 'username') return body.username === 'taken' ? R(409, { ok: false, message: 'That name is taken. Try another.' }) : R(200, { ok: true, signedIn: true, username: body.username });
    return R(404, '{}');
  };
  const out = await run(mine, { extra: api });
  const win = globalThis.window;
  const widgets = []; let lastO = null;
  win.turnstile = { render: (c, o) => { widgets.push({ c, o }); lastO = o; Promise.resolve().then(() => o.callback('tok-1')); return 'w1'; }, reset() { widgets.push('reset'); Promise.resolve().then(() => lastO.callback('tok-1')); }, remove() { widgets.push('remove'); } };
  const sheetOf = () => out.rootEl.all((e) => e.getAttribute && e.getAttribute('aria-label') === 'Sign in to Vinyl Vault')[0];
  t('sheet: not present before the tap', !sheetOf());
  const open = out.pop.all((e) => e.textContent === 'Sign in to rate & comment')[0];
  await open.click(); await tick(30);
  let sheet = sheetOf();
  t('sheet: opens on the tap, inside the Vinyl Vault root, as a .vv-pop dialog', !!sheet && sheet.has('vv-pop') && sheet.getAttribute('role') === 'dialog' && sheet.parent === out.rootEl);
  const usedClasses = new Set(); const walk = (e) => { for (const c of e.className.split(/\s+/)) if (c) usedClasses.add(c); e.children.forEach((k) => k instanceof Object && k.className !== undefined && walk(k)); };
  walk(sheet);
  const css = readFileSync(VV, 'utf8').match(/const CSS = `([\s\S]*?)`;/)[1] + (readFileSync(path.join(ROOT, 'apps/vinyl-vault/vault-account.js'), 'utf8').match(/const CSS = `([\s\S]*?)`;/) || [])[1];
  const unknown = [...usedClasses].filter((c) => !new RegExp('\\.' + c.replace(/[-]/g, '\\-') + '(?![\\w-])').test(css));
  t('sheet: built only from classes the Vinyl Vault CSS or the sheet\'s own <style> defines (no undefined class)', unknown.length === 0 && usedClasses.has('vv-btn') && usedClasses.has('vv-card'), unknown.join(','));
  t('sheet: the Turnstile widget is rendered with the key the API gave, and its script is requested only now (or already present)', widgets.length >= 1 && widgets[0].o.sitekey === '1x00000000000000000000AA');
  const inputs = () => sheet.all((e) => e.tagName === 'INPUT' && !e.hidden), btns = () => sheet.all((e) => e.tagName === 'BUTTON' && !e.hidden && e.has('vv-spin'));
  const go = () => btns().find((b) => !/^(Back|Use a different email|Not now)$/.test(b.textContent));
  t('sheet: step 1 asks for the email (and an optional username) and offers "Email me a code"', inputs().length === 2 && inputs()[0].type === 'email' && inputs()[0].autocomplete === 'email' && go().textContent === 'Email me a code');
  inputs()[0].value = 'a@gmial.com'; await go().click(); await tick();
  t('sheet: a typo email shows the server suggestion and stays on step 1', /Did you mean a@gmail.com\?/.test(sheet.textContent) && go().textContent === 'Email me a code');
  inputs()[0].value = 'me@example.org'; inputs()[1].value = ' Fresh_Name '; await go().click(); await tick();
  const codeCall = calls.filter((c) => c.p === 'code').pop();
  t('sheet: step 1 POSTs email + username + the Turnstile token to /api/vault/code', codeCall.method === 'POST' && codeCall.body.email === 'me@example.org' && codeCall.body.username === 'Fresh_Name' && codeCall.body.turnstileToken === 'tok-1', JSON.stringify(codeCall.body));
  t('sheet: the Turnstile widget is reset after the attempt', widgets.includes('reset'));
  const codeField = inputs()[0];
  t('sheet: step 2 is the 6-digit code: one-time-code, numeric keypad, 6 chars', inputs().length === 1 && codeField.autocomplete === 'one-time-code' && codeField.inputMode === 'numeric' && codeField.maxLength === 6 && go().textContent === 'Sign in');
  codeField.value = '000000'; await go().click(); await tick();
  t('sheet: a wrong code shows the generic message and stays on step 2', /That code didn't work/.test(sheet.textContent) && go().textContent === 'Sign in');
  codeField.value = '123456'; await go().click(); await tick();
  t('sheet: a right code for an account without a name moves to step 3 (username)', go().textContent === 'Save name' && inputs()[0].autocomplete === 'username');
  inputs()[0].value = 'taken'; await go().click(); await tick();
  t('sheet: a taken name shows the server message and stays on step 3', /That name is taken/.test(sheet.textContent) && go().textContent === 'Save name');
  let signedIn = null;
  inputs()[0].value = 'zed_9'; await go().click(); await tick();
  const painted = out.pop.all((e) => e.tagName === 'BUTTON' && e.textContent === '@zed_9' && !e.hidden).length;
  t('sheet: saving the name closes the sheet and the popup control reads "@zed_9"', !sheetOf() && painted === 1);
  void signedIn;
  t('sheet: every request went to /api/vault/* (same origin, no secrets in the module)', calls.every((c) => /^(me|code|verify|username)$/.test(c.p)) && !/(secret|api[_-]?key|token\s*[:=]\s*['"][A-Za-z0-9]{12})/i.test(readFileSync(path.join(ROOT, 'apps/vinyl-vault/vault-account.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/turnstileToken/g, '')));
  out.h.unmount();

  // an account that already has a name skips step 3; Escape closes the sheet first, the popup second
  state.needsUsername = false;
  const out2 = await run(mine, { extra: api });
  const sheet2Of = () => out2.rootEl.all((e) => e.getAttribute && e.getAttribute('aria-label') === 'Sign in to Vinyl Vault')[0];
  await out2.pop.all((e) => e.textContent === 'Sign in to rate & comment')[0].click(); await tick(30);
  sheet = sheet2Of();
  const kEv = await globalThis.window.key('Escape');
  t('Escape with the sheet open does not close the record popup (the sheet owns it)', !out2.pop.hidden && !kEv.stopped);
  await sheet.dispatch('keydown', { key: 'Escape' });
  t('Escape on the sheet closes only the sheet; a second Escape closes the popup', !sheet2Of() && !out2.pop.hidden && (await globalThis.window.key('Escape'), out2.pop.hidden === true));
  await out2.cells[0].click(); await tick();
  await out2.pop.all((e) => e.textContent === 'Sign in to rate & comment')[0].click(); await tick(30);
  sheet = sheet2Of();
  const inp = sheet.all((e) => e.tagName === 'INPUT' && !e.hidden);
  inp[0].value = 'old@example.org'; await sheet.all((e) => e.tagName === 'BUTTON' && e.textContent === 'Email me a code')[0].click(); await tick();
  sheet.all((e) => e.tagName === 'INPUT' && !e.hidden)[0].value = '123456'; await sheet.all((e) => e.tagName === 'BUTTON' && e.textContent === 'Sign in')[0].click(); await tick();
  t('sheet: an account that already has a name signs in without step 3 and the control shows @oldhand', !sheet2Of() && out2.pop.all((e) => e.tagName === 'BUTTON' && e.textContent === '@oldhand' && !e.hidden).length === 1);
  out2.h.unmount();
  t('sheet: vault-account.js defines no window globals', !/window\.\w+\s*=[^=]/.test(readFileSync(path.join(ROOT, 'apps/vinyl-vault/vault-account.js'), 'utf8')) && !/globalThis\.\w+\s*=[^=]/.test(readFileSync(path.join(ROOT, 'apps/vinyl-vault/vault-account.js'), 'utf8')));
} catch (e) { t('section (3) ran to the end', false, String(e && e.message).slice(0, 120)); }
// p3fix: this check must also run in a pristine export with no .git (vinyl-vault.js imports ./vv-motion.js, which the fallback copy has to carry along)
if (!process.env.T921U_NOGIT_CHILD) {
  const ex = mkdtempSync(path.join(tmpdir(), 'vvexport-'));
  mkdirSync(path.join(ex, 'checks/lib'), { recursive: true });
  mkdirSync(path.join(ex, 'apps/vinyl-vault'), { recursive: true });
  for (const f of ['checks/t921u-vault-popup-unchanged.mjs', 'checks/lib/t921u-fake-dom.mjs', 'apps/vinyl-vault/vinyl-vault.js', 'apps/vinyl-vault/vv-motion.js', 'apps/vinyl-vault/vv-icons.js', 'apps/vinyl-vault/vault-account.js', 'apps/vinyl-vault/vault-api.js', 'apps/vinyl-vault/vault-community.js', 'apps/vinyl-vault/records.json']) writeFileSync(path.join(ex, f), readFileSync(path.join(ROOT, f)));
  let code = 0, out = '';
  try { out = execFileSync(process.execPath, [path.join(ex, 'checks/t921u-vault-popup-unchanged.mjs')], { cwd: ex, env: { ...process.env, T921U_NOGIT_CHILD: '1', GIT_DIR: path.join(ex, '.no-such-git') }, stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 }).toString(); } catch (e) { code = e.status || 1; out = String(e.stderr || '') + String(e.stdout || ''); }
  // with no git history the tree's own file stands in for 9c3ebd3, so the two assertions that need a DIFFERENT reference (reference readable; the one extra /me request vs the reference) may fail by design;
  // what must not happen is a crash (ERR_MODULE_NOT_FOUND for ./vv-motion.js): the check has to run to its summary line with the other assertions passing
  const fl = out.split('\n').filter((l) => /^FAIL /.test(l) && !/^FAIL t921u-vault-popup-unchanged/.test(l));
  const okLines = out.split('\n').filter((l) => /^PASS /.test(l)).length;
  t('p3fix: in a copy with no .git the check runs to its summary line (no ERR_MODULE_NOT_FOUND / crash) with 40+ assertions passing and only the git-reference ones failing', !existsSync(path.join(ex, '.git')) && !/ERR_MODULE_NOT_FOUND|Error:/.test(out) && /^(PASS|FAIL) t921u-vault-popup-unchanged/m.test(out) && okLines >= 40 && fl.every((l) => /reference 9c3ebd3|ONE extra request/.test(l)), 'exit ' + code + ' pass=' + okLines + ' fails=' + fl.map((l) => l.slice(0, 60)).join(' | ') + ' ' + (/ERR_MODULE_NOT_FOUND[^\n]*/.exec(out) || [''])[0].slice(0, 120));
}
Math.random = realRandom;
console.log(fails ? `FAIL t921u-vault-popup-unchanged (${fails} failing)` : 'PASS t921u-vault-popup-unchanged');
process.exit(fails ? 1 : 0);
