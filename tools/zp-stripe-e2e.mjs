#!/usr/bin/env node
// tools/zp-stripe-e2e.mjs (WB-38, dev tool, NOT deployed code). Run by WEBSITE after the preview deploy, never by the proofs:
//   node tools/zp-stripe-e2e.mjs --base https://pay-test.bz-zp-preview.pages.dev [--shots <dir>]
// Drives the REAL preview in Stripe TEST mode: (a) notes without a cookie -> 401/403; (b) for each plan POST /api/zp-checkout -> a
// checkout.stripe.com url (X-ZP-Pay-Mode not mock); (c) Playwright pays on the hosted Checkout page with the TEST card 4242 4242 4242
// 4242 (any future expiry, CVC 123); the browser lands on <base>/zp-member/success/?session_id=cs_test_... and the page sets the
// zp_access cookie; (d) with that cookie: notes 200 (sentinel) and /api/zp-session member:true; (e) a webhook POST with a bogus
// Stripe-Signature -> 400, and with no header -> 400; the member cookie with one character flipped -> notes 401.
// Prints a table per plan with the cs_test_ session id. Never prints a key, a cookie or a token. Exit 0 only if EVERY assertion passed;
// a missing Playwright or a blocked/changed hosted page FAILS loudly (no skipping).
// The pure parts (parseArgs, redact, the assertions on canned responses, tamper, exitCodeFor) are unit-proven in checks/proof-zp-pay.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { COOKIE_NAME, PLANS } from '../shared/zp-pay-config.js';
import { launchBrowser, loadPlaywright } from './zp-pw-launch.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_SHOTS = path.resolve(HERE, '../../module-system-notes/build-t640u');
const TEST_CARD = '4242424242424242';

/* ---------------- pure parts ---------------- */
export function parseArgs(argv) {
  const out = { base: null, shots: DEFAULT_SHOTS, plans: Object.keys(PLANS) };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--base') out.base = argv[++i];
    else if (a === '--shots') out.shots = path.resolve(argv[++i] || '');
    else throw new Error('unknown argument: ' + a);
  }
  if (!out.base) throw new Error('--base <https://host> is required');
  let u;
  try { u = new URL(out.base); } catch (_) { throw new Error('--base is not a URL'); }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.pathname !== '/' || u.search || u.hash) throw new Error('--base must be https://<host> (no path, port, query or credentials)');
  out.base = u.origin;
  return out;
}

// removes every key, webhook secret, bearer value, cookie value and JWT-shaped token from a text before it is printed
// a Checkout Session id cut to its first 12 characters (zp-pay5 F2: full cs_test_ ids never reach stdout or a log file)
export const SESSION_ID_SHOWN = 12;
export const shortId = (id) => (typeof id === 'string' && id ? id.slice(0, SESSION_ID_SHOWN) + '...' : '-');

export function redact(text) {
  return String(text)
    .replace(/\bcs_(test|live)_[A-Za-z0-9]+/g, (m) => shortId(m))
    .replace(/\b(sk|rk|pk)_(test|live)_[A-Za-z0-9]+/g, '[redacted]')
    .replace(/whsec_[A-Za-z0-9]+/g, '[redacted]')
    .replace(new RegExp(COOKIE_NAME + '=[^;\\s]+', 'g'), COOKIE_NAME + '=[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[redacted]');
}

const res_ = (pass, detail) => ({ pass: !!pass, detail: redact(detail) });

