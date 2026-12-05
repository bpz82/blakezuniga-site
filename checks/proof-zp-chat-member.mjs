#!/usr/bin/env node
// proof-zp-chat-member (Blake t839u, Dec 5 2026): a verified ACTIVE member gets answers from the notes chat on PRODUCTION
// (no ZP_CHAT_PREVIEW_OPEN, no ZP_CHAT_DEBUG); everyone else stays denied (fail closed). Node only, no browser, NO network.
// Drives the REAL functions/api/zp-chat.js and zp-chat-suggest.js as STAGED (tools/stage-zp-chat-preview.sh on the committed
// fixture, same as t721u), with the real default gate wiring (membership is NOT injected). Fake env, fake KV, fake Groq fetch.
// Usage: node checks/proof-zp-chat-member.mjs      (exit 0 = PASS, 1 = FAIL)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const FIXTURE = path.join(HERE, 'fixtures', 'zp-chat-notes.fixture.json');

let pass = 0;
const failures = [];
function t(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); } else { failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`); }
}
const rd = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'proof-zp-chat-member-'));
const STAGE = path.join(tmp, 'out');
const stage = spawnSync('bash', [path.join(ROOT, 'tools', 'stage-zp-chat-preview.sh'), STAGE, FIXTURE], { encoding: 'utf8', timeout: 120000 });
t('stage script builds the layout from the fixture (exit 0)', stage.status === 0, `exit ${stage.status} ${(stage.stderr || '').slice(0, 200)}`);
const imp = (p) => import(pathToFileURL(path.join(STAGE, p)).href);
const chatMod = await imp('functions/api/zp-chat.js');
const sugMod = await imp('functions/api/zp-chat-suggest.js');
const MEM = await imp('shared/zp-membership.js');
const STORE = await imp('shared/zp-member-store.js');
const LIM = await imp('shared/zp-chat-limits.js');
const PERSONA = (await imp('shared/zp-chat-persona.js')).PERSONA;
const GATE = await imp('shared/zp-chat-gate.js');
const STAGED_INDEX = JSON.parse(fs.readFileSync(path.join(STAGE, 'zp-chat-data/notes-index.json'), 'utf8'));

const SECRET = 'preview-secret-0123456789-abcdefghijklmnopqrstuvwxyz-XYZ';   // 40+ chars, test only
const OTHER_SECRET = 'a-different-secret-0123456789-abcdefghijklmnopqrstuvwxyz';
const GROQ = 'gsk_FAKEKEYFORTESTONLY0123456789';
const EMAIL = 'member.proof@example.test';
const HOST = 'zp.test';

function fakeKv(opts = {}) {
  const m = new Map();
  return { m, async get(k) { if (opts.throwOnGet) throw new Error('boom-secret-detail'); return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); } };
}
const mkEnv = (extra = {}, kv = fakeKv()) => ({ ZP_PAY_MODE: 'mock', ZP_TOKEN_SECRET: SECRET, GROQ_API_KEY: GROQ, ZP_MEMBERS: kv, ...extra });
const groqEngine = { id: 'stub', enabled: true, kind: 'groq', model: 'stub/model', url: 'https://stub.invalid/v1/chat', keyName: 'GROQ_API_KEY', timeoutMs: 1000, maxOutputTokens: 200, reasoningEffort: 'low' };
const groqFetch = async (url, init) => {
  const msgs = JSON.parse(init.body).messages;
  const first = /== "([^"]+)"/.exec(msgs[msgs.length - 1].content);
  return new Response(JSON.stringify({ choices: [{ message: { content: first ? `From "${first[1]}".` : 'none' } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
};
const bigLimiter = () => LIM.createLimiter({ ...LIM.LIMITS, perIpPerMinute: 1000, perIpPerDay: 100000, globalPerDay: 100000 });
// the REAL default membership wiring (membership not injected)
const handler = (limiter = bigLimiter()) => chatMod.createHandler({ index: STAGED_INDEX, limiter, engines: [groqEngine], fetchImpl: groqFetch });
const suggest = (limiter = LIM.createLimiter({ ...LIM.LIMITS, suggestPerIpPerMinute: 1000, suggestPerIpPerDay: 100000, suggestGlobalPerDay: 100000 })) => sugMod.createSuggestHandler({ limiter });
const post = (headers = {}, ip = '203.0.113.7') => new Request(`https://${HOST}/api/zp-chat`, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip, ...headers }, body: JSON.stringify({ message: 'Why do copper bells ring?' }) });
const sget = (headers = {}) => new Request(`https://${HOST}/api/zp-chat-suggest?n=3`, { headers: { 'cf-connecting-ip': '203.0.113.9', ...headers } });
const cookie = (tok) => ({ cookie: `zp_access=${tok}` });
const bearer = (tok) => ({ authorization: `Bearer ${tok}` });
const quiet = async (fn) => { const o = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = o; } };
const run = (h, req, env) => quiet(async () => { const res = await h(req, env); const text = await res.text(); let body = null; try { body = JSON.parse(text); } catch (_) { /* */ } return { res, text, body, status: res.status }; });
const issue = (env, o = {}, now = Date.now()) => MEM.issueAccessToken(env, { kind: 'member', plan: 'monthly', email: EMAIL, sub: 'cus_proof1', pwv: 1, host: HOST, ...o }, now);
async function seedActive(kv, env) {   // active paid member: cus: record + account at pwVersion 1
  kv.m.set('cus:cus_proof1', JSON.stringify({ plan: 'monthly', email: EMAIL, status: 'active' }));
  await STORE.putAccount(STORE.openStore(env), EMAIL, { pwVersion: 1, customerId: 'cus_proof1', plan: 'monthly' });
}
const PERSONA_CONTACT = (await imp('shared/zp-chat-persona.js')).contactLine();
const allowedOk = (r) => r.status === 200 && r.body && r.body.ok === true;

