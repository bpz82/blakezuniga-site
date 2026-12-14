// t1017u-walk-help-starts (Blake t1017u, Dec 14 2026, bug from the t1011 speed review): walk-help.js used `mq`, which was never defined (a leftover of the t965u device refactor), so init()
// threw "mq is not defined" and the walking-controls help card NEVER started, on desktop and phone.
// Behaviour check, Node only (no browser): the REAL walk-help.js and the REAL shared/device.js are loaded under a small fake DOM + fake matchMedia and driven the way the page drives them.
//   a. loading walk-help.js does not warn "[walk-help] disabled" (init did not throw)
//   b. the card (#zg-walk-help, role dialog) and the "?" button (#zg-walk-help-btn) are in the body
//   c. desktop (coarse query false): the card lists the keyboard rows (W A S D ...) and data-kind = desk
//   d. the coarse query is followed: firing the MediaQueryList 'change' event after the pointer turns coarse refills the card as the phone card (Left stick ..., data-kind = touch)
//   e. entering Explore (body[data-mode] = walk, then the zg:mode event) shows the card; leaving it hides it; the "?" button reopens it
//   f. a browser with no matchMedia at all (old webview): the card still starts (nothing to follow is not an error)
// CHECK_ROOT=<dir> runs the check against another tree (the fail-before run uses the previous commit).
// Exit 0 = PASS, 1 = FAIL.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.env.CHECK_ROOT || path.join(here, '..'));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

function makeEnv({ withMatchMedia, coarse }) {
  const warns = [];
  const docL = new Map();
  const mqL = [];
  const mq = { matches: coarse, addEventListener: (t, f) => { if (t === 'change') mqL.push(f); }, removeEventListener() {}, addListener: (f) => mqL.push(f) };
  const mkEl = (tag) => {
    const el = { tag, id: '', className: '', dataset: {}, children: [], attrs: {}, _text: '', listeners: new Map() };
    el.classList = { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } };
    el.classList.toggle = function (c, on) { const want = on === undefined ? !this._s.has(c) : !!on; if (want) this._s.add(c); else this._s.delete(c); return want; };
    el.setAttribute = (k, v) => { el.attrs[k] = v; };
    el.append = (...n) => { for (const x of n) el.children.push(x); };
    el.appendChild = (n) => { el.children.push(n); return n; };
    el.addEventListener = (t, f) => { if (!el.listeners.has(t)) el.listeners.set(t, []); el.listeners.get(t).push(f); };
    el.closest = () => null;
    Object.defineProperty(el, 'textContent', { get() { return el._text + el.children.map((c) => (c && c.textContent) || '').join(''); }, set(v) { el._text = String(v); el.children = []; } });
    return el;
  };
  const body = mkEl('body'); body.dataset.mode = 'show';
  const document = {
    readyState: 'complete', body,
    createElement: mkEl, createTextNode: (t) => ({ textContent: t }),
    addEventListener: (t, f) => { if (!docL.has(t)) docL.set(t, []); docL.get(t).push(f); },
    pointerLockElement: null,
  };
  const win = { document, console: { warn: (...a) => warns.push(a.join(' ')), log() {}, error() {} }, localStorage: { removeItem() {}, getItem() { return null; }, setItem() {} } };
  if (withMatchMedia) win.matchMedia = () => mq;
  return { warns, docL, mq, mqL, body, document, win, fire: (t) => (docL.get(t) || []).forEach((f) => f({ target: body, type: t })) };
}

