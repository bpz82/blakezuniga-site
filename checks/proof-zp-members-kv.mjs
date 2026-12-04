// checks/proof-zp-members-kv.mjs (t797s, Blake: the ZP_MEMBERS KV, preview only; accounts + rate limits survive a redeploy). Browser-free, no network, no secret
// (a throwaway in-process token secret), no real password, no real hash. Run: node checks/proof-zp-members-kv.mjs [--root <dir>]
// (--root = another tree, e.g. the 957c094 files in /tmp: fail-before). Prints ids, key prefixes, booleans and counts only: never a hash, salt, email, IP or password.
//  a) binding: the wrangler.jsonc the stage script writes (its heredoc is run in isolation, nothing staged)
//  b) accounts / used: marks / limiter counters survive a "redeploy" (a FRESH openStore / limiter set over the SAME fake KV)
//  c) no binding: not durable, a recycled memory store (a fresh instance of the module = a new isolate) keeps nothing
//  d) sign-in rate limits: durable = still blocked after a redeploy; memory = not blocked after a recycle
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGV = process.argv.slice(2);
const ri = ARGV.indexOf('--root');
const ROOT = path.resolve(ri >= 0 ? ARGV[ri + 1] : path.join(HERE, '..'));
const rd = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (_) { return ''; } };

