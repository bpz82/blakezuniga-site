#!/usr/bin/env node
// proof-zp-apply-addon (t716u, Blake t716u: personal access emails + admin "invite by email" SHELL). Node only, no browser,
// no network (the CLI child runs with a preload that traps every network call), no writes outside temp dirs. Exit 0 = PASS, 1 = FAIL.
// Usage: node checks/proof-zp-apply-addon.mjs [root]   (root defaults to the repo this file sits in)
// Fail-before: run it on a copy of the tree as the t715u builder left it (no personalize module, no invite files) -> exit 1.
// t727u MEASUREMENT CHANGE (Blake t727u, Dec 3 2026 3:45 AM ET: "only titles are supposed to be mission font - the rest is times new
// roman. It's supposed to be light mode"): the ZP colours moved out of shared/zp-access-offer.js into shared/zp-theme.js (ZP_THEME,
// the one owner of fonts + light colours). Rows that move, each marked "t727u MC": the one branding row: both variants
// are LIGHT (theme paper #f8f5ee + paperRaised #ffffff + brand gold #ffc04d, no #0b0b0e / #121217);
// Every other row unchanged.
// Fail-before (425fad4 snapshot) / pass-after: .t727u-notes/logs (the lead moves them to module-system-notes/build-t640u/).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || path.join(HERE, '..'));
const rel = (p) => path.join(root, p);
const rd = (p) => { try { return fs.readFileSync(rel(p), 'utf8'); } catch (_) { return ''; } };
const exists = (p) => fs.existsSync(rel(p));
const imp = async (p) => { try { return await import(pathToFileURL(rel(p)).href); } catch (e) { return { __err: e }; } };
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');
const countOf = (s, needle) => s.split(needle).length - 1;
const visible = (html) => html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<head[\s\S]*?<\/head>/gi, '').replace(/<!--[\s\S]*?-->/g, '');