export function assertNotesDenied(r, sentinel) {
  const pass = (r.status === 401 || r.status === 403) && !(sentinel && String(r.text || '').includes(sentinel));
  return res_(pass, 'status ' + r.status + (pass ? ', no notes' : ', NOTES OR UNEXPECTED STATUS'));
}
export function assertNotesOk(r, sentinel) {
  const pass = r.status === 200 && !!sentinel && String(r.text || '').includes(sentinel);
  return res_(pass, 'status ' + r.status + (pass ? ', notes present' : ''));
}
export function assertCheckoutUrl(r) {
  const url = r.json && r.json.url;
  const mockHeader = r.headers && typeof r.headers.get === 'function' ? r.headers.get('x-zp-pay-mode') : null;
  const pass = r.status === 200 && typeof url === 'string' && url.startsWith('https://checkout.stripe.com/') && mockHeader !== 'mock' && !/mock/i.test(String(r.text || ''));
  return res_(pass, pass ? 'checkout.stripe.com url' : 'status ' + r.status + ' (not a Stripe hosted url, or mock)');
}
export function assertSetsCookie(setCookie) {
  const s = String(setCookie || '');
  const pass = new RegExp('^' + COOKIE_NAME + '=[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+').test(s) && /;\s*HttpOnly/i.test(s) && /;\s*Secure/i.test(s) && /;\s*SameSite=Lax/i.test(s);
  return res_(pass, pass ? COOKIE_NAME + ' HttpOnly Secure SameSite=Lax' : 'cookie missing or without the HttpOnly / Secure / SameSite=Lax flags');
}
export function assertSession(r, plan) {
  const pass = r.status === 200 && !!r.json && r.json.member === true && r.json.plan === plan;
  return res_(pass, 'status ' + r.status + (pass ? ', member ' + plan : ''));
}
export function assertRejected(r, status) {
  return res_(r.status === status, 'status ' + r.status + ' (want ' + status + ')');
}
// one character of the PAYLOAD part flipped (same length, same shape): the signature must no longer match
export function tamper(token) {
  const dot = token.indexOf('.');
  const j = Math.max(1, Math.floor(dot / 2));
  const c = token[j] === 'A' ? 'B' : 'A';
  return token.slice(0, j) + c + token.slice(j + 1);
}
export function exitCodeFor(results) {
  return Array.isArray(results) && results.length > 0 && results.every((r) => r && r.pass === true) ? 0 : 1;
}
export function formatTable(rows) {
  const cols = Object.keys(rows[0] || {});
  const w = cols.map((c) => Math.max(c.length, ...rows.map((r) => String(r[c]).length)));
  const line = (vals) => vals.map((v, i) => String(v).padEnd(w[i])).join('  ');
  return [line(cols), line(w.map((x) => '-'.repeat(x))), ...rows.map((r) => line(cols.map((c) => r[c])))].join('\n');
}

/* ---------------- network / browser part (not run by the proofs) ---------------- */
async function driveHostedCheckout(PW, plan, url, email, shots) {
  const browser = await launchBrowser(PW);
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    const field = async (label, sels, value) => {
      for (const s of sels) {
        const loc = page.locator(s).first();
        if ((await loc.count()) > 0) { await loc.waitFor({ state: 'visible', timeout: 30000 }); await loc.fill(value); return; }
      }
      throw new Error(`hosted Checkout: no field for ${label} (automation blocked or the page changed)`);
    };
    await field('email', ['#email', 'input[name="email"]', 'input[type="email"]'], email);
    await field('card number', ['#cardNumber', 'input[autocomplete="cc-number"]', 'input[name="cardNumber"]'], TEST_CARD);
    await field('expiry', ['#cardExpiry', 'input[autocomplete="cc-exp"]', 'input[name="cardExpiry"]'], '12 / 39');
    await field('CVC', ['#cardCvc', 'input[autocomplete="cc-csc"]', 'input[name="cardCvc"]'], '123');
    await field('name on card', ['#billingName', 'input[autocomplete="cc-name"]', 'input[name="billingName"]'], 'Blake Test');
    await field('postcode', ['#billingPostalCode', 'input[autocomplete="postal-code"]', 'input[name="billingPostalCode"]'], '10001');
    // untick "save my information" style boxes (Link) so no sign-up step blocks the payment
    for (const box of await page.locator('input[type="checkbox"]:checked').all()) { try { await box.uncheck({ timeout: 2000 }); } catch (_) { } }
    fs.mkdirSync(shots, { recursive: true });
    await page.screenshot({ path: path.join(shots, `zp-stripe-checkout-${plan}.png`), fullPage: true });
    const pay = page.locator('button[type="submit"]').first();
    if ((await pay.count()) === 0) throw new Error('hosted Checkout: no submit button (automation blocked or the page changed)');
    await pay.click({ timeout: 30000 });
    await page.waitForURL(/\/zp-member\/success\//, { timeout: 150000 });
    const landed = new URL(page.url());
    const sessionId = landed.searchParams.get('session_id') || '';
    // the success page calls /api/zp-claim and sets the cookie: poll the browser cookie jar (values stay in memory, never printed)
    let token = null;
    for (let i = 0; i < 60 && !token; i++) {
      const c = (await ctx.cookies(landed.origin)).find((x) => x.name === COOKIE_NAME);
      if (c) token = c.value; else await page.waitForTimeout(500);
    }
    await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => { });
    await page.screenshot({ path: path.join(shots, `zp-stripe-success-${plan}.png`), fullPage: true });
    return { sessionId, token, origin: landed.origin };
  } finally {
    await browser.close();
  }
}