const LOGS = [];
for (const k of ['log', 'info', 'warn', 'error', 'debug']) console[k] = (...a) => { LOGS.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); };
const out = (s) => process.stdout.write(s + '\n');
let fails = 0, count = 0;
const t = (name, ok, detail = '') => { count++; if (!ok) fails++; out(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  [' + String(detail).slice(0, 200) + ']' : ''}`); return !!ok; };
const section = (s) => out('\n--- ' + s);
const guard = async (f) => { try { await f(); } catch (e) { t('block crashed: ' + String(e && e.message || e).split('\n')[0], false); } };
globalThis.fetch = async () => { throw new Error('network is off in this proof'); };
process.on('uncaughtException', (e) => { out(`FAIL proof crashed: ${e && e.message ? e.message : e}`); out('\nFAIL proof-zp-members-kv: crashed'); process.exit(1); });

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
// the namespace ids are pinned by digest (the id literal lives in the stage script only: ONE owner). ids are not secrets; the digest keeps this file out of the owner count.
const PIN = { members: '6b96a364d1630eae387f2b9695880a75713096741f6f77b240a2dd21cca781c4', log: 'b6da64406a3adbb274259238b298dc99a6f6cc7cb49a4eaf2cc7871a7fd551c1' };

const imp = async (f, q = '') => import(pathToFileURL(path.join(ROOT, f)).href + q);
const CFG = await imp('shared/zp-pay-config.js');
const LOGMOD = await imp('shared/zp-chat-log.js');
const TOKEN_ENV = (await imp('shared/zp-mail.js')).ZP_MAIL.envTokenSecretName;
const MEMBERS_BINDING = CFG.ENV_NAMES.membersKv, LOG_BINDING = LOGMOD.BINDING;

// ---- a fake Workers KV: get / put with expirationTtl (clock = Date.now), values stored as strings
function fakeKv() {
  const m = new Map();
  const kv = {
    ttls: new Map(),
    async get(k) { const e = m.get(k); if (!e) return null; if (e.exp !== undefined && Date.now() >= e.exp) { m.delete(k); return null; } return e.v; },
    async put(k, v, opts) { if (typeof v !== 'string') throw new Error('KV stores strings'); const ttl = opts && opts.expirationTtl; if (ttl !== undefined && !(ttl >= 60)) throw new Error('expirationTtl must be >= 60'); m.set(k, { v, exp: ttl ? Date.now() + ttl * 1000 : undefined }); if (ttl) kv.ttls.set(k, ttl); },
    keys() { return [...m.keys()]; },
  };
  return kv;
}

// ===== a) binding =====
section('a) binding: the wrangler.jsonc the stage script writes');
await guard(async () => {
  const stage = rd('tools/stage-zp-chat-preview.sh');
  const a = stage.indexOf('ZP_CHAT_LOG_KV_ID="'), b = stage.indexOf('\nJSONC\n', a);
  t('a1 the stage script has the heredoc to run in isolation', a >= 0 && b > a);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-members-kv-'));
  const snippet = stage.slice(a, b + 7);
  const r = spawnSync('bash', ['-c', `set -euo pipefail\nREPO="$1"\nOUT="$2"\n${snippet}`, 'x', ROOT, tmp], { encoding: 'utf8' });
  t('a2 the heredoc runs (exit 0) and writes wrangler.jsonc', r.status === 0 && fs.existsSync(path.join(tmp, 'wrangler.jsonc')), `exit ${r.status}`);
  const raw = fs.existsSync(path.join(tmp, 'wrangler.jsonc')) ? fs.readFileSync(path.join(tmp, 'wrangler.jsonc'), 'utf8') : '{}';
  let w = {}; try { w = JSON.parse(raw); } catch (_) { w = {}; }
  const pv = (w.env && w.env.preview) || {};
  const kv = pv.kv_namespaces || [];
  t('a3 top level: only name, compatibility_date, pages_build_output_dir, ai, env; NO top-level kv_namespaces, vars or secrets', Object.keys(w).sort().join() === 'ai,compatibility_date,env,name,pages_build_output_dir' && !w.kv_namespaces && !w.vars && !w.secrets);
  t('a4 env has only preview; preview has only ai + kv_namespaces (no vars, no secrets)', Object.keys(w.env || {}).join() === 'preview' && Object.keys(pv).sort().join() === 'ai,kv_namespaces' && pv.ai && pv.ai.binding === 'AI' && w.ai && w.ai.binding === 'AI');
  t('a5 env.preview.kv_namespaces is EXACTLY two entries, in order: the chat log then the members store', kv.length === 2 && kv[0] && kv[1] && kv[0].binding === LOG_BINDING && kv[1].binding === MEMBERS_BINDING, kv.map((e) => e && e.binding).join(','));
  t('a6 the binding names come from the two owners (zp-chat-log.js BINDING, zp-pay-config.js ENV_NAMES.membersKv) and are read there, never typed in the script', typeof MEMBERS_BINDING === 'string' && MEMBERS_BINDING.length > 0 && /m\.BINDING/.test(stage) && /m\.ENV_NAMES\.membersKv/.test(stage) && !stage.includes(`"binding": "${MEMBERS_BINDING}"`) && !stage.includes(`"binding": "${LOG_BINDING}"`));
  t('a7 the ids are the approved ones (sha-256 pin) and distinct', kv.length === 2 && sha(kv[0].id || '') === PIN.log && sha(kv[1].id || '') === PIN.members && kv[0].id !== kv[1].id);
  t('a8 each id and each binding name appears exactly once in the file', kv.length === 2 && raw.split(kv[0].id).length === 2 && raw.split(kv[1].id).length === 2 && raw.split(LOG_BINDING).length === 2 && raw.split(MEMBERS_BINDING).length === 2 && (raw.match(/"id"\s*:/g) || []).length === 2);
  // each id has ONE owner line in the stage script and no other file of the tree holds it
  const own = [/^ZP_CHAT_LOG_KV_ID="([0-9a-f]{32})"$/m, /^ZP_MEMBERS_KV_ID="([0-9a-f]{32})"$/m].map((re) => re.exec(stage));
  t('a9 the stage script holds ONE owner line per id (ZP_CHAT_LOG_KV_ID, ZP_MEMBERS_KV_ID)', !!own[0] && !!own[1] && stage.split(own[0][1]).length === 2 && stage.split(own[1][1]).length === 2);
  const hits = { log: [], members: [] };
  const walk = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) {
    const rel = d ? d + '/' + e.name : e.name;
    if (e.isDirectory()) { if (!/^(\.git|node_modules|build-t640u|zp-chat-data)$/.test(e.name)) walk(rel); continue; }
    let txt = ''; try { txt = fs.readFileSync(path.join(ROOT, rel), 'utf8'); } catch (_) { continue; }
    if (own[0] && txt.includes(own[0][1])) hits.log.push(rel);
    if (own[1] && txt.includes(own[1][1])) hits.members.push(rel);
  } };
  walk('');
  t('a10 each namespace id is in tools/stage-zp-chat-preview.sh and in no other file of the tree', own[0] && own[1] && hits.log.join() === 'tools/stage-zp-chat-preview.sh' && hits.members.join() === 'tools/stage-zp-chat-preview.sh', `log:${hits.log.length} members:${hits.members.length} files`);
  t('a11 shared/zp-pay-config.js owns the binding name; shared/zp-member-store.js reads it from there (no typed name)', CFG.ENV_NAMES.membersKv === 'ZP_MEMBERS' && !/['"]ZP_MEMBERS['"]/.test(rd('shared/zp-member-store.js')) && !/['"]ZP_MEMBERS['"]/.test(rd('shared/zp-signin.js')));
});

// ===== b) accounts survive a redeploy =====
const EMAIL = 'redeploy.proof@example.com';
const IP = '203.0.113.77';
const fake = fakeKv();
const env1 = { ZP_MEMBERS: fake };
section('b) survive a redeploy (a FRESH store / limiter set over the SAME fake KV)');
await guard(async () => {
  const S = await imp('shared/zp-member-store.js');
  const s1 = S.openStore(env1);
  t('b1 openStore(env with the binding) is durable', s1.durable === true);
  const pw = { alg: 'pbkdf2-sha256', iter: 1000, salt: 'c2FsdC1pbnZlbnRlZA', hash: 'aGFzaC1pbnZlbnRlZC1ieXRlcw', setAt: 1 };   // invented bytes, not the hash of any password
  await S.putAccount(s1, EMAIL, { approvedAt: 1000, approvedKind: 'access', name: 'Proof', pw, pwVersion: 1 });
  await s1.put(S.usedKey('jti-proof-1'), { at: 5 }, { ttlS: 960 });
  await s1.put(S.phKey('0123456789abcdef'), { at: 5 });
  const before = { acct: await S.getAccount(s1, EMAIL), used: await s1.has(S.usedKey('jti-proof-1')), ph: await s1.has(S.phKey('0123456789abcdef')) };
  t('b2 written: the account (with its pw record), a used: mark and a ph: marker read back', !!before.acct && before.acct.pw.alg === 'pbkdf2-sha256' && before.acct.pwVersion === 1 && before.used && before.ph);
  // "redeploy": a brand-new store object, nothing shared with s1 but the KV
  const s2 = S.openStore({ ZP_MEMBERS: fake });
  t('b3 the fresh store object is not the first one and is durable', s2 !== s1 && s2.durable === true);
  const a2 = await S.getAccount(s2, EMAIL);
  t('b4 after the redeploy getAccount returns the same account (email, approvedAt, pwVersion, the pw record fields)', !!a2 && a2.email === EMAIL && a2.approvedAt === 1000 && a2.pwVersion === 1 && a2.pw.alg === pw.alg && a2.pw.iter === pw.iter && a2.pw.salt === pw.salt && a2.pw.hash === pw.hash && a2.pw.setAt === pw.setAt);
  t('b5 after the redeploy has(used:) and has(ph:) are still true; an unwritten used: mark is false', (await s2.has(S.usedKey('jti-proof-1'))) && (await s2.has(S.phKey('0123456789abcdef'))) && !(await s2.has(S.usedKey('jti-never-written'))));
  t('b6 the used: mark was written with a TTL of at least the 60 s KV minimum (960 s)', fake.ttls.get(S.usedKey('jti-proof-1')) === 960);
  const other = S.openStore({ ZP_MEMBERS: fakeKv() });
  t('b7 a SECOND fake KV (another namespace) does not see the account or the marks', (await S.getAccount(other, EMAIL)) === null && !(await other.has(S.usedKey('jti-proof-1'))));
  t('b8 the KV keys written are prefixed acct: / used: / ph: only, and no key holds the raw email', fake.keys().every((k) => /^(acct|used|ph):/.test(k)) && fake.keys().filter((k) => k.startsWith('acct:')).length === 1 && !fake.keys().some((k) => k.startsWith('used:') && k.includes('@')));
});

// ===== c) no binding =====
section('c) no binding (local tests): in-memory, not durable, lost on a recycle');
await guard(async () => {
  const A = await imp('shared/zp-member-store.js', '?isolate=1'), B = await imp('shared/zp-member-store.js', '?isolate=2');   // two module instances = two isolates (each has its own memory Map)
  const sa = A.openStore({}), sb = B.openStore({});
  t('c1 openStore without the binding is not durable (also with env undefined and with a non-KV value)', sa.durable === false && A.openStore(undefined).durable === false && A.openStore({ ZP_MEMBERS: {} }).durable === false);
  await A.putAccount(sa, EMAIL, { approvedAt: 1, pwVersion: 0 });
  await sa.put(A.usedKey('jti-mem'), { at: 1 }, { ttlS: 960 });
  t('c2 within one isolate the memory store works (account + used: mark read back)', !!(await A.getAccount(sa, EMAIL)) && (await sa.has(A.usedKey('jti-mem'))));
  t('c3 a recycled isolate (fresh module instance) does NOT have the account or the used: mark', (await B.getAccount(sb, EMAIL)) === null && !(await sb.has(B.usedKey('jti-mem'))));
});

// ===== d) rate limits =====
section('d) sign-in rate limits: durable survives a redeploy; memory does not');
await guard(async () => {
  const SIGN = await imp('shared/zp-signin.js', '?isolate=durable-1');
  const SIGN2 = await imp('shared/zp-signin.js', '?isolate=durable-2');   // the redeploy: a new module instance, so its per-isolate default limiters are brand new too
  const S = await imp('shared/zp-member-store.js');
  const N = SIGN.SIGNIN.failedSigninsPerEmail;
  const secret = crypto.randomBytes(48).toString('hex');   // throwaway, in-process, never printed
  const mk = () => ({ ZP_MEMBERS: kvD, [TOKEN_ENV]: secret });
  const kvD = fakeKv();
  const wrong = 'test-password-xx';   // throwaway, never printed
  const tryIn = (mod, env, email = EMAIL, ip = IP) => mod.signIn({ body: { email, password: wrong }, ip, env, host: 'preview.invalid', now: Date.now() });
  t('d0 limitersFor(env) exists in shared/zp-signin.js (durable limiter wiring)', typeof SIGN.limitersFor === 'function');
  const statuses = [];
  for (let i = 0; i < N; i++) statuses.push((await tryIn(SIGN, mk())).status);
  t(`d1 durable: ${N} wrong sign-ins are answered 401 (the existing count and window)`, statuses.length === N && statuses.every((s) => s === 401), statuses.join(','));
  const keysAfter = kvD.keys().filter((k) => k.startsWith('rl:'));
  t('d2 the counters are in the members KV under rl:<kind>:<hash> (failEmail + failIp), ttl = the window 900 s, no raw email or IP in a key', keysAfter.length === 2 && keysAfter.some((k) => k.startsWith('rl:failEmail:')) && keysAfter.some((k) => k.startsWith('rl:failIp:')) && keysAfter.every((k) => kvD.ttls.get(k) === SIGN.SIGNIN.windowMs / 1000 && !k.includes('@') && !k.includes(IP)), keysAfter.map((k) => k.split(':').slice(0, 2).join(':')).join(','));
  const next = await tryIn(SIGN2, mk());   // after the "redeploy": a fresh module instance, a fresh env object, the SAME KV
  t('d3 durable: after a redeploy (fresh module + fresh limiters, same KV) the next sign-in is still blocked: 429 with a retry-after', next.status === 429 && Number.isInteger(next.retryAfterS) && next.retryAfterS > 0, `status ${next.status}`);
  t('d4 durable: a different email from a different IP is not blocked by it (keys are per email hash / per IP)', (await tryIn(SIGN2, mk(), 'someone.else@example.com', '198.51.100.9')).status === 401);
  // peek / record straight on the limiter set limitersFor builds (fresh set over the same KV)
  const L = typeof SIGN.limitersFor === 'function' ? SIGN2.limitersFor(mk()) : null;
  const ekey = 'e:' + (await (await imp('shared/zp-access-token.js')).emailHash(EMAIL));
  const nKeys = () => kvD.keys().filter((k) => k.startsWith('rl:')).length;
  const n0 = nKeys();
  const pk = L ? await L.failEmail.peek(ekey) : null;
  const pk2 = L ? await L.failEmail.peek(ekey) : null;
  t("d5 durable: a fresh limiter set's peek(failEmail) is blocked, and peeking records nothing (key count unchanged)", !!pk && !!pk2 && pk.allowed === false && pk2.allowed === false && nKeys() === n0, pk ? `allowed:${pk.allowed} keys:${n0}->${nKeys()}` : 'no limiter');
  // link limiter: 3 per email per window; check() records, so the 4th is blocked even through a fresh set
  const linkEnv = mk(); const lk = [];
  for (let i = 0; i < SIGN.SIGNIN.linksPerEmail + 1; i++) lk.push((await (i < 2 ? SIGN : SIGN2).requestLink({ body: { email: 'link.proof@example.com' }, ip: '192.0.2.5', env: linkEnv, now: Date.now() })).status);
  t('d6 durable link limiter: 3 requests answered 200, the 4th 429, across a redeploy between them', lk.join() === '200,200,200,429', lk.join(','));
  t('d7 logs are counts only: no email, IP, password, secret or hash in any console line', !LOGS.some((l) => l.includes('@') || l.includes(IP) || l.includes(wrong) || l.includes(secret)) && LOGS.filter((l) => l.startsWith('{"evt"')).length > 0);
  t('d8 no second limiter: member-store never imports createLimiter; zp-signin builds the durable set through mkLimiter + the existing store hook', !/import[^;]*createLimiter/.test(rd('shared/zp-member-store.js')) && /mkLimiter\(KINDS\[kind\], \{ store: rateStore\(/.test(rd('shared/zp-signin.js')));
  // memory: per-isolate. Two module instances each with their own default limiters.
  const MA = await imp('shared/zp-signin.js', '?isolate=mem-1'), MB = await imp('shared/zp-signin.js', '?isolate=mem-2');
  const envM = { [TOKEN_ENV]: secret };
  const ms = [];
  for (let i = 0; i < N; i++) ms.push((await tryIn(MA, envM, 'mem.proof@example.com', '192.0.2.44')).status);
  const blockedMem = (await tryIn(MA, envM, 'mem.proof@example.com', '192.0.2.44')).status;
  const recycled = (await tryIn(MB, envM, 'mem.proof@example.com', '192.0.2.44')).status;
  t('d9 memory: blocked inside one isolate (401 x5, then 429)', ms.every((s) => s === 401) && blockedMem === 429, `${ms.join(',')} then ${blockedMem}`);
  t('d10 memory: after a recycle (fresh module instance) the same email + IP is NOT blocked (the fallback is per isolate, as before)', recycled === 401, `status ${recycled}`);
  t('d11 without a binding limitersFor returns the in-memory default set (same object every call)', typeof MA.limitersFor === 'function' && MA.limitersFor(envM) === MA.limitersFor({}));
  t('d12 with the binding limitersFor returns a NEW set built on the store hook (not the in-memory one)', typeof SIGN.limitersFor === 'function' && SIGN.limitersFor(mk()) !== SIGN.limitersFor(envM) && SIGN.limitersFor(mk()) !== SIGN.limitersFor(mk()));
  t('d13 the in-memory contract is unchanged: openStore without ZP_MEMBERS returns the Map store (durable false)', S.openStore(envM).durable === false);
});

out(`\n${fails ? 'FAIL' : 'PASS'} proof-zp-members-kv: ${count - fails}/${count} rows${fails ? `, ${fails} FAIL` : ''}`);
process.exit(fails ? 1 : 0);
