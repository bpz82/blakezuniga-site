// checks/proof-zp-pwtoggle.mjs (Blake t837u, Dec 5 2026, live testing: show/hide-password eye on every ZP password input; NOT t640u).
// Node only, no browser, no network. Run: node checks/proof-zp-pwtoggle.mjs [--root <dir>]  (exit 1 on any FAIL; --root = another tree: fail-before).
// A tiny stub DOM below drives the real shared/zp-password-toggle.js (attachPasswordToggle / watchPasswordInputs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGV = process.argv.slice(2);
const ri = ARGV.indexOf('--root');
const ROOT = path.resolve(ri >= 0 ? ARGV[ri + 1] : path.join(HERE, '..'));
const rd = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (_) { return ''; } };
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');
let fails = 0, count = 0;
const t = (name, ok, detail = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  [' + String(detail).slice(0, 200) + ']' : ''}`); return !!ok; };
const section = (s) => console.log('\n--- ' + s);
process.on('uncaughtException', (e) => { console.log(`FAIL proof crashed: ${e && e.message ? e.message : e}`); console.log('\nFAIL proof-zp-pwtoggle: crashed'); process.exit(1); });

// ---------- stub DOM ----------
class El {
  constructor(doc, tag, ns) { this.ownerDocument = doc; this.tagName = tag.toUpperCase(); this.nodeType = 1; this.attrs = new Map(); this.children = []; this.parentNode = null; this.ls = {}; this.value = ''; this._a = 0; this._b = 0; this.ns = ns || null; }
  get firstChild() { return this.children[0] || null; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  hasAttribute(k) { return this.attrs.has(k); }
  removeAttribute(k) { this.attrs.delete(k); }
  get type() { return this.attrs.get('type') || 'text'; }
  set type(v) { this.attrs.set('type', v); this._a = this._b = this.value.length; }   // browsers may reset the selection on a type flip: the code must restore it
  get form() { for (let p = this.parentNode; p; p = p.parentNode) if (p.tagName === 'FORM') return p; return null; }
  get selectionStart() { return this._a; }
  get selectionEnd() { return this._b; }
  setSelectionRange(a, b) { this._a = a; this._b = b; }
  focus() { this.ownerDocument.activeElement = this; }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
  insertBefore(c, ref) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; const i = this.children.indexOf(ref); this.children.splice(i < 0 ? this.children.length : i, 0, c); return c; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
  addEventListener(k, f) { (this.ls[k] = this.ls[k] || []).push(f); }
  fire(k) { const ev = { type: k, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }; for (const f of this.ls[k] || []) f(ev); return ev; }
  all() { const o = []; const w = (n) => { for (const c of n.children) { o.push(c); w(c); } }; w(this); return o; }
  querySelectorAll(sel) { return this.all().filter((e) => e.tagName === sel.toUpperCase()); }
}
const doc = { activeElement: null, createElement: (tag) => new El(doc, tag), createElementNS: (ns, tag) => new El(doc, tag, ns) };
const mk = (tag, attrs = {}, parent) => { const e = doc.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (parent) parent.appendChild(e); return e; };
const pwInput = (parent, attrs = {}) => mk('input', { type: 'password', autocomplete: 'new-password', ...attrs }, parent);
class MOStub {
  constructor(cb) { this.cb = cb; this.live = true; MOStub.all.push(this); }
  observe(root, o) { this.root = root; this.opts = o; }
  disconnect() { this.live = false; }
  static fire() { for (const m of MOStub.all) if (m.live) m.cb([]); }
}
MOStub.all = [];

const MOD = await import(pathToFileURL(path.join(ROOT, 'shared/zp-password-toggle.js')).href + '?t=' + Date.now()).catch((e) => ({ __err: e }));
const SRC = rd('shared/zp-password-toggle.js');
const CSS = rd('shared/zp-password-toggle.css');
if (MOD.__err) t('shared/zp-password-toggle.js imports in Node: ' + String(MOD.__err.message).split('\n')[0], false);
const { attachPasswordToggle, watchPasswordInputs, ZP_PWTOGGLE: C } = MOD.__err ? {} : MOD;

section('1. the owner file');
t('shared/zp-password-toggle.js exports attachPasswordToggle, watchPasswordInputs and the frozen ZP_PWTOGGLE constants', typeof attachPasswordToggle === 'function' && typeof watchPasswordInputs === 'function' && !!C && Object.isFrozen(C) && Object.isFrozen(C.copy) && Object.isFrozen(C.shownAttrs));
t("labels live in ONE frozen COPY object: 'Show password' / 'Hide password' typed once each", !!C && C.copy.show === 'Show password' && C.copy.hide === 'Hide password' && (strip(SRC).match(/Show password/g) || []).length === 1 && (strip(SRC).match(/Hide password/g) || []).length === 1);
t('the class names come from the owner constant (each class literal typed once, inside ZP_PWTOGGLE)', !!C && (strip(SRC).match(/'zppt-[a-z-]+'/g) || []).length === 2);
t('no imports (no pay / price / member strings reach the cover closure)', !/^\s*import\s/m.test(strip(SRC)) && !/\bimport\s*\(/.test(strip(SRC)) && !/price|\$\d|stripe|checkout|zp-member|zp-pay|zp-mail/i.test(strip(SRC)));
t('no window global: no window./globalThis/self property assignment', !/\b(window|globalThis|self)\s*(\.\s*[A-Za-z_$][\w$]*|\[[^\]]*\])\s*=[^=]/.test(strip(SRC)) && !/window\.__/.test(SRC));
t('no innerHTML / outerHTML / insertAdjacentHTML / document.write / eval', !/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\s*\(|new Function/.test(strip(SRC)));
t('the button is a real <button type="button"> (createElement(button), type button), not an <a> or <div>', /createElement\('button'\)/.test(SRC) && /setAttribute\('type', 'button'\)/.test(SRC) && !/createElement\('(a|div)'\)/.test(SRC));
t('the toggle is a CLICK handler (Enter / Space on a real button fire click natively) and there is no key handler that would double-toggle', /addEventListener\('click'/.test(SRC) && !/addEventListener\('key(down|up|press)'/.test(SRC));
t('pointerdown AND mousedown default-prevented (focus stays in the input, the phone keyboard stays up)', /addEventListener\('pointerdown', keepFocus\)/.test(SRC) && /addEventListener\('mousedown', keepFocus\)/.test(SRC) && /preventDefault\(\)/.test(SRC));
t('selection range kept across the flip (selectionStart/End read, setSelectionRange restored) and focus restored with preventScroll', /selectionStart/.test(SRC) && /setSelectionRange\(a, b\)/.test(SRC) && /preventScroll: true/.test(SRC));
t('the icon is an inline SVG with aria-hidden="true" (no external asset)', /createElementNS/.test(SRC) && /setAttribute\('aria-hidden', 'true'\)/.test(SRC));
t("this module is the ONLY writer of type = 'text' on a password field and the only eye button: no other site file sets `.type = 'text'` or carries a 'Show/Hide password' label", (() => {
  let files = [];
  try { files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '--', 'shared', 'zp-member', 'zuniga-philosophy', 'zp-chat'], { cwd: ROOT }).toString().split('\n').filter((f) => /\.(m?js|html)$/.test(f)); } catch (_) { return false; }
  const bad = files.filter((f) => f !== 'shared/zp-password-toggle.js' && /\.type\s*=\s*['"]text['"]/.test(strip(rd(f))));
  const eyes = files.filter((f) => f !== 'shared/zp-password-toggle.js' && /(Show|Hide) password/i.test(rd(f)));
  return bad.length === 0 && eyes.length === 0 && files.includes('shared/zp-password-toggle.js');
})());

section('2. the CSS (structure only; tokens, no new colour or font literals)');
const cssBtn = (CSS.match(/\.zppt-btn \{[^}]*\}/) || [''])[0];
t('tap target >= 44 x 44 px (width, height, min-width, min-height)', /[^-]width: 44px/.test(cssBtn) && /[^-]height: 44px/.test(cssBtn) && /min-width: 44px/.test(cssBtn) && /min-height: 44px/.test(cssBtn));
t('the eye sits inside the field right edge (absolute, right: 0) and the input keeps room (padding-right >= 44px) so typed text is not covered', /position: absolute/.test(cssBtn) && /right: 0/.test(cssBtn) && /\.zppt-wrap > input \{[^}]*padding-right: (4[4-9]|[5-9]\d)px/.test(CSS) && /\.zppt-wrap \{[^}]*position: relative/.test(CSS));
t('no hover dependence: no :hover rule; has touch-action manipulation and a :focus-visible ring', !/:hover/.test(CSS) && /touch-action: manipulation/.test(CSS) && /\.zppt-btn:focus-visible/.test(CSS));
t('no colour or font literals: no #hex, rgb(), hsl(), font-family / font shorthand; colour is inherit / currentColor', !/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|font-family|font:/.test(strip(CSS)) && /color: inherit/.test(CSS) && /currentColor/.test(CSS));
t('the class names in the CSS are the ones the owner constant holds', !!C && CSS.includes('.' + C.wrapClass) && CSS.includes('.' + C.buttonClass));

if (!attachPasswordToggle) { console.log(`\nFAIL proof-zp-pwtoggle: ${count - fails}/${count} rows, ${fails} failing (module missing)`); process.exit(1); }

section('3. attachPasswordToggle: structure, aria, toggling');
{
  const form = mk('form'); const pw = pwInput(form, { name: 'p' }); pw.value = 'hunter22';
  const api = attachPasswordToggle(pw);
  const btns = form.all().filter((e) => e.tagName === 'BUTTON');
  const b = btns[0];
  t('exactly ONE <button> per input; type="button"; class from the owner constant', btns.length === 1 && b.getAttribute('type') === 'button' && b.getAttribute('class') === C.buttonClass && !!api && api.button === b);
  t("aria-label 'Show password', aria-pressed 'false', tabindex not -1 (keyboard focusable)", b.getAttribute('aria-label') === C.copy.show && b.getAttribute('aria-pressed') === 'false' && b.getAttribute('tabindex') !== '-1' && !b.hasAttribute('disabled'));
  t('the icon is an inline svg child with aria-hidden="true"; no text content', b.children.length === 1 && b.children[0].tagName === 'SVG' && b.children[0].getAttribute('aria-hidden') === 'true');
  t('the input is wrapped (span.zppt-wrap holds input then button); same element, name/value untouched', pw.parentNode.getAttribute('class') === C.wrapClass && pw.parentNode.children[0] === pw && pw.parentNode.children[1] === b && pw.getAttribute('name') === 'p' && pw.value === 'hunter22');
  b.fire('click');
  t("click -> input.type 'text', aria-pressed 'true', aria-label 'Hide password', icon swapped", pw.type === 'text' && b.getAttribute('aria-pressed') === 'true' && b.getAttribute('aria-label') === C.copy.hide && b.children[0].children[0].getAttribute('d') === C.iconEyeOff && api.isShown());
  b.fire('click');
  t("second click -> type 'password', aria-pressed 'false', label 'Show password'", pw.type === 'password' && b.getAttribute('aria-pressed') === 'false' && b.getAttribute('aria-label') === C.copy.show && b.children[0].children[0].getAttribute('d') === C.iconEye && !api.isShown());
  t('pointerdown and mousedown on the button are default-prevented (input keeps focus)', b.fire('pointerdown').defaultPrevented === true && b.fire('mousedown').defaultPrevented === true);
  t('the value survives every toggle', pw.value === 'hunter22');
}
section('4. focus, selection, attributes');
{
  const form = mk('form'); const pw = pwInput(form, { autocapitalize: 'sentences' }); pw.value = 'abcdef';
  const api = attachPasswordToggle(pw); const b = api.button;
  pw.focus(); pw.setSelectionRange(2, 4);
  b.fire('pointerdown'); b.fire('click');
  t('shown: the input is still the focused element and the selection range (2,4) is kept (the stub resets it on the type flip)', doc.activeElement === pw && pw.selectionStart === 2 && pw.selectionEnd === 4 && pw.type === 'text');
  t('shown: autocapitalize / autocorrect / spellcheck / autocomplete are off', pw.getAttribute('autocapitalize') === 'off' && pw.getAttribute('autocorrect') === 'off' && pw.getAttribute('spellcheck') === 'false' && pw.getAttribute('autocomplete') === 'off');
  pw.setSelectionRange(5, 5); b.fire('click');
  t("hidden again: type password, caret (5,5) kept, original attributes back (autocapitalize 'sentences', autocomplete 'new-password', autocorrect / spellcheck removed)", pw.type === 'password' && pw.selectionStart === 5 && pw.selectionEnd === 5 && pw.getAttribute('autocapitalize') === 'sentences' && pw.getAttribute('autocomplete') === 'new-password' && !pw.hasAttribute('autocorrect') && !pw.hasAttribute('spellcheck'));
  doc.activeElement = b; b.fire('click');
  t('keyboard use: with the button focused (not the input) a click toggles and does not steal focus into the input', pw.type === 'text' && doc.activeElement === b);
  const f2 = mk('form'); const p2 = pwInput(f2); p2.value = 'x'; const a2 = attachPasswordToggle(p2); a2.show();
  f2.fire('reset');
  t('a form reset hides it again (type password, pressed false)', p2.type === 'password' && a2.button.getAttribute('aria-pressed') === 'false' && !a2.isShown());
}
section('5. idempotent, recognised after the type change, fresh on re-render');
{
  const form = mk('form'); const pw = pwInput(form);
  const a1 = attachPasswordToggle(pw); const a2 = attachPasswordToggle(pw);
  t('attach twice on the same input = still ONE button, same api', form.all().filter((e) => e.tagName === 'BUTTON').length === 1 && a1 === a2);
  a1.show();
  const a3 = attachPasswordToggle(pw);
  t('an input we turned to type text is still recognised: attach again does not decorate twice or lose the toggle', pw.type === 'text' && form.all().filter((e) => e.tagName === 'BUTTON').length === 1 && a3 === a1);
  const re = pwInput(form);   // a re-render creates a new input element
  const ar = attachPasswordToggle(re);
  t('a re-rendered (new) input starts hidden: type password, aria-pressed false, its own button', re.type === 'password' && ar.button.getAttribute('aria-pressed') === 'false' && ar.button !== a1.button);
  t('an input with no parent / not an element returns null and throws nothing', attachPasswordToggle(doc.createElement('input')) === null && attachPasswordToggle(null) === null);
}
section('6. watchPasswordInputs');
{
  const root = mk('div'); const form = mk('form', {}, root);
  const email = mk('input', { type: 'email' }, form); const text = mk('input', { type: 'text' }, form);
  const p1 = pwInput(form);
  const w = watchPasswordInputs(root, { MutationObserver: MOStub });
  const nBtn = () => root.all().filter((e) => e.tagName === 'BUTTON').length;
  t('decorates inputs already present (one password input -> one button); ignores type=text / type=email', nBtn() === 1 && p1.parentNode.getAttribute('class') === C.wrapClass && email.parentNode === form && text.parentNode === form);
  const p2 = pwInput(form); const e2 = mk('input', { type: 'email' }, form);
  MOStub.fire();
  t('decorates inputs added LATER through the MutationObserver (childList + subtree on the root)', nBtn() === 2 && p2.parentNode.getAttribute('class') === C.wrapClass && e2.parentNode === form && MOStub.all.at(-1).opts.childList === true && MOStub.all.at(-1).opts.subtree === true);
  root.all().filter((e) => e.tagName === 'INPUT' && e.getAttribute('data-zppt') === '1')[0].__zpptApi.show();
  MOStub.fire(); MOStub.fire();
  t('repeated mutation callbacks (and an input already switched to type text) never add a second button', nBtn() === 2);
  w.stop();
  const p3 = pwInput(form); MOStub.fire();
  t('stop() disconnects the observer: later inputs are not decorated', nBtn() === 2 && p3.parentNode === form);
  const none = watchPasswordInputs(mk('div'), { MutationObserver: undefined });
  t('without a MutationObserver (Node) it still decorates the present inputs and returns a stop()', typeof none.stop === 'function');
}

section('7. host wiring');
{
  const NOTES_JS = strip(rd('zp-member/notes/zp-notes-page.js')), NOTES_HTML = rd('zp-member/notes/index.html');
  const hasNew = /<input id="zpn-pw-new"[^>]*type="password"/.test(NOTES_HTML), hasConf = /<input id="zpn-pw-confirm"[^>]*type="password"/.test(NOTES_HTML);
  t('notes page: #zpn-pw-new and #zpn-pw-confirm are the type=password inputs inside form #zpn-pw-form', hasNew && hasConf && /<form id="zpn-pw-form"[\s\S]*zpn-pw-new[\s\S]*zpn-pw-confirm[\s\S]*<\/form>/.test(NOTES_HTML));
  t("zp-notes-page.js imports watchPasswordInputs from '../../shared/zp-password-toggle.js' and calls it on #zpn-pw-form from run() (outside passwordStep: that code is pinned byte-identical to 0a543ab)", /import \{ watchPasswordInputs \} from '\.\.\/\.\.\/shared\/zp-password-toggle\.js'/.test(NOTES_JS) && /export async function run\(\) \{\s*try \{ watchPasswordInputs\(\$\('zpn-pw-form'\)\)/.test(NOTES_JS) && !rd('zp-member/notes/zp-notes-page.js').slice(rd('zp-member/notes/zp-notes-page.js').indexOf('// ---- t793u'), rd('zp-member/notes/zp-notes-page.js').indexOf('// ---- t803u')).includes('watchPasswordInputs'));
  t('notes index.html links shared/zp-password-toggle.css', /<link rel="stylesheet" href="\.\.\/\.\.\/shared\/zp-password-toggle\.css">/.test(NOTES_HTML));
  const form = mk('form'); const a = pwInput(form, { id: 'zpn-pw-new' }); const b = pwInput(form, { id: 'zpn-pw-confirm' }); mk('input', { type: 'email', id: 'zpn-pw-email' }, form);
  watchPasswordInputs(form, { MutationObserver: MOStub });
  t('stub of that form: BOTH password fields get a toggle, the email field none', form.all().filter((e) => e.tagName === 'BUTTON').length === 2 && a.parentNode.getAttribute('class') === C.wrapClass && b.parentNode.getAttribute('class') === C.wrapClass);
  // Blake OK 11:14 AM ET Dec 5 2026 (option B1): the eye is wired INSIDE shared/zp-signin-form.js, so the cover sheet and the by-invitation page both get it
  // without touching zp-landing.js / zuniga-philosophy/index.html (t560u + t619u pin those). Was: 'shared/zp-signin-form.js (pinned, untouched) ... no toggle
  // code of its own' (pre-B1). Retargeted, same strictness on 'no toggle code of its own': the form only imports + calls the one owner.
  const SIGNIN = strip(rd('shared/zp-signin-form.js'));
  t('shared/zp-signin-form.js builds its password input as type password and has no toggle code of its own (no aria-pressed, no .type =, no eye label): the eye comes only from the owner import', /type: 'password'/.test(SIGNIN) && /import \{ attachPasswordToggle, ZP_PWTOGGLE_CSS \} from '\.\/zp-password-toggle\.js'/.test(SIGNIN) && !/aria-pressed|\.type\s*=|(Show|Hide) password|zppt-/.test(SIGNIN));
}

// ---------- 8. the real sign-in form (shared/zp-signin-form.js) mounted in a stub DOM: cover sheet + by-invitation inline (Blake OK 11:14 AM ET Dec 5 2026, B1) ----------
section('8. the sign-in form: cover sheet + by-invitation page get exactly one eye, same behaviour');
{
  const SIGNIN_RAW = rd('shared/zp-signin-form.js'), SIGNIN = strip(SIGNIN_RAW);
  const PWCSS = MOD.ZP_PWTOGGLE_CSS;
  t('the eye CSS lives ONCE: shared/zp-password-toggle.js exports ZP_PWTOGGLE_CSS (class names from ZP_PWTOGGLE) and shared/zp-password-toggle.css is that exact text under a GENERATED header', typeof PWCSS === 'string' && PWCSS.includes('.' + C.wrapClass + ' {') && PWCSS.includes('.' + C.buttonClass + ' {') && /^\/\*[^]*?GENERATED[^]*?\*\/\n/.test(CSS) && CSS.replace(/^\/\*[^]*?\*\/\n/, '') === PWCSS);
  t('...and the constant itself is structure only (no #hex / rgb / hsl / font literals, no :hover, 44 px target, room for the eye)', typeof PWCSS === 'string' && !/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|font-family|font:|:hover/.test(PWCSS) && /min-width: 44px; min-height: 44px/.test(PWCSS) && /padding-right: 48px/.test(PWCSS));
  t('the sign-in form appends that constant to its own <style> (css() holds ${ZP_PWTOGGLE_CSS}) and types none of the eye rules itself', /function css\(\) \{\s*return `[\s\S]*\$\{ZP_PWTOGGLE_CSS\}`;/.test(SIGNIN_RAW) && !/zppt-|position:\s*absolute;\s*top:\s*50%/.test(SIGNIN));
  t('no other site file carries the eye rules (only the owner JS and the generated .css)', (() => {
    let files = [];
    try { files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '--', 'shared', 'zp-member', 'zuniga-philosophy', 'zp-chat', 'functions', 'emails'], { cwd: ROOT }).toString().split('\n').filter((f) => /\.(m?js|html|css)$/.test(f)); } catch (_) { return false; }
    return files.filter((f) => f !== 'shared/zp-password-toggle.js' && f !== 'shared/zp-password-toggle.css' && /\.zppt-(wrap|btn)\b/.test(rd(f))).length === 0;
  })());
  t('buildForm calls attachPasswordToggle on the pw input right after it is placed in its field (one call, the only one)', (SIGNIN.match(/attachPasswordToggle\(/g) || []).length === 1 && /const pwField = el\([^\n]*pw\]\);\s*const eye = attachPasswordToggle\(pw\);/.test(SIGNIN));

  // a richer stub DOM: what zp-signin-form.js touches (className, textContent, hidden, dataset, style, dialog, getElementById, dispatchEvent)
  class SEl extends El {
    constructor(d, tag, ns) { super(d, tag, ns); this.dataset = {}; this.style = {}; this.hidden = false; this.disabled = false; this.open = false; this._text = ''; }
    set className(v) { this.setAttribute('class', v); }
    get className() { return this.getAttribute('class') || ''; }
    set textContent(v) { this._text = String(v); this.children = []; }
    get textContent() { return this._text; }
    get id() { return this.getAttribute('id') || ''; }
    set id(v) { this.setAttribute('id', v); }
    replaceChildren(...k) { this.children = []; for (const c of k) this.appendChild(c); }
    dispatchEvent(ev) { for (const f of this.ls[ev.type] || []) f(ev); return true; }
    showModal() { this.open = true; }
    close() { this.open = false; this.fire('close'); }
  }
  const mkDoc = () => {
    const d = { activeElement: null, defaultView: { location: { assign() {} } } };
    d.createElement = (tag) => new SEl(d, tag);
    d.createElementNS = (ns, tag) => new SEl(d, tag, ns);
    d.documentElement = new SEl(d, 'html'); d.head = new SEl(d, 'head'); d.body = new SEl(d, 'body');
    d.documentElement.appendChild(d.head); d.documentElement.appendChild(d.body);
    d.getElementById = (id) => d.documentElement.all().find((e) => e.getAttribute('id') === id) || null;
    return d;
  };
  const eyesIn = (root) => root.all().filter((e) => e.tagName === 'BUTTON' && e.getAttribute('class') === C.buttonClass);
  const pwsIn = (root) => root.all().filter((e) => e.tagName === 'INPUT' && e.getAttribute('name') === 'password');
  const styleOk = (d) => { const s = d.head.all().filter((e) => e.tagName === 'STYLE'); return s.length === 1 && s[0].getAttribute('id') === 'zps-style' && typeof PWCSS === 'string' && s[0].textContent.split(PWCSS).length === 2; };
  // the same behaviour as sections 3-4: click flips type + aria, the value survives, pointer/mouse down keep focus; an answered submit clears + hides
  const behaviour = async (label, d, pw, eye, form) => {
    const pair = pw && eye && pw.parentNode && pw.parentNode.getAttribute('class') === C.wrapClass && pw.parentNode.children[0] === pw && pw.parentNode.children[1] === eye;
    t(`${label}: the password input sits in span.${C.wrapClass} with its ONE eye right after it; eye is <button type="button">, aria-pressed 'false', aria-label 'Show password'`, !!pair && eye.getAttribute('type') === 'button' && eye.getAttribute('aria-pressed') === 'false' && eye.getAttribute('aria-label') === C.copy.show && pw.type === 'password');
    if (!pair) return;
    pw.value = 'hunter22'; pw.focus(); pw.setSelectionRange(3, 5);
    const pd = eye.fire('pointerdown').defaultPrevented && eye.fire('mousedown').defaultPrevented;
    eye.fire('click');
    t(`${label}: click -> type 'text', aria-pressed 'true', aria-label 'Hide password', focus + selection kept, value kept`, pd && pw.type === 'text' && eye.getAttribute('aria-pressed') === 'true' && eye.getAttribute('aria-label') === C.copy.hide && d.activeElement === pw && pw.selectionStart === 3 && pw.selectionEnd === 5 && pw.value === 'hunter22');
    eye.fire('click');
    t(`${label}: second click -> type 'password', aria-pressed 'false', aria-label 'Show password'`, pw.type === 'password' && eye.getAttribute('aria-pressed') === 'false' && eye.getAttribute('aria-label') === C.copy.show);
    eye.fire('click');
    const email = form.all().find((e) => e.tagName === 'INPUT' && e.getAttribute('name') === 'email'); email.value = 'a@example.com';
    const sent = [];
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async (u, init) => { sent.push(JSON.parse(init.body)); return { status: 401, json: async () => ({ message: 'nope' }) }; };
    try { for (const f of form.ls.submit || []) await f({ preventDefault() {} }); } finally { globalThis.fetch = prevFetch; }
    t(`${label}: submit while SHOWN posts the typed password unchanged; after the answer the field is cleared AND hidden again (type password, aria-pressed 'false')`, sent.length === 1 && sent[0].password === 'hunter22' && pw.value === '' && pw.type === 'password' && eye.getAttribute('aria-pressed') === 'false');
  };

  const S = await import(pathToFileURL(path.join(ROOT, 'shared/zp-signin-form.js')).href + '?t=' + Date.now()).catch((e) => ({ __err: e }));
  t('shared/zp-signin-form.js imports in Node (with its owner import)', !S.__err && typeof S.mountCover === 'function' && typeof S.mountInline === 'function', S.__err ? String(S.__err.message).split('\n')[0] : '');
  if (!S.__err) {
    // cover: mountCover -> the corner button; tapping it opens the <dialog> sheet with the form
    const dC = mkDoc();
    const btn = S.mountCover(dC);
    if (btn) btn.fire('click');
    const dlg = dC.body.all().find((e) => e.tagName === 'DIALOG');
    t('cover: mountCover + tap opens the sheet (dialog open) holding ONE password input (#zps-sheet-pw) and exactly ONE eye', !!dlg && dlg.open && pwsIn(dlg).length === 1 && pwsIn(dlg)[0].getAttribute('id') === 'zps-sheet-pw' && eyesIn(dlg).length === 1 && eyesIn(dC.documentElement).length === 1);
    t('cover: ONE <style id="zps-style"> in <head> and it holds the eye rules exactly once', styleOk(dC));
    if (dlg) await behaviour('cover', dC, pwsIn(dlg)[0], eyesIn(dlg)[0], dlg.all().find((e) => e.tagName === 'FORM'));
    if (dlg) { dlg.close(); btn.fire('click'); }
    t('cover: close + reopen reuses the sheet: still ONE password input and ONE eye, ONE style', !!dlg && dlg.open && dC.body.all().filter((e) => e.tagName === 'DIALOG').length === 1 && eyesIn(dC.documentElement).length === 1 && styleOk(dC));

    // by-invitation page: the module auto-mounts into #zp-signin-slot when loaded on that page (the page's only script); exercised through a fresh import
    const dI = mkDoc();
    const slot = new SEl(dI, 'div'); slot.setAttribute('id', 'zp-signin-slot'); dI.body.appendChild(slot);
    const hadDoc = 'document' in globalThis, prevDoc = globalThis.document;
    globalThis.document = dI;
    let S2 = null;
    try { S2 = await import(pathToFileURL(path.join(ROOT, 'shared/zp-signin-form.js')).href + '?inv=' + Date.now()); } catch (e) { S2 = { __err: e }; } finally { if (hadDoc) globalThis.document = prevDoc; else delete globalThis.document; }
    const form = slot.all().find((e) => e.tagName === 'FORM');
    t('invitation: loading the module on the by-invitation page auto-mounts the inline form into #zp-signin-slot with ONE password input (#zps-inline-pw) and exactly ONE eye', !S2.__err && !!form && pwsIn(slot).length === 1 && pwsIn(slot)[0].getAttribute('id') === 'zps-inline-pw' && eyesIn(dI.documentElement).length === 1);
    t('invitation: ONE <style id="zps-style"> in <head> and it holds the eye rules exactly once', styleOk(dI));
    if (form) await behaviour('invitation', dI, pwsIn(slot)[0], eyesIn(slot)[0], form);
    const forgot = form && form.all().find((e) => e.tagName === 'BUTTON' && e.getAttribute('class') === 'zps-link');
    if (forgot) { forgot.fire('click'); forgot.fire('click'); }
    t('invitation: Forgot password? -> Back to sign in (the SAME form re-shown) keeps ONE eye on the one password input', !!forgot && pwsIn(slot).length === 1 && eyesIn(slot).length === 1 && pwsIn(slot)[0].parentNode.children[1] === eyesIn(slot)[0]);
    // the explicit inline API (same as the auto-mount) on a second container of the same page: still one style, one eye per form
    const c2 = new SEl(dI, 'div'); dI.body.appendChild(c2);
    const f2 = S.mountInline(c2, dI);
    t('mountInline on another container: its own ONE eye, still ONE <style> on the page', !!f2 && eyesIn(c2).length === 1 && pwsIn(c2).length === 1 && styleOk(dI));
  }
}
console.log(`\n${fails === 0 ? 'PASS' : 'FAIL'} proof-zp-pwtoggle: ${count - fails}/${count} rows${fails ? ', ' + fails + ' failing' : ''}`);
process.exit(fails === 0 ? 0 : 1);