// ---- (wiring) the one adapter exists and the gate hook is wired to it
t('shared/zp-chat-member.js exists (the ONE adapter) and exports memberAllowed', fs.existsSync(path.join(ROOT, 'shared/zp-chat-member.js')) && /export async function memberAllowed\b/.test(rd('shared/zp-chat-member.js')));
t('the gate wires MEMBERSHIP_CHECK to memberAllowed (no longer null)', /export const MEMBERSHIP_CHECK = memberAllowed;/.test(rd('shared/zp-chat-gate.js')) && typeof GATE.MEMBERSHIP_CHECK === 'function');

// ---- (a) valid member: cookie and bearer
{
  const kv = fakeKv(); const env = mkEnv({}, kv); await seedActive(kv, env);
  const tok = await issue(env);
  const r1 = await run(handler(), post(cookie(tok)), env);
  t('(a) valid member cookie -> 200 ok:true answer', allowedOk(r1), `status ${r1.status} ${r1.text.slice(0, 120)}`);
  const r2 = await run(handler(), post(bearer(tok)), env);
  t('(a) valid member via Authorization: Bearer -> 200 ok:true answer', allowedOk(r2), `status ${r2.status}`);
  const trial = await MEM.issueAccessToken(env, { kind: 'trial', email: 'trial@example.test', host: HOST });
  const r3 = await run(handler(), post(cookie(trial)), env);
  t('(a) a 24-hour trial token is allowed exactly as the notes gate allows it (kinds: member, trial)', allowedOk(r3), `status ${r3.status}`);
  const lt = await issue(env, { plan: 'lifetime' });
  const r4 = await run(handler(), post(cookie(lt)), env);
  t('(a) lifetime plan member token -> 200', allowedOk(r4), `status ${r4.status}`);

  // (j) no debug headers; (m) no secret leak in body or headers
  const hdrs = [...r1.res.headers.keys()].join(',');
  t('(j) no X-ZP-Engine / trail / picks headers without ZP_CHAT_DEBUG', !/x-zp-engine|x-zp-picks/i.test(hdrs), hdrs);
  const everything = r1.text + [...r1.res.headers.values()].join('|');
  t('(m) the answer (body + headers) holds no token, email, secret or Groq key', ![tok, EMAIL, SECRET, GROQ, 'cus_proof1'].some((s) => everything.includes(s)));
  const rd1 = await run(handler(), post(cookie(tok)), { ...env, ZP_CHAT_DEBUG: '1' });
  t('(j) control: ZP_CHAT_DEBUG=1 does add the engine header (so the absence above is meaningful)', /x-zp-engine/i.test([...rd1.res.headers.keys()].join(',')));

  // (b) no cookie
  const rb = await run(handler(), post(), env);
  t("(b) NO cookie -> 403 denied, copy 'The notes are not open right now.' + the contact line, same shape", rb.status === 403 && rb.body.ok === false && rb.body.kind === 'denied' && rb.body.reply === `The notes are not open right now. ${PERSONA_CONTACT}` && rb.body.contact === 'blake@blakezuniga.com', rb.text.slice(0, 160));
  t('(b) garbage cookie value / garbage bearer -> denied', (await run(handler(), post(cookie('not-a-token')), env)).status === 403 && (await run(handler(), post(bearer('x.y')), env)).status === 403);

  // (c) expired
  const old = await issue(env, {}, Date.now() - 40 * 86400000);
  t('(c) expired member token (issued 40 days ago, 32-day life) -> denied', (await run(handler(), post(cookie(old)), env)).status === 403);
  const oldTrial = await MEM.issueAccessToken(env, { kind: 'trial', email: 't@example.test', host: HOST }, Date.now() - 25 * 3600000);
  t('(c) expired trial token (25 h) -> denied', (await run(handler(), post(cookie(oldTrial)), env)).status === 403);

  // (d) forged
  const [pl, sg] = tok.split('.');
  const mid = Math.floor(sg.length / 2);
  const flipped = sg.slice(0, mid) + (sg[mid] === 'A' ? 'B' : 'A') + sg.slice(mid + 1);
  t('(d) a flipped signature byte -> denied', (await run(handler(), post(cookie(`${pl}.${flipped}`)), env)).status === 403);
  const p = JSON.parse(Buffer.from(pl, 'base64url').toString('utf8')); p.exp += 10 * 86400;
  const pl2 = Buffer.from(JSON.stringify(p)).toString('base64url');
  t('(d) tampered payload (exp extended) with the old signature -> denied', (await run(handler(), post(cookie(`${pl2}.${sg}`)), env)).status === 403);
  const wrong = await issue({ ...env, ZP_TOKEN_SECRET: OTHER_SECRET });
  t('(d) a token signed with a different secret -> denied', (await run(handler(), post(cookie(wrong)), env)).status === 403);
  const p3 = JSON.parse(Buffer.from(pl, 'base64url').toString('utf8')); p3.plan = 'lifetime';
  t('(d) tampered plan with the old signature -> denied', (await run(handler(), post(cookie(`${Buffer.from(JSON.stringify(p3)).toString('base64url')}.${sg}`)), env)).status === 403);

  // (e) mock token presented to a stripe-mode env; stripe token accepted by a stripe env
  const stripeEnv = { ...env, ZP_PAY_MODE: 'stripe' };
  t('(e) a mock-mode token presented to a stripe-mode env (same secret) -> denied', (await run(handler(), post(cookie(tok)), stripeEnv)).status === 403);
  const stok = await issue(stripeEnv);
  t('(e) the matching stripe-mode token on the stripe env -> 200', allowedOk(await run(handler(), post(cookie(stok)), stripeEnv)));
  t('(e) a stripe-mode token on a mock-mode env -> denied', (await run(handler(), post(cookie(stok)), env)).status === 403);
  t('(e) invalid ZP_PAY_MODE -> denied', (await run(handler(), post(cookie(tok)), { ...env, ZP_PAY_MODE: 'bogus' })).status === 403);

  // (h) missing / short secret
  t('(h) stripe mode with ZP_TOKEN_SECRET missing -> denied (503 mapped to the denial)', (await run(handler(), post(cookie(stok)), { ...stripeEnv, ZP_TOKEN_SECRET: undefined })).status === 403);
  t('(h) stripe mode with a too-short secret -> denied', (await run(handler(), post(cookie(stok)), { ...stripeEnv, ZP_TOKEN_SECRET: 'short' })).status === 403);
  t('(h) mock mode, no secret, non-dev host -> denied', (await run(handler(), post(cookie(tok)), { ...env, ZP_TOKEN_SECRET: undefined })).status === 403);

  // (i) rate limit still applies, per IP
  const lim = LIM.createLimiter({ ...LIM.LIMITS, perIpPerMinute: 2, perIpPerDay: 100000, globalPerDay: 100000 });
  const h = handler(lim);
  const s1 = (await run(h, post(cookie(tok), '198.51.100.1'), env)).status, s2 = (await run(h, post(cookie(tok), '198.51.100.1'), env)).status;
  const rr = await run(h, post(cookie(tok), '198.51.100.1'), env);
  const other = await run(h, post(cookie(tok), '198.51.100.2'), env);
  t('(i) an allowed member: 200, 200, then 429 after the per-IP cap (retry-after set), body kind rate', s1 === 200 && s2 === 200 && rr.status === 429 && rr.body.kind === 'rate' && !!rr.res.headers.get('retry-after'), `${s1},${s2},${rr.status}`);
  t('(i) the limiter is per IP: a different IP is still allowed', other.status === 200);
  const dl = LIM.createLimiter({ ...LIM.LIMITS, perIpPerMinute: 1, perIpPerDay: 100000, globalPerDay: 100000 });
  const dh = handler(dl);
  await run(dh, post({}, '198.51.100.3'), env);
  t('(i) a denied request is answered before the limiter (denial 403, not 429, and it does not spend quota)', (await run(dh, post({}, '198.51.100.3'), env)).status === 403 && (await run(dh, post(cookie(tok), '198.51.100.3'), env)).status === 200);

  // (k) suggest endpoint: same allow / deny
  t('(k) suggest: valid member cookie -> 200', (await run(suggest(), sget(cookie(tok)), env)).status === 200);
  t('(k) suggest: bearer -> 200', (await run(suggest(), sget(bearer(tok)), env)).status === 200);
  t('(k) suggest: no cookie -> 403', (await run(suggest(), sget(), env)).status === 403);
  t('(k) suggest: expired / forged / wrong-secret -> 403', (await run(suggest(), sget(cookie(old)), env)).status === 403 && (await run(suggest(), sget(cookie(`${pl}.${flipped}`)), env)).status === 403 && (await run(suggest(), sget(cookie(wrong)), env)).status === 403);
  const sdn = await run(suggest(), sget(), env);
  t('(k) suggest denial body holds an empty list and no detail', sdn.body && sdn.body.ok === true && Array.isArray(sdn.body.suggestions) && sdn.body.suggestions.length === 0);
}

