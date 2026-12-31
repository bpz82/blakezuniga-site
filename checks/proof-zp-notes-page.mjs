// checks/proof-zp-notes-page.mjs (t787u, Blake "get rid of the welcome page"): the members' notes page is the member landing page.
// t803u RE-TARGETS (Blake t800u/t801u: the 58fa965 notebook is back; the library payload is the shape its loader reads; every re-targeted row is marked "t803u RE-TARGET" and listed in checks/REGISTRY.md with before / after).
// Browser-free. Run: node checks/proof-zp-notes-page.mjs [--root <dir>] (--root points at another tree, e.g. a copy of the files before this job: fail-before).
//  1. ONE path value: ZP_MAIL.memberHomePath = '/zp-member/notes/' (shared/zp-mail.js); every other path derives from it; the welcome page + its
//     middleware are gone; no live reference to the old path anywhere (REGISTRY history, logs and the one 404-pin row excepted).
//  2. GATE (shared/zp-accept-gate.js through functions/zp-member/_middleware.js and functions/api/zp-library.js): no token -> by-invitation 403 /
//     JSON 403 {"error":"forbidden"}; valid ?t= -> cookie + 302 to the clean URL -> 200 page + 200 JSON; expired / forged / pay-kind -> 403;
//     a membership session -> 200 on both.
//  3. LIBRARY BUILDER (tools/build-zp-library.mjs) on an INVENTED fixture: all 5 exclusion rules, the quote predicate, the shape (no extra field),
//     whitespace clean, order. REAL data (present on this box) -> 34 books / the number in COPY_LINES[2].
//  4. UI helpers (shared/zp-library-ui.js): grouping, search (case / accents), highlight ranges, summary line, debounce, DOM builders (text nodes only).
//  5. The page files: owners imported, text nodes only, chat mounted, tabs, count line from the owner (no retyped 2346 / almost 40).
//  6. Stage verify catches a quote planted under site/ (in a temp copy under the OS temp dir, never in the repo).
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
const FIX = path.join(HERE, 'fixtures');   // fixtures always come from the repo (this proof's own tree)
const rd = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (_) { return ''; } };
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const imp = async (p, bust = '') => { try { return await import(pathToFileURL(path.join(ROOT, p)).href + '?t=' + Date.now() + bust); } catch (e) { return { __err: e }; } };
const errMsg = (m) => (m && m.__err ? String(m.__err.message || m.__err).split('\n')[0] : '');
let fails = 0, count = 0;
process.on('uncaughtException', (e) => { console.log(`FAIL proof crashed: ${e && e.message ? e.message : e}`); console.log('\nFAIL proof-zp-notes-page: crashed'); process.exit(1); });
const t = (name, ok, detail = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  [' + detail + ']' : ''}`); return !!ok; };
const skip = (name, why) => console.log(`SKIP ${name}  [${why}]`);
const section = (s) => console.log('\n--- ' + s);
const stripJs = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');

const MAIL = await imp('shared/zp-mail.js');
const CFG = await imp('shared/zp-pay-config.js');
const GATE = await imp('shared/zp-accept-gate.js');
const TOK = await imp('shared/zp-access-token.js');
const MEM = await imp('shared/zp-membership.js');
const LIST = await imp('shared/zp-invite-list.js');
const FIT = await imp('zuniga-philosophy/zp-fit.js');
const UI = await imp('shared/zp-library-ui.js');
const MW = await imp('functions/zp-member/_middleware.js');
const BUILD = await imp('tools/build-zp-library.mjs');
const INDEX = await imp('tools/build-zp-notes-index.mjs');
const EXCL = await imp('shared/zp-library-exclusions.js');

// ------------------------------------------------------------------------------------------------------------------------------------
section('1. one path value; the welcome page is gone');
const HOME = '/zp-member/notes/';
t('ZP_MAIL.memberHomePath === /zp-member/notes/ and there is no welcomePath key', !MAIL.__err && MAIL.ZP_MAIL.memberHomePath === HOME && !('welcomePath' in MAIL.ZP_MAIL), errMsg(MAIL));
t('PATHS.notes and PATHS.cancel derive from it (cancel = the notes page ?checkout=cancelled)', !CFG.__err && !MAIL.__err && CFG.PATHS.notes === MAIL.ZP_MAIL.memberHomePath && CFG.PATHS.cancel === MAIL.ZP_MAIL.memberHomePath + '?checkout=cancelled', errMsg(CFG));
t('the accept gate derives memberPaths from PATHS (notes page = the one value) and gates only /zp-member/', !GATE.__err && !CFG.__err && GATE.ACCEPT_GATE.memberPaths.includes(MAIL.ZP_MAIL.memberHomePath) && GATE.ACCEPT_GATE.gatedPrefixes.join() === '/zp-member/', errMsg(GATE));
t('tokenLink() = linkOrigin + memberHomePath + ?t=<token> (the email link)', !TOK.__err && !MAIL.__err && typeof TOK.memberHomeUrl === 'function' && TOK.memberHomeUrl() === MAIL.ZP_MAIL.linkOrigin + HOME && await (async () => { try { const tok = await TOK.signAccessToken({ email: 'reader@example.com', name: 'Reader', kind: 'access', now: Math.floor(Date.now() / 1000) }, 'proof-throwaway-secret-0123456789abcdef-NOT-REAL'); return TOK.tokenLink(tok) === MAIL.ZP_MAIL.linkOrigin + HOME + '?t=' + tok; } catch (_) { return false; } })(), errMsg(TOK));
t('the invite list derives its relative href from it (memberHomeHref = ".." + path)', !LIST.__err && LIST.ZP_INVITE_CONFIG.memberHomeHref === '..' + HOME && LIST.inviteLink(LIST.ZP_INVITE_CONFIG.tokenPlaceholder) === '..' + HOME + '?t=' + LIST.ZP_INVITE_CONFIG.tokenPlaceholder, errMsg(LIST));
t('the welcome page and its middleware are removed', !exists('zuniga-philosophy/welcome/index.html') && !exists('functions/zuniga-philosophy/welcome/_middleware.js'));
{
  // no live reference to the old path: every text file of the tree except history / logs and the two rows that pin its absence
  const OLD = '/zuniga-philosophy/' + 'welcome';
  const SKIP_DIR = new Set(['.git', '.scratch', 'node_modules', 'build-t640u', 'retired']);
  const SKIP_FILE = new Set(['REGISTRY.md', 'proof-zp-notes-page.mjs', 'proof-zp-accept-gate.mjs']);
  const hits = [];
  const walk = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const rel = path.posix.join(d, e.name); if (e.isDirectory()) { if (!SKIP_DIR.has(e.name)) walk(rel); } else if (/\.(m?js|html|css|json|md|txt|sh|jsonc)$/.test(e.name) && !SKIP_FILE.has(e.name) && !/\.log$/.test(e.name) && rd(rel).includes(OLD)) hits.push(rel); } };
  walk('.');
  t('no live reference to the old welcome path anywhere (REGISTRY history, logs, retired/ and the two absence-pin rows excepted)', hits.length === 0, hits.slice(0, 6).join(', '));
  const lit = [];
  const walk2 = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const rel = path.posix.join(d, e.name); if (e.isDirectory()) { if (!['node_modules', '.git', 'checks', 'build-t640u', 'retired', 'zp-member', 'emails', 'assets', 'photos'].includes(e.name)) walk2(rel); } else if (/\.(m?js|html)$/.test(e.name) && stripJs(rd(rel)).includes("'" + HOME + "'")) lit.push(rel); } };
  walk2('shared'); walk2('functions'); walk2('tools');
  t("the path literal '/zp-member/notes/' is typed in ONE code file (shared/zp-mail.js); shared/, functions/, tools/ derive it", lit.length === 1 && lit[0] === 'shared/zp-mail.js', lit.join(','));
}

