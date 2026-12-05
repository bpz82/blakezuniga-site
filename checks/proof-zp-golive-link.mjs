#!/usr/bin/env node
// proof-zp-golive-link (go-live production fix (b), asked by the operator; not a t640u change). Node, browser-free, no network (fake fetch only).
// The PRODUCTION deployment builds every email link on https://zp.blakezuniga.com; the PREVIEW alias keeps https://zp.bz-zp-preview.pages.dev.
// ONE owner: shared/zp-mail.js (ZP_MAIL.linkOrigin = preview, ZP_MAIL.linkOriginLive, ZP_MAIL.linkOriginEnvFlag, linkOriginFor(env)).
// zp-origin fix (Blake OK 9:48 AM ET Dec 5 2026): the live origin STRING is typed once, in shared/zp-origin.js; ZP_MAIL.linkOriginLive reads it.
// Usage: node checks/proof-zp-golive-link.mjs [--root <dir>]   Exit 0 PASS, 1 FAIL.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGV = process.argv.slice(2);
const ri = ARGV.indexOf('--root');
const ROOT = path.resolve(ri >= 0 ? ARGV[ri + 1] : path.join(HERE, '..'));
const rd = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (_) { return ''; } };
const imp = async (p) => { try { return await import(pathToFileURL(path.join(ROOT, p)).href + '?t=' + Date.now() + Math.random()); } catch (e) { return { __err: e }; } };

const PREVIEW_O = 'https://zp.bz-zp-preview.pages.dev';
const LIVE_O = 'https://zp.blakezuniga.com';
const FLAG = 'ZP_LINK_LIVE';
const KEY = 're_' + 'abcdefghijklmnopqrstuvwx';
const SECRET = 'proofsecret-' + '0123456789abcdefghijklmnopqrstuv';