async function load(env) {
  const g = globalThis;
  const saved = {};
  for (const k of ['window', 'document', 'matchMedia', 'localStorage', 'MutationObserver', 'performance']) saved[k] = Object.getOwnPropertyDescriptor(g, k);
  const origWarn = console.warn;
  g.window = g; g.document = env.document; g.localStorage = env.win.localStorage;
  if (env.win.matchMedia) g.matchMedia = env.win.matchMedia; else delete g.matchMedia;
  g.MutationObserver = class { observe() {} disconnect() {} };
  console.warn = (...a) => env.warns.push(a.join(' '));
  try { await import(pathToFileURL(path.join(root, 'walk-help.js')).href + '?t=' + Math.random()); }
  finally { console.warn = origWarn; }
  // the page keeps these globals for its whole life; they stay installed until the case ends
  return () => { for (const k of Object.keys(saved)) { if (saved[k]) Object.defineProperty(g, k, saved[k]); else delete g[k]; } };
}
// shared/device.js evaluates its COARSE_MQ once per import; a fresh URL gives each case its own matchMedia
const cardOf = (env) => env.body.children.find((c) => c.id === 'zg-walk-help');
const btnOf = (env) => env.body.children.find((c) => c.id === 'zg-walk-help-btn');
const rowsOf = (card) => card.children.flatMap((c) => c.children || []).map((li) => li.textContent).join(' | ');

// Cases run one at a time: device.js is cached per URL, so each case loads walk-help.js with its own query string, but device.js (imported by it) is shared.
// To give every case a fresh device.js, the check loads a private copy of the tree's shared/device.js through a query string via a tiny loader hook.
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(specifier, context, next) {
  const r = await next(specifier, context);
  if (context.parentURL && /walk-help\\.js/.test(context.parentURL) && /shared\\/device\\.js$/.test(r.url)) return { ...r, url: r.url.split('?')[0] + '?w=' + (context.parentURL.split('?t=')[1] || '') };
  return r;
}`), import.meta.url);

// ---- desktop ----
{
  const env = makeEnv({ withMatchMedia: true, coarse: false });
  const restore = await load(env);
  ok(!env.warns.some((w) => /walk-help\] disabled/.test(w)), 'a. walk-help.js starts: no "[walk-help] disabled" warning' + (env.warns.length ? ' (got: ' + env.warns.join(' / ') + ')' : ''));
  const card = cardOf(env), btn = btnOf(env);
  ok(!!card && card.attrs.role === 'dialog', 'b. the card #zg-walk-help (role dialog) is in the body');
  ok(!!btn, 'b. the "?" button #zg-walk-help-btn is in the body');
  if (card) {
    ok(/W A S D/.test(rowsOf(card)) && card.dataset.kind === 'desk', 'c. desktop card lists W A S D and data-kind=desk (rows: ' + rowsOf(card) + ')');
    ok(env.mqL.length >= 1, 'd. the coarse-pointer query is followed (a change listener is registered)');
    env.mq.matches = true; env.mqL.forEach((f) => f({ matches: true }));
    ok(/Left stick/.test(rowsOf(card)) && card.dataset.kind === 'touch', 'd. after the pointer turns coarse the card refills as the phone card (rows: ' + rowsOf(card) + ')');
    env.mq.matches = false; env.mqL.forEach((f) => f({ matches: false }));
    env.body.dataset.mode = 'walk'; env.fire('zg:mode');
    ok(card.classList.contains('show') && !btn.classList.contains('show'), 'e. entering Explore (walk) shows the card');
    env.body.dataset.mode = 'show'; env.fire('zg:mode');
    ok(!card.classList.contains('show') && !btn.classList.contains('show'), 'e. leaving Explore hides the card and the ? button');
    env.body.dataset.mode = 'walk'; env.fire('zg:mode');
    (btn.listeners.get('click') || []).forEach((f) => f());
    ok(card.classList.contains('show'), 'e. the ? button reopens the card');
  }
  restore();
}
// ---- no matchMedia at all ----
{
  const env = makeEnv({ withMatchMedia: false, coarse: false });
  const restore = await load(env);
  ok(!env.warns.some((w) => /walk-help\] disabled/.test(w)) && !!cardOf(env), 'f. no matchMedia: the card still starts' + (env.warns.length ? ' (got: ' + env.warns.join(' / ') + ')' : ''));
  restore();
}
console.log(fails ? `FAIL: ${fails} assertion(s)` : 'PASS: t1017u-walk-help-starts');
process.exit(fails ? 1 : 0);