// ---- (f) cancelled / non-member / old password version
{
  const kv = fakeKv(); const env = mkEnv({}, kv); await seedActive(kv, env);
  const tok = await issue(env);
  t('(f) control: the same account is allowed while active', allowedOk(await run(handler(), post(cookie(tok)), env)));
  for (const st of ['canceled', 'refunded', 'revoked']) {
    kv.m.set('cus:cus_proof1', JSON.stringify({ plan: 'monthly', email: EMAIL, status: st }));
    const r = await run(handler(), post(cookie(tok)), env);
    t(`(f) account status ${st} in the member store -> denied`, r.status === 403 && r.body.kind === 'denied');
    const k = await run(suggest(), sget(cookie(tok)), env);
    t(`(f) suggest: status ${st} -> 403`, k.status === 403);
  }
  kv.m.set('cus:cus_proof1', JSON.stringify({ plan: 'monthly', email: EMAIL, status: 'active' }));
  await STORE.putAccount(STORE.openStore(env), EMAIL, { pwVersion: 2, customerId: 'cus_proof1', plan: 'monthly' });
  t('(f) a token with an OLD pwv after a password change -> denied', (await run(handler(), post(cookie(tok)), env)).status === 403);
  const fresh = await issue(env, { pwv: 2 });
  t('(f) a token at the new pwVersion -> allowed', allowedOk(await run(handler(), post(cookie(fresh)), env)));
  // a valid-looking token for an unknown email / customer: checkAccess admits it exactly as the notes gate does when the store has no record (no record is not a deny status)
  // so the proof is what checkAccess says: the chat result equals the notes-gate result for the SAME token on the same env.
  const unknown = await issue(env, { email: 'nobody@example.test', sub: 'cus_unknown', pwv: 1 });
  const viaGate = await MEM.checkAccess(new Request(`https://${HOST}/api/zp-notes`, { headers: cookie(unknown) }), env);
  const viaChat = await run(handler(), post(cookie(unknown)), env);
  t('(f) a valid-looking token for an unknown email: the chat answers EXACTLY as the notes gate (checkAccess ok=' + viaGate.ok + ')', viaGate.ok === (viaChat.status === 200), `gate ${viaGate.ok} chat ${viaChat.status}`);
  const noSubNoEmail = await MEM.issueAccessToken(env, { kind: 'member', plan: 'monthly', host: HOST });
  const g2 = await MEM.checkAccess(new Request(`https://${HOST}/x`, { headers: cookie(noSubNoEmail) }), env);
  t('(f) chat result equals the notes-gate result for a member token with neither sub nor email', g2.ok === ((await run(handler(), post(cookie(noSubNoEmail)), env)).status === 200));
}