let fails = 0, count = 0;
process.on('uncaughtException', (e) => { console.log(`FAIL proof crashed: ${e && e.message ? e.message : e}`); console.log('\nFAIL proof-zp-golive-link: crashed'); process.exit(1); });
const t = (name, ok, detail = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  [' + detail + ']' : ''}`); return !!ok; };
const section = (s) => console.log('\n--- ' + s);

const MAIL = await imp('shared/zp-mail.js');
const TOK = await imp('shared/zp-access-token.js');
const DEL = await imp('shared/zp-deliver.js');
const CFG = await imp('shared/zp-pay-config.js');
const HERO = await imp('shared/zp-hero.js');
const Z = MAIL.ZP_MAIL || {};

section('1. the owner: shared/zp-mail.js');
t('ZP_MAIL.linkOrigin is still the preview origin exactly', !MAIL.__err && Z.linkOrigin === PREVIEW_O);
t('ZP_MAIL.linkOriginLive is the live origin exactly', Z.linkOriginLive === LIVE_O, String(Z.linkOriginLive));
const ORG = await imp('shared/zp-origin.js');
t('ZP_MAIL.linkOriginLive is read from the owner shared/zp-origin.js (ZP_ORIGIN) and equals the live origin', !ORG.__err && ORG.ZP_ORIGIN === LIVE_O && Z.linkOriginLive === ORG.ZP_ORIGIN, String(ORG.__err || ORG.ZP_ORIGIN));
t(`ZP_MAIL.linkOriginEnvFlag is the plain var name ${FLAG}`, Z.linkOriginEnvFlag === FLAG, String(Z.linkOriginEnvFlag));
t('linkOriginFor is an exported function', typeof MAIL.linkOriginFor === 'function');
const lo = (e) => (typeof MAIL.linkOriginFor === 'function' ? MAIL.linkOriginFor(e) : undefined);
for (const [label, e] of [['undefined', undefined], ['null', null], ['a string', 'ZP_LINK_LIVE=1'], ['{}', {}], ["{flag:'0'}", { [FLAG]: '0' }], ["{flag:'true'}", { [FLAG]: 'true' }], ["{flag:' 1'}", { [FLAG]: ' 1' }], ["{flag:'1 '}", { [FLAG]: '1 ' }], ['{flag:1} (number)', { [FLAG]: 1 }], ['{flag:true}', { [FLAG]: true }], ["{flag:''}", { [FLAG]: '' }], ["{other:'1'}", { OTHER: '1' }]]) {
  t(`linkOriginFor(${label}) = the preview origin (fails to preview, never to live)`, lo(e) === PREVIEW_O, String(lo(e)));
}
t("linkOriginFor({ZP_LINK_LIVE:'1'}) = the live origin", lo({ [FLAG]: '1' }) === LIVE_O, String(lo({ [FLAG]: '1' })));
t('linkOriginFor reads the flag NAME from ZP_MAIL.linkOriginEnvFlag (not a retyped string)', /ZP_MAIL\.linkOriginEnvFlag/.test(rd('shared/zp-mail.js').replace(/\/\/.*$/gm, '')));

section('2. the link builders');
const tok = await (async () => { try { return await TOK.signAccessToken({ email: 'alex@example.com', name: 'Alex', kind: 'access', now: Math.floor(Date.now() / 1000) }, SECRET); } catch (e) { return ''; } })();
t('a shape-valid token for the link builders', typeof tok === 'string' && tok.length > 20);
const ENV_LIVE = { [FLAG]: '1' }, ENV_PRE = { [FLAG]: '0' };
const call = (fn, ...a) => { try { return fn(...a); } catch (e) { return 'THROW ' + (e && e.message); } };
t('memberHomeUrl(live env) = live origin + memberHomePath', call(TOK.memberHomeUrl, ENV_LIVE) === LIVE_O + Z.memberHomePath, String(call(TOK.memberHomeUrl, ENV_LIVE)));
t('memberHomeUrl(preview env) and memberHomeUrl() = preview origin + memberHomePath', call(TOK.memberHomeUrl, ENV_PRE) === PREVIEW_O + Z.memberHomePath && call(TOK.memberHomeUrl) === PREVIEW_O + Z.memberHomePath);
t('tokenLink(token, live env) starts with the live origin and ends ?t=<token>', String(call(TOK.tokenLink, tok, ENV_LIVE)) === LIVE_O + Z.memberHomePath + '?' + Z.tokenParam + '=' + tok);
t('tokenLink(token, preview env) and tokenLink(token) start with the preview origin', String(call(TOK.tokenLink, tok, ENV_PRE)).startsWith(PREVIEW_O + '/') && String(call(TOK.tokenLink, tok)).startsWith(PREVIEW_O + '/'));
t('payTokenLink(token, live env) starts with the live origin, followed by the pay path', String(call(TOK.payTokenLink, tok, ENV_LIVE)) === LIVE_O + TOK.payTokenPath(tok));
t('payTokenLink(token, preview env) and payTokenLink(token) start with the preview origin', String(call(TOK.payTokenLink, tok, ENV_PRE)) === PREVIEW_O + TOK.payTokenPath(tok) && String(call(TOK.payTokenLink, tok)) === PREVIEW_O + TOK.payTokenPath(tok));
t('signinLink(token, live env) starts with the live origin', String(call(TOK.signinLink, tok, ENV_LIVE)).startsWith(LIVE_O + Z.memberHomePath + '?s='));
t('signinLink(token, preview env) and signinLink(token) start with the preview origin', String(call(TOK.signinLink, tok, ENV_PRE)).startsWith(PREVIEW_O + Z.memberHomePath + '?s=') && String(call(TOK.signinLink, tok)).startsWith(PREVIEW_O + Z.memberHomePath + '?s='));
t('a bad token still throws (fail closed) with the live env', ['tokenLink', 'payTokenLink', 'signinLink'].every((n) => typeof TOK[n] === 'function' && String(call(TOK[n], 'not a token!', ENV_LIVE)).startsWith('THROW')));

section('3. the deliver path (apply, invite, sign-in link): every link and the hero GIF');
const tplAccess = rd('emails/zp-24h-access.html'), tplSignin = rd('emails/zp-signin.html');
const heroPath = (HERO.ZP_HERO || {}).path;
const sentBodies = [];
const fakeFetch = async (_u, init) => { try { sentBodies.push(JSON.parse(init.body)); } catch (_) { sentBodies.push({}); } return { status: 200, json: async () => ({ id: 'proof_msg_1' }), text: async () => '' }; };
const urlsOf = (s) => (String(s).match(/https?:\/\/[^\s"'<>)]+/g) || []);
async function sendAccess(variant, env) {
  sentBodies.length = 0;
  const r = await DEL.deliverEmail({ variant, applicant: { email: 'alex@example.com', name: 'Alex' }, env: { RESEND_API_KEY: KEY, ZP_TOKEN_SECRET: SECRET, ...env }, template: tplAccess, fetchImpl: fakeFetch });
  return { r, b: sentBodies[0] || {} };
}
for (const variant of ['access', 'invite']) {
  const L = await sendAccess(variant, ENV_LIVE), P = await sendAccess(variant, ENV_PRE), D = await sendAccess(variant, {});
  const ok1 = (x) => x.r && x.r.ok === true && !!x.b.html;
  t(`deliverEmail(${variant}) sends one message in each env (fake fetch)`, ok1(L) && ok1(P) && ok1(D), JSON.stringify([L.r, P.r, D.r]));
  const liveUrls = urlsOf(L.b.html + ' ' + L.b.text).filter((u) => /\/zp-member\/|\.gif/.test(u));
  t(`deliverEmail(${variant}, live env): the member link, the home link and the hero GIF all start with ${LIVE_O}; no preview origin anywhere in the message`, liveUrls.length >= 2 && liveUrls.every((u) => u.startsWith(LIVE_O + '/')) && (L.b.html || '').includes(LIVE_O + '/' + heroPath) && (L.b.html || '').includes(LIVE_O + Z.memberHomePath + '?' + Z.tokenParam + '=') && !(L.b.html + L.b.text).includes('bz-zp-preview'), liveUrls.join(' '));
  const preUrls = urlsOf(P.b.html + ' ' + P.b.text).filter((u) => /\/zp-member\/|\.gif/.test(u));
  t(`deliverEmail(${variant}, preview env): every link and the hero GIF start with ${PREVIEW_O}; no live origin`, preUrls.length >= 2 && preUrls.every((u) => u.startsWith(PREVIEW_O + '/')) && (P.b.html || '').includes(PREVIEW_O + '/' + heroPath) && !(P.b.html + P.b.text).includes('zp.blakezuniga.com'), preUrls.join(' '));
  const dUrls = urlsOf(D.b.html + ' ' + D.b.text).filter((u) => /\/zp-member\/|\.gif/.test(u));
  t(`deliverEmail(${variant}, env without the flag) = preview origin (default)`, dUrls.length >= 2 && dUrls.every((u) => u.startsWith(PREVIEW_O + '/')) && !(D.b.html + D.b.text).includes('zp.blakezuniga.com'));
}
async function sendSignin(env) {
  sentBodies.length = 0;
  const r = await DEL.deliverSignin({ plan: { to: 'alex@example.com', token: tok, purpose: 'reset' }, env: { RESEND_API_KEY: KEY, ZP_TOKEN_SECRET: SECRET, ...env }, template: tplSignin, fetchImpl: fakeFetch });
  return { r, b: sentBodies[0] || {} };
}
{
  const L = await sendSignin(ENV_LIVE), P = await sendSignin(ENV_PRE), D = await sendSignin({});
  const keyUrls = (x) => urlsOf(x.b.html + ' ' + x.b.text).filter((u) => /\/zp-member\/|\.gif/.test(u));
  t('deliverSignin sends one message in each env (fake fetch)', [L, P, D].every((x) => x.r && x.r.ok === true && !!x.b.html), JSON.stringify([L.r, P.r, D.r]));
  t(`deliverSignin(live env): the sign-in link and the hero GIF start with ${LIVE_O}; no preview origin`, keyUrls(L).length >= 2 && keyUrls(L).every((u) => u.startsWith(LIVE_O + '/')) && (L.b.html || '').includes(LIVE_O + '/' + heroPath) && (L.b.html || '').includes(LIVE_O + Z.memberHomePath + '?s=') && !(L.b.html + L.b.text).includes('bz-zp-preview'), keyUrls(L).join(' '));
  t(`deliverSignin(preview env) and (no flag): the sign-in link and the hero GIF start with ${PREVIEW_O}; no live origin`, [P, D].every((x) => keyUrls(x).length >= 2 && keyUrls(x).every((u) => u.startsWith(PREVIEW_O + '/')) && !(x.b.html + x.b.text).includes('zp.blakezuniga.com')));
}

section('4. the Pages Function handlers thread env (live env through the real onRequest handlers)');
{
  // the handlers pass their own env to deliverEmail / deliverSignin; proven by source (no handler reads the origin itself) and by the deliver rows above
  for (const f of ['functions/api/zp-apply.js', 'functions/api/zp-invite.js', 'functions/api/zp-signin-link.js']) {
    const s = rd(f);
    // pt836u retarget (Blake OK 11:14 AM ET Dec 5 2026; was: deliver(Email|Invites|Signin)): + exactly one helper name, deliverApplicationReceived (Email 1 on apply); rest unchanged
    t(`${f}: passes its env to the deliver helper and builds no link itself`, /deliver(Email|Invites|Signin|ApplicationReceived)\(\{[\s\S]{0,300}?\benv\b/.test(s) && !/linkOrigin|tokenLink|signinLink|payTokenLink|memberHomeUrl/.test(s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')));
  }
  const d = rd('shared/zp-deliver.js').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  t('shared/zp-deliver.js: tokenLink / memberHomeUrl / signinLink are called with env and the hero URL uses linkOriginFor(env)', /tokenLink\(token,\s*env\)/.test(d) && /memberHomeUrl\(env\)/.test(d) && /signinLink\(plan\.token,\s*env\)/.test(d) && (d.match(/linkOriginFor\(env\)/g) || []).length >= 2);
}

section('5. one owner: pay origins reuse the live origin');
t('ORIGINS.exact still lists the four origins in order, the zp one once, plus ONLY the one named throwaway test origin bz-zp-test.pages.dev (Blake OK 12:17 PM ET Dec 5 2026, card t842s3962; retarget OK 12:36 PM ET Dec 5 2026, card t842s3967; originAllowed unchanged)', !CFG.__err && CFG.ORIGINS.exact.join() === ['https://blakezuniga.com', 'https://www.blakezuniga.com', 'https://bz-zp-preview.pages.dev', LIVE_O, 'https://bz-zp-test.pages.dev'].join() && CFG.ORIGINS.exact.filter((o) => o === LIVE_O).length === 1);
t('ORIGINS.exact takes the zp entry from ZP_MAIL.linkOriginLive (no string literal of it in shared/zp-pay-config.js)', /ZP_MAIL\.linkOriginLive/.test(rd('shared/zp-pay-config.js')) && !/zp\.blakezuniga\.com/.test(rd('shared/zp-pay-config.js').replace(/\/\/.*$/gm, '')));
t('originAllowed(live origin) true in mock and stripe; look-alikes denied', !CFG.__err && ['mock', 'stripe'].every((m) => CFG.originAllowed(LIVE_O, m) === true && !CFG.originAllowed(LIVE_O + '.evil.com', m) && !CFG.originAllowed('http://zp.blakezuniga.com', m)));

section('6. source scans (tracked files outside checks/)');
const ls = spawnSync('git', ['-C', ROOT, 'ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' });
const files = (ls.status === 0 ? ls.stdout.split('\n') : []).filter((f) => f && !f.startsWith('checks/') && /\.(js|mjs|cjs|html|sh|jsonc?|css)$/.test(f) && fs.existsSync(path.join(ROOT, f)));
// a hit is "in code" unless the line is a // or * or /* comment line, or the match sits after a // on the line
const inCode = (line, idx) => { const s = line.trimStart(); if (s.startsWith('//') || s.startsWith('*') || s.startsWith('/*') || s.startsWith('#')) return false; const c = line.indexOf('//'); return !(c >= 0 && c < idx && line[c - 1] !== ':'); };
function scan(re) { const code = [], comment = []; for (const f of files) { const lines = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n'); lines.forEach((ln, i) => { const m = re.exec(ln); if (!m) return; (inCode(ln, m.index) ? code : comment).push(`${f}:${i + 1}`); }); } return { code, comment }; }
const sPrev = scan(/https:\/\/zp\.bz-zp-preview\.pages\.dev/), sLive = scan(/(?<![.\w-])zp\.blakezuniga\.com/), sRead = scan(/\.linkOrigin\b(?!Live|For|Env)/), sFlag = scan(new RegExp(FLAG));
console.log('  info: preview origin typed in code at ' + sPrev.code.join(',') + ' ; in comments at ' + (sPrev.comment.join(',') || '-'));
console.log('  info: live origin typed in code at ' + sLive.code.join(',') + ' ; in comments at ' + (sLive.comment.join(',') || '-'));
console.log('  info: ZP_MAIL.linkOrigin read in code at ' + (sRead.code.join(',') || '-') + ' ; in comments at ' + (sRead.comment.join(',') || '-'));
console.log('  info: flag name in code at ' + (sFlag.code.join(',') || '-') + ' ; in comments at ' + (sFlag.comment.join(',') || '-'));
t('the preview origin string is typed in code only in shared/zp-mail.js (outside checks/)', sPrev.code.length === 1 && sPrev.code[0].startsWith('shared/zp-mail.js:'), sPrev.code.join(','));
t('the live origin string is typed in code only in shared/zp-origin.js (outside checks/; zp-origin fix, Blake OK 9:48 AM ET Dec 5 2026)', sLive.code.length === 1 && sLive.code[0].startsWith('shared/zp-origin.js:'), sLive.code.join(','));
t('no code outside shared/zp-mail.js reads ZP_MAIL.linkOrigin (outside checks/)', sRead.code.every((h) => h.startsWith('shared/zp-mail.js:')), sRead.code.join(','));
t('the flag name appears (code or comment) only in shared/zp-mail.js outside checks/ (the stage script reads it from there)', [...sFlag.code, ...sFlag.comment].every((h) => h.startsWith('shared/zp-mail.js:')) && sFlag.code.length >= 1, [...sFlag.code, ...sFlag.comment].join(','));
t('tools/stage-zp-chat-preview.sh reads the flag name from the module (linkOriginEnvFlag) and does not retype it', /linkOriginEnvFlag/.test(rd('tools/stage-zp-chat-preview.sh')) && !rd('tools/stage-zp-chat-preview.sh').includes(FLAG));
t('no new window global (no window.__ / globalThis assignment) in shared/zp-mail.js; no module-level `let` / `var` in it', !/window\.__|globalThis\.\w+\s*=/.test(rd('shared/zp-mail.js')) && !/^(let|var)\s/m.test(rd('shared/zp-mail.js')));

section('7. the staged wrangler.jsonc: exactly one var at the top level, none under env.preview');
{
  const stage = rd('tools/stage-zp-chat-preview.sh');
  const a = stage.indexOf('cat > "$OUT/wrangler.jsonc" <<JSONC'), b = stage.indexOf('\nJSONC', a);
  t('the stage script has the wrangler heredoc to run in isolation', a >= 0 && b > a);
  // the heredoc needs the owner lines it expands (ids and binding names); run the whole prelude from the guard to the heredoc, in a temp dir
  const g0 = stage.indexOf('ZP_CHAT_LOG_KV_ID='), snippet = stage.slice(g0, b + 6);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-golive-link-'));
  const r = spawnSync('bash', ['-c', `set -euo pipefail\nREPO="$1"\nOUT="$2"\n${snippet}`, 'x', ROOT, tmp], { encoding: 'utf8' });
  let w = {}; try { w = JSON.parse(fs.readFileSync(path.join(tmp, 'wrangler.jsonc'), 'utf8')); } catch (_) { w = {}; }
  const pv = (w.env && w.env.preview) || {};
  t('the heredoc runs (exit 0) and writes parseable JSON', r.status === 0 && Object.keys(w).length > 0, `exit ${r.status}`);
  t(`top level "vars" is exactly { ${FLAG}: "1" } (production only); a string, no other key`, !!w.vars && Object.keys(w.vars).join() === FLAG && w.vars[FLAG] === '1', JSON.stringify(w.vars));
  t('env.preview has NO vars (and its keys are still exactly ai + kv_namespaces); env has only preview', pv.vars === undefined && Object.keys(pv).sort().join() === 'ai,kv_namespaces' && Object.keys(w.env || {}).join() === 'preview');
  t('no secrets / other bindings anywhere; top-level keys exactly ai,compatibility_date,env,kv_namespaces,name,pages_build_output_dir,vars', w.secrets === undefined && Object.keys(w).sort().join() === 'ai,compatibility_date,env,kv_namespaces,name,pages_build_output_dir,vars');
  t('the var name equals ZP_MAIL.linkOriginEnvFlag (read from the owner)', !!w.vars && Object.keys(w.vars)[0] === Z.linkOriginEnvFlag);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) { /* temp only */ }
}

console.log(`\n${fails ? 'FAIL' : 'PASS'} proof-zp-golive-link: ${count - fails} passed, ${fails} failed of ${count}`);
process.exit(fails ? 1 : 0);