async function main(argv) {
  let args;
  try { args = parseArgs(argv); } catch (e) { console.log('FAIL usage: ' + e.message); return 2; }
  const D = await import(pathToFileURL(path.join(HERE, '../functions/_lib/zp-notes-data.js')).href);
  const SENT = D.ZP_NOTES_SENTINEL;
  const PW = loadPlaywright();
  if (!PW) { console.log('FAIL Playwright not available: the hosted Checkout step cannot run (this is a failure, not a skip)'); return 1; }
  const results = [];
  const rec = (name, r) => { results.push(r); console.log(`${r.pass ? 'PASS' : 'FAIL'} ${name} — ${r.detail}`); return r; };
  const http = async (p, init = {}) => {
    const r = await fetch(args.base + p, { redirect: 'manual', ...init });
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch (_) { json = null; }
    return { status: r.status, headers: r.headers, text, json };
  };
  const table = [];
  try {
    rec('(a) GET /api/zp-notes with NO cookie -> 401/403, no notes', assertNotesDenied(await http('/api/zp-notes'), SENT));
    for (const plan of args.plans) {
      const email = `blake-test+${plan}@example.com`;
      const row = { plan, session: '-', checkout: 'FAIL', paid: 'FAIL', notes: 'FAIL', member: 'FAIL', webhook: 'FAIL', tamper: 'FAIL' };
      table.push(row);
      const co = await http('/api/zp-checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan, email }) });
      const ca = rec(`(b ${plan}) POST /api/zp-checkout -> a checkout.stripe.com url, X-ZP-Pay-Mode not mock`, assertCheckoutUrl(co));
      row.checkout = ca.pass ? 'PASS' : 'FAIL';
      if (!ca.pass) continue;
      const got = await driveHostedCheckout(PW, plan, co.json.url, email, args.shots);
      row.session = shortId(got.sessionId);
      const paidOk = rec(`(c ${plan}) hosted Checkout (test card) -> success page with session_id=cs_test_..., and the zp_access cookie is set`, {
        pass: /^cs_test_[A-Za-z0-9]{8,}$/.test(got.sessionId) && !!got.token,
        detail: (got.sessionId ? 'session ' + shortId(got.sessionId) : 'no session id') + (got.token ? ', cookie set' : ', NO cookie'),
      });
      row.paid = paidOk.pass ? 'PASS' : 'FAIL';
      if (!paidOk.pass) continue;
      const cookie = { cookie: `${COOKIE_NAME}=${got.token}` };
      row.notes = rec(`(d ${plan}) GET /api/zp-notes with the member cookie -> 200 with the sample notes`, assertNotesOk(await http('/api/zp-notes', { headers: cookie }), SENT)).pass ? 'PASS' : 'FAIL';
      row.member = rec(`(d ${plan}) GET /api/zp-session -> member true, plan ${plan}`, assertSession(await http('/api/zp-session', { headers: cookie }), plan)).pass ? 'PASS' : 'FAIL';
      const body = JSON.stringify({ id: 'evt_e2e_tamper_' + plan, object: 'event', type: 'checkout.session.completed', created: Math.floor(Date.now() / 1000), livemode: false, data: { object: { id: got.sessionId, object: 'checkout.session', mode: PLANS[plan].mode, payment_status: 'paid', status: 'complete', metadata: { plan }, customer: 'cus_e2e_tamper' } } });
      const hookBad = rec(`(e ${plan}) POST /api/zp-webhook with a bogus Stripe-Signature -> 400`, assertRejected(await http('/api/zp-webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': `t=${Math.floor(Date.now() / 1000)},v1=${'0'.repeat(64)}` }, body }), 400));
      const hookNone = rec(`(e ${plan}) POST /api/zp-webhook with NO Stripe-Signature -> 400`, assertRejected(await http('/api/zp-webhook', { method: 'POST', headers: { 'content-type': 'application/json' }, body }), 400));
      row.webhook = hookBad.pass && hookNone.pass ? 'PASS' : 'FAIL';
      const tk = rec(`(e ${plan}) the member cookie with one character flipped -> /api/zp-notes 401`, assertNotesDenied(await http('/api/zp-notes', { headers: { cookie: `${COOKIE_NAME}=${tamper(got.token)}` } }), SENT));
      row.tamper = tk.pass ? 'PASS' : 'FAIL';
    }
  } catch (e) {
    console.log('FAIL run stopped: ' + redact(String(e && e.message || e)));
    results.push({ pass: false, detail: 'run stopped' });
  }
  console.log('\n' + formatTable(table.length ? table : [{ plan: '-' }]));
  const code = exitCodeFor(results);
  console.log(`\n${code === 0 ? 'PASS' : 'FAIL'} zp-stripe-e2e against ${args.base}: ${results.filter((r) => r.pass).length} of ${results.length} assertions passed`);
  return code;
}

const isMain = !!process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) process.exit(await main(process.argv.slice(2)));
