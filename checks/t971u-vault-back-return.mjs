// t971u-vault-back-return (Blake Dec 10 2026: "On that test site, vinyl vault doesn't work"; the VV tile opens the vault preview with ?return=<test origin>). Node 22+, no browser, ~0.3 s. Exit 0 = PASS, 1 = FAIL.
// Rows: returnOriginFrom allowlist (good + hostile), the back module on a fake document (param -> one <a href=origin/>, stored value reused, nothing without a valid return,
// hostile param -> nothing, throwing storage still works), the vault-only index.html loads the module and has no static back arrow, and the file's logic equals the ZP line's block when present.
// Evidence: checks/logs-t971u/before.log (8ccc8a6 export, exit 1), checks/logs-t971u/after.log (exit 0).
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = process.env.T971U_ROOT ? path.resolve(process.env.T971U_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const load = async (rel) => { try { return await import(pathToFileURL(path.join(ROOT, rel)).href); } catch (e) { return { _err: String(e.message).slice(0, 120) }; } };

const ro = await load('shared/return-origin.js');
const from = ro.returnOriginFrom || (() => 'MISSING');
t('shared/return-origin.js exports returnOriginFrom', typeof ro.returnOriginFrom === 'function', ro._err || '');
for (const [raw, want] of [
  ['https://blakezuniga.com', 'https://blakezuniga.com'],
  ['https://www.blakezuniga.com/', 'https://www.blakezuniga.com'],
  ['https://bz-zp-test.pages.dev', 'https://bz-zp-test.pages.dev'],
  ['https://abc123.bz-zp-test.pages.dev/x?y=1#z', 'https://abc123.bz-zp-test.pages.dev'],
  ['https://bz-zp-preview.pages.dev', 'https://bz-zp-preview.pages.dev'],
  ['https://t970u.bz-zp-preview.pages.dev', 'https://t970u.bz-zp-preview.pages.dev'],
]) t(`accepts ${raw}`, from(raw) === want, String(from(raw)));
for (const raw of ['https://blakezuniga.com.evil.com', 'https://evilbz-zp-test.pages.dev', 'https://evil.com/?https://blakezuniga.com', 'http://blakezuniga.com', 'javascript:alert(1)', '//evil.com',
  'https://user:pw@blakezuniga.com', 'https://blakezuniga.com:8443', 'https://evil.com@blakezuniga.com.evil.com', ' https://blakezuniga.com', '', null, undefined, 'https://vault.blakezuniga.com', 'https://' + 'a'.repeat(300) + '.bz-zp-test.pages.dev'])
  t(`rejects ${String(JSON.stringify(raw)).slice(0, 50)}`, from(raw) === null, String(from(raw)));

// fake document
function fakeDoc({ search = '', stored = null, throwing = false } = {}) {
  const mk = (tag) => { const el = { tag, attrs: {}, kids: [], className: '', textContent: '', setAttribute(k, v) { this.attrs[k] = v; }, appendChild(c) { this.kids.push(c); return c; } }; return el; };
  const store = new Map(stored ? [['vv-return-origin', stored]] : []);
  const sessionStorage = throwing
    ? { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }
    : { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v) };
  const head = mk('head'), body = mk('body');
  const doc = { head, body, location: { search }, defaultView: { sessionStorage }, store,
    createElement: mk, createElementNS: (ns, tag) => mk(tag),
    getElementById: (id) => head.kids.find((k) => k.id === id) || null,
    querySelector: (sel) => body.kids.find((k) => k.tag === 'a' && sel === 'a.' + k.className) || null };
  return doc;
}
const vb = await load('shared/vault-back.js');
t('shared/vault-back.js exports mountVaultBack', typeof vb.mountVaultBack === 'function', vb._err || '');
const mount = vb.mountVaultBack || (() => 'MISSING');
const enc = encodeURIComponent;
const links = (d) => d.body.kids.filter((k) => k.tag === 'a');

let d = fakeDoc({ search: '?return=' + enc('https://abc.bz-zp-test.pages.dev') });
let a = mount(d);
t('?return=<test origin> -> exactly one <a>', a && a !== 'MISSING' && links(d).length === 1);
t('href is <origin>/', a && a.attrs && a.attrs.href === 'https://abc.bz-zp-test.pages.dev/', a && a.attrs && a.attrs.href);
t('plain same-tab link: no target, no rel hacks, accessible label Back', a && a.attrs && !('target' in a.attrs) && a.attrs['aria-label'] === 'Back');
t('chevron path M14.5 5.5 8 12l6.5 6.5', !!(a && a.kids && a.kids[0] && a.kids[0].kids[0] && a.kids[0].kids[0].attrs.d === 'M14.5 5.5 8 12l6.5 6.5'));
t('origin remembered in sessionStorage', d.store.get('vv-return-origin') === 'https://abc.bz-zp-test.pages.dev');
if (a && a !== 'MISSING') { mount(d); t('second mount on the same page adds no second <a>', links(d).length === 1); }

