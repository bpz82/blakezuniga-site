// t970u-intro-seen (Blake t969u test, Dec 10 2026, bug 2: "when I hit back, we don't need the Zuniga intro again, it's redundant").
// Once this tab session has played the home intro, a fresh load (back arrow link, history back that reloads, same-tab navigation) goes straight to the finished state
// through the EXISTING skip path (zgW.skip -> setDone(true)); a first visit / new tab / real reload (navigation type 'reload') still plays; throwing storage plays.
// bfcache pageshow restores keep the page's JS state (phase 'done'): index.html has no pagehide/unload handler that resets the intro and nothing re-arms it on pageshow (row 12).
// Rows (Node, no browser): (A) the decision rule + storage with fakes (shared/intro-seen.js); (B) index.html wiring, by marker: import, the seen branch in the 'wait' phase
// (EXECUTED with stubs: seen+ready -> zgW.skip() only; unseen -> enterPhase('in'), emit('in'), then mark; seen + BOOT not ready before WAIT_FAILSAFE_MS -> nothing, keeps waiting, never 'in'; at/after the failsafe -> normal in path), the mark after emit('in'),
// zgW.skip still ends in setDone(true) behind its BOOT.ready guard and is defined once; (C) no new window global (t640u baseline names).
// Optional root: argv[2] or $CHECK_ROOT, else the repo root. Exits nonzero on fail.
// Evidence: checks/logs-t970u/t970u-intro-seen-before-8c2a5fe.log (FAIL) / -after.log (PASS).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(here, '..'));
let bad = 0, n = 0;
const t = (name, ok, extra) => { n++; if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !extra ? '' : '  -> ' + extra)); };
const read = (f) => { try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch (_) { return ''; } };