// ---- (g) throwing store
{
  const kv = fakeKv({ throwOnGet: true }); const env = mkEnv({}, kv);
  const tok = await issue(env);
  const r = await run(handler(), post(cookie(tok)), env);
  t('(g) a throwing store -> denied (fail closed), 403 denial copy', r.status === 403 && r.body.kind === 'denied');
  t('(g) no stack / detail / token in the body', !/boom|secret-detail|at \w+ \(|\.js:\d+|Error/.test(r.text) && !r.text.includes(tok));
  const s = await run(suggest(), sget(cookie(tok)), env);
  t('(g) suggest: throwing store -> 403, no detail', s.status === 403 && !/boom/.test(s.text));
  // a membership module that throws outright is also a denial (adapter wraps)
  const memberMod = fs.existsSync(path.join(STAGE, 'shared/zp-chat-member.js')) ? await imp('shared/zp-chat-member.js') : null;
  const thr = memberMod ? await memberMod.memberAllowed({ headers: { get() { throw new Error('boom'); } }, url: 'x' }, env) : null;
  t('(g) memberAllowed returns {allowed:false} (never throws) on a hostile request object', !!thr && thr.allowed === false && Object.keys(thr).join() === 'allowed');
  const none = memberMod ? await memberMod.memberAllowed(post(), env) : null;
  t('(g) memberAllowed result carries nothing but {allowed} (no token / email / reason detail)', !!none && Object.keys(none).join() === 'allowed' && none.allowed === false);
}

// ---- (l) the preview-open branch
{
  const env0 = mkEnv();
  const open = await run(handler(), post(), { ...env0, ZP_CHAT_PREVIEW_OPEN: '1' });
  t("(l) ZP_CHAT_PREVIEW_OPEN === '1' still opens the chat with no cookie", allowedOk(open));
  for (const v of ['0', 'true', ' 1', '1 ', 'yes', '', 1, true]) {
    t(`(l) ZP_CHAT_PREVIEW_OPEN=${JSON.stringify(v)} does not open`, (await run(handler(), post(), { ...env0, ZP_CHAT_PREVIEW_OPEN: v })).status === 403);
  }
}

// ---- (n) the switch is typed only in the gate; nothing sets it
{
  const files = [];
  const walk = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) walk(p); else if (/\.(m?js|json|jsonc|toml)$/.test(e.name)) files.push(p); } };
  walk('functions'); walk('shared');
  const codeLines = (src) => src.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l));
  const users = files.filter((f) => codeLines(rd(f)).some((l) => l.includes('ZP_CHAT_PREVIEW_OPEN')));
  t('(n) no functions/ or shared/ CODE (comments aside) other than shared/zp-chat-gate.js mentions ZP_CHAT_PREVIEW_OPEN', JSON.stringify(users) === JSON.stringify(['shared/zp-chat-gate.js']), users.join(','));
  const setters = [...files, 'tools/stage-zp-chat-preview.sh'].filter((f) => codeLines(rd(f)).some((l) => /ZP_CHAT_PREVIEW_OPEN\s*[:=]|ZP_CHAT_PREVIEW_OPEN["']?\s*[:=]/.test(l) && f !== 'shared/zp-chat-gate.js'));
  t('(n) no code sets ZP_CHAT_PREVIEW_OPEN (stage script, functions, shared)', setters.length === 0, setters.join(','));
  const gate = codeLines(rd('shared/zp-chat-gate.js')).join('\n');
  t("(n) the gate keeps the one strict test env.ZP_CHAT_PREVIEW_OPEN === '1' (in code)", (gate.match(/ZP_CHAT_PREVIEW_OPEN === '1'/g) || []).length === 1);
  // gate-first: neither endpoint answers before the gate
  for (const f of ['functions/api/zp-chat.js', 'functions/api/zp-chat-suggest.js']) {
    const c = rd(f); const gi = c.indexOf('await checkAccess(request, env, membership)');
    t(`(n) ${f}: the gate is the first awaited step of the handler and defaults to MEMBERSHIP_CHECK`, gi > 0 && /membership = MEMBERSHIP_CHECK/.test(c) && !/await (request\.text|limiter|runChat)/.test(c.slice(c.indexOf('return async function handle'), gi)));
  }
  // closure: the gate is imported only by the two functions and the stage verifier / checks; never by the cover, main site or browser UI
  const importers = [];
  const walkAll = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { if (['node_modules', '.git', 'checks', 'logs'].includes(e.name)) continue; const p = d ? d + '/' + e.name : e.name; if (e.isDirectory()) walkAll(p); else if (/\.(m?js|html)$/.test(e.name) && /zp-chat-(gate|member)\.js/.test(rd(p))) importers.push(p); } };
  walkAll('');
  t('(n) shared/zp-chat-gate.js and zp-chat-member.js are imported only by the Pages functions, the gate itself, and the stage verifier', importers.every((f) => /^functions\/api\/zp-chat(-suggest)?\.js$|^shared\/zp-chat-(gate|member)\.js$|^tools\/stage-zp-chat-verify\.mjs$/.test(f)), importers.join(','));
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${failures.length ? 'FAIL' : 'PASS'} proof-zp-chat-member: ${pass} ok, ${failures.length} failing${failures.length ? ' -> ' + failures.join(' | ') : ''}`);
process.exit(failures.length ? 1 : 0);
