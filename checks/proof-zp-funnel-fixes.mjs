#!/usr/bin/env node
// proof-zp-funnel-fixes (Blake pt836u, Dec 5 2026, live-testing production: close button centered, new success copy, Email 1 on apply).
// NOT a t640u change. Node only, no browser, no network (fake fetch, fake ASSETS), no writes. Exit 0 = PASS, 1 = FAIL.
// Usage: node checks/proof-zp-funnel-fixes.mjs [root]
// Rows: (1) Close button CSS, (2) success copy through a stub DOM, (3) title font token, (4) the apply POST sends Email 1 (the approved
// render, nothing else), (5) the stage carries the Email 1 template.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || path.join(HERE, '..'));
const rel = (p) => path.join(root, p);
const rd = (p) => { try { return fs.readFileSync(rel(p), 'utf8'); } catch (_) { return ''; } };
const imp = async (p) => { try { return await import(pathToFileURL(rel(p)).href); } catch (e) { return { __err: e }; } };
let fails = 0, count = 0;
const t = (name, ok, extra = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' -- ' + extra : ''}`); };
const section = (s) => console.log(`\n== ${s}`);
const stripCode = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const FORM = 'shared/zp-apply-form.js';
const formSrc = rd(FORM);
const OLD_TITLE = "You're in the queue";
const OLD_BODY = 'Thanks. We have your request and will be in touch. We will text you soon.';

// ------------------------------------------------------------ a minimal DOM (just what the form touches)
class El {
  constructor(tag, doc) { this.tagName = tag.toUpperCase(); this.doc = doc; this.children = []; this.attrs = {}; this.listeners = {}; this._text = ''; this.className = ''; this.value = ''; this.hidden = false; this.disabled = false; this.open = false; this.style = {}; this.tabIndex = 0; this.parent = null; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this.children = []; this._text = String(v); }
  get id() { return this.attrs.id || ''; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'hidden') this.hidden = true; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  insertBefore(c, ref) { c.parent = this; const i = this.children.indexOf(ref); this.children.splice(i < 0 ? this.children.length : i, 0, c); return c; }
  addEventListener(ty, fn) { (this.listeners[ty] = this.listeners[ty] || []).push(fn); }
  removeEventListener() {}
  dispatch(ty, ev = {}) { for (const fn of this.listeners[ty] || []) fn({ preventDefault() {}, target: this, ...ev }); }
  focus() {}
  reset() { for (const n of this.all()) if (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA') n.value = ''; }
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatch('close'); }
  all() { const out = []; const walk = (n) => { for (const c of n.children) { out.push(c); walk(c); } }; walk(this); return out; }
  classes() { return this.className.split(/\s+/).filter(Boolean); }
  querySelector(sel) {
    const dot = sel.startsWith('.') ? sel.slice(1) : null;
    return this.all().find((n) => (dot ? n.classes().includes(dot) : n.tagName === sel.toUpperCase())) || null;
  }
  closest() { return null; }
}
function makeDoc() {
  const doc = { createElement: (tag) => new El(tag, doc), activeElement: null };
  doc.head = new El('head', doc); doc.body = new El('body', doc);
  doc.getElementById = (id) => [doc.head, doc.body].flatMap((r) => r.all()).find((n) => n.attrs.id === id) || null;
  doc.trigger = new El('button', doc); doc.trigger.className = 'zp-apply'; doc.trigger._text = 'Apply for Access';
  doc.querySelector = (sel) => (sel === '.zp-apply' ? doc.trigger : null);
  return doc;
}

// ------------------------------------------------------------ a tiny CSS reader: the rules that apply to the done button
function rulesOf(css) {
  const out = [];
  const re = /([^{}@]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const decl = {};
    for (const d of m[2].split(';')) { const i = d.indexOf(':'); if (i > 0) decl[d.slice(0, i).trim()] = d.slice(i + 1).trim(); }
    for (const sel of m[1].split(',').map((s) => s.trim())) out.push({ sel, decl });
  }
  return out;
}
function doneButtonStyle(css) {
  // cascade by specificity: '.zpa-submit' (one class) then '.zpa-done .zpa-submit' (two classes); the margin shorthand is expanded
  const style = {};
  const apply = (decl) => {
    for (const [k, v] of Object.entries(decl)) {
      if (k === 'margin') {
        const p = v.split(/\s+/);
        const [top, right, bottom, left] = p.length === 1 ? [p[0], p[0], p[0], p[0]] : p.length === 2 ? [p[0], p[1], p[0], p[1]] : p.length === 3 ? [p[0], p[1], p[2], p[1]] : p;
        Object.assign(style, { 'margin-top': top, 'margin-right': right, 'margin-bottom': bottom, 'margin-left': left });
      } else style[k] = v;
    }
  };
  const rs = rulesOf(css);
  for (const r of rs) if (r.sel === '.zpa-submit') apply(r.decl);
  for (const r of rs) if (r.sel === '.zpa-done .zpa-submit') apply(r.decl);
  return style;
}

// ------------------------------------------------------------ mount the real form in the stub DOM
const GOOD = { phone: '(555) 123-4567', email: 'alex@gmail.com', paragraph: 'x'.repeat(60) };
const waitDone = async (done) => { for (let i = 0; i < 60 && done.hidden; i++) await new Promise((r) => setTimeout(r, 5)); };
async function runForm(F, name) {
  const doc = makeDoc();
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true, message: 'x' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  try {
    F.mount(doc);
    doc.trigger.dispatch('click');
    const dlg = doc.body.children.find((c) => c.tagName === 'DIALOG');
    const byId = (id) => doc.getElementById(id);
    byId('zpa-phone').value = GOOD.phone; byId('zpa-email').value = GOOD.email; byId('zpa-name').value = name; byId('zpa-paragraph').value = GOOD.paragraph;
    dlg.querySelector('form').dispatch('submit');
    const done = dlg.querySelector('.zpa-done');
    await waitDone(done);
    const css = (doc.getElementById('zpa-style') || { textContent: '' }).textContent;
    return { shown: !done.hidden, h3: done.querySelector('h3'), p: done.querySelector('p'), btn: done.querySelector('button'), css, doc, dlg, done };
  } finally { globalThis.fetch = prevFetch; }
}

// ================================================================ (1) the Close button is centered
section('1. success Close button is centered (CSS rule evaluated, then applied to the real done button)');
const F = await imp(FORM);
t('zp-apply-form.js imports in Node', !F.__err, F.__err ? String(F.__err.message) : '');
let sample = null;
if (!F.__err) { try { sample = await runForm(F, 'Alex Doe'); } catch (e) { t('stub-DOM form run', false, String(e && e.message)); } }
if (sample) {
  const s = doneButtonStyle(sample.css);
  t('the done button carries class zpa-submit inside .zpa-done (so the rule applies to it)', !!sample.btn && sample.btn.classes().includes('zpa-submit') && sample.btn.parent.classes().includes('zpa-done'));
  t('computed: display:block with margin-left:auto and margin-right:auto', s.display === 'block' && s['margin-left'] === 'auto' && s['margin-right'] === 'auto', JSON.stringify({ d: s.display, l: s['margin-left'], r: s['margin-right'] }));
  t('computed: the button is narrower than the sheet (width 50% / fit-content), so the centering is visible', /^(50%|fit-content|max-content)$/.test(s.width || ''), `width ${s.width}`);
  const base = rulesOf(sample.css).find((r) => r.sel === '.zpa-submit');
  t('form-state submit unchanged: .zpa-submit is display:block, width:100%, margin 8px 0 0', !!base && base.decl.display === 'block' && base.decl.width === '100%' && base.decl.margin === '8px 0 0');
  const h3 = rulesOf(sample.css).find((r) => r.sel === '.zpa-done h3');
  t('done heading rule has no text-align change (heading alignment untouched)', !!h3 && !('text-align' in h3.decl));
  const doneRule = rulesOf(sample.css).find((r) => r.sel === '.zpa-done .zpa-submit');
  t('no colour or font literal in the done button rule (tokens only)', !!doneRule && !/#[0-9a-f]{3,8}\b|rgba?\(|\b(Times|serif|Arial)\b/i.test(JSON.stringify(doneRule.decl)));
  const x = rulesOf(sample.css).find((r) => r.sel === '.zpa-close');
  t('the corner x close rule is unchanged (absolute, top 6px, right 6px, 44x44)', !!x && x.decl.position === 'absolute' && x.decl.top === '6px' && x.decl.right === '6px' && x.decl.width === '44px' && x.decl.height === '44px');
}
console.log('note  no browser layout pass in this check: the CSS rule evaluation above is the required proof');

// ================================================================ (2) success copy
section('2. success copy: "<first name>, thank you." / "We got your request and will reach out soon."');
const BODY = 'We got your request and will reach out soon.';
if (F.__err) t('form imports', false);
else {
  const ok = async (name, want) => {
    const r = await runForm(F, name);
    t(`name ${JSON.stringify(name)} -> heading ${JSON.stringify(want)}`, r.shown && r.h3.textContent === want, r.shown ? JSON.stringify(r.h3.textContent) : 'no success state (validator refused?)');
    return r;
  };
  const a = await ok('Alex Doe', 'Alex, thank you.');
  t('body is exactly "We got your request and will reach out soon."', a.shown && a.p.textContent === BODY, JSON.stringify(a.shown && a.p.textContent));
  t('the heading is the h3 inside .zpa-done and the body the p', a.shown && a.h3.tagName === 'H3' && a.p.tagName === 'P');
  await ok('Mary Ann Smith', 'Mary, thank you.');
  const V = await imp('shared/zp-apply-validate.js');
  const P = await imp('shared/zp-email-personalize.js');
  const accepted = (n) => !V.__err && V.validateSubmission({ ...GOOD, name: n }).ok;
  let fallbackShown = false;
  for (const n of ['12345', '😀😀', '---', '12345 Alex', '😀 Alex', '(((']) {
    if (accepted(n) && !P.__err && P.firstName(n, '') === P.PERSONALIZE.firstNameFallback) { const r = await ok(n, 'Thank you.'); fallbackShown = fallbackShown || (r.shown && r.h3.textContent === 'Thank you.'); }
  }
  t('a validator-accepted name that firstName rejects shows exactly "Thank you." (never "there, thank you.")', fallbackShown);
  const hostile = ['<img src=x onerror=alert(1)>', '</h3><script>alert(1)</script> Bob', 'Bob</h3><script>x</script>', '"><svg onload=alert(1)> Eve'];
  let hostileRan = 0;
  for (const n of hostile) {
    if (!accepted(n)) { console.log(`note  hostile name ${JSON.stringify(n)} is refused by the validator (never reaches the heading)`); continue; }
    hostileRan++;
    const r = await runForm(F, n);
    t(`hostile name ${JSON.stringify(n)}: heading has NO child elements and textContent has no raw tag`, r.shown && r.h3.children.length === 0 && !/[<>]/.test(r.h3.textContent), JSON.stringify(r.shown && r.h3.textContent));
  }
  t('at least one hostile name passes the validator and was rendered as plain text (so the injection row is not vacuous)', hostileRan > 0, `${hostileRan} of ${hostile.length}`);
  t('the heading is set with textContent / the h() text option: no innerHTML, insertAdjacentHTML, outerHTML, document.write in the form', !/innerHTML|insertAdjacentHTML|document\.write|outerHTML/.test(stripCode(formSrc)));
  {
    const r = await runForm(F, 'Alex Doe');   // a second success on the same dialog replaces the heading (no stale name)
    const globalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({ ok: true }), { status: 200 });
    try {
      r.done.hidden = true; r.dlg.querySelector('form').hidden = false;
      const byId = (id) => r.doc.getElementById(id);
      byId('zpa-phone').value = GOOD.phone; byId('zpa-email').value = GOOD.email; byId('zpa-name').value = 'Sam Roe'; byId('zpa-paragraph').value = GOOD.paragraph;
      r.dlg.querySelector('form').dispatch('submit');
      await waitDone(r.done);
      t('a second apply replaces the heading (Alex, thank you. -> Sam, thank you.)', r.h3.textContent === 'Sam, thank you.', r.h3.textContent);
    } finally { globalThis.fetch = globalFetch; }
  }
  t('the old strings are gone from shared/zp-apply-form.js', !formSrc.includes(OLD_TITLE) && !formSrc.includes(OLD_BODY) && !/in the queue/i.test(formSrc));
  t('the new body sentence lives once in the file (APPLY_COPY.successBody)', !!F.APPLY_COPY && F.APPLY_COPY.successBody === BODY && formSrc.split(BODY).length === 2);
  const closure = (() => {
    const seen = new Set(); const stack = [FORM];
    while (stack.length) {
      const f = stack.pop(); if (seen.has(f)) continue; seen.add(f);
      for (const m of rd(f).matchAll(/from\s+'(\.[^']+)'/g)) stack.push(path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])));
    }
    return [...seen];
  })();
  // pt880u RETARGET (Blake Dec 8: ONE price line in the apply form, numbers read from ZP_PRICE / ZP_OFFER): the closure is now EXACTLY these 10 files (the old 5 plus the price owner chain
  // zp-access-prices -> zp-access-offer + zp-pay-config -> zp-mail -> zp-origin). Any other file in the closure still fails. The form must still not import zp-join, the checkout or any sender.
  const OWNERS = ['shared/zp-access-prices.js', 'shared/zp-access-offer.js', 'shared/zp-pay-config.js', 'shared/zp-mail.js', 'shared/zp-origin.js'];
  const WANT = ['shared/zp-apply-form.js', 'shared/zp-apply-validate.js', 'shared/zp-email-check.js', 'shared/zp-theme.js', 'shared/zp-email-personalize.js', ...OWNERS].sort();
  t('form closure (cover dynamic import) is exactly apply-form, apply-validate, email-check, theme, email-personalize and the price owner chain (zp-access-prices, zp-access-offer, zp-pay-config, zp-mail, zp-origin; pt880u): no zp-join, no sender, nothing else', closure.slice().sort().join() === WANT.join() && !closure.some((f) => /zp-join|zp-deliver|zp-checkout/.test(f)), closure.join(', '));
  const PAYRE = /zp-pay|\/api\/zp-pay|zp-access-prices|\$\d|checkout/i;
  const noOwners = closure.filter((f) => f !== 'shared/zp-apply-form.js' && !OWNERS.includes(f));
  const formCode = stripCode(rd('shared/zp-apply-form.js')).replace(/from\s+'\.\/zp-access-prices\.js'/, '');
  t('form closure holds no pay route and no price string outside the price owner chain (pt880u): the four other files and the form itself (its one zp-access-prices import and its priceLine statement aside) match no pay / price / checkout pattern', noOwners.length === 4 && !PAYRE.test(stripCode(noOwners.map(rd).join('\n'))) && !PAYRE.test(formCode.split('\n').filter((l) => !/^\s*priceLine:/.test(l)).join('\n')));
}

// ================================================================ (3) font
section('3. font: success heading uses the same Zuniga Mission token as the modal title');
if (sample) {
  const rs = rulesOf(sample.css);
  const title = rs.find((r) => r.sel === '.zpa-title'), done = rs.find((r) => r.sel === '.zpa-done h3');
  t('.zpa-done h3 font-family is var(--zp-font-title), the same as .zpa-title', !!title && !!done && done.decl['font-family'] === 'var(--zp-font-title)' && title.decl['font-family'] === 'var(--zp-font-title)');
}
{
  const TH = await imp('shared/zp-theme.js');
  t('shared/zp-theme.js: the title font family is Zuniga Mission', !TH.__err && /Zuniga Mission/i.test(TH.ZP_THEME.font.titleFamily + ' ' + TH.ZP_THEME.font.title), TH.__err ? String(TH.__err.message) : TH.ZP_THEME.font.title);
  const block = !TH.__err ? TH.themeBlock('dialog.zpa-dialog', 'apply') : '';
  t('the apply theme block sets --zp-font-title to that family', /--zp-font-title:[^;]*Zuniga Mission/i.test(block), (block.match(/--zp-font-title:[^;]*/) || [''])[0]);
}

// ================================================================ (4) Email 1 on apply
section('4. the apply POST sends Email 1 (the approved render), through the one send path');
const R1 = await imp('emails/zp-application-received.render.mjs');
const ZM = await imp('shared/zp-mail.js');
const ZO = await imp('shared/zp-origin.js');
const FN = await imp('functions/api/zp-apply.js');
const TPL_FILE = 'emails/zp-application-received.html';
const tpl = rd(TPL_FILE);
const FAKE_KEY = 're_' + 'abcdefghijklmnopqrstuvwx';
const SECRET = 's'.repeat(40);
const APPLY = { phone: GOOD.phone, email: 'alex@example.com', name: 'Alex Doe', paragraph: GOOD.paragraph };
const assets = (served) => ({ fetch: async (u) => { const p = new URL(String(u)).pathname; served.push(p); const f = path.join(root, p.replace(/^\//, '') + '.html'); if (!/^\/emails\/[a-z0-9-]+$/.test(p) || !fs.existsSync(f)) return new Response('no', { status: 404 }); return new Response(fs.readFileSync(f, 'utf8'), { status: 200 }); } });
// t895u retarget: apply now stores the application FIRST in a durable ZP_MEMBERS KV (Dec 6 2026 funnel; no store = 503 by design), so the fake env binds a durable fake KV (get / put, a fresh Map per env).
const fakeKv = () => { const m = new Map(); return { get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, v); } }; };
const envOf = (extra = {}) => ({ RESEND_API_KEY: FAKE_KEY, ZP_TOKEN_SECRET: SECRET, ZP_MEMBERS: fakeKv(), ...extra });
async function post(body, env, status = 200) {
  const calls = [];
  const prev = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return new Response(JSON.stringify({ id: 'fake_msg' }), { status }); };
  try {
    const req = new Request('https://zp.example.test/api/zp-apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const res = await FN.onRequestPost({ request: req, env });
    return { status: res.status, json: await res.json().catch(() => null), calls };
  } finally { globalThis.fetch = prev; }
}
const textOf = (html) => [...html.matchAll(/<(h1|p)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2].replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim());
const keyOf = (r) => (r.calls[0] ? r.calls[0].init.headers['Idempotency-Key'] : '');
if (FN.__err || R1.__err || ZM.__err) t('modules import', false, String((FN.__err || R1.__err || ZM.__err).message));
else {
  const served = [];
  const a = await post(APPLY, envOf({ ASSETS: assets(served) }));
  t('apply POST -> 200 {ok:true, message}', a.status === 200 && !!a.json && a.json.ok === true && typeof a.json.message === 'string', `${a.status}`);
  // t895u retarget (Dec 6 funnel): after Email 1 the owner notice is the second and last provider call; Email 1 is call 0 and is what every row below reads
  t('EXACTLY TWO fetches, both to the provider (api.resend.com): Email 1 first, then the owner notice', a.calls.length === 2 && a.calls.every((c) => c.url === 'https://api.resend.com/emails') && JSON.parse(a.calls[0].init.body).to.join() === 'alex@example.com' && /^New Zuniga Philosophy application/.test(JSON.parse(a.calls[1].init.body).subject), `${a.calls.length} calls`);
  const b = a.calls[0] ? JSON.parse(a.calls[0].init.body) : { html: '', text: '', to: [], subject: '' };
  const originPrev = ZM.linkOriginFor({});
  t('the function read the Email 1 template (not the 24-hour one)', served.includes('/emails/zp-application-received') && !served.includes('/emails/zp-24h-access'), served.join(','));
  t("subject === 'We received your Zuniga Philosophy application' (the Email 1 owner's SUBJECT; pt880u, Blake Dec 8 2026, was 'Zuniga Philosophy')", b.subject === 'We received your Zuniga Philosophy application' && b.subject === R1.SUBJECT, b.subject);
  t('to is exactly the applicant (live mode)', ZM.ZP_MAIL.live === true && JSON.stringify(b.to) === JSON.stringify(['alex@example.com']), JSON.stringify(b.to));
  const paras = ['Thank you so much for your interest in Zuniga Philosophy.', 'Blake reviews every applicant personally.', 'If he has any questions regarding your submission, you may get a call, text or email. If you need anything while waiting, just reply to this email.'];   // t895u retarget (pt880u): the third paragraph gained the reply line
  const parts = textOf(b.html);
  t("html: h1 is 'Alex,' and the three exact paragraphs follow", parts.length === 4 && parts[0] === 'Alex,' && paras.every((p, i) => parts[i + 1] === p), JSON.stringify(parts));
  t('html: the gold title GIF and the signature are on the link origin (preview origin, no live flag)', b.html.includes(`src="${originPrev}/${R1.HERO.path}"`) && b.html.includes(`src="${originPrev}/${R1.SIGNATURE.path}"`), originPrev);
  const live = await post(APPLY, envOf({ ASSETS: assets([]), [ZM.ZP_MAIL.linkOriginEnvFlag]: '1' }));
  const lb = live.calls[0] ? JSON.parse(live.calls[0].init.body) : { html: '' };
  t('ZP_LINK_LIVE=1: the assets are on the zp-origin owner, read from shared/zp-origin.js (not retyped)', !ZO.__err && lb.html.includes(`src="${ZO.ZP_ORIGIN}/${R1.HERO.path}"`) && lb.html.includes(`src="${ZO.ZP_ORIGIN}/${R1.SIGNATURE.path}"`) && !lb.html.includes(originPrev));
  const banned = ['PLACEHOLDER', '24-hour', '24 hour', 'access_url', 'zp-member', '{{', '?t=', 'welcome', '$'];
  t('html has none of PLACEHOLDER / 24-hour / access_url / zp-member / {{ / a token link / a price', banned.every((s) => !b.html.includes(s)), banned.filter((s) => b.html.includes(s)).join(', '));
  t('html and text hold no token-looking string', !/[A-Za-z0-9_-]{30,}\.[A-Za-z0-9_-]{20,}/.test(b.html + b.text));
  t('text part present: the greeting and the three paragraphs of the html, blank-line separated, no tags', typeof b.text === 'string' && b.text.length > 0 && b.text === parts.join('\n\n') && !/<[a-z]/i.test(b.text), JSON.stringify(b.text));
  // t895u retarget (pt880u): the shipped render also carries the highlight picture, its path from emails/zp-highlight.mjs and its alt quote from functions/_lib/zp-highlight-alt.js (the same two owners the sender reads)
  const HL = await imp('emails/zp-highlight.mjs'), HLQ = await imp('functions/_lib/zp-highlight-alt.js');
  const expect = R1.renderApplicationReceived(tpl, { name: 'Alex Doe' }, { heroUrl: originPrev + '/' + R1.HERO.path, signatureUrl: originPrev + '/' + R1.SIGNATURE.path, highlightUrl: originPrev + '/' + HL.HIGHLIGHT.path, highlightText: await HLQ.highlightQuote() });
  t('html is byte-identical to renderApplicationReceived(template from disk, the applicant, same opts): the shipped email IS the approved render', b.html === expect);
  const key = keyOf(a);
  t('idempotency key matches ^[A-Za-z0-9_.:-]{8,200}$ and has the zp-received- shape', /^[A-Za-z0-9_.:-]{8,200}$/.test(key) && /^zp-received-[0-9a-f]{16}$/.test(key), key);
  const k2 = keyOf(await post(APPLY, envOf({ ASSETS: assets([]) })));
  const k3 = keyOf(await post({ ...APPLY, email: 'sam@example.com' }, envOf({ ASSETS: assets([]) })));
  const k4 = keyOf(await post({ ...APPLY, email: 'ALEX@Example.com' }, envOf({ ASSETS: assets([]) })));
  t('same email the same day -> same key (case-insensitive); a different email -> a different key', !!key && k2 === key && k4 === key && !!k3 && k3 !== key, `${key} ${k3}`);
  const day = (d) => 'zp-received-' + crypto.createHash('sha256').update('alex@example.com:' + d.toISOString().slice(0, 10)).digest('hex').slice(0, 16);
  t('the key is zp-received- + first 16 hex of SHA-256(lowercased email + ":" + UTC date)', key === day(new Date()) || key === day(new Date(Date.now() - 5000)), key);
  const f403 = await post(APPLY, envOf({ ASSETS: assets([]) }), 403);
  t("provider 403 -> 503 {ok:false, error:'try again'}", f403.status === 503 && f403.json && f403.json.ok === false && f403.json.error === 'try again', JSON.stringify(f403.json));
  const nt = await post(APPLY, envOf({ ASSETS: { fetch: async () => new Response('no', { status: 404 }) } }));
  t('missing template -> 503 and zero provider calls', nt.status === 503 && nt.calls.length === 0, `${nt.status} calls=${nt.calls.length}`);
  const nk = await post(APPLY, { ASSETS: assets([]) });
  t('no key / secret -> 503 and zero provider calls', nk.status === 503 && nk.calls.length === 0);
  const ty = await post({ ...APPLY, email: 'alex@gmail.con' }, envOf({ ASSETS: assets([]) }));
  t('typo address -> 422 and zero provider calls', ty.status === 422 && ty.calls.length === 0);
  console.log('note  sending-off (mocked 200) and the honeypot branch are proved by proof-zp-apply-shell / proof-zp-sending; this change leaves them untouched');
  const fnSrc = stripCode(rd('functions/api/zp-apply.js')), delSrc = rd('shared/zp-deliver.js');
  t("functions/api/zp-apply.js sends deliverApplicationReceived and no longer sends variant 'access'", /deliverApplicationReceived\(/.test(fnSrc) && !/variant:\s*'access'/.test(fnSrc));
  t('shared/zp-deliver.js exports deliverApplicationReceived, reuses the Email 1 render module, holds no second copy of the sentences', /export async function deliverApplicationReceived/.test(delSrc) && /zp-application-received\.render\.mjs/.test(delSrc) && !delSrc.includes('Blake reviews every applicant'));
  t('Email 1 module exports TEMPLATE_PATH = /emails/zp-application-received (the clean URL of the html)', !R1.__err && R1.TEMPLATE_PATH === '/emails/zp-application-received' && fs.existsSync(rel(TPL_FILE)));
  let diff = 'x';
  try { diff = execFileSync('git', ['-C', root, 'diff', '--stat', '--', 'functions/api/zp-invite.js', 'tools/zp-invite.mjs', 'shared/zp-mail.js', 'shared/zp-pay-config.js', 'functions/_middleware.js', 'shared/zp-routes.js'], { encoding: 'utf8' }).trim(); } catch (_) { /* not a git root */ }
  // pt880u RETARGET: shared/zp-mail.js is INTENTIONALLY edited (replyTo / scheduledAt / cancelScheduled); it is pinned by the same sha256 as proof-zp-email2 instead of "git diff empty". The other five stay git-diff-empty.
  const MAIL_SHA = 'd565f779b4c6ce5cd13b1b6794ad514b3b20f25b63a96ec20cb6c6fea7ccec79';
  let diff5 = 'x';
  // t911u RETARGET (live switch, Blake 8:57 PM ET Dec 8 2026): shared/zp-pay-config.js is INTENTIONALLY edited (PAY.allowLive true); like zp-mail.js it is pinned by sha256 instead of 'git diff empty'. The other four stay git-diff-empty.
  const PAYCFG_SHA = '2bbff9d4f56b4ede8e2632af2614021d70dec93ef0da2ffa62299f4c05a6996a';
  try { diff5 = execFileSync('git', ['-C', root, 'diff', '--stat', '--', 'functions/api/zp-invite.js', 'tools/zp-invite.mjs', 'functions/_middleware.js', 'shared/zp-routes.js'], { encoding: 'utf8' }).trim(); } catch (_) { /* not a git root */ }
  const payCfgSha = crypto.createHash('sha256').update(fs.readFileSync(rel('shared/zp-pay-config.js'))).digest('hex');
  const mailSha = crypto.createHash('sha256').update(fs.readFileSync(rel('shared/zp-mail.js'))).digest('hex');
  t('zp-invite.js, tools/zp-invite.mjs, _middleware.js, zp-routes.js: git diff empty; zp-mail.js (pt880u: replyTo / scheduledAt / cancelScheduled added) and zp-pay-config.js (t911u: PAY.allowLive true) match their sha256 pins', diff5 === '' && mailSha === MAIL_SHA && payCfgSha === PAYCFG_SHA, diff5 + ' ' + mailSha + ' ' + payCfgSha);
  t('zp-invite and the CLI still send through deliverEmail / deliverInvites', /deliverEmail|deliverInvites/.test(rd('functions/api/zp-invite.js')) && /deliverInvites|deliverEmail/.test(rd('tools/zp-invite.mjs')));
}

// ================================================================ (5) staging
section('5. staging carries the Email 1 template so ASSETS can serve /emails/zp-application-received');
{
  const sh = rd('tools/stage-zp-chat-preview.sh');
  t('stage script copies every tracked / untracked file into site/ (git ls-files --cached --others), so emails/zp-application-received.html is served', /git ls-files -z --cached --others --exclude-standard/.test(sh) && /cp "\$REPO\/\$f" "\$OUT\/site\/\$f"/.test(sh));
  t('the stage also copies emails/ beside shared/ (the render module the function imports)', /cp -R "\$REPO\/emails" "\$OUT\/emails"/.test(sh));
  let ignored = true;
  try { execFileSync('git', ['-C', root, 'check-ignore', '-q', TPL_FILE]); } catch (_) { ignored = false; }
  t('emails/zp-application-received.html is not git-ignored and not excluded by the stage', !ignored && !/zp-application-received/.test(sh.replace(/#.*$/gm, '')));
  const zr = rd('shared/zp-routes.js');
  t('the zp route table allows /emails/ and /assets/email/ (template read, email images)', /\/emails\//.test(zr) && /\/assets\/email\//.test(zr));
}

console.log(`\n${count - fails}/${count} ok${fails ? `, ${fails} FAILING` : ''}`);
process.exit(fails ? 1 : 0);
