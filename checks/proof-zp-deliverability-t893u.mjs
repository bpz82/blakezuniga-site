// checks/proof-zp-deliverability-t893u.mjs (Blake Dec 8 2026, t893u "The requests keep ending up in spam"):
// On the PRODUCTION deployment (ZP_LINK_LIVE exactly '1') every link in the owner notice, Email 2 and the hour-20 email must be on
// https://zp.blakezuniga.com, even when the request arrived on a *.pages.dev alias (the 5:27 PM ET Dec 8 owner notice carried
// https://zp.bz-zp-preview.pages.dev/api/zp-approve). Test/preview deployments (flag absent) keep links on the request origin.
// Node, browser-free, no network: the provider fetch is a stub. ZP_DELIVER_FILE=<copy of an older shared/zp-deliver.js> = fail-before.
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const u = (p) => pathToFileURL(path.join(root, p)).href;
const target = process.env.ZP_DELIVER_FILE ? path.resolve(process.env.ZP_DELIVER_FILE) : path.join(root, 'shared/zp-deliver.js');
const abs = (from, r) => pathToFileURL(path.resolve(path.dirname(from), r)).href;
const rewrite = (src, from, over = {}) => src.replace(/from '(\.{1,2}\/[^']+)'/g, (_, r) => 'from ' + JSON.stringify(over[r] || abs(from, r)));
const dataUrl = (src) => 'data:text/javascript;base64,' + Buffer.from(src).toString('base64');
const realDeliver = path.join(root, 'shared/zp-deliver.js');
let D, deliverUrl = pathToFileURL(realDeliver).href;
if (target === realDeliver) D = await import(deliverUrl);
else {
  deliverUrl = dataUrl(rewrite(readFileSync(target, 'utf8'), realDeliver));   // older copy: its relative imports resolve to the worktree's shared/
  D = await import(deliverUrl);
}
const { ZP_MAIL } = await import(u('shared/zp-mail.js'));
const realReminder = path.join(root, 'shared/zp-trial-reminder.js');
const TR = await import(target === realDeliver ? pathToFileURL(realReminder).href : dataUrl(rewrite(readFileSync(realReminder, 'utf8'), realReminder, { './zp-deliver.js': deliverUrl })));

let pass = 0, fail = 0;
const row = (name, ok, extra = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + extra)); };

const LIVE = 'https://zp.blakezuniga.com';
const ALIAS = 'https://zp.bz-zp-preview.pages.dev';
const TEST = 'https://bz-zp-test.pages.dev';
const KEY = 're_' + 'x'.repeat(24);          // shape-only dummy, never a real key; the provider fetch is stubbed
const SEC = 'proof-approve-secret-0123456789abcdef-NOT-REAL';
const baseEnv = (live) => ({ RESEND_API_KEY: KEY, ZP_APPROVE_SECRET: SEC, ZP_TOKEN_SECRET: SEC, ...(live ? { [ZP_MAIL.linkOriginEnvFlag]: '1' } : {}) });
const app = { id: 'appT893uProofId0000001', name: 'Alex Test', email: 'alex@example.com', phone: '5550001111', paragraph: 'I read the notes and want to keep learning.', createdAt: '2026-12-08T22:27:30Z' };
const sent = [];
const fetchImpl = async (url, init) => { sent.push(JSON.parse(init.body)); return new Response(JSON.stringify({ id: 'stub-1' }), { status: 200, headers: { 'content-type': 'application/json' } }); };
const urls = (m) => [...new Set(((m.html || '') + '\n' + (m.text || '')).match(/https?:\/\/[^\s"'<>]+/g) || [])].map((x) => new URL(x).origin).filter((o) => o !== 'http://www.w3.org');   // xmlns declarations are not links
const tpl = (p) => readFileSync(path.join(root, p), 'utf8');

console.log('target: ' + target);

// 1. pure linkBase
row('1a linkBase(live flag, pages.dev alias) = live origin', D.linkBase(baseEnv(true), ALIAS) === LIVE, D.linkBase(baseEnv(true), ALIAS));
row('1b linkBase(live flag, test pages.dev) = live origin', D.linkBase(baseEnv(true), TEST) === LIVE, D.linkBase(baseEnv(true), TEST));
row('1c linkBase(live flag, live origin) = live origin', D.linkBase(baseEnv(true), LIVE) === LIVE);
row('1d linkBase(no flag, live origin as request) = live origin (unchanged)', D.linkBase(baseEnv(false), LIVE) === LIVE, D.linkBase(baseEnv(false), LIVE));
row('1e linkBase(no flag, alias) = request origin (unchanged preview behaviour)', D.linkBase(baseEnv(false), ALIAS) === ALIAS, D.linkBase(baseEnv(false), ALIAS));
row("1f linkBase(flag '0', alias) = request origin (only exactly '1' is live)", D.linkBase({ ...baseEnv(false), [ZP_MAIL.linkOriginEnvFlag]: '0' }, ALIAS) === ALIAS);

// 2. owner notice ("New Zuniga Philosophy application") as sent on the production deployment from the pages.dev alias
sent.length = 0;
await D.deliverOwnerNotice({ application: app, env: baseEnv(true), origin: ALIAS, fetchImpl });
let m = sent[0] || {};
row('2a owner notice sent (stub)', sent.length === 1);
row('2b owner notice: every URL is on zp.blakezuniga.com (live flag, request on pages.dev alias)', urls(m).length > 0 && urls(m).every((o) => o === LIVE), JSON.stringify(urls(m)));
row('2c owner notice: no pages.dev anywhere', !/pages\.dev/.test((m.html || '') + (m.text || '')));
sent.length = 0;
await D.deliverOwnerNotice({ application: app, env: baseEnv(false), origin: ALIAS, fetchImpl });
m = sent[0] || {};
row('2d owner notice without the live flag keeps the request origin (unchanged)', urls(m).length > 0 && urls(m).every((o) => o === ALIAS), JSON.stringify(urls(m)));

// 3. Email 2 (approved)
sent.length = 0;
await D.deliverApproved({ application: app, env: baseEnv(true), origin: ALIAS, template: tpl('emails/zp-approved.html'), fetchImpl });
m = sent[0] || {};
row('3a Email 2 sent (stub)', sent.length === 1);
row('3b Email 2: every URL (trial + pay links + images) is on zp.blakezuniga.com (live flag, request on pages.dev alias)', urls(m).length > 0 && urls(m).every((o) => o === LIVE), JSON.stringify(urls(m)));
sent.length = 0;
await D.deliverApproved({ application: app, env: baseEnv(false), origin: ALIAS, template: tpl('emails/zp-approved.html'), fetchImpl });
m = sent[0] || {};
row('3c Email 2 without the live flag keeps the request origin (unchanged)', urls(m).length > 0 && urls(m).every((o) => o === ALIAS), JSON.stringify(urls(m)));

// 4. hour-20 trial-ending email
sent.length = 0;
await TR.scheduleTrialReminder({ application: app, env: baseEnv(true), origin: ALIAS, template: tpl('emails/zp-trial-ending.html'), fetchImpl });
m = sent[0] || {};
row('4a hour-20 email: every URL is on zp.blakezuniga.com (live flag, request on pages.dev alias)', sent.length === 1 && urls(m).length > 0 && urls(m).every((o) => o === LIVE), JSON.stringify(urls(m)) + ' sent=' + sent.length);

console.log(`proof-zp-deliverability-t893u: ${pass}/${pass + fail}` + (fail ? ' FAIL' : ' PASS'));
process.exit(fail ? 1 : 0);