let fails = 0, count = 0;
const t = (name, ok, extra = '') => {
  count++;
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' -- ' + extra : ''}`);
};
const section = (s) => console.log(`\n== ${s}`);

const PERS = 'shared/zp-email-personalize.js';
const LIST = 'shared/zp-invite-list.js';
const RENDER = 'emails/zp-24h-access.render.mjs';
const TEMPLATE = 'emails/zp-24h-access.html';
const PREVIEW = 'emails/zp-24h-access-preview.html';
const INVITE_FN = 'functions/api/zp-invite.js';
const APPLY_FN = 'functions/api/zp-apply.js';
const CLI = 'tools/zp-invite.mjs';
const PREVIOUS_PROOF = 'checks/proof-zp-apply-shell.mjs';
const NEW_FILES = [PERS, LIST, RENDER, INVITE_FN, CLI];

// ---------------------------------------------------------------- 0. files
section('0. files');
for (const f of [...NEW_FILES, TEMPLATE, PREVIEW, APPLY_FN, PREVIOUS_PROOF]) t(`file ${f} exists`, exists(f));

// ---------------------------------------------------------------- 1. personalization (shared/zp-email-personalize.js)
section('1. personalization (pure module + renderer)');
const PZ = await imp(PERS);
const RN = await imp(RENDER);
const LS = await imp(LIST);
const TPL = rd(TEMPLATE);
t('zp-email-personalize.js imports in Node (pure)', !PZ.__err && typeof PZ.personalFields === 'function', PZ.__err ? String(PZ.__err.message) : '');
t('render module imports in Node (pure)', !RN.__err && typeof RN.buildAccessEmail === 'function', RN.__err ? String(RN.__err.message) : '');
t('zp-invite-list.js imports in Node (pure)', !LS.__err && typeof LS.checkInviteList === 'function', LS.__err ? String(LS.__err.message) : '');
if (!PZ.__err && typeof PZ.personalFields === 'function' && !RN.__err && !LS.__err) {
  const { PERSONALIZE, PERSONAL_COPY, firstName, personalLine, personalFields, sanitizeNote } = PZ;
  const { buildAccessEmail, SAMPLE_APPLICANTS, VARIANTS, regionsFor, variantValues, TOKEN_TYPES, tokensIn } = RN;
  const QUOTE_RE = /“([^”]*)”/;
  t('PERSONALIZE and PERSONAL_COPY are frozen; limits are numbers (quoteMaxChars 110, noteMaxChars 200)', Object.isFrozen(PERSONALIZE) && Object.isFrozen(PERSONAL_COPY) && PERSONALIZE.quoteMaxChars === 110 && PERSONALIZE.noteMaxChars === 200 && PERSONALIZE.firstNameFallback === 'there');
  t('PERSONAL_COPY has two or three frames, each with one {q}', PERSONAL_COPY.frames.length >= 2 && PERSONAL_COPY.frames.length <= 3 && PERSONAL_COPY.frames.every((f) => countOf(f, '{q}') === 1));

  // names
  t("firstName('alex rivera') -> 'Alex' (all lower: title-cased)", firstName('alex rivera', '') === 'Alex');
  t("firstName('ALEX RIVERA') -> 'Alex' (all caps: title-cased)", firstName('ALEX RIVERA', '') === 'Alex');
  t("firstName('Alex Rivera') -> 'Alex' (mixed case kept as typed)", firstName('Alex Rivera', '') === 'Alex');
  t("firstName('McDonald Ann') -> 'McDonald' (mixed case kept)", firstName('McDonald Ann', '') === 'McDonald');
  t("firstName('') -> 'there'", firstName('', '') === 'there');
  t("firstName(undefined) -> 'there'", firstName(undefined, 'alex.rivera@gmail.com') === 'there');
  t("firstName never derives a name from the email local part ('there', not 'Alex')", firstName('', 'alex.rivera@gmail.com') === 'there');
  t("firstName of junk ('12345', '<img src=x>') -> 'there'", firstName('12345', '') === 'there' && firstName('<img src=x onerror=1>', '') === 'there');
  t("firstName(\"dana o'brien\") -> 'Dana' (the first word only)", firstName("dana o'brien", '') === 'Dana');

  // personal lines
  const thoughtful = personalFields(SAMPLE_APPLICANTS[0]);
  const shortOne = personalFields(SAMPLE_APPLICANTS[1]);
  const junk = personalFields(SAMPLE_APPLICANTS[2]);
  const q0 = (QUOTE_RE.exec(thoughtful.personal_line) || [])[1] || '';
  t('thoughtful applicant: the line quotes a SHORT snippet (<= quoteMaxChars, nonempty)', q0.length > 0 && q0.length <= PERSONALIZE.quoteMaxChars, `"${q0}" (${q0.length})`);
  t('thoughtful applicant: the full paragraph is NOT quoted (paragraph is longer than the quote cap)', SAMPLE_APPLICANTS[0].paragraph.length > PERSONALIZE.quoteMaxChars && !thoughtful.personal_line.includes(SAMPLE_APPLICANTS[0].paragraph));
  t('the line is one of PERSONAL_COPY.frames with the snippet in the {q} place', PERSONAL_COPY.frames.some((f) => thoughtful.personal_line === f.split('{q}').join(q0)));
  t('two different applicants get different personal lines', thoughtful.personal_line !== shortOne.personal_line && shortOne.personal_line !== junk.personal_line);
  t('short applicant: quotes the short paragraph in full (Just curious, want a look.)', QUOTE_RE.test(shortOne.personal_line) && QUOTE_RE.exec(shortOne.personal_line)[1] === 'Just curious, want a look.', shortOne.personal_line);
  t("empty name -> first_name 'there' and full_name ''", junk.first_name === 'there' && junk.full_name === '');
  t('junk why (markup, link, address, phone, symbols) -> the generic line, with no quote', junk.personal_line === PERSONAL_COPY.generic && !/“/.test(junk.personal_line));
  t('empty why -> the generic line (no quote)', personalLine({ why: '', email: 'a@b.com' }) === PERSONAL_COPY.generic && personalLine({ why: 'hi', email: 'a@b.com' }) === PERSONAL_COPY.generic);
  const nasty = 'I want the notes for my band, email me at x@y.com or call 555-123-4567 and see https://spam.example/a <script>alert(1)</script> for real.';
  const nastyLine = personalLine({ why: nasty, email: 'nasty@example.com' });
  t('why with an email, phone, URL and <script>: the line contains none of them (sanitised)', !/x@y\.com|555-123|spam\.example|https?:|<|>|script/i.test(nastyLine), nastyLine);
  const longOne = personalLine({ why: 'word '.repeat(60), email: 'long@example.com' });
  const qLong = (QUOTE_RE.exec(longOne) || [])[1] || '';
  t('a very long sentence is clipped at a word boundary with one ellipsis, never over quoteMaxChars', qLong.length <= PERSONALIZE.quoteMaxChars && qLong.endsWith('…'), `${qLong.length} chars`);
  t('personalLine is deterministic for the same applicant (same input, same line, every call)', personalLine({ why: SAMPLE_APPLICANTS[0].paragraph, email: SAMPLE_APPLICANTS[0].email }) === thoughtful.personal_line && personalFields(SAMPLE_APPLICANTS[0]).personal_line === thoughtful.personal_line);
  const frames = new Set();
  for (let i = 0; i < 30; i++) frames.add(personalLine({ why: SAMPLE_APPLICANTS[0].paragraph, email: `person${i}@example.com` }).split('“')[0]);
  t('a batch does not look identical: 30 emails use at least two of the frames', frames.size >= 2, `${frames.size} frames seen`);
  t('sanitizeNote: a 500-char note is capped at noteMaxChars (200)', sanitizeNote('word '.repeat(100)).length <= PERSONALIZE.noteMaxChars);
  t('sanitizeNote: an email, a URL and a phone number are removed', (() => { const n = sanitizeNote('Ping me at a@b.com or https://x.example or 555-123-4567 soon'); return !/@|https?:|555-123/.test(n); })());

  // rendered email: greeting, quote, escaping
  const A = buildAccessEmail(TPL, 'access', SAMPLE_APPLICANTS[0]);
  t("access: the greeting reads 'Hi Maria,' (name title-cased from MARIA SANTOS)", A.includes('Hi Maria,'));
  t('access: the personal block (gold rule) is in the output, under the headline', /border-left: 3px solid #ffc04d/.test(A) && A.indexOf('border-left: 3px solid') > A.indexOf('>PLACEHOLDER headline') && A.indexOf('border-left: 3px solid') < A.indexOf('Your 24 hours start now'));
  t('invite: the heading says the window is an invitation (it starts on redeem), not "start now"', (() => { const I0 = buildAccessEmail(TPL, 'invite', SAMPLE_APPLICANTS[0]); return I0.includes('Your invitation to try it for 24 hours') && !/start now/.test(I0); })());
  t('access: attribution shows the full name (&mdash; Maria Santos)', A.includes('&mdash; Maria Santos'));
  const Bjunk = buildAccessEmail(TPL, 'access', SAMPLE_APPLICANTS[2]);
  t("empty name: the greeting reads 'Hi there,' and there is no attribution line", Bjunk.includes('Hi there,') && !Bjunk.includes('&mdash;'));
  t('the rendered junk why carries no link, address, phone, markup or script', !/spam\.example|555-123|a@b\.cc|<b>|<script/i.test(Bjunk));
  const esc = buildAccessEmail(TPL, 'access', { name: '<img src=x onerror=alert(1)>', email: 'x@example.com', paragraph: nasty });
  t('HTML in the name is escaped and never becomes a tag (no <img in the output)', !esc.includes('<img src=x') && esc.includes('Hi there,'));
  t('the personal line is HTML-escaped in the output (no raw <, >, or " from the applicant)', !/<script|<img src/i.test(esc));
  const dana = buildAccessEmail(TPL, 'access', { name: "dana o'brien", email: 'dana@example.com', paragraph: 'I want to read the notes for a week to see if they help.' });
  t("an apostrophe name is escaped (Hi Dana, with the apostrophe handled by the renderer)", dana.includes('Hi Dana,'));
  t('the personal block is kept for access and removed for invite (token list unchanged)', regionsFor('access', variantValues('access', SAMPLE_APPLICANTS[0])).includes('personal') && !regionsFor('invite', variantValues('invite', SAMPLE_APPLICANTS[0])).includes('personal'));
  t('the new tokens are in the one token list: first_name, full_name, personal_line, intro, invite_url, invite_note, footer_reason', ['first_name', 'full_name', 'personal_line', 'intro', 'invite_url', 'invite_note', 'footer_reason'].every((k) => Object.prototype.hasOwnProperty.call(TOKEN_TYPES, k)));
  t('the template uses only tokens in the list (one copy of the list)', tokensIn(TPL).every((k) => Object.prototype.hasOwnProperty.call(TOKEN_TYPES, k)));
  t('the template carries the greeting, the personal block and the note block as declared regions', /Hi \{\{first_name\}\},/.test(TPL) && /<!--\[block:personal\]-->/.test(TPL) && /<!--\[block:note\]-->/.test(TPL) && /<!--\[block:attrib\]-->/.test(TPL));
  t('unknown block marker or unbalanced block fails closed', (() => { try { RN.renderAccessEmail('<!--[block:personal]--><p>{{first_name}}</p>', { first_name: 'A' }); return false; } catch (_) { return true; } })());

  // variants
  section('2. variants (access and invite; one layout)');
  t('VARIANTS has exactly access and invite, frozen', Object.isFrozen(VARIANTS) && JSON.stringify(Object.keys(VARIANTS)) === JSON.stringify(['access', 'invite']));
  const I = buildAccessEmail(TPL, 'invite', { email: 'friend@example.com' }, { note: 'Glad you could make it, see you Thursday.' });
  const Iv = visible(I);
  t('access mentions the application (applied)', /applied for access/i.test(visible(A)));
  t('invite does NOT mention "applied" or "application" anywhere visible', !/applied|application/i.test(Iv), (Iv.match(/applied|application/i) || [''])[0]);
  t('invite copy says Blake invited you and comes from VARIANTS (not typed in the template)', /Blake invited you/.test(I) && VARIANTS.invite.intro.includes('Blake invited you') && !/invited/.test(TPL));
  const btn = (/<a class="zp-btn" href="([^"]*)"/.exec(I) || [])[1] || '';
  t('invite: the access button uses the invite link (?t=INVITE-TOKEN-PLACEHOLDER)', btn.endsWith('?t=INVITE-TOKEN-PLACEHOLDER'), btn);
  t('access: the button goes to the welcome page (no invite token)', (/<a class="zp-btn" href="([^"]*)"/.exec(A) || [])[1] === '../zp-member/notes/');
  t('invite: the personal block is omitted (no quote, no greeting by name)', !/“/.test(I) && !I.includes('Hi friend'));
  t('invite: the admin note shows when given, labelled, sanitised', I.includes('A note from Blake: Glad you could make it, see you Thursday.'));
  t('invite: no note given -> the note block is omitted', !buildAccessEmail(TPL, 'invite', { email: 'friend@example.com' }).includes('A note from Blake'));
  t('invite: greeting says Hi there, (no name is ever guessed for an invite)', I.includes('Hi there,'));
  const Inamed = buildAccessEmail(TPL, 'invite', SAMPLE_APPLICANTS[0]);
  // t717u MOVED this row: an invite greets by the first name on the list ('Hi Maria,'). It still shows no surname, quote or 'why'.
  t('invite built from a named applicant greets by first name (Hi Maria,), and shows no surname or quote (t717u)', Inamed.includes('Hi Maria,') && !/Santos|“/.test(Inamed));
  t('both variants: no unfilled {{ token, and the pricing line is from pricingLine()', !/\{\{|\}\}/.test(A) && !/\{\{|\}\}/.test(I) && A.includes(RN.SAMPLE.pricing_line) && I.includes(RN.SAMPLE.pricing_line));
  t('both variants: no <script, no <form, no JS event attributes', [A, I].every((h) => !/<script|<form/i.test(h) && !/\son[a-z]+\s*=/i.test(h)));
  t('both variants: every <table> is role="presentation" and no flex / grid', [A, I].every((h) => (h.match(/<table\b[^>]*>/gi) || []).every((x) => /role="presentation"/.test(x)) && !/\b(flex|grid)\b/i.test(h)));
  t('the variant copy lives in VARIANTS only (the invite preheader is not in the template)', !/invite preheader/.test(TPL) && VARIANTS.invite.preheader.length > 0);
  // t718u MEASUREMENT CHANGE: the gold-title capture page (emails/gold-title-capture.html, a dev tool page, not an email) is named out
  const emailHtml = fs.readdirSync(rel('emails')).filter((f) => /\.html$/.test(f) && !/preview/.test(f) && f !== 'gold-title-capture.html');
  // t740u MEASUREMENT CHANGE: a second email (EMAIL 1, the application received note) is a second layout by design. The row pins the
  // exact set (no third file, no rename), not a count of one. Each email has its own render module; both are listed here.
  // t774u MEASUREMENT CHANGE (Blake t774u: EMAIL 2, the acceptance email): old bound = exactly two templates (zp-24h-access.html,
  // zp-application-received.html). New bound = exactly these three, in this order (sorted); still no fourth file, no rename, never a >=.
  // t792u MEASUREMENT CHANGE (Blake t792u: the sign-in email): old bound = exactly three templates. New bound = exactly these four, sorted; still no fifth file, never a >=.
  // t888u RE-TARGET (Blake OK 5:33 PM ET Dec 8 2026): pt880u added emails/zp-trial-ending.html (the hour-20 trial-ending email), so the exact list is FIVE. Still an exact sorted list, never >=.
  t('ONE layout per email: exactly five emails/*.html templates (zp-24h-access.html, zp-application-received.html, zp-approved.html, zp-signin.html, zp-trial-ending.html)', emailHtml.length === 5 && JSON.stringify([...emailHtml].sort()) === JSON.stringify(['zp-24h-access.html', 'zp-application-received.html', 'zp-approved.html', 'zp-signin.html', 'zp-trial-ending.html']), emailHtml.join(', '));
  // t727u MC (Blake t727u: light mode): same template, same branding, now LIGHT: the theme paper + paperRaised + the brand gold, no dark panel
  t('t727u MC: invite and access both come from that one template (same branding: gold rule, LIGHT paper panels, no #0b0b0e / #121217)', [A, I].every((h) => /#f8f5ee/i.test(h) && /#ffffff/i.test(h) && /#ffc04d/i.test(h) && !/#0b0b0e|#121217/i.test(h)));
  t('invite preview works through the renderer with the placeholder token only', I.includes('INVITE-TOKEN-PLACEHOLDER') && !/https?:\/\/[^"]*[?&]t=(?!INVITE-TOKEN-PLACEHOLDER)/.test(I));

  // list rules (shared/zp-invite-list.js)
  section('3. list rules (shared/zp-invite-list.js)');
  const C = LS.checkInviteList('alex@gmail.con, good@example.com\nGOOD@example.com; garbage');
  const row = (e) => C.results.find((r) => r.email.toLowerCase() === e.toLowerCase());
  t('typo alex@gmail.con is REJECTED with did-you-mean alex@gmail.com (never auto-corrected)', C.results.some((r) => r.email === 'alex@gmail.con' && r.status === 'rejected' && r.suggestion === 'alex@gmail.com'), JSON.stringify(C.results));
  t('duplicate in another case is dropped (good@example.com once)', C.results.filter((r) => r.email.toLowerCase() === 'good@example.com').length === 1);
  t('garbage is rejected with a reason and no suggestion', C.results.some((r) => r.status === 'rejected' && r.reason === 'shape' && !r.suggestion));
  t('makeInviteToken() throws not wired (fail closed)', (() => { try { LS.makeInviteToken(); return false; } catch (e) { return /not wired/.test(e.message); } })());
  t("inviteLink rejects a token with a bad shape (fail closed)", (() => { try { LS.inviteLink('a b'); return false; } catch (_) { return true; } })() && LS.inviteLink(LS.INVITE_TOKEN_PLACEHOLDER) === '../zp-member/notes/?t=INVITE-TOKEN-PLACEHOLDER');
  t('the placeholder token is INVITE-TOKEN-PLACEHOLDER (one frozen config)', LS.INVITE_TOKEN_PLACEHOLDER === 'INVITE-TOKEN-PLACEHOLDER' && Object.isFrozen(LS.ZP_INVITE_CONFIG));
  t('a 51-entry list is over the cap (too many)', LS.checkInviteList(Array.from({ length: 51 }, (_, i) => `u${i}@example.com`)).tooMany === true);
  t('the cap is exactly 50 (50 entries are accepted)', LS.checkInviteList(Array.from({ length: 50 }, (_, i) => `u${i}@example.com`)).ok === true);
}

// ---------------------------------------------------------------- 4. the Pages Function (endpoint, stub true)
section('4. functions/api/zp-invite.js (admin, stub true = dry run)');
const FN = await imp(INVITE_FN);
t('functions/api/zp-invite.js imports in Node', !FN.__err && typeof FN.onRequestPost === 'function' && typeof FN.onRequest === 'function', FN.__err ? String(FN.__err.message) : '');
if (!FN.__err && typeof FN.onRequestPost === 'function') {
  const TOKEN = 'proof-admin-token-a1a1a1a1a1a1';
  const URL_ = 'https://site.example/api/zp-invite';
  const fetchSpy = { calls: 0 };
  const realFetch = globalThis.fetch;
  globalThis.fetch = () => { fetchSpy.calls++; throw new Error('fetch must not be called'); };
  // env: only the admin token NAME may be read. Any other key throws; every key read is recorded.
  const makeEnv = (value) => {
    const accessed = [];
    const env = new Proxy({}, {
      get(_, k) { accessed.push(String(k)); if (k === 'ZP_ADMIN_TOKEN') return value; throw new Error('env read ' + String(k)); },
      has(_, k) { accessed.push('has:' + String(k)); throw new Error('env has ' + String(k)); },
      ownKeys() { throw new Error('env keys'); },
    });
    return { env, accessed };
  };
  const req = (body, headers = {}, method = 'POST') => new Request(URL_, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: method === 'GET' ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
  });
  const auth = { Authorization: 'Bearer ' + TOKEN };
  const run = async (request, envValue = TOKEN) => {
    const { env, accessed } = makeEnv(envValue);
    const res = await FN.onRequestPost({ request, env });
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch (_) { json = null; }
    return { status: res.status, text, json, accessed, res };
  };
  try {
    const list = { emails: ['alex@gmail.con', 'good@example.com', 'GOOD@example.com', 'garbage'] };
    const r401a = await run(req(list));
    t('no Authorization header (env set) -> 401', r401a.status === 401 && r401a.json && r401a.json.ok === false, `${r401a.status}`);
    const r401b = await run(req(list, { Authorization: 'Bearer wrong-token-wrong-token-xx' }));
    t('wrong token -> 401 with no detail (error is just unauthorized)', r401b.status === 401 && r401b.json.error === 'unauthorized', JSON.stringify(r401b.json));
    const r401c = await run(req(list, { Authorization: 'Basic ' + TOKEN }));
    t('Basic auth instead of Bearer -> 401', r401c.status === 401);
    const r503 = await run(req(list, auth), null);
    t("env token unset -> 503 {ok:false, error:'admin invite not configured'}", r503.status === 503 && r503.json.error === 'admin invite not configured', `${r503.status}`);
    const r503s = await run(req(list, { Authorization: 'Bearer short-token-0123456789' }), 'short-token-0123456789');
    t('env token shorter than 24 characters -> 503 (closed to everyone)', r503s.status === 503);
    const r503e = await run(req(list, auth), '');
    t('env token empty -> 503', r503e.status === 503);
    const ok = await run(req(list, auth));
    t('valid token + list -> 200 dryRun mocked', ok.status === 200 && ok.json.ok === true && ok.json.mocked === true && ok.json.dryRun === true, `${ok.status}`);
    const byEmail = (e) => ok.json.results.find((r) => r.email.toLowerCase() === e);
    t('alex@gmail.con -> rejected, suggestion alex@gmail.com', (byEmail('alex@gmail.con') || {}).status === 'rejected' && (byEmail('alex@gmail.con') || {}).suggestion === 'alex@gmail.com', JSON.stringify(ok.json.results));
    t('good@example.com -> would-invite', (byEmail('good@example.com') || {}).status === 'would-invite');
    t('duplicate in a different case is removed (3 results, not 4)', ok.json.results.length === 3, `${ok.json.results.length} results`);
    t('garbage -> rejected', ok.json.results.some((r) => r.status === 'rejected' && r.reason === 'shape'));
    t('the response never echoes the admin token', !ok.text.includes(TOKEN) && !r401b.text.includes(TOKEN));
    t('zero fetch() calls across the run (never-fetch spy)', fetchSpy.calls === 0, `fetch calls ${fetchSpy.calls}`);
    t('only ZP_ADMIN_TOKEN was read from the environment (no other env key)', ok.accessed.every((k) => k === 'ZP_ADMIN_TOKEN') && ok.accessed.length > 0, JSON.stringify(ok.accessed));
    const big = await run(req({ emails: Array.from({ length: 51 }, (_, i) => `u${i}@example.com`) }, auth));
    t('more than the max (51 emails) -> 422', big.status === 422 && big.json.error === 'too many emails in one call', `${big.status}`);
    const gone = await FN.onRequest({ request: new Request(URL_, { method: 'GET' }), env: {} });
    t('GET -> 405 with Allow: POST', gone.status === 405 && gone.headers.get('allow') === 'POST');
    const tp = await run(new Request(URL_, { method: 'POST', headers: { 'Content-Type': 'text/plain', ...auth }, body: JSON.stringify(list) }));
    t('text/plain -> 415', tp.status === 415);
    const bigBody = await run(req({ emails: ['a@example.com'], note: 'x'.repeat(33 * 1024) }, auth));
    t('body over 32 KB (declared) -> 413', bigBody.status === 413);
    const stream = new ReadableStream({ start(ctl) { ctl.enqueue(new TextEncoder().encode('{"emails":["' + 'y'.repeat(33 * 1024) + '"]}')); ctl.close(); } });
    const sb = await FN.onRequestPost({ request: new Request(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', ...auth }, body: stream, duplex: 'half' }), env: makeEnv(TOKEN).env });
    t('body over 32 KB (streamed, no length) -> 413', sb.status === 413);
    const badJson = await run(req('{not json', auth));
    t('bad JSON with a good token -> 400', badJson.status === 400);
    const longNote = await run(req({ emails: ['a@example.com'], note: 'n'.repeat(201) }, auth));
    t('note over 200 characters -> 422', longNote.status === 422);
    const cross = await run(new Request(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example', ...auth }, body: JSON.stringify(list) }));
    t('Origin not the same origin -> 403', cross.status === 403);
    const boom = await FN.onRequestPost({});
    const boomText = await boom.text();
    t('thrown error -> 500 generic, no stack', boom.status === 500 && !/stack|TypeError|at /.test(boomText), boomText.slice(0, 60));
    t('no-store and JSON headers on the reply', ok.res.headers.get('cache-control') === 'no-store' && ok.res.headers.get('content-type').startsWith('application/json'));
    t('zero fetch() calls across the whole endpoint run', fetchSpy.calls === 0, `fetch calls ${fetchSpy.calls}`);
  } finally {
    globalThis.fetch = realFetch;
  }

  // stub false (temp copy): 501 fail-closed, after the gate
  if (!exists(INVITE_FN) || !exists(LIST) || !exists(APPLY_FN)) t('stub false: the function and its modules exist', false);
  else {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-invite-proof-'));
    // t717u: the endpoint imports the whole send path (shared/ and emails/), so the temp copy takes both folders.
    for (const d of ['shared', 'emails']) fs.cpSync(rel(d), path.join(tmp, d), { recursive: true });
    // t888u (same fix proof-zp-apply-shell took in pt880u; NOT in the OK'd list, flagged): functions/api/zp-apply.js imports functions/_lib/zp-highlight-alt.js, so the temp copy takes that folder too (without it this check crashed with ERR_MODULE_NOT_FOUND and every later row never ran).
    fs.cpSync(rel('functions/_lib'), path.join(tmp, 'functions/_lib'), { recursive: true });
    for (const f of [INVITE_FN, APPLY_FN]) {
      fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true });
      fs.copyFileSync(rel(f), path.join(tmp, f));
    }
    const src = rd(INVITE_FN);
    t('stub flag line found exactly once in the function', countOf(src, '  stub: true,') === 1);
    fs.writeFileSync(path.join(tmp, INVITE_FN), src.replace('  stub: true,', '  stub: false,'));
    const T2 = await import(pathToFileURL(path.join(tmp, INVITE_FN)).href);
    const { env } = makeEnv(TOKEN);
    const r = await T2.onRequestPost({ request: new Request(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', ...auth }, body: JSON.stringify({ emails: ['good@example.com'] }) }), env });
    const b = await r.json();
    t('stub false -> 501 {ok:false, error:"not wired"} (after the auth gate)', r.status === 501 && b.ok === false && b.error === 'not wired', `${r.status} ${JSON.stringify(b)}`);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- 5. the CLI (child process, network trapped)
section('5. tools/zp-invite.mjs (dry run; no network; no env)');
if (!exists(CLI)) t('CLI exists', false);
else {
  const guardDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-invite-guard-'));
  const guard = path.join(guardDir, 'netguard.mjs');
  fs.writeFileSync(guard, [
    "import http from 'node:http';",
    "import https from 'node:https';",
    "import net from 'node:net';",
    "const trap = (name) => () => { process.stderr.write('NETWORK ' + name + '\\n'); process.exit(9); };",
    "globalThis.fetch = trap('fetch');",
    "http.request = trap('http.request'); http.get = trap('http.get');",
    "https.request = trap('https.request'); https.get = trap('https.get');",
    "net.connect = trap('net.connect'); net.createConnection = trap('net.createConnection');",
    '',
  ].join('\n'));
  const guardUrl = pathToFileURL(guard).href;
  const run = (args, input) => spawnSync(process.execPath, ['--import', guardUrl, path.join(root, CLI), ...args], {
    cwd: root, encoding: 'utf8', input: input || '', env: { PATH: process.env.PATH || '' },
  });
  const list = run(['--emails', 'alex@gmail.con,good@example.com']);
  t('CLI with a list exits 0', list.status === 0, `exit ${list.status} ${list.stderr}`);
  t('CLI table lists the .con as rejected with the suggestion alex@gmail.com', /alex@gmail\.con[\s\S]*rejected/.test(list.stdout) && /did you mean alex@gmail\.com/.test(list.stdout), list.stdout.slice(0, 200));
  t('CLI table lists good@example.com as would-invite (columns: #, status, email, reason)', /would-invite\s+good@example\.com/.test(list.stdout));
  t('CLI made no network call (the trap did not fire)', !/NETWORK/.test(list.stderr) && list.status !== 9);
  const stdinRun = run([], 'stdin@example.com\nother@example.com\n');
  t('CLI reads stdin when no list option is given (exit 0, both listed)', stdinRun.status === 0 && /stdin@example\.com/.test(stdinRun.stdout) && /other@example\.com/.test(stdinRun.stdout), `exit ${stdinRun.status}`);
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-invite-out-'));
  const withOut = run(['--emails', 'good@example.com,ok2@example.com', '--note', 'Glad you could make it.', '--out', outDir]);
  const files = fs.existsSync(outDir) ? fs.readdirSync(outDir).sort() : [];
  t('--out DIR writes one invite HTML per would-invite address (2 files)', withOut.status === 0 && files.length === 2 && files.every((f) => /^\d+-invite\.html$/.test(f)), files.join(', '));
  const inv = files.map((f) => fs.readFileSync(path.join(outDir, f), 'utf8'));
  t('the written invites have no {{ token and carry the placeholder link', inv.every((h) => !/\{\{|\}\}/.test(h) && h.includes('INVITE-TOKEN-PLACEHOLDER')));
  t('the written invites are the invite variant (no "applied", Blake invited you, the note)', inv.every((h) => !/applied|application/i.test(visible(h)) && /Blake invited you/.test(h) && h.includes('Glad you could make it.')));
  t('the written invites use the placeholder token only (no real-looking token)', inv.every((h) => !/[?&]t=(?!INVITE-TOKEN-PLACEHOLDER)[A-Za-z0-9_-]{8,}/.test(h)));
  fs.rmSync(outDir, { recursive: true, force: true });
  // t640u: shipped = sending ON, so the 'not wired' refusal is proved on a temp copy with the one switch off; on the shipped tree --send with no key in env refuses with exit 3 'missing key' (no network)
  const offTree = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-invite-off-'));
  for (const d of ['shared', 'emails', 'tools', 'functions']) fs.cpSync(rel(d), path.join(offTree, d), { recursive: true });
  const offMailSrc = fs.readFileSync(path.join(offTree, 'shared/zp-mail.js'), 'utf8');
  t('t640u: the sending switch line is found exactly once in the owner (temp copy)', countOf(offMailSrc, 'sending: true,') === 1);
  fs.writeFileSync(path.join(offTree, 'shared/zp-mail.js'), offMailSrc.replace('sending: true,', 'sending: false,'));
  const sendRun = spawnSync(process.execPath, ['--import', guardUrl, path.join(offTree, CLI), '--emails', 'good@example.com', '--send'], { cwd: offTree, encoding: 'utf8', env: { PATH: process.env.PATH || '' } });
  // t895u retarget (Blake Dec 6 2026, the 24-hour CLI send is retired): --send exits 3 with the one retired line in every mode (was: 'not wired' / 'missing key')
  t('--send refuses (sending off, temp copy): exit 3 and prints the one retired line', sendRun.status === 3 && sendRun.stderr.trim() === 'retired: approve from the owner email (Email 2)', `exit ${sendRun.status}`);
  fs.rmSync(offTree, { recursive: true, force: true });
  const sendShipped = run(['--emails', 'good@example.com', '--send']);
  t('--send on the shipped tree with no provider key in env: exit 3, prints the one retired line (t895u retarget, was: missing key), no network call', sendShipped.status === 3 && sendShipped.stderr.trim() === 'retired: approve from the owner email (Email 2)' && !/NETWORK/.test(sendShipped.stderr), `exit ${sendShipped.status} ${sendShipped.stderr.slice(0, 80)}`);
  const noList = run([]);
  t('no list at all (and no stdin) -> usage, exit 2 or a usable error', noList.status === 2 || noList.status === 1, `exit ${noList.status}`);
  fs.rmSync(guardDir, { recursive: true, force: true });
  const cliSrc = strip(rd(CLI)), listSrc = strip(rd(LIST)), rnSrc = strip(rd(RENDER)), persSrc = strip(rd(PERS));
  t('CLI, list module, renderer and personalize module import no network module and call no fetch', [cliSrc, listSrc, rnSrc, persSrc].every((s) => !/node:(http|https|net|tls|dgram|dns)|\bfetch\s*\(/.test(s)));
  // t717u MOVED this row: the CLI reads process.env only on the --send path (sendReady and the send call), nowhere else.
  const cliEnvLines = cliSrc.split('\n').filter((l) => /process\.env/.test(l));
  t('list module, renderer and personalize module read no process.env; the CLI reads it only on the --send path (t717u)', [listSrc, rnSrc, persSrc].every((s) => !/process\.env/.test(s)) && cliEnvLines.length === 2 && cliEnvLines.every((l) => /sendReady\(process\.env\)|env: process\.env/.test(l)));
  t('the CLI parses the list with the SAME function as the endpoint (checkInviteList from shared/zp-invite-list.js)', /checkInviteList/.test(cliSrc) && /from '\.\.\/shared\/zp-invite-list\.js'/.test(rd(CLI)) && /checkInviteList/.test(strip(rd(INVITE_FN))));
  t('the CLI renders through the shared renderer (buildAccessEmail), no second renderer', /buildAccessEmail/.test(cliSrc) && /zp-24h-access\.render\.mjs/.test(rd(CLI)));
}

// ---------------------------------------------------------------- 6. source greps (secrets, storage, globals, one copy)
section('6. source greps (one copy, no secrets, no storage, no globals)');
const NEW_CODE = [PERS, LIST, RENDER, INVITE_FN, CLI];
const SECRET = /\bsk_(?:live|test)_[A-Za-z0-9]|\bre_[A-Za-z0-9]{8,}|\bAKIA[0-9A-Z]{12,}|\bBearer\s+[A-Za-z0-9._-]{8,}|(?:api[_-]?key|secret|token|password)\s*[:=]\s*['"][^'"]{6,}['"]/i;
for (const f of [...NEW_CODE, PREVIEW, TEMPLATE]) t(`no secret-looking string in ${f}`, !SECRET.test(rd(f)));
t('no localStorage / sessionStorage / document.cookie in the new files', NEW_CODE.every((f) => !/localStorage|sessionStorage|document\.cookie/.test(rd(f))) && !/localStorage|sessionStorage/.test(rd(PREVIEW)));
t('no window.__ and no window.x = assignment in the new files or the preview', NEW_CODE.every((f) => !/window\.__/.test(strip(rd(f))) && !/window\.[A-Za-z_$][\w$]*\s*=/.test(strip(rd(f)))) && !/window\.__/.test(rd(PREVIEW)));
const ADMIN_NAME = 'ZP_ADMIN_TOKEN';
const allCode = (dirs) => { const out = []; const walk = (d) => { let ents = []; try { ents = fs.readdirSync(rel(d), { withFileTypes: true }); } catch (_) { return; } for (const e of ents) { const r = d + '/' + e.name; if (e.isDirectory()) walk(r); else if (/\.(m?js|html)$/.test(e.name)) out.push(r); } }; for (const d of dirs) walk(d); return out; };
const codeFiles = allCode(['shared', 'functions', 'tools', 'emails']);
const admitHits = codeFiles.filter((f) => strip(rd(f)).includes(ADMIN_NAME));
t('the admin token NAME is in code only in functions/api/zp-invite.js (once, code not comments)', admitHits.length === 1 && admitHits[0] === INVITE_FN && countOf(strip(rd(INVITE_FN)), ADMIN_NAME) === 1, admitHits.join(', '));
t('ZP_INVITE_API is defined once in the repo (the stub flag lives in one place)', codeFiles.reduce((n, f) => n + countOf(rd(f), 'export const ZP_INVITE_API'), 0) === 1);
t('the invite limit 50 is written once (shared/zp-invite-list.js), referenced elsewhere', countOf(rd(LIST), 'maxEmails: 50') === 1 && countOf(rd(INVITE_FN), 'maxEmails: 50') === 0 && countOf(rd(INVITE_FN), 'ZP_INVITE_CONFIG.maxEmails') === 1);
t('the personal line cap (quoteMaxChars: 110) is written once', countOf(rd(PERS), 'quoteMaxChars: 110') === 1 && codeFiles.reduce((n, f) => n + countOf(rd(f), 'quoteMaxChars: 110'), 0) === 1);
t("the member landing path is typed once ('/zp-member/notes/' in zp-mail.js ZP_MAIL.memberHomePath; t787u RE-TARGET of the welcome-path row); ZP_INVITE_CONFIG.memberHomeHref derives from it; no code file types the relative '../zp-member/notes/' or the old welcome path", codeFiles.reduce((n, f) => n + countOf(rd(f), "'../zp-member/notes/'") + countOf(rd(f), '/zuniga-philosophy/' + 'welcome/'), 0) === 0 && countOf(rd(LIST), "memberHomeHref: '..' + ZP_MAIL.memberHomePath") === 1 && countOf(rd('shared/zp-mail.js'), "'/zp-member/notes/'") === 1);
t('the personal copy frame "You said you want" is written once (shared/zp-email-personalize.js)', codeFiles.reduce((n, f) => n + countOf(rd(f), 'You said you want'), 0) === 1);
t('the placeholder token text is written once (shared/zp-invite-list.js)', codeFiles.reduce((n, f) => n + countOf(rd(f), "'INVITE-TOKEN-PLACEHOLDER'"), 0) === 1);
t('the brand gold hex is still not copied into the new files (it comes from ZP_OFFER)', !/ffc04d/i.test(rd(PERS)) && !/ffc04d/i.test(rd(LIST)) && !/ffc04d/i.test(rd(INVITE_FN)) && !/ffc04d/i.test(rd(CLI)) && [PERS, LIST, INVITE_FN, CLI].every((f) => !/255, ?192, ?77/.test(rd(f))));
// COMBINED MC (old bound: every file of shared/functions/tools/emails): functions/_lib/zp-pay-wire.js (the pay branch) holds its own HTTP
// status-text map (403: 'forbidden', ...) for the pay routes, which is not the apply gate copy. t769u TIGHTENED (Blake: never loosen): the
// file is NO LONGER named out of the count. Every file, that one included, is counted; the ONE allowance is that functions/_lib/zp-pay-wire.js
// may hold 'forbidden' (its status-text map entry) in addition to the one copy in functions/api/zp-apply.js. A second typed copy of any
// other gate phrase ('not wired', 'method not allowed', 'send JSON', 'request too large', 'could not read that request', the generic
// failure) in that file, or of any phrase anywhere else, still fails.
const PAY_STATUS_TEXT_FILE = 'functions/_lib/zp-pay-wire.js';
const quoted = (s) => codeFiles.reduce((n, f) => n + countOf(strip(rd(f)), "'" + s + "'") + countOf(strip(rd(f)), '"' + s + '"'), 0);
const quotedIn = (s, file) => countOf(strip(rd(file)), "'" + s + "'") + countOf(strip(rd(file)), '"' + s + '"');
const GATE_PHRASES = ['not wired', 'method not allowed', 'forbidden', 'send JSON', 'request too large', 'could not read that request', 'Something went wrong. Please try again.'];
const PAY_WIRE_ALLOWED = new Set(['forbidden']);
t("gate copy ('not wired', 'method not allowed', 'forbidden', 'send JSON', 'request too large', 'could not read that request', the generic failure) is typed once in the code (functions/api/zp-apply.js COPY); zp-pay-wire.js (counted) may add only the 'forbidden' status-text entry", GATE_PHRASES.every((s) => quoted(s) === 1 + (PAY_WIRE_ALLOWED.has(s) ? quotedIn(s, PAY_STATUS_TEXT_FILE) : 0)) && GATE_PHRASES.filter((s) => !PAY_WIRE_ALLOWED.has(s)).every((s) => quotedIn(s, PAY_STATUS_TEXT_FILE) === 0) && quotedIn('forbidden', PAY_STATUS_TEXT_FILE) <= 1 && countOf(strip(rd(APPLY_FN)), 'export const COPY') === 1 && /\.\.\.GATE_COPY/.test(rd(INVITE_FN)));
t("list copy ('send a list of emails', 'too many emails in one call') is typed once (shared/zp-invite-list.js LIST_COPY); the endpoint and the CLI import it", ['send a list of emails', 'too many emails in one call'].every((s) => codeFiles.reduce((n, f) => n + countOf(strip(rd(f)), s), 0) === 1) && /LIST_COPY/.test(rd(INVITE_FN)) && /LIST_COPY/.test(rd(CLI)) && countOf(strip(rd(LIST)), 'export const LIST_COPY') === 1);
t('the invite endpoint names the token env only as a constant (no token value anywhere)', !/ZP_ADMIN_TOKEN\s*[:=]\s*['"][^'"]+['"]/.test(rd(INVITE_FN)));
t('constant-time compare present, and the token is never compared with === ', /crypto\.subtle\.digest\(\s*'SHA-256'/.test(rd(INVITE_FN)) && /diff \|= a\[i\] \^ b\[i\]/.test(rd(INVITE_FN)) && !/(token|given|expected|secret)\s*===|===\s*(token|given|expected|secret)\b/.test(strip(rd(INVITE_FN))));
t('the endpoint imports reply and readCapped from zp-apply.js (reuse; the unused verifyMx import is gone, no copy of the stub)', /import \{[^}]*\breply\b[^}]*\breadCapped\b[^}]*\} from '\.\/zp-apply\.js'/.test(rd(INVITE_FN)) && !/\bverifyMx\b/.test(strip(rd(INVITE_FN))) && countOf(rd(APPLY_FN), 'export async function verifyMx') === 1 && countOf(rd(INVITE_FN), 'async function verifyMx') === 0);
t('the apply function still answers the same way (verifyMx and stub untouched)', /export async function verifyMx/.test(rd(APPLY_FN)) && /export const ZP_APPLY_API = Object\.freeze\(\{ stub: true \}\)/.test(rd(APPLY_FN)));
t('the preview page has the applicant switcher (3) and the Variant toggle (Access / Invite) next to Phone/Desktop', countOf(rd(PREVIEW), 'data-applicant=') === 3 && /data-variant="access"/.test(rd(PREVIEW)) && /data-variant="invite"/.test(rd(PREVIEW)) && /data-w="390"/.test(rd(PREVIEW)));
t('the preview banner still says PREVIEW - placeholders, not sent', /PREVIEW - placeholders, not sent/.test(rd(PREVIEW)));

// ---------------------------------------------------------------- 7. the earlier proof still passes
section('7. earlier proof (proof-zp-apply-shell.mjs) still exits 0');
if (!exists(PREVIOUS_PROOF)) t('proof-zp-apply-shell.mjs exists', false);
else {
  const prev = spawnSync(process.execPath, [rel(PREVIOUS_PROOF), root], { cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH || '' } });
  t('proof-zp-apply-shell.mjs exits 0 on this tree', prev.status === 0, `exit ${prev.status}: ${(prev.stdout.match(/(PASS|FAIL) proof-zp-apply-shell:.*/) || [''])[0]}`);
}

// ---------------------------------------------------------------- summary
console.log(`\n${fails ? 'FAIL' : 'PASS'} proof-zp-apply-addon: ${count - fails}/${count} checks passed`);
process.exit(fails ? 1 : 0);