// ------------------------------------------------------------------------------------------------------------------------------------
// the temp layout the library function needs: functions/ + shared/ + zp-chat-data/notes-library.json (the INVENTED fixture), beside each other
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-notes-proof-'));
let FN = { __err: new Error('layout not built') };
try {
  fs.cpSync(path.join(ROOT, 'functions'), path.join(TMP, 'functions'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'shared'), path.join(TMP, 'shared'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'emails'), path.join(TMP, 'emails'), { recursive: true });
  fs.mkdirSync(path.join(TMP, 'zp-chat-data'), { recursive: true });
  fs.copyFileSync(path.join(FIX, 'zp-library.fixture.json'), path.join(TMP, 'zp-chat-data', 'notes-library.json'));
  FN = await import(pathToFileURL(path.join(TMP, 'functions/api/zp-library.js')).href);
} catch (e) { FN = { __err: e }; }
const FIXLIB = JSON.parse(fs.readFileSync(path.join(FIX, 'zp-library.fixture.json'), 'utf8'));

const SECRET = 'proof-throwaway-secret-0123456789abcdef-NOT-REAL';   // in memory only
const OTHER = 'a-different-throwaway-secret-0123456789abcdef-x';
const ORIGIN = 'https://bz-zp-preview.pages.dev';
const PAGE = 'STATIC-NOTES-PAGE-SERVED';
const nowMs = Date.now();
const nowS = Math.floor(nowMs / 1000);
const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const forge = (secret, payload) => { const part = b64u(JSON.stringify(payload)); return part + '.' + b64u(crypto.createHmac('sha256', secret).update(part).digest()); };
const sign = async (opts, secret = SECRET) => { try { return await TOK.signAccessToken({ email: 'reader@example.com', name: 'Reader', kind: 'access', now: nowS, ...opts }, secret); } catch (_) { return 'x.y'; } };
const ttl = TOK.ZP_TOKEN ? TOK.ZP_TOKEN.ttlSeconds : 86400;
const good = await sign({});
const goodInvite = await sign({ kind: 'invite' });
const expired = await sign({ now: nowS - ttl - 5 });
const forgedOther = await sign({}, OTHER);
const payKind = forge(SECRET, { v: 1, k: 'pay', h: '0123456789abcdef', n: '', pl: 'monthly', iat: nowS, exp: nowS + 3600 });
const memberKind = forge(SECRET, { v: 1, k: 'member', h: '0123456789abcdef', n: '', iat: nowS, exp: nowS + ttl });

const runPage = async (urlPath, o = {}) => {
  const env = 'env' in o ? o.env : { ZP_TOKEN_SECRET: SECRET };
  let nextCalled = 0;
  const request = new Request(ORIGIN + urlPath, { method: o.method || 'GET', headers: o.cookie ? { cookie: o.cookie } : {} });
  const ctx = { request, env, params: {}, data: {}, waitUntil() { }, next: async () => { nextCalled++; return new Response(PAGE, { status: 200 }); } };
  try { const res = await MW.onRequest(ctx); return { status: res.status, text: await res.text(), nextCalled, h: res.headers }; } catch (e) { return { status: -2, text: '', nextCalled, h: new Headers(), err: String(e && e.message || e) }; }
};
const runApi = async (o = {}) => {
  const env = 'env' in o ? o.env : { ZP_TOKEN_SECRET: SECRET };
  const request = new Request(ORIGIN + '/api/zp-library' + (o.query || ''), { method: 'GET', headers: o.cookie ? { cookie: o.cookie } : {} });
  try { const res = await FN.onRequestGet({ request, env, params: {}, data: {}, waitUntil() { } }); const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch (_) { } return { status: res.status, text, json, h: res.headers }; } catch (e) { return { status: -2, text: '', json: null, h: new Headers(), err: String(e && e.message || e) }; }
};
const isInvitation = (r) => r.status === 403 && /by invitation/i.test(r.text) && r.nextCalled === 0 && !r.text.includes(PAGE) && /no-store/.test(r.h.get('cache-control') || '') && /noindex/.test(r.h.get('x-robots-tag') || '');
const isForbiddenJson = (r) => r.status === 403 && r.json && JSON.stringify(r.json) === '{"error":"forbidden"}' && !r.text.includes('fxb-1') && !r.text.includes('bridge');
const realNow = Date.now;
const pinned = async (f) => { Date.now = () => nowMs; try { return await f(); } finally { Date.now = realNow; } };

