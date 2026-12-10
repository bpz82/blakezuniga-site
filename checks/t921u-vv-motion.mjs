// t921u-vv-motion (Blake t885u "fluid af"; GO 10:13 PM ET Dec 8 2026: "no changes to the current one until we thoroughly test and launch"). Vinyl Vault community piece 3: GRID MOTION.
// Runs: Node 22+, no browser. Runtime ~2 s. Exit 0 = PASS, 1 = FAIL. Behaviour test: the REAL apps/vinyl-vault/vinyl-vault.js (+ vv-motion.js) is mounted on the DOM stand-in
// (checks/lib/t921u-fake-dom.mjs, whose motion() switches document.startViewTransition / Element.animate / prefers-reduced-motion on per test) with the real records.json.
// Protects: (1) tap-to-open uses document.startViewTransition when present (a per-open unique view-transition-name on the tapped cover, moved to the popup cover, cleared after;
// the overlay is pointer-events:none so nothing is blocked) and a transform FLIP (Web Animations) where it is missing; the popup is shown at once either way; close reverses into the
// same cell, or fades when that cell is off screen; prefers-reduced-motion = no transition, no animation, no inline transform; (2) ONE history entry while a popup is open: Back / popstate
// closes it, X / Escape / backdrop give the entry back (the history index returns), focus returns to the tapped cell and the scroll position is kept, Discover follows the same rule,
// no entry survives unmount; (3) the first 12 covers (in the order shown) are eager, the rest lazy, all decoding async; scroll listeners are passive; (4) the look at rest: every CSS rule of
// 9c3ebd3 and 4eb241e (.vv-pop .vv-card .vv-grid .vv-cell and all the rest) is present and IDENTICAL, new rules may only add content-visibility / contain-intrinsic-size / overflow clip.
// Evidence (must FAIL on 4c0a4c3, PASS now): checks/logs/t921u-vv-motion-before.log (4c0a4c3 + this check, exit 1), checks/logs/t921u-vv-motion-after.log (exit 0),
// checks/logs/t921u-vv-motion-mutation.log (checks/lib/t921u-vv-motion-mutation-runner.mjs: every injected bug turns it red).
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { install, motion, styleLog, El, visible } from './lib/t921u-fake-dom.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0, count = 0;
const t = (name, ok, info = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const VVFILE = path.join(ROOT, 'apps/vinyl-vault/vinyl-vault.js');
const RECORDS = readFileSync(path.join(ROOT, 'apps/vinyl-vault/records.json'), 'utf8');
const vv = await import(pathToFileURL(VVFILE).href);

// ---- geometry the stand-in cannot compute: a grid cover (visible), the popup's cover and card, the panel (the scroller) ----
const GRID_COV = { left: 10, top: 100, right: 170, bottom: 260, width: 160, height: 160 };
const POP_COV = { left: 44, top: 200, right: 356, bottom: 512, width: 312, height: 312 };
const CARD = { left: 30, top: 186, right: 370, bottom: 700, width: 340, height: 514 };
const PANEL = { left: 0, top: 0, right: 400, bottom: 800, width: 400, height: 800 };
const OFF = { left: 10, top: 2000, right: 170, bottom: 2160, width: 160, height: 160 };
const zeroRect = El.prototype.getBoundingClientRect;
El.prototype.getBoundingClientRect = function () {
  if (this.rect) return this.rect;
  if (this.has('vv-card')) return CARD;
  if (this.has('vv-cover') && this.parent && this.parent.has('vv-card')) return POP_COV;
  if (this.has('vv-cover')) return GRID_COV;
  return zeroRect.call(this);
};

async function mount(mo) {
  Math.random = () => 0.37;
  const dom = install({});
  styleLog.length = 0;
  const m = motion(mo || {});
  globalThis.fetch = async (url) => (String(url).endsWith('records.json') ? new Response(RECORDS, { status: 200, headers: { 'Content-Type': 'application/json' } }) : new Response('', { status: 404 }));
  const host = new El('div');
  host.rect = PANEL;
  host.scrollTop = 0;
  const h = vv.mountVinylVault(host, { recordsUrl: 'https://blakezuniga.com/apps/vinyl-vault/records.json' });
  for (let i = 0; i < 12; i++) await sleep(0);
  const root = host.children.find((c) => c.tagName === 'DIV');
  const grid = root.all((e) => e.has('vv-grid'))[0];
  const cells = grid.children;
  const w = {
    h, host, root, grid, cells, m, dom,
    cover: (i) => cells[i].querySelector('.vv-cover'),
    pop: () => root.all((e) => e.has('vv-pop'))[0],
    card: () => root.all((e) => e.has('vv-card'))[0],
    popCov: () => root.all((e) => e.has('vv-cover') && e.parent && e.parent.has('vv-card'))[0],
    x: () => root.all((e) => e.has('vv-x'))[0],
    disc: () => root.all((e) => e.has('vv-disc'))[0],
    spin: () => root.all((e) => e.has('vv-spin') && e.textContent === 'Pull Another Record')[0],
    shown: () => { const p = w.pop(); return !!p && !p.hidden; },
    hist: () => ({ index: globalThis.history.index, length: globalThis.history.length, ours: !!(globalThis.history.state && globalThis.history.state.vvPop) }),
  };
  return w;
}
// a crash inside a section is a FAIL line (never an uncaught exception): the sections after it still run
async function section(name, fn) { try { await fn(); } catch (e) { count++; fails++; console.log(`FAIL ${name} crashed :: ${e && e.message}`); } }
const nameOf = (names, el) => { const f = names.find(([e]) => e === el); return f ? f[1] : null; };

// ================= (0) the module and its pure helpers =================
let VM = null;
try { VM = await import(pathToFileURL(path.join(ROOT, 'apps/vinyl-vault/vv-motion.js')).href); } catch (_) { VM = null; }
t('apps/vinyl-vault/vv-motion.js exists and exports morph / inView / flipKeyframes / prefersReduced', !!(VM && VM.morph && VM.inView && VM.flipKeyframes && VM.prefersReduced));
if (VM) await section('vv-motion helpers', async () => {
  t('inView: a sized rect overlapping the panel is in view; off-screen, 0x0 (filtered-out cell) and a missing rect are not', VM.inView(GRID_COV, PANEL) && !VM.inView(OFF, PANEL) && !VM.inView({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }, PANEL) && !VM.inView(null, PANEL));
  const kf = VM.flipKeyframes(GRID_COV, POP_COV, CARD);
  t('flipKeyframes: the card is moved/scaled about the popup cover centre so the covers coincide, then rests (transform none, opacity 1)',
    kf.length === 2 && kf[0].transform === `translate(-110px,-176px) scale(${160 / 312})` && kf[0].transformOrigin === '170px 170px' && kf[1].transform === 'none' && kf[0].opacity === 0 && kf[1].opacity === 1, JSON.stringify(kf));
  let calls = 0;
  const base = { dir: 'open', src: null, dst: null, card: null, pop: null, clip: PANEL, win: {}, doc: {}, change: () => { calls++; } };
  VM.morph({ ...base });
  VM.morph({ ...base, src: { getBoundingClientRect() { throw new Error('boom'); } }, card: {}, pop: {}, doc: {} });
  t('morph: the caller\'s change() runs exactly once on every path, including when the movement throws', calls === 2, 'calls=' + calls);
});

// ================= (1) View Transitions path =================
await section('block 1', async () => {
  const w = await mount({ vt: true, animate: true });
  const cell = w.cells[3], cov = w.cover(3);
  await cell.click();
  const open1 = w.m.vt[0];
  t('VT open: tapping a cover calls document.startViewTransition exactly once and uses no transform animation', w.m.vt.length === 1 && w.m.anims.length === 0);
  const N1 = open1 && nameOf(open1.names.old, cov);
  t('VT open: the tapped grid cover carries a unique view-transition-name when the old state is captured; the popup cover does not yet', /^vv-m\d+$/.test(N1 || '') && open1.names.old.length === 1);
  await sleep(2);
  t('VT open: in the update callback the name moves to the popup cover (not on both)', !!open1.ran && nameOf(open1.names.cb, w.popCov()) === N1 && nameOf(open1.names.cb, cov) === null && open1.names.cb.length === 1);
  t('VT open: the popup is shown and focused (X) within the frame, before the 200 ms movement ends: usable immediately', w.shown() && globalThis.document.activeElement === w.x() && !open1.finishedAt);
  t('VT open: the overlay is pointer-events:none and runs 200 ms for this name, so no input is blocked', open1.cssAtCall.some((c) => /::view-transition\{pointer-events:none\}/.test(c) && c.includes('animation-duration:200ms') && c.includes(N1)), JSON.stringify(open1.cssAtCall));
  t('VT open: the card\'s own pop-in is switched off for this open so it cannot fight the cover (inline only; the CSS rule is untouched)', w.card().style.animation === 'none');
  await sleep(45);
  t('VT open: after the movement both names and the injected <style> are gone', w.m.names().length === 0 && globalThis.document.head.children.length === 0, JSON.stringify(w.m.names().length));
  t('history: opening pushed exactly one entry (index 0 -> 1) with a hash-free state, URL unchanged', JSON.stringify(w.hist()) === JSON.stringify({ index: 1, length: 2, ours: true }) && globalThis.location.href === 'https://blakezuniga.com/');

  await w.x().click();
  const close1 = w.m.vt[1];
  t('VT close: X calls startViewTransition; the POPUP cover carries the name at capture (reverse of open)', w.m.vt.length === 2 && close1.names.old.length === 1 && nameOf(close1.names.old, w.popCov()) !== null);
  const N2 = nameOf(close1.names.old, w.popCov());
  await sleep(2);
  t('VT close: in the callback the name moves to the SAME grid cell\'s cover and the popup hides', nameOf(close1.names.cb, cov) === N2 && close1.names.cb.length === 1 && !w.shown());
  t('VT close: focus returns to the tapped cell', globalThis.document.activeElement === cell);
  await sleep(45);
  t('VT close: names cleared after', w.m.names().length === 0 && globalThis.document.head.children.length === 0);
  await w.cells[5].click(); await sleep(45);
  const N3 = nameOf(w.m.vt[2].names.old, w.cover(5));
  t('VT: the view-transition-name is unique per open/close (3 transitions, 3 different names)', new Set([N1, N2, N3]).size === 3 && !!N1 && !!N2 && !!N3, [N1, N2, N3].join(','));
  await w.x().click(); await sleep(45);
  t('VT: styleLog ends with no view-transition-name left on any element', w.m.names().length === 0);
  w.h.unmount();
  w.m.off();
});
await section('p3fix stale clear', async () => {
  // a late clear() from an EARLIER transition (its finished resolves late) must not remove a NEWER transition's name from the same cover
  const w = await mount({ vt: true, animate: true });
  const pending = [];
  globalThis.document.startViewTransition = (cb) => {
    let done; const finished = new Promise((r) => { done = r; });
    pending.push(done);
    setTimeout(async () => { await cb(); }, 0);
    return { finished, ready: Promise.resolve(), skipTransition() {} };
  };
  const cov = w.cover(3);
  await w.cells[3].click(); await sleep(2);               // open: transition 1, its name is on the popup cover
  await w.x().click(); await sleep(2);                    // close: transition 2, its name is now on the grid cover
  const before = nameOf(w.m.names(), cov);
  t('p3fix: while transition 1 is unfinished, the close transition name sits on the grid cover', /^vv-m\d+$/.test(before || ''), String(before));
  pending[0](); await sleep(2);                           // transition 1 finishes late
  t('p3fix: the late clear() of transition 1 does NOT remove transition 2 name', nameOf(w.m.names(), cov) === before, 'after=' + nameOf(w.m.names(), cov));
  pending[1](); await sleep(2);
  t('p3fix: when transition 2 finishes, its own clear still removes its name and the <style>', w.m.names().length === 0 && globalThis.document.head.children.length === 0, String(w.m.names().length));
  w.h.unmount();
  w.m.off();
});
await section('block 2', async () => {
  // off-screen cell: open = instant (no transition); close = a plain fade (a transition with NO shared names)
  const w = await mount({ vt: true, animate: true });
  w.cover(2).rect = OFF;
  await w.cells[2].click();
  t('VT open with the tapped cell off screen: no transition, popup shown synchronously', w.m.vt.length === 0 && w.shown());
  await w.x().click(); await sleep(45);
  t('VT close with the cell off screen: plain fade (a transition with no names), popup hidden after', w.m.vt.length === 1 && w.m.vt[0].names.old.length === 0 && w.m.vt[0].names.cb.length === 0 && !w.shown());
  await w.cells[4].click(); await sleep(45);
  w.cover(4).rect = OFF;
  await w.x().click(); await sleep(45);
  t('VT close when the cell scrolled out meanwhile: fade, no names', w.m.vt.length === 3 && w.m.vt[2].names.old.length === 0 && !w.shown());
  w.h.unmount(); w.m.off();
});
await section('block 3', async () => {
  const w = await mount({ vt: true, animate: true });
  await w.disc().click();
  t('Discover with VT available: no shared element, so no transition; popup shown at once; ONE history entry', w.m.vt.length === 0 && w.shown() && w.hist().index === 1 && w.hist().length === 2);
  await w.spin().click();
  t('Discover: "Pull Another Record" while open adds no history entry', w.hist().index === 1 && w.hist().length === 2 && w.shown());
  w.h.unmount(); w.m.off();
});
await section('block 4', async () => {
  const w = await mount({ vt: true, throwVt: true });
  await w.cells[1].click();
  t('startViewTransition throws: the popup still opens (once) and the names are cleared', w.shown() && w.m.names().length === 0 && globalThis.document.head.children.length === 0);
  await w.x().click();
  t('startViewTransition throws: close still closes', !w.shown());
  w.h.unmount(); w.m.off();
});

// ================= (2) FLIP fallback (no View Transitions API) =================
await section('block 5', async () => {
  const w = await mount({ animate: true });
  const cell = w.cells[3];
  await cell.click();
  t('FLIP open: no startViewTransition in this browser, and the popup is shown synchronously (usable at once)', w.m.vt.length === 0 && w.shown() && globalThis.document.activeElement === w.x());
  const [c1, p1] = w.m.anims;
  t('FLIP open: the card is animated from the tapped cover (translate/scale about the cover centre) to rest in 200 ms; the backdrop fades in', !!c1 && c1.el === w.card() && c1.keyframes[0].transform === `translate(-110px,-176px) scale(${160 / 312})` && c1.keyframes[1].transform === 'none' && c1.opts.duration === 200 && !!p1 && p1.el === w.pop() && p1.keyframes[0].opacity === 0, JSON.stringify(c1 && c1.keyframes));
  t('FLIP open: the card\'s own pop-in is off for this open; nothing is left on the cover', w.card().style.animation === 'none' && w.popCov().style.getPropertyValue('view-transition-name') === '');
  await w.x().click(); await sleep(5);
  const [, , c2, p2] = w.m.anims;
  t('FLIP close: the card animates BACK into the same cell (first frame is rest, last is the cell position), forwards', !!c2 && c2.el === w.card() && c2.keyframes[0].transform === 'none' && c2.keyframes[1].transform === `translate(-110px,-176px) scale(${160 / 312})` && c2.opts.fill === 'forwards' && !!p2);
  t('FLIP close: the popup stays up while it moves but passes taps through (pointer-events none), and it is logically closed (history entry given back)', w.shown() && w.pop().style.pointerEvents === 'none' && w.hist().index === 0, JSON.stringify(w.hist()));
  c2.finish();
  t('FLIP close: when the movement ends the popup hides, pointer-events is restored, the inline pop-in override is cleared, focus is on the tapped cell', !w.shown() && w.pop().style.pointerEvents === '' && w.card().style.animation === '' && globalThis.document.activeElement === cell);
  // tap a cell while a close is still moving: the close settles first, the new open wins
  await w.cells[6].click();
  await w.x().click();
  const before = w.m.anims.length;
  await w.cells[7].click();
  t('FLIP: opening again while a close is still moving settles the close first; exactly one popup, shown, showing the new record', w.shown() && w.m.anims.slice(0, before).filter((a) => a.opts.fill === 'forwards').every((a) => a.cancelled) && w.pop().dataset.id === w.cells[7].dataset.id);
  await w.x().click(); w.m.anims.filter((a) => !a.cancelled).forEach((a) => a.finish());
  t('FLIP: after that, closing still ends hidden', !w.shown());
  // off-screen cell on close: a plain fade (only the popup fades, the card does not travel)
  await w.cells[2].click();
  w.cover(2).rect = OFF;
  const n0 = w.m.anims.length;
  await w.x().click();
  const fade = w.m.anims.slice(n0);
  t('FLIP close with the cell off screen: a plain fade of the popup only', fade.length === 1 && fade[0].el === w.pop() && fade[0].keyframes[1].opacity === 0);
  fade[0].finish();
  t('FLIP close off screen: hidden after the fade', !w.shown());
  w.h.unmount(); w.m.off();
});

// ================= (3) prefers-reduced-motion, and no motion features at all =================
await section('block 6', async () => {
  const w = await mount({ vt: true, animate: true, reduced: true });
  await w.cells[3].click();
  t('reduced motion: open makes no transition, no animation, no inline override; the popup is shown at once', w.m.vt.length === 0 && w.m.anims.length === 0 && w.shown() && w.card().style.animation !== 'none' && styleLog.every((e) => e.prop !== 'view-transition-name'));
  await w.x().click();
  t('reduced motion: close is instant too (hidden synchronously, no animation)', !w.shown() && w.m.vt.length === 0 && w.m.anims.length === 0 && w.pop().style.pointerEvents !== 'none');
  await w.disc().click();
  const dOpen = w.shown() && w.hist().index === 1 && w.m.vt.length === 0 && w.m.anims.length === 0;
  await w.x().click(); await sleep(5);
  t('reduced motion: Discover open/close is instant, one history entry then given back', dOpen && !w.shown() && w.hist().index === 0);
  w.h.unmount(); w.m.off();
});
await section('block 7', async () => {
  const w = await mount({});
  await w.cells[3].click();
  t('no startViewTransition and no animate: the popup just shows (and hides) instantly', w.shown() && w.card().style.animation !== 'none');
  await w.x().click();
  t('no motion features: close is instant', !w.shown());
  w.h.unmount();
});

// ================= (4) history: one entry, Back closes, focus + scroll restored =================
await section('block 8', async () => {
  const w = await mount({});
  const cell = w.cells[8];
  t('history: starts at index 0, length 1', JSON.stringify(w.hist()) === JSON.stringify({ index: 0, length: 1, ours: false }));
  w.host.scrollTop = 300;
  await cell.click();
  t('history: open pushes ONE entry; the state is an object (no hash), the URL is unchanged', JSON.stringify(w.hist()) === JSON.stringify({ index: 1, length: 2, ours: true }) && !/#/.test(globalThis.location.href));
  w.host.scrollTop = 0;   // something moved the scroller while the popup was up
  globalThis.document.activeElement = null;
  globalThis.history.back(); await sleep(5);
  t('Back (popstate) closes the popup; no extra entry; index back at 0', !w.shown() && w.hist().index === 0);
  t('Back: focus returns to the tapped cell and the scroll position is restored (300)', globalThis.document.activeElement === cell && w.host.scrollTop === 300);
  globalThis.history.forward(); await sleep(5);
  t('Forward onto the stale entry with the popup shut does not reopen it', !w.shown());
  globalThis.history.back(); await sleep(5);

  for (const how of ['X', 'Escape', 'backdrop']) {
    await cell.click();
    const opened = w.hist();
    if (how === 'X') await w.x().click();
    else if (how === 'Escape') await globalThis.window.key('Escape');
    else await w.pop().dispatch('click', { target: w.pop() });
    await sleep(5);
    t(`history: ${how} closes the popup and gives the entry back (index ${opened.index} -> 0), the page is not left, no stray popstate reopens it`, opened.index === 1 && !w.shown() && w.hist().index === 0 && w.hist().length === 2 && globalThis.document.activeElement === cell);
  }
  let maxLen = 0;
  for (let i = 0; i < 5; i++) { await w.cells[i].click(); await w.x().click(); await sleep(5); maxLen = Math.max(maxLen, w.hist().length); }
  t('history: 5 open/close cycles never grow the history (length stays 2) and end at index 0', maxLen === 2 && w.hist().index === 0);

  await w.disc().click();
  t('Discover pushes the same single entry', w.hist().index === 1 && w.hist().ours && w.shown());
  globalThis.history.back(); await sleep(5);
  t('Discover: Back closes it and focus returns to the Discover button', !w.shown() && globalThis.document.activeElement === w.disc());

  await w.cells[2].click(); await w.x().click(); await w.cells[3].click(); await sleep(10);
  t('close then reopen before the history echo of our own back() lands: the new popup stays open and holds exactly one entry', w.shown() && w.hist().index === 1 && w.hist().ours);
  globalThis.history.back(); await sleep(5);
  t('...and Back then closes that popup (index 0)', !w.shown() && w.hist().index === 0);
  await w.cells[1].click();
  w.h.unmount(); await sleep(5);
  t('unmount with a popup open gives the history entry back (index 0)', w.hist().index === 0);
  // quick double Escape / X on a closed popup does nothing
  const w2 = await mount({});
  await w2.cells[1].click(); await w2.x().click(); await w2.x().click(); await sleep(5);
  t('a second X on a closed popup does not pop another entry', w2.hist().index === 0 && w2.hist().length === 2);
  w2.h.unmount();
});

// ================= (5) images + passive listeners =================
await section('block 9', async () => {
  const w = await mount({});
  const imgOf = (cell) => cell.all((e) => e.tagName === 'IMG')[0];
  const order = () => w.grid.children.map(imgOf);
  const imgs = order();
  t('grid has more than 12 covers (so the lazy half is real)', imgs.length > 12, String(imgs.length));
  t('the first 12 covers, in the order shown, are loading=eager', imgs.slice(0, 12).every((i) => i.loading === 'eager'));
  t('every cover after the first 12 is loading=lazy', imgs.slice(12).every((i) => i.loading === 'lazy'), imgs.slice(12).filter((i) => i.loading !== 'lazy').length + ' not lazy');
  t('every cover has decoding=async and keeps its 300x300 size attributes', imgs.every((i) => i.decoding === 'async' && i.width === 300 && i.height === 300));
  await w.root.all((e) => e.has('vv-sort'))[0].click();
  const az = order();
  t('Sort A-Z: the first 12 of the NEW order are eager too, none beyond are made eager that were not already', az.slice(0, 12).every((i) => i.loading === 'eager') && az.filter((i) => i.loading === 'eager').length <= 24);
  await w.cells[0].click();
  t('the popup cover decodes async', w.root.all((e) => e.tagName === 'IMG').filter((i) => i.parent && i.parent.parent && i.parent.parent.has('vv-card')).every((i) => i.decoding === 'async'));
  const sc = w.host.listenerOpts.scroll || [];
  t('the scroll-hide listener is registered and passive', sc.length === 1 && sc[0] && sc[0].passive === true);
  const touchy = [...w.root.all(() => true), w.host].some((e) => Object.keys(e.listeners).some((k) => /^(touch|wheel|pointermove|mousewheel)/.test(k)));
  t('no touch / wheel / pointermove listeners anywhere in the app, and none non-passive on window', !touchy && globalThis.window.added.every((a) => !/^(touch|wheel|scroll)/.test(a.t) || (a.opts && a.opts.passive === true)));
  w.h.unmount();
});

// ================= (6) the look at rest: every old CSS rule identical, new rules only add =================
function cssOf(src) {
  const m = src.match(/const CSS = `([\s\S]*?)`;/);
  return m ? m[1].replace(/\$\{GRAIN_URL\}/g, 'GRAIN') : null;
}
function parse(css, ctx = '', out = []) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) break;
    const pre = css.slice(i, open).replace(/\s+/g, ' ').trim();
    let depth = 1, j = open + 1;
    while (j < css.length && depth) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++; }
    const body = css.slice(open + 1, j - 1);
    if (/^@(media|supports)/.test(pre)) parse(body, ctx + pre + ' > ', out);
    else out.push({ key: ctx + pre, decl: body.replace(/\s+/g, ' ').replace(/\s*([:;,])\s*/g, '$1').trim().replace(/;$/, '') });
    i = j;
  }
  return out;
}
const gitShow = (ref) => { try { return execFileSync('git', ['show', ref + ':apps/vinyl-vault/vinyl-vault.js'], { cwd: ROOT, maxBuffer: 1 << 24, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (_) { return null; } };
const mineCss = parse(cssOf(readFileSync(VVFILE, 'utf8')));
const countOf = (rules) => { const m = new Map(); for (const r of rules) { const k = r.key + ' {' + r.decl + '}'; m.set(k, (m.get(k) || 0) + 1); } return m; };
const mineMap = countOf(mineCss);
const ALLOWED = /^(content-visibility|contain-intrinsic-size|overflow|overflow-clip-margin)$/;
// MEASUREMENT CHANGE (t936u, Blake Dec 9 2026, H10 "Reel to Reel"): these NEW rules may be added, nothing else, and no old rule may change (still asserted above): the 44px circle row
// (.vv-actions, .vv-ico), the sign-in pill (.vv-signin), the visually hidden status line (.vv-sr) and the colour names (custom properties --vv-* on .vv).
const T936U_SELECTORS = new Set(['.vv-actions', '.vv-actions .vv-only', '.vv-ico', '.vv-ico:hover', '.vv-ico svg', '.vv-signin', '.vv-signin:hover', '.vv-sr']);
// MEASUREMENT CHANGE (t938u, Blake Dec 9 2026 7:32 PM ET "the pop up on laptop is way too small", approved by name 7:37 PM): ONE more kind of added rule, only inside the exact media query
// below and only for these selectors (the laptop / desktop popup: two-column card, bigger cover, text and circles). Outside that query nothing is added; old rules stay byte-identical.
const T938U_MEDIA = '@media (min-width:900px) and (min-height:520px) > ';
const T938U_SELECTORS = new Set(['.vv-card', '.vv-card > :not(.vv-cover):not(.vv-x)', '.vv-card > .vv-cover', '.vv-card img', '.vv-x', '.vv-t', '.vv-y', '.vv-track', '.vv-actions', '.vv-ico', '.vv-ico svg', '.vv-actions .vv-only', '.vv-card .vv-spin', '.vv-signin']);
const isT938u = (key) => key.startsWith(T938U_MEDIA) && T938U_SELECTORS.has(key.slice(T938U_MEDIA.length));
const isT936u = (sel, props) => isT938u(sel) || T936U_SELECTORS.has(sel) || (sel === '.vv' && props.length > 0 && props.every((p) => /^--vv-/.test(p)));
for (const ref of ['9c3ebd3', '4eb241e']) {
  const src = gitShow(ref);
  if (!src) { t(`reference ${ref} readable with git`, false, 'no git history here'); continue; }
  const refRules = parse(cssOf(src));
  const refMap = countOf(refRules);
  const missing = [...refMap].filter(([k, n]) => (mineMap.get(k) || 0) < n).map(([k]) => k);
  t(`CSS vs ${ref}: all ${refRules.length} rules are still present and byte-identical (none changed, none removed)`, refRules.length > 50 && missing.length === 0, missing.slice(0, 2).join(' | '));
  for (const fam of ['.vv-pop', '.vv-card', '.vv-grid', '.vv-cell']) {
    const re = new RegExp('(^|[ >,])' + fam.replace('.', '\\.') + '([^A-Za-z0-9_-]|$)');
    const mine = refRules.filter((r) => re.test(r.key));
    t(`CSS vs ${ref}: the ${fam} rules (${mine.length}) are identical at rest`, mine.length > 0 && mine.every((r) => (mineMap.get(r.key + ' {' + r.decl + '}') || 0) >= 1));
  }
  const added = [...mineMap].filter(([k, n]) => n > (refMap.get(k) || 0));
  const bad = added.filter(([k]) => { const m = k.match(/^(.*?) \{(.*)\}$/); const props = m[2].split(';').map((d) => d.split(':')[0]); return !(m[1].startsWith('@supports ') && /\.vv-cell$/.test(m[1]) && props.every((p) => ALLOWED.test(p))) && !isT936u(m[1], props); });
  t(`CSS vs ${ref}: only added rules are .vv-cell content-visibility / contain-intrinsic-size / overflow-clip inside @supports and the t936u H10 rules (.vv-actions .vv-ico .vv-signin .vv-sr, --vv-* names) and the t938u laptop rules (one @media query, 14 named selectors), nothing else`, bad.length === 0, bad.map(([k]) => k).join(' | '));
  const cellProps = refRules.filter((r) => /(^|[ >,])\.vv-cell$/.test(r.key)).flatMap((r) => r.decl.split(';').map((d) => d.split(':')[0]));
  t(`CSS vs ${ref}: an added property never overrides one the old .vv-cell rule set`, !cellProps.some((p) => ALLOWED.test(p)));
}
const cv = mineCss.find((r) => /@supports/.test(r.key) && /\.vv-cell$/.test(r.key));
t('CSS: cells get content-visibility:auto + contain-intrinsic-size (auto, matching the square cell) behind @supports, with the clip widened so the cover shadow / focus ring are not cut',
  !!cv && /content-visibility:auto/.test(cv.decl) && /contain-intrinsic-size:auto \d+px auto \d+px/.test(cv.decl) && /overflow:clip/.test(cv.decl) && /overflow-clip-margin:\d+px/.test(cv.decl) && /@supports \(content-visibility:auto\) and \(overflow-clip-margin/.test(cv.key), cv ? cv.key : 'missing');
await section('block 10', async () => {
  const w = await mount({});
  const css = w.root.parent.children.find((c) => c.tagName === 'STYLE');
  t('the injected <style> is the CSS parsed above (no second stylesheet in the app)', !!css && css.textContent.includes('.vv-cell{') && w.host.children.filter((c) => c.tagName === 'STYLE').length === 1);
  w.h.unmount();
});
void visible;

console.log(`${fails ? 'FAIL' : 'PASS'} t921u-vv-motion: ${count - fails}/${count} assertions`);
process.exit(fails ? 1 : 0);