const d2 = fakeDoc({ search: '', stored: 'https://abc.bz-zp-test.pages.dev' });
const a2 = mount(d2);
t('stored value reused on a page with no param', a2 && a2.attrs && a2.attrs.href === 'https://abc.bz-zp-test.pages.dev/' && links(d2).length === 1);

const d3 = fakeDoc({});
const a3 = mount(d3);
t('no param and no storage -> no arrow, no style, nothing added', !a3 && d3.body.kids.length === 0 && d3.head.kids.length === 0);

const d4 = fakeDoc({ search: '?return=' + enc('https://blakezuniga.com.evil.com') });
t('hostile param -> no arrow, nothing stored', !mount(d4) && d4.body.kids.length === 0 && d4.store.size === 0);
const d4b = fakeDoc({ search: '?return=' + enc('javascript:alert(1)'), stored: 'https://evil.com' });
t('hostile param + hostile stored value -> no arrow', !mount(d4b) && d4b.body.kids.length === 0);

const d5 = fakeDoc({ search: '?return=' + enc('https://blakezuniga.com'), throwing: true });
const a5 = mount(d5);
t('throwing storage still works with the param', a5 && a5.attrs && a5.attrs.href === 'https://blakezuniga.com/');
const d6 = fakeDoc({ throwing: true });
t('throwing storage and no param -> no arrow, no throw', !mount(d6) && d6.body.kids.length === 0);
t('no document -> null, no throw', mount(null) === null);

const src = (rel) => { try { return readFileSync(path.join(ROOT, rel), 'utf8'); } catch (_) { return ''; } };
const html = src('tools/vault-only-index.html');
t('vault-only index.html imports shared/vault-back.js and calls mountVaultBack', /import\s*\{\s*mountVaultBack\s*\}\s*from\s*'\.\/shared\/vault-back\.js'/.test(html) && /mountVaultBack\(document\)/.test(html));
const staticPart = html.replace(/<script type="module">[\s\S]*?<\/script>/, '');
t('static markup has no back arrow', html.length > 200 && !/vv-back|aria-label="Back"|M14\.5 5\.5/.test(staticPart));
t('back mount is guarded so the vault loads regardless', /try \{ mountVaultBack\(document\); \} catch/.test(html));
const modSrc = src('shared/return-origin.js'), vbSrc = src('shared/vault-back.js');
t('return-origin.js is pure (no import statements, no DOM, no storage)', modSrc.length > 0 && !/^\s*import\s/m.test(modSrc) && !/document|sessionStorage|window\./.test(modSrc.replace(/\/\*[\s\S]*?\*\//g, '')));
t('vault-back.js imports only ./return-origin.js; one storage key const; no window globals', /from '\.\/return-origin\.js'/.test(vbSrc) && (vbSrc.match(/^import\s/gm) || []).length === 1 && /const RETURN_KEY = '/.test(vbSrc) && !/window\.__|globalThis\./.test(vbSrc));
// z-index row: the arrow must paint above the full-screen panel (harness.css), else it is invisible and unclickable (found in the real-browser walk).
const css = src('harness.css');
const zOf = (re, text) => { const m = re.exec(text); return m ? Number(m[1]) : NaN; };
const arrowZ = zOf(/\.\$\{CLASS\}\{[^}]*?z-index:(\d+)/, vbSrc);
const panelZ = zOf(/\.zg-panel\s*\{[^}]*?z-index:\s*(\d+)/, css);
t('.vv-back z-index > .zg-panel z-index (harness.css)', Number.isFinite(arrowZ) && Number.isFinite(panelZ) && arrowZ > panelZ, `arrow ${arrowZ} vs panel ${panelZ}`);
const popZ = zOf(/\.vv-pop\{[^}]*?z-index:(\d+)/, src('apps/vinyl-vault/vinyl-vault.js'));
t('.vv-back z-index < .vv-pop z-index (record popup still covers it)', arrowZ < popZ, `arrow ${arrowZ} vs pop ${popZ}`);
t('title padding selector .zg-panel--full .zg-head padding-left >= 66px present', /\.zg-panel--full \.zg-head\{padding-left:max\(66px,/.test(vbSrc));
const zp = '/workspace/website/zp-return-t970u-wt/shared/zp-main-origin.js';
if (existsSync(zp)) {
  const zs = readFileSync(zp, 'utf8'); const blk = (s) => s.slice(s.indexOf('/*\n * t970u'));
  t('returnOriginFrom block equals the ZP line file (informational, machine-local)', modSrc.includes('/*\n * t970u') && blk(zs) === blk(modSrc));
}
console.log(fails ? `FAIL: ${fails} failing` : 'PASS: all');
process.exit(fails ? 1 : 0);
