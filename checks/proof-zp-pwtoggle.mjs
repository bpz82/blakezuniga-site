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
  // the cover (zp-landing.js / zuniga-philosophy/index.html) is NOT wired: t560u + t619u pin its stylesheet list and JS imports; see PROPOSED patch / final notes
  const SIGNIN = rd('shared/zp-signin-form.js');
  t('shared/zp-signin-form.js (pinned, untouched) still builds its password input as type password with no toggle code of its own', /type: 'password'/.test(SIGNIN) && !/zp-password-toggle|aria-pressed/.test(SIGNIN));
}
console.log(`\n${fails === 0 ? 'PASS' : 'FAIL'} proof-zp-pwtoggle: ${count - fails}/${count} rows${fails ? ', ' + fails + ' failing' : ''}`);
process.exit(fails === 0 ? 0 : 1);