section('2. gate: the notes page and GET /api/zp-library ask the same question');
t('modules load (gate, middleware, library function)', !GATE.__err && !MW.__err && !FN.__err && !TOK.__err, [errMsg(GATE), errMsg(MW), FN.__err && String(FN.__err.message).split('\n')[0]].filter(Boolean).join(' | '));
{
  const p = await pinned(() => runPage(HOME));
  t('page, no token -> by-invitation 403 (no-store, noindex, next() not called)', isInvitation(p), `status ${p.status} ${p.err || ''}`);
  const a = await pinned(() => runApi());
  t('API, no token -> 403 JSON {"error":"forbidden"}, no library in the body', isForbiddenJson(a), `status ${a.status} ${a.err || ''}`);
  t('API 403: Cache-Control no-store, X-Content-Type-Options nosniff, JSON', /no-store/.test(a.h.get('cache-control') || '') && a.h.get('x-content-type-options') === 'nosniff' && /application\/json/.test(a.h.get('content-type') || ''));
  const e = await pinned(() => runPage(HOME + '?t=' + encodeURIComponent(expired)));
  t('page: expired ?t= -> 403', isInvitation(e), `status ${e.status}`);
  for (const [label, tok] of [['expired', expired], ['forged (another secret)', forgedOther], ['pay-kind', payKind], ['member-kind (not an acceptance kind)', memberKind], ['garbage', 'not-a-token']]) {
    const pg = await pinned(() => runPage(HOME, { cookie: `zp_accepted=${tok}` }));
    const ap = await pinned(() => runApi({ cookie: `zp_accepted=${tok}` }));
    t(`${label} acceptance cookie -> 403 on the page AND on the API`, isInvitation(pg) && isForbiddenJson(ap), `${pg.status}/${ap.status}`);
    const pq = await pinned(() => runPage(HOME + '?t=' + encodeURIComponent(tok)));
    t(`${label} as ?t= on the page -> 403, no Set-Cookie`, isInvitation(pq) && !pq.h.get('set-cookie'), `status ${pq.status}`);
  }
  // valid ?t= -> cookie + 302 to the clean URL -> the page (200) and the JSON (200) with that cookie
  const r1 = await pinned(() => runPage(HOME + '?t=' + good));
  const sc = r1.h.get('set-cookie') || '';
  const loc = r1.h.get('location') || '';
  t('valid access ?t= -> 302 to the clean URL (no t), Set-Cookie zp_accepted=<token>; HttpOnly; Secure; SameSite=Lax; Path=/', r1.status === 302 && loc === HOME && sc.startsWith('zp_accepted=' + good + ';') && /; HttpOnly/.test(sc) && /; Secure/.test(sc) && /; SameSite=Lax/.test(sc) && /; Path=\//.test(sc) && r1.nextCalled === 0, `${r1.status} ${loc}`);
  t('the token is in no header except Set-Cookie', [...r1.h].every(([k, v]) => k === 'set-cookie' || !v.includes(good)));
  const ck = sc.split(';')[0];
  const pg = await pinned(() => runPage(loc, { cookie: ck }));
  t('then the clean URL with that cookie -> 200 page (next called, no-store)', pg.status === 200 && pg.text === PAGE && pg.nextCalled === 1 && /no-store/.test(pg.h.get('cache-control') || ''));
  const ap = await pinned(() => runApi({ cookie: ck }));
  t('and the API with that cookie -> 200, the library JSON (t803u RE-TARGET: was {v:1, books, quotes}; now {v:2, books[with notes]}, same exact-equality with the fixture)', ap.status === 200 && ap.json && ap.json.v === 2 && Array.isArray(ap.json.books) && JSON.stringify(ap.json) === JSON.stringify(FIXLIB), `status ${ap.status}`);
  t('API 200: Cache-Control private, no-store; X-Content-Type-Options nosniff; Content-Type application/json; noindex', /private/.test(ap.h.get('cache-control') || '') && /no-store/.test(ap.h.get('cache-control') || '') && ap.h.get('x-content-type-options') === 'nosniff' && /^application\/json/.test(ap.h.get('content-type') || '') && /noindex/.test(ap.h.get('x-robots-tag') || ''), ap.h.get('cache-control'));
  const inv = await pinned(() => runApi({ cookie: `zp_accepted=${goodInvite}` }));
  t('an invite-kind cookie opens the API too', inv.status === 200);
  const q = await pinned(() => runApi({ query: '?t=' + good }));
  t('the API does not take ?t= (only the cookie carries the proof) -> 403', isForbiddenJson(q), `status ${q.status}`);
  // membership session
  let member = null;
  try { member = await MEM.issueAccessToken({ ZP_TOKEN_SECRET: SECRET }, { kind: 'member', plan: 'monthly', sub: 'cus_proof', host: 'bz-zp-preview.pages.dev' }); } catch (_) { }
  const mp = await pinned(() => runPage(HOME, { cookie: `zp_access=${member}` }));
  const ma = await pinned(() => runApi({ cookie: `zp_access=${member}` }));
  t('a valid membership session (zp_access) -> 200 page and 200 JSON', !!member && mp.status === 200 && mp.nextCalled === 1 && ma.status === 200 && ma.json && ma.json.books.length === FIXLIB.books.length, `${mp.status}/${ma.status}`);
  const mg = await pinned(() => runApi({ cookie: 'zp_access=garbage' }));
  t('a garbage membership cookie -> 403 on the API', isForbiddenJson(mg), `status ${mg.status}`);
  // t789u step 0 (review finding, Medium): a membership-only session (no acceptance cookie) must be able to load EVERY file the notes page loads.
  // The set is computed from the files themselves (index.html src/href, then every import / dynamic import, resolved to a site path); every one under
  // the gated /zp-member/ folder that is not an open asset must be 200 for the membership session and 403 for no token and for a pay-kind cookie.
  {
    const SPEC = /(?:\bimport\s*\(\s*|\bfrom\s+|^\s*import\s+)['"]([^'"]+)['"]/gm;
    const seen = new Set();
    const sitePath = (rel) => '/' + rel;
    const walk = (rel) => {
      if (seen.has(rel) || !/\.(m?js|css)$/.test(rel) || !exists(rel)) return;
      seen.add(rel);
      if (/\.m?js$/.test(rel)) for (const m of stripJs(rd(rel)).matchAll(SPEC)) if (m[1].startsWith('.')) walk(path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1])));
    };
    const idx = rd('zp-member/notes/index.html');
    for (const m of idx.matchAll(/\b(?:src|href)="([^"#?]+)"/g)) if (!/^(https?:|\/\/|data:)/.test(m[1])) walk(path.posix.normalize(path.posix.join('zp-member/notes', m[1])));
    const gatedAssets = [...seen].filter((r) => sitePath(r).startsWith('/zp-member/') && !(GATE.ACCEPT_GATE ? GATE.ACCEPT_GATE.openAssets : []).includes(sitePath(r)) && !/\/notes\/index\.html$/.test(sitePath(r)));
    t('the asset walk reaches the page module under the member prefix (/zp-member/notes/zp-notes-page.js) and NOT the old /zp-member/zp-notes-page.js', seen.has('zp-member/notes/zp-notes-page.js') && !seen.has('zp-member/zp-notes-page.js') && !exists('zp-member/zp-notes-page.js'), [...seen].filter((r) => r.startsWith('zp-member/')).join(','));
    t('every notes-page asset outside /zp-member/ is not gated (shared/*, zuniga-philosophy/* load for anyone)', [...seen].filter((r) => !sitePath(r).startsWith('/zp-member/')).every((r) => !GATE.isGatedPath(sitePath(r))), '');
    let allOk = gatedAssets.length > 0;
    const bad = [];
    for (const a of gatedAssets) {
      const asMember = await pinned(() => runPage(sitePath(a), { cookie: `zp_access=${member}` }));
      const noTok = await pinned(() => runPage(sitePath(a)));
      const asPay = await pinned(() => runPage(sitePath(a), { cookie: `zp_accepted=${payKind}` }));
      const ok = asMember.status === 200 && asMember.nextCalled === 1 && isInvitation(noTok) && isInvitation(asPay);
      if (!ok) { allOk = false; bad.push(`${a}: member ${asMember.status} none ${noTok.status} pay ${asPay.status}`); }
    }
    t(`every gated notes-page asset (${gatedAssets.join(', ')}) -> 200 for a membership-only session, by-invitation 403 for no token and for a pay-kind cookie`, allOk && !!member, bad.join(' | '));
    const open = (GATE.ACCEPT_GATE ? GATE.ACCEPT_GATE.openAssets : []).filter((a) => seen.has(a.slice(1)));
    let openOk = open.length === 1;
    for (const a of open) { const r = await pinned(() => runPage(a, { cookie: `zp_access=${member}` })); if (r.status !== 200) openOk = false; }
    t('the open asset the page loads (zp-member.js; t803u RE-TARGET: was "the two open assets (zp-member.js, zp-member.css)": the notebook page no longer links zp-member.css) is 200 for a membership-only session too', openOk && open.join() === '/zp-member/zp-member.js', open.join(','));
  }
  const ns = await pinned(() => runApi({ env: {}, cookie: `zp_accepted=${good}` }));
  t('no secret configured -> nobody is let in (not 200; no library in the body)', ns.status !== 200 && !ns.text.includes('bridge'), `status ${ns.status}`);
  const short = await pinned(() => runApi({ env: { ZP_TOKEN_SECRET: 'too-short' }, cookie: `zp_accepted=${good}` }));
  t('a short secret -> not 200', short.status !== 200 && !short.text.includes('bridge'), `status ${short.status}`);
  const src = stripJs(fs.existsSync(path.join(ROOT, 'functions/api/zp-library.js')) ? rd('functions/api/zp-library.js') : '');
  t('the function asks the gate module (acceptanceOf) and checkAccess; no cookie / token literal of its own', /acceptanceOf\(request,\s*env\)/.test(src) && /checkAccess\(request,\s*env\)/.test(src) && !/zp_accepted|verifyAccessToken|zp-access-token/.test(src));
  t('the function imports the library JSON statically from ../../zp-chat-data/notes-library.json (the staged private file)', /import LIBRARY from '\.\.\/\.\.\/zp-chat-data\/notes-library\.json' with \{ type: 'json' \}/.test(rd('functions/api/zp-library.js')));
}

// ------------------------------------------------------------------------------------------------------------------------------------
section('3. library builder (tools/build-zp-library.mjs) on an INVENTED books fixture');
const BOOKS_FIX = JSON.parse(fs.readFileSync(path.join(FIX, 'zp-library-books.fixture.json'), 'utf8'));
let built = null;
try { built = BUILD.__err ? null : BUILD.buildLibrary(BOOKS_FIX); } catch (_) { built = null; }
const L = built && built.library;
t('tools/build-zp-library.mjs loads and builds', !!L, errMsg(BUILD));
if (L) {
  t('shape (t803u RE-TARGET: was {v:1, books:[{id,title,author,count}], quotes:[{id,bookId,text}]}; now the notebook loader\'s own shape, keys still pinned exactly): {v:2, books:[{id,title,author,toc_page,blurb?,notes:[{id,text,starred?,aside?,attribution?,session?:{label}}]}]}, no other key', L.v === 2 && Object.keys(L).sort().join() === 'books,v' && L.books.every((b) => Object.keys(b).every((k) => ['id', 'title', 'author', 'toc_page', 'blurb', 'notes'].includes(k)) && ['id', 'title', 'author', 'toc_page', 'notes'].every((k) => k in b) && b.notes.every((n) => Object.keys(n).every((k) => ['id', 'text', 'starred', 'aside', 'attribution', 'session'].includes(k)) && 'id' in n && 'text' in n && (!n.session || Object.keys(n.session).join() === 'label'))));
  t('all 5 exclusion rules applied (born-of-this-land, solomeo, ogilvy unpublished, scientific advertising, founders notes): none of those books or texts remain', L.books.length === 3 && !JSON.stringify(L).includes('EXCLUDED') && built.removed.length === 5 && new Set(built.removed.map((x) => x.rule)).size === 5 && !L.books.some((b) => EXCL.isExcludedBook(b)), built.removed.map((x) => x.rule).join(','));
  t('a title that only SHARES a word with a rule stays (Advertising Ideas)', L.books.some((b) => b.title === 'Advertising Ideas'));
  t('the exclusion list is imported from shared/zp-library-exclusions.js, not copied', /filterExcludedBooks/.test(rd('tools/build-zp-library.mjs')) && !/born of this land|solomeo|ogilvy unpublished|scientific advertising/i.test(stripJs(rd('tools/build-zp-library.mjs'))));
  const bridge = L.books.find((b) => b.id === 'fx-bridge').notes;
  t('predicate: only kind quote, not blurb / journal aside / margin note / empty text (the Paper Bridge keeps exactly 3 of 7 notes)', bridge.map((q) => q.id).join() === 'fxb-1,fxb-2,fxb-6' && bridge.length === 3);
  t('text is whitespace-cleaned (runs of spaces collapse) and source order is kept', bridge[0].text === 'A bridge of paper holds exactly as much as the walker believes.' && bridge[1].text.startsWith('Caf'));
  t('a book with no quote is left out (Zebra Without Highlights)', !L.books.some((b) => b.id === 'fx-empty'));
  const flat = JSON.stringify(L);
  t('t803u RE-TARGET (was: no blurb, source_line or other field reaches the library): the book blurb (field) now travels as {blurb} on its book and nowhere else; the blurb NOTE, source_line, images, the journal note and the margin note do not reach the library', flat.includes('INVENTED blurb of the Paper Bridge') && !flat.includes('INVENTED blurb note') && !flat.includes('INVENTED blurb only') && !/source line|source_line|images/.test(flat) && !flat.includes('An invented journal aside') && !flat.includes('A margin remark') && L.books.find((b) => b.id === 'fx-bridge').blurb.startsWith('INVENTED blurb of the Paper Bridge') && !L.books.find((b) => b.id === 'fx-anvil').notes.some((n) => 'blurb' in n || 'role' in n));
  t('t803u NEW: a quote carries its starred flag, aside, attribution and session label (the UI renders them); a plain quote carries none of those keys', (() => { const q = bridge[0]; const plain = L.books.find((b) => b.id === 'advertising-fx').notes[0]; return q.starred === true && q.aside.startsWith('INVENTED aside') && q.attribution === 'An Invented Speaker' && q.session.label === 'Invented session A' && Object.keys(plain).sort().join() === 'id,text'; })());
  t('t803u NEW: the notebook\'s own loader accepts the payload as is (no adapter): normalizeLibrary keeps every field and the counts are the notes of the payload', await (async () => { const M = await imp('zp-member/notes/app/zuniga-philosophy.js'); if (M.__err) return false; const nl = M.normalizeLibrary(L); return nl.books.length === 3 && nl.noteCount === 6 && nl.fullNoteCount === 6 && nl.books.find((b) => b.id === 'fx-bridge').notes.length === 3 && !!nl.books.find((b) => b.id === 'fx-bridge').blurb; })());
  const nQuotes = L.books.reduce((n, b) => n + b.notes.length, 0);
  t('the whole count of notes equals the chat index predicate (tools/build-zp-notes-index.mjs counts.quotes); t803u RE-TARGET: counts now come from notes.length (there is no per-book count field)', !INDEX.__err && INDEX.buildIndex(BOOKS_FIX).counts.quotes === nQuotes && typeof INDEX.isQuoteNote === 'function', INDEX.__err ? errMsg(INDEX) : `${nQuotes}`);
}
{
  // the tool end to end (CLI) writes the file and prints counts only
  const out = path.join(TMP, 'lib-cli.json');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/build-zp-library.mjs'), path.join(FIX, 'zp-library-books.fixture.json'), out], { encoding: 'utf8' });
  const o = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : null;
  t('CLI: writes the library and prints counts only (no quote text on stdout)', r.status === 0 && !!o && /books=\d+ quotes=\d+/.test(r.stdout) && !/bridge|anvil/i.test(r.stdout), (r.stdout + r.stderr).trim().split('\n')[0]);
}

section('3b. REAL data: 34 books, the quote count equals the landing line (zp-fit.js COPY_LINES[2])');
{
  const REAL = process.env.ZP_LIBRARY_BOOKS || '/workspace/website/zuniga-philosophy-notes/data/books.clean.json';
  const line = FIT.__err ? '' : FIT.COPY_LINES[2];
  const lineN = Number((/^\d+/.exec(line) || [])[0]);
  t('the landing count line is imported from zp-fit.js COPY_LINES[2] and starts with a number, "almost 40 books"', Number.isInteger(lineN) && /almost 40 books/.test(line), line);
  if (!fs.existsSync(REAL)) skip('real library counts', `private books file not found at ${REAL} (set ZP_LIBRARY_BOOKS)`);
  else {
    let real = null;
    try { real = BUILD.buildLibrary(JSON.parse(fs.readFileSync(REAL, 'utf8'))).library; } catch (_) { real = null; }
    const realN = real ? real.books.reduce((n, b) => n + b.notes.length, 0) : -1;
    t('real data: the number of notes in the library === the number in COPY_LINES[2] (t803u RE-TARGET: was quotes.length)', !!real && realN === lineN, real ? `${realN} vs ${lineN}` : 'no build');
    t('real data: 34 books ("almost 40": under 40), after the exclusions', !!real && real.books.length === 34 && real.books.length < 40, real ? String(real.books.length) : 'no build');
    t('real data: the library count equals the chat index quote count (one predicate)', !!real && !INDEX.__err && INDEX.buildIndex(JSON.parse(fs.readFileSync(REAL, 'utf8'))).counts.quotes === realN);
    t('real data: note ids are unique, book ids are unique, no excluded book (t803u RE-TARGET: "every quote has a known book" is structural now: notes live inside their book)', !!real && new Set(real.books.flatMap((b) => b.notes.map((n) => n.id))).size === realN && new Set(real.books.map((b) => b.id)).size === real.books.length && !real.books.some((b) => EXCL.isExcludedBook(b)));
  }
}

// ------------------------------------------------------------------------------------------------------------------------------------
section('4. UI helpers (shared/zp-library-ui.js)');
t('shared/zp-library-ui.js loads', !UI.__err, errMsg(UI));
if (!UI.__err) {
  const lib = { v: 1, books: [{ id: 'b', title: 'The Zebra', author: 'Ann Z', count: 2 }, { id: 'a', title: 'An Anvil', author: 'José Quill', count: 1 }, { id: 'c', title: 'Cafe Society', author: 'Mo Ng', count: 1 }],
    quotes: [{ id: 'q1', bookId: 'b', text: 'First stripe.' }, { id: 'q0', bookId: 'a', text: 'Naïve sparks.' }, { id: 'q2', bookId: 'b', text: 'Second stripe, with Café lights.' }, { id: 'q3', bookId: 'c', text: 'Nothing here.' }, { id: 'qx', bookId: 'gone', text: 'Orphan.' }] };
  const g = UI.groupByBook(lib);
  t('groupByBook: ordered by title (leading The/An ignored: Anvil, Cafe, Zebra), each book keeps its quote order, orphan quotes dropped', g.map((x) => x.book.id).join() === 'a,c,b' && g[2].quotes.map((q) => q.id).join() === 'q1,q2' && g.reduce((n, x) => n + x.quotes.length, 0) === 4);
  const prep = UI.prepare(lib);
  const all = UI.searchLibrary(prep, '');
  t('empty search = everything (4 highlights in 3 books)', all.quotes === 4 && all.books === 3 && UI.summaryLine(all.quotes, all.books) === '4 highlights in 3 books');
  t('search is case-insensitive and accent-insensitive: "CAFE" finds the quote with Café AND the book Cafe Society', (() => { const r = UI.searchLibrary(prep, 'CAFE'); return r.quotes === 2 && r.books === 2; })());
  t('search "naive" finds Naïve; "jose" finds the author José Quill (author match lists the book\'s highlights)', UI.searchLibrary(prep, 'naive').quotes === 1 && UI.searchLibrary(prep, 'jose').quotes === 1);
  t('search matches the title: "zebra" lists both of its highlights', UI.searchLibrary(prep, 'zebra').quotes === 2);
  t('every term must match (AND, across text + title + author): "second ann" = 1; "second nothing" = 0', UI.searchLibrary(prep, 'second ann').quotes === 1 && UI.searchLibrary(prep, 'second nothing').quotes === 0);
  t('no match -> 0 highlights in 0 books; singular wording: "1 highlight in 1 book"', UI.searchLibrary(prep, 'zzz').quotes === 0 && UI.summaryLine(1, 1) === '1 highlight in 1 book' && UI.summaryLine(0, 0) === '0 highlights in 0 books');
  const text = 'Second stripe, with Café lights.';
  const rg = UI.highlightRanges(text, UI.parseQuery('cafe stripe'));
  t('highlightRanges maps folded matches back to the ORIGINAL text (Café = 4 chars incl. the accent), merged and sorted', JSON.stringify(rg.map(([a, b]) => text.slice(a, b))) === JSON.stringify(['stripe', 'Café']), JSON.stringify(rg));
  t('overlapping terms merge ("strip" + "stripe" -> one range)', UI.highlightRanges('a stripe b', ['strip', 'stripe']).length === 1);
  t('segmentsOf covers the text exactly, alternating plain / mark', (() => { const s = UI.segmentsOf(text, rg); return s.map((x) => x.text).join('') === text && s.filter((x) => x.mark).length === 2; })());
  t('an emoji / surrogate pair does not break the index map', (() => { const s = 'x \u{1F600} Caf\u00e9 y'; const r = UI.highlightRanges(s, ['cafe']); return r.length === 1 && s.slice(r[0][0], r[0][1]) === 'Caf\u00e9'; })());
  // debounce with fake timers
  const timers = []; let fired = 0, clock = 0;
  const T = { set: (f, d) => { const h = { f, at: clock + d }; timers.push(h); return h; }, clear: (h) => { h.dead = true; } };
  const d = UI.debounce((x) => { fired += x; }, 180, T);
  d(1); d(1); d(1);
  for (const h of timers) if (!h.dead) h.f();
  t('debounce: three rapid calls fire once (the last), after the delay', fired === 1 && timers.filter((h) => !h.dead).length === 1 && UI.UI.debounceMs > 0);
  // DOM builders: a tiny fake document that THROWS on innerHTML
  const mk = (tag) => ({ tag, children: [], attrs: {}, listeners: {}, className: '', hidden: false, _text: '', get innerHTML() { throw new Error('innerHTML read'); }, set innerHTML(v) { throw new Error('innerHTML written'); }, get outerHTML() { throw new Error('outerHTML'); },
    appendChild(c) { this.children.push(c); return c; }, append(...cs) { for (const c of cs) this.children.push(c); }, setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener(ev, fn) { this.listeners[ev] = fn; }, set textContent(v) { this._text = String(v); }, get textContent() { return this._text + this.children.map((c) => c.textContent ?? c.data).join(''); } });
  const doc = { createElement: mk, createTextNode: (data) => ({ data, textContent: data }) };
  const grp = UI.searchLibrary(prep, 'cafe').groups.find((x) => x.book.id === 'b');
  const sec = UI.buildBookNode(doc, grp, ['cafe'], false);
  const btn = sec.children[0].children[0], ul = sec.children[1];
  t('book node: a button (aria-expanded false, aria-controls the list), title / author / count, list hidden and NOT built until opened', btn.tag === 'button' && btn.getAttribute('aria-expanded') === 'false' && ul.hidden === true && ul.children.length === 0 && btn.getAttribute('aria-controls') === ul.id && btn.children[2].textContent === '1');
  btn.listeners.click();
  t('opening builds the quotes with <mark> on the match and plain text nodes elsewhere (no innerHTML: the fake document throws on it)', btn.getAttribute('aria-expanded') === 'true' && ul.hidden === false && ul.children.length === 1 && ul.children[0].children[0].children.some((c) => c.tag === 'mark' && c.textContent === 'Café') && ul.children[0].textContent === 'Second stripe, with Café lights.');
  btn.listeners.click();
  t('closing hides the list again (aria-expanded false) and a re-open does not rebuild it', btn.getAttribute('aria-expanded') === 'false' && ul.hidden === true && (btn.listeners.click(), ul.children.length === 1));
  const hostile = UI.buildQuoteNode(doc, { id: 'h', bookId: 'b', text: '<img src=x onerror=alert(1)> & <b>bold</b>' }, ['bold']);
  t('hostile note text stays text (a text node holds the markup characters; only <mark> elements are created)', hostile.children[0].children.every((c) => c.tag === 'mark' || typeof c.data === 'string') && hostile.textContent === '<img src=x onerror=alert(1)> & <b>bold</b>');
}

// ------------------------------------------------------------------------------------------------------------------------------------
section('5. the notes page files');
{
  const html = rd('zp-member/notes/index.html');
  const js = stripJs(rd('zp-member/notes/zp-notes-page.js'));
  const ui = stripJs(rd('shared/zp-library-ui.js'));
  const mem = stripJs(rd('zp-member/zp-member.js'));
  const css = rd('zp-member/zp-member.css');
  t('notes/index.html is a noindex shell with the viewport meta, one module script (zp-member.js) and no note text', /name="robots" content="noindex/.test(html) && /name="viewport"/.test(html) && /<script type="module" src="\.\.\/zp-member\.js">/.test(html) && html.length < 12 * 1024);
  t('zp-member.js notes() imports the page module (the owner of the notes page logic); the other pages are unaffected', /import\('\.\/notes\/zp-notes-page\.js'\)/.test(mem) && /mockCheckout/.test(mem) && /success/.test(mem));
  t('t803u RE-TARGET (was: the page shows the count line, imported from zp-fit.js COPY_LINES[2]; the notebook UI shows per-book counts from the payload instead): the landing count line is still the ONE owner of the number (tools/stage-zp-chat-verify.mjs imports COPY_LINES[2] and the real library must equal it); "2346" and "almost 40" are typed in none of the page / notebook / library files', /COPY_LINES\[2\]/.test(rd('tools/stage-zp-chat-verify.mjs')) && ![js, ui, html, css, rd('zp-member/notes/app/zuniga-philosophy.js'), rd('zp-member/notes/app/zp-app.css'), stripJs(rd('functions/api/zp-library.js')), stripJs(rd('tools/build-zp-library.mjs'))].some((s) => /\b2346\b|almost 40/.test(s)));
  t('t803u RE-TARGET (was: zp-library-ui, zp-hero, zp-access-prices, zp-join, gold-title-scene, zp-chat-ui): the page imports its owners: zp-pay-config (PATHS.library), zp-signin-paths, zp-password, zp-access-prices (price line, inside the Join pop-in), zp-join (the ONE pop-in), zp-chat-ui (the chat) and the notebook module; no zp-library-ui, zp-hero or gold-title-scene', /from '\.\.\/\.\.\/shared\/zp-pay-config\.js'/.test(js) && /import\('\.\.\/\.\.\/shared\/zp-access-prices\.js'\)/.test(js) && /import\('\.\.\/\.\.\/shared\/zp-join\.js'\)/.test(js) && /import\('\.\.\/\.\.\/shared\/zp-chat-ui\.js'\)/.test(js) && /import\('\.\/app\/zuniga-philosophy\.js'\)/.test(js) && !/zp-library-ui|zp-hero|gold-title-scene/.test(js));
  t('t803u RE-TARGET (was: mount(#zpn-chat, { header: false }) in the page, chat css linked; t807u RE-TARGET: the layout option added): the notes chat is mounted in the Ask view through mountAsk: mount(host, { header: false, layout: \'bar\' }) from shared/zp-chat-ui.js, and the chat css is linked (then the page css)', /mount\(host, \{ header: false, layout: 'bar' \}\)/.test(js) && /mountAsk:/.test(js) && /href="\.\.\/\.\.\/shared\/zp-chat-ui\.css"/.test(html));
  t('Join + the offer line are for 24 h visitors only: skipped when /api/zp-session says kind member (paid); t803u: Join is set only `if (!paid)` and the offer line lives inside the pop-in', /\/api\/zp-session/.test(js) && /j\.kind === 'member'/.test(js) && /if \(!paid\)/.test(js) && js.indexOf('if (!paid)') < js.indexOf('mountJoin(') && /offer\.textContent = priceOfferLine\(\)/.test(js));
  t('t803u RE-TARGET (was: the page fetches /api/zp-library, 403 -> #zpn-locked, other -> #zpn-failed): library data comes from GET PATHS.library only (the notebook loader, fullUrl); 403 -> the notebook\'s members-only line, any other failure -> its short error line; a failed import of the notebook -> the static "Couldn\'t load" line', /fullUrl: PATHS\.library/.test(js) && /Members only\. Apply for access\./.test(rd('zp-member/notes/app/zuniga-philosophy.js')) && /The notebook could not be opened right now/.test(rd('zp-member/notes/app/zuniga-philosophy.js')) && /Couldn't load the notes\. Refresh to try again\./.test(html) && /id="zpn-failed"/.test(html) && !/\/api\/zp-library/.test(js));
  // MEASUREMENT CHANGE (t1528u): also accept esc imported and re-exported by the app, with its definition in the shared owner.
  const notebook = rd('zp-member/notes/app/zuniga-philosophy.js');
  const sharedEsc = /import\s*\{(?:[^}]*,\s*)?esc(?:\s*,[^}]*)?\s*\}\s*from\s*'\.\.\/\.\.\/\.\.\/shared\/zp-comment-text\.js'/.test(notebook) && /export\s*\{(?:[^}]*,\s*)?esc(?:\s*,[^}]*)?\s*\}\s*;/.test(notebook) && /export function esc\(/.test(rd('shared/zp-comment-text.js'));
  t('t803u RE-TARGET (was: NO innerHTML anywhere in the page, library-ui, zp-member.js): the page glue and zp-member.js build the DOM with createElement / textContent only (no innerHTML / outerHTML / insertAdjacentHTML / document.write / eval); the notebook module renders strings and escapes EVERY data field through esc() (proved in proof-zp-members-app.mjs section 4 with hostile fixtures in every field)', ![js, mem].some((s) => /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/.test(s)) && (/export function esc\(/.test(notebook) || sharedEsc));
  t('note text: the page glue sets text only through textContent (no markup built from data); the retired shared/zp-library-ui.js still builds with createTextNode (unchanged, unused)', /textContent = /.test(js) && !/[\'"`]<[a-z]/i.test(js) && /createTextNode/.test(ui));
  t('no window.__* / globalThis.__* global, no localStorage / sessionStorage in the page glue or the notebook module (t803u: the notebook stores nothing on the device; the old Saved list is gone)', ![js, stripJs(rd('zp-member/notes/app/zuniga-philosophy.js'))].some((s) => /window\.__|globalThis\.__|localStorage|sessionStorage/.test(s)));
  t('t803u RE-TARGET (was: role=tablist with two role=tab buttons Notes / Ask on phones): THREE tabs, Feed, Ask, Books in that order (t807u RE-TARGET: Feed first and the default, was Ask first), in the notebook header nav (aria-label, aria-current on the current one); no Notes | Ask switcher in the html', (() => { const m = rd('zp-member/notes/app/zuniga-philosophy.js'); return /const nav = \[\['feed', 'Feed'\], \['ask', 'Ask'\], \['books', 'Books'\]\]/.test(m) && /aria-current="page"/.test(m) && /export const VIEWS = \['feed', 'ask', 'books'\]/.test(m) && /const state = \{ view: 'feed',/.test(m) && !/role="tab"|zpn-tabs/.test(html); })());
  t('t803u RE-TARGET (was: two columns >= 1024px with the chat column sticky, phones one panel by data-tab): ONE flowing column on every width: no grid columns and no sticky / fixed / overflow-hidden container in the page css (the notebook header is the only sticky element, 109px at 390)', (() => { const a = rd('zp-member/notes/app/zp-app.css').replace(/\/\*[\s\S]*?\*\//g, ''); return !/grid-template-columns|position:\s*sticky|overflow(-y)?:\s*hidden/.test(a) && /\.zp-ask \{[^}]*max-width: 760px/.test(a) && !/@media/.test(a); })());
  t('t803u RE-TARGET (was: search 16px full width and every tap target >= 44px: search, book buttons, tabs): 390px: the book search is full width and 16px (no iOS zoom), long words wrap; the notebook pills are 40px tall (the 58fa965 look, Blake\'s own design; was 44px on the retired page: flagged for Blake to OK), the password inputs / button are >= 46px', (() => { const m = rd('zp-member/notes/app/zuniga-philosophy.js'); const a = rd('zp-member/notes/app/zp-app.css'); return /\.zp-bq\{[^}]*font-size:16px/.test(m) && /\.zp-nav button,\.zp-btn\{min-height:40px/.test(m) && /overflow-wrap:break-word/.test(m) && /\.zpn-search \{[^}]*width: 100%[^}]*min-height: 46px/.test(a) && /\.zpn-search \{[^}]*font: 16px/.test(a) && /\.zpn-pw-go \{[^}]*min-height: 46px/.test(a); })());
  t('zp-member.css (unchanged): has no colour literal and no font stack (tokens only); the notebook page css (zp-app.css) and the notebook module carry the 58fa965 cream palette as their own literals (the same values the module has always had)', !/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(css.replace(/\/\*[\s\S]*?\*\//g, '')) && !/font-family:\s*['"]?(Times|Zuniga)/.test(css));
  t('the Mission face is used only by title selectors in zp-member.css (h1, [data-zp-title]; unchanged); t803u: the page h1 is the ZUNIGA PHILOSOPHY title of the password step (data-zp-title)', (() => { const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').filter((b) => /var\(--zp-font-title\)/.test(b)).map((b) => b.split('{')[0].trim()); return rules.every((x) => /^(h1, \[data-zp-title\]|h1|\[data-zp-title\])$/.test(x)) && /<h1 class="zpa-title" data-zp-title>ZUNIGA PHILOSOPHY<\/h1>/.test(html); })());
  t('library file + function + builder are not served: zp-chat-data/ is gitignored and the stage writes it only beside functions (checked in section 6)', /^zp-chat-data\/$/m.test(rd('.gitignore')) && /notes-library\.json/.test(rd('tools/stage-zp-chat-preview.sh')) && /DATA_FILES\.library/.test(rd('tools/stage-zp-chat-verify.mjs')));
  t('ZP_MAIL is shipped sending true, live true, fromLive the updates.blakezuniga.com sender (t640u)', !MAIL.__err && MAIL.ZP_MAIL.sending === true && MAIL.ZP_MAIL.live === true && MAIL.ZP_MAIL.fromLive === 'Zuniga Philosophy <notes@updates.blakezuniga.com>');
}

// ------------------------------------------------------------------------------------------------------------------------------------
section('6. stage verify: the library is present, shaped, and catches a quote planted under site/ (temp copy only)');
{
  const STAGE = path.join(TMP, 'stage');
  const r = spawnSync('bash', [path.join(ROOT, 'tools/stage-zp-chat-preview.sh'), STAGE, path.join(FIX, 'zp-library-books.fixture.json')], { encoding: 'utf8', cwd: ROOT, timeout: 300000 });
  const libPath = path.join(STAGE, 'zp-chat-data', 'notes-library.json');
  t('stage (invented books fixture, no --data) writes zp-chat-data/notes-library.json beside functions, and verify PASSES', r.status === 0 && fs.existsSync(libPath) && /PASS zp-chat stage verify/.test(r.stdout), `exit ${r.status}`);
  const stagedLib = fs.existsSync(libPath) ? JSON.parse(fs.readFileSync(libPath, 'utf8')) : null;
  t('the staged library equals the builder output for the fixture (3 quotes of the Paper Bridge, 2 of the Anvil, 1 of Advertising Ideas; exclusions applied)', !!stagedLib && !!L && JSON.stringify(stagedLib) === JSON.stringify(L) && stagedLib.books.reduce((n, b) => n + b.notes.length, 0) === 6);
  t('the library is NOT under site/ (no notes-library.json, no quote text in any site file)', !!stagedLib && !fs.readdirSync(path.join(STAGE, 'site'), { recursive: true }).some((f) => /notes-library\.json$/.test(String(f))));
  const verify = (args = []) => spawnSync(process.execPath, [path.join(ROOT, 'tools/stage-zp-chat-verify.mjs'), STAGE, ...args], { encoding: 'utf8', timeout: 300000 });
  const v0 = verify();
  t('verify: library asserts are present (shape, counts, no excluded book, leak scan) and PASS on the clean stage', v0.status === 0 && /PASS library zp-chat-data\/notes-library\.json/.test(v0.stdout) && /PASS library shape/.test(v0.stdout) && /PASS no library text/.test(v0.stdout), `exit ${v0.status}`);
  const vc = verify(['--expect-copy-counts']);
  t('verify --expect-copy-counts FAILS on a fixture library (6 quotes != the landing line number)', vc.status === 1 && /FAIL library quotes 6 !== landing line number/.test(vc.stdout), `exit ${vc.status}`);
  // plant: a library quote (>= 30 chars) appended to a text file under site/
  const planted = stagedLib ? stagedLib.books.flatMap((b) => b.notes).find((q) => q.text.length >= 30) : null;
  const target = path.join(STAGE, 'site', 'zp-member', 'zp-member.css');
  const original = fs.readFileSync(target);
  if (planted) fs.appendFileSync(target, `\n/* ${planted.text} */\n`);
  const v1 = verify();
  t('verify FAILS (exit 1) when a library quote is planted in a site text file', !!planted && v1.status === 1 && /FAIL 1 site file\(s\) contain library text/.test(v1.stdout) && /library text in site\/zp-member\/zp-member\.css/.test(v1.stdout), `exit ${v1.status}`);
  fs.writeFileSync(target, original);   // restore the temp copy (an overwrite, no delete)
  // t803u NEW: every new text field is scanned, not only the note text: a blurb and an aside planted in a site text file fail the verify too
  for (const [label, text] of [['blurb', stagedLib ? (stagedLib.books.find((b) => b.blurb) || {}).blurb : ''], ['aside', stagedLib ? (stagedLib.books.flatMap((b) => b.notes).find((n) => n.aside) || {}).aside : '']]) {
    if (text && text.length >= 30) fs.appendFileSync(target, `\n/* ${text} */\n`);
    const vf = verify();
    t(`t803u NEW: verify FAILS (exit 1) when a library ${label} (a new text field) is planted in a site text file`, !!text && text.length >= 30 && vf.status === 1 && /FAIL 1 site file\(s\) contain library text/.test(vf.stdout), `exit ${vf.status}`);
    fs.writeFileSync(target, original);
  }
  // plant in a NON-text file (a font: bytes appended), a first-of-book quote is always in the sample
  const font = path.join(STAGE, 'site', 'assets', 'fonts', fs.readdirSync(path.join(STAGE, 'site', 'assets', 'fonts')).find((f) => /\.woff2$/.test(f)));
  const fontOrig = fs.readFileSync(font);
  const first = stagedLib ? stagedLib.books[0].notes.find((q) => q.text.length >= 30) : null;
  if (first) fs.appendFileSync(font, Buffer.from(first.text, 'utf8'));
  const v2 = verify();
  t('verify FAILS (exit 1) when a library quote is hidden in a non-text file (the sample scan)', !!first && v2.status === 1 && /library text in site\/assets\/fonts\//.test(v2.stdout), `exit ${v2.status}`);
  fs.writeFileSync(font, fontOrig);
  // the library missing from the stage
  fs.renameSync(libPath, libPath + '.moved');
  const v3 = verify();
  t('verify FAILS (exit 1) when the library file is missing beside the functions', v3.status === 1 && /FAIL layout missing zp-chat-data\/notes-library\.json/.test(v3.stdout), `exit ${v3.status}`);
  fs.renameSync(libPath + '.moved', libPath);
  // an excluded book in the library
  const bad = JSON.parse(JSON.stringify(stagedLib));
  bad.books.push({ id: 'ogilvy-unpublished', title: 'Ogilvy Unpublished', author: 'X', toc_page: 9, notes: [{ id: 'zz', text: 'x' }] });
  fs.writeFileSync(libPath, JSON.stringify(bad));
  const v4 = verify();
  t('verify FAILS (exit 1) when the library holds an excluded book', v4.status === 1 && /FAIL library holds an excluded book/.test(v4.stdout), `exit ${v4.status}`);
  fs.writeFileSync(libPath, JSON.stringify({ ...stagedLib, books: stagedLib.books.map((b) => ({ ...b, extra: 'x' })) }));
  const v5 = verify();
  t('verify FAILS (exit 1) when a book carries an extra field (shape is exact)', v5.status === 1 && /FAIL library has extra/.test(v5.stdout), `exit ${v5.status}`);
  fs.writeFileSync(libPath, JSON.stringify(stagedLib));
  t('the temp stage is restored and verifies again', verify().status === 0);
}

console.log(`\n${fails === 0 ? 'PASS' : 'FAIL'} proof-zp-notes-page: ${count - fails}/${count} rows${fails ? ', ' + fails + ' failing' : ''}`);
process.exit(fails === 0 ? 0 : 1);