// ---- (A) module
let M = null;
try { M = await import(pathToFileURL(path.join(root, 'shared/intro-seen.js')).href); } catch (e) { t('A0. shared/intro-seen.js imports', false, String(e && e.message)); }
const fakeWin = (store, type, { throws = false } = {}) => ({
  sessionStorage: throws ? { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } }
    : { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
  performance: { getEntriesByType: (k) => (k === 'navigation' ? [{ type }] : []) },
});
if (M) {
  const KEY = M.INTRO_SEEN_KEY;
  t('A1. one storage key named in a const', typeof KEY === 'string' && KEY.length > 0);
  t('A2. a fresh sessionStorage plays (first visit / new tab)', M.introAlreadySeen(fakeWin({}, 'navigate')) === false);
  const seen = () => ({ [KEY]: '1' });
  t('A3. seen + navigate skips', M.introAlreadySeen(fakeWin(seen(), 'navigate')) === true);
  t('A4. seen + back_forward skips', M.introAlreadySeen(fakeWin(seen(), 'back_forward')) === true);
  t('A5. seen + reload plays (Blake can still see it)', M.introAlreadySeen(fakeWin(seen(), 'reload')) === false);
  t('A6. throwing storage plays (reads and writes)', M.introAlreadySeen(fakeWin({}, 'navigate', { throws: true })) === false && (() => { try { M.markIntroSeen(fakeWin({}, 'navigate', { throws: true })); return true; } catch (_) { return false; } })());
  const st = {}; const w = fakeWin(st, 'navigate'); M.markIntroSeen(w);
  t('A7. markIntroSeen writes the key; the next load then skips', st[KEY] === '1' && M.introAlreadySeen(fakeWin(st, 'navigate')) === true, JSON.stringify(st));
  t('A8. no navigation entry / no performance (old browser) with a seen flag skips, never throws', M.introAlreadySeen({ sessionStorage: fakeWin(seen(), '').sessionStorage }) === true);
  t('A9. pure rule: introShouldSkip(seen, type) table', M.introShouldSkip(false, 'navigate') === false && M.introShouldSkip(false, 'back_forward') === false && M.introShouldSkip(true, 'navigate') === true && M.introShouldSkip(true, 'back_forward') === true && M.introShouldSkip(true, 'reload') === false);
  t('A10. default export carries the same two functions (index.html uses the one-import form)', M.default && M.default.seen === M.introAlreadySeen && M.default.mark === M.markIntroSeen);
}
const msrc = read('shared/intro-seen.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
t('A11. the module has no side effect at import: no window/document/globalThis/self use, no top-level call', !!msrc && !/\b(window|document|globalThis|self)\b/.test(msrc) && !/^[A-Za-z_$][\w$.]*\(/m.test(msrc));

// ---- (B) index.html wiring
const html = read('guitar.js');
t('B1. index.html imports shared/intro-seen.js', /^import \w+ from '\.\/shared\/intro-seen\.js';/m.test(html));
const skm = /if \([^\n]*I\.seen\(window\)[^\n]*\) zgW\.skip\(\);/.exec(html);   // any condition: the rows below judge the behaviour, B2 pins the form
const sk = skm ? skm.index : -1;
let block = '', blockOk = false;
if (sk >= 0) {
  const gi = html.indexOf("else if (introGate('in')) {", sk);
  let d = 0, i = html.indexOf('{', gi), end = -1;
  for (; i < html.length; i++) { if (html[i] === '{') d++; else if (html[i] === '}' && --d === 0) { end = i + 1; break; } }
  if (gi > sk && end > 0) { block = html.slice(sk, end); blockOk = true; }
}
t('B2. the seen branch is in the intro wait phase: skip first, then the normal gate, in one if / else-if chain', blockOk && html.lastIndexOf("phase === 'wait'", sk) > html.lastIndexOf("phase === 'pending'", sk) && /^if \(I\.seen\(window\) && performance\.now\(\) < WAIT_FAILSAFE_MS\) zgW\.skip\(\);\s*else if \(introGate\('in'\)\)/.test(block), block.slice(0, 120));
t('B3. the seen path reuses zgW.skip (no second skip, no direct setDone in the branch)', blockOk && !/setDone/.test(block) && (html.match(/zgW\.skip\s*=\s*function/g) || []).length === 1);
const sd = html.indexOf('zgW.skip = function');
const skipBody = sd >= 0 ? html.slice(sd, html.indexOf('};', sd)) : '';
t('B4. zgW.skip still guards on phase pending/done and BOOT.ready, and ends in setDone(true)', /phase === 'done' \|\| phase === 'pending' \|\| !BOOT\.ready/.test(skipBody) && /setDone\(true\)/.test(skipBody), skipBody.slice(0, 160));
const sdI = html.indexOf('function setDone(fromSkip)');
const setDoneBody = sdI >= 0 ? html.slice(sdI, html.indexOf('\n    }\n', sdI)) : '';
t('B5. setDone emits done (zg:reveal via emit(done), which clears __zgWordPending), shows the guitar, drops the intro class', /emit\('done'\)/.test(setDoneBody) && /G\.visible = true/.test(setDoneBody));
const emitI = html.indexOf('function emit(p, extra)');
t('B6. emit() clears window.__zgWordPending and dispatches zg:reveal for every phase incl. done', emitI > 0 && /window\.__zgWordPending = false/.test(html.slice(emitI, emitI + 300)) && /new CustomEvent\('zg:reveal'/.test(html.slice(emitI, emitI + 1400)));
t('B7. the mark is called when the in phase begins: after enterPhase(in) and emit(in), inside the gate-open branch', blockOk && /enterPhase\('in'\);\s*emit\('in'\);\s*I\.mark\(window\);/.test(block));
// execute the branch with stubs
if (blockOk) {
  const run = (o) => {
    const log = [];
    const f = new Function('bootReady', 'I', 'zgW', 'introGate', 'restOf', 'enterPhase', 'emit', 'camera', 'window', 'performance', 'WAIT_FAILSAFE_MS',
      'let earlyIn = null, earlyInAt = 0, sc = 0;\n' + block + '\nreturn { earlyIn };');
    // zgW.skip models the real guard: nothing happens until BOOT.ready
    f(() => o.ready, { seen: () => o.seen, mark: () => log.push('mark') }, { skip: () => { if (o.ready) log.push('skip'); } }, () => o.gate,
      () => ({ want: 1 }), (p) => log.push('enter:' + p), (p) => log.push('emit:' + p), {}, {}, { now: () => o.now }, 60000);
    return log.join(',');
  };
  const R = (o) => run(o);
  t('B8. seen + BOOT ready (before failsafe) -> only zgW.skip() (no in phase, no emit in, no mark)', R({ seen: true, ready: true, gate: true, now: 3000 }) === 'skip', R({ seen: true, ready: true, gate: true, now: 3000 }));
  t('B9. unseen -> normal first-visit path: enterPhase(in), emit(in), then mark', R({ seen: false, ready: true, gate: true, now: 3000 }) === 'enter:in,emit:in,mark', R({ seen: false, ready: true, gate: true, now: 3000 }));
  t('B10. seen, BOOT not ready, gate closed -> waits (nothing yet)', R({ seen: true, ready: false, gate: false, now: 3000 }) === '');
  t('B11. unseen, gate closed -> waits, nothing marked', R({ seen: false, ready: false, gate: false, now: 3000 }) === '');
  t('B12a. seen, BOOT not ready, now past patience (8 s) with the gate open (BOOT.main) -> NO in phase: it keeps waiting, the intro never replays', R({ seen: true, ready: false, gate: true, now: 8000 }) === '' && R({ seen: true, ready: false, gate: true, now: 59999 }) === '', R({ seen: true, ready: false, gate: true, now: 8000 }) + '|' + R({ seen: true, ready: false, gate: true, now: 59999 }));
  t('B12b. seen, BOOT not ready, now >= WAIT_FAILSAFE_MS (stalled boot) -> falls through to the normal in path so a dead boot still ends', R({ seen: true, ready: false, gate: true, now: 60000 }) === 'enter:in,emit:in,mark', R({ seen: true, ready: false, gate: true, now: 60000 }));
  t('B12c. seen, BOOT becomes ready after the patience time -> skip (the retry on the next frame), never in', R({ seen: true, ready: true, gate: true, now: 20000 }) === 'skip');
  t('B12d. unseen, slow phone past patience with BOOT.main -> unchanged early in path', R({ seen: false, ready: false, gate: true, now: 9000 }) === 'enter:in,emit:in,mark');
  t('B12e. WAIT_FAILSAFE_MS is the existing constant, declared once before use, no 60000 typed in the branch', (html.match(/const WAIT_FAILSAFE_MS\s*=/g) || []).length === 1 && html.indexOf('const WAIT_FAILSAFE_MS') < sk && !/6e4|60000/.test(block));
} else for (const k of ['B8', 'B9', 'B10', 'B11', 'B12a', 'B12b', 'B12c', 'B12d', 'B12e']) t(k + '. branch executes with stubs', false, 'seen branch not found in index.html');
// bfcache: nothing resets the intro on pagehide/unload, nothing re-arms it on pageshow
const code = html.replace(/\/\*[\s\S]*?\*\//g, '');
const ph = [...code.matchAll(/addEventListener\('(pageshow|pagehide|unload|beforeunload)'/g)].map((m) => m[1]);
t('B12. only pagehide -> releaseAll (input reset); no pageshow / unload / beforeunload handler (the page restores in its done state, nothing replays; unload would also block bfcache)', ph.length === 1 && ph[0] === 'pagehide' && /addEventListener\('pagehide', releaseAll\)/.test(code), ph.join(','));
// ---- (C) no new window global
let base = [];
try { base = JSON.parse(read('checks/t640u-window-globals.json')).names || []; } catch (_) {}
const assigned = new Set();
for (const f of ['index.html', 'guitar.js', 'amp-loader.js', 'shared/intro-seen.js', 'shared/zp-home.js', 'widgets.js']) {
  const s = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const m of s.matchAll(/\bwindow\.(__\w+)\s*=[^=]/g)) assigned.add(m[1]);
  for (const m of s.matchAll(/\bwindow\[['"](\w+)['"]\]\s*=[^=]/g)) assigned.add(m[1]);
  for (const m of s.matchAll(/\b(?:globalThis|self)\.(\w+)\s*=[^=]/g)) assigned.add('GT:' + f + ':' + m[1]);
}
const baseSet = new Set(base.map((x) => String(x).replace(/^window\.?/, '').replace(/^__/, '')));
const extra = [...assigned].filter((x) => x.startsWith('GT:') || !baseSet.has(x.replace(/^__/, '')));
t('C1. no new window global: every window.__x assigned in index.html / the new modules is in the t640u baseline; no globalThis/self assignment in them', base.length > 0 && extra.length === 0, extra.join(', ') || 'baseline names list missing');
console.log(bad ? 'FAIL t970u-intro-seen (' + bad + ' of ' + n + ' rows failing)' : 'PASS t970u-intro-seen (' + n + ' rows)');
process.exit(bad ? 1 : 0);
