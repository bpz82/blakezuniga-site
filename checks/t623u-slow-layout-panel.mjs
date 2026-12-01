// t623u-slow-layout-panel (Blake ask t623u, iPhone Safari on a slow / flaky connection: "it was taking a while due to bad service but
// then it worked and the panel was glitched super low and weird looking"). Root cause: layout/doc.js load() fetched layout.json ONCE and
// swallowed any error, so the doc stayed {} forever; photo-tv bakePanel() then baked the Precious Memories panel pose from DEFAULTS
// (phone cy -0.01 = mid-screen behind the guitar, default sign spot) and steadyPanel never re-baked, even once layout.json arrived.
// Protects:
// (a) layout/doc.js load() retries layout.json with backoff; after 2 failed fetches the doc ends up with the real phone panel (cy 0.326),
//     fileLoaded() / window.__homeLayoutFileOk / __homeLayoutVer report it; same no-store + ?t= buster URL on the first attempt.
// (b) photo-tv/panel-pose.js steadyPanel(state, lock, liveCam, refReady, bake, ver): bakes once, same ver = no re-bake, new ver = one
//     re-bake; never reads liveCam; old 5-arg call unchanged.
// (c) photo-tv.js place() passes a layout-settled condition (file loaded or gave up, __layoutRuntime.ready, __amp7Home.done) and
//     window.__homeLayoutVer into steadyPanel.
//     Hardened (t626u follow-up): part (c) strips comments (string/regex aware) before its regexes and EXECUTES place() with stubs over 8 window scenarios, so commented-out or syntactically broken code (aeece1b) can no longer pass.
// Exits nonzero on fail. Runs: Node (no browser). Runtime < 1 s.
// Evidence (new check: FAIL before the fix, PASS after):
//   before fix (8bfcc9f): checks/logs/t623u-slow-layout-panel-before.log -> FAIL (exit 1)
//   after fix:            checks/logs/t623u-slow-layout-panel-after.log  -> PASS (exit 0)
//   hardened check: checks/logs/t623u-slow-layout-panel-harden-[aeece1b FAIL | 187058e PASS | 92ef57b FAIL on scenario g only | after PASS].log
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = false;
const report = (ok, msg) => { if (!ok) fail = true; console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); };

// (a) doc.js with a flaky fetch
globalThis.window = globalThis;
globalThis.location = { search: '' };
globalThis.localStorage = { getItem: () => null, setItem() { } };
globalThis.innerWidth = 390; globalThis.innerHeight = 844;
const layoutText = fs.readFileSync(path.join(root, 'layout.json'), 'utf8');
const calls = []; let changes = 0;
globalThis.fetch = async (url, opts) => {
  calls.push({ url: String(url), opts });
  if (calls.length <= 2) throw new TypeError('network down');
  return { ok: true, json: async () => JSON.parse(layoutText) };
};
const D = await import(pathToFileURL(path.join(root, 'layout/doc.js')).href);
D.onChange(() => { changes++; });
try {
  await D.load('http://x/layout.json', { delays: [0, 5, 5, 5, 5], timeout: 1000 });
  if (D.whenSettled) await D.whenSettled();
} catch (e) { report(false, 'doc.load threw: ' + e.message); }
const want = JSON.parse(layoutText).phone.panel.cy;
report(Math.abs(want - 0.326) < 0.001, `layout.json phone panel cy is ~0.326 (${want})`);
report(!!D.active().panel && D.active().panel.cy === want, `after 2 failed fetches + retry, active() has the phone panel cy ${want} (got ${JSON.stringify((D.active().panel || {}).cy)})`);
report(typeof D.fileLoaded === 'function' && D.fileLoaded() === true && window.__homeLayoutFileOk === true, 'fileLoaded() true and window.__homeLayoutFileOk set');
report(calls.length === 3, `fetched 3 times (2 failures + success): ${calls.length}`);
report(calls.length > 0 && /^http:\/\/x\/layout\.json\?t=\d+$/.test(calls[0].url) && !!calls[0].opts && calls[0].opts.cache === 'no-store', 'attempt URL keeps ?t= buster and cache no-store');
report(changes >= 1 && !!window.__homeLayout && !!window.__homeLayout.panel && window.__homeLayout.panel.cy === want, `late success re-applies the layout (onChange fired ${changes}x, window.__homeLayout published)`);
report(typeof window.__homeLayoutVer === 'number' && window.__homeLayoutVer >= 1, `window.__homeLayoutVer bumped (${window.__homeLayoutVer})`);

// (b) steadyPanel with a layout version
const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z, set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; } });
const q4 = (x = 0, y = 0, z = 0, w = 1) => ({ x, y, z, w, set(a, b, c, d) { this.x = a; this.y = b; this.z = c; this.w = d; return this; } });
const mkLock = () => ({ position: v3(), quaternion: q4(), scale: v3(1, 1, 1), visible: true, updateMatrixWorld() { } });
const trapCam = () => new Proxy({ isPerspectiveCamera: true }, { get(t, k) { if (k === 'position' || k === 'quaternion' || k === 'matrixWorld') throw new Error('live camera read: ' + String(k)); return t[k]; } });
const H = await import(pathToFileURL(path.join(root, 'photo-tv/panel-pose.js')).href);
{
  const st = {}, lk = mkLock(); let bakes = 0, pose = 'A', threw = null;
  const bake = () => { bakes++; if (pose === 'A') { lk.position.set(0, -5, -600); lk.scale.set(500, 300, 1); } else { lk.position.set(7, 90, -600); lk.scale.set(480, 280, 1); } };
  const step = (ready, ver) => { try { return H.steadyPanel(st, lk, trapCam(), ready, bake, ver); } catch (e) { threw = e.message; return 'threw'; } };
  step(true, 1);
  report(bakes === 1 && lk.position.y === -5, 'ver 1: baked pose A');
  step(true, 1); step(true, 1);
  report(bakes === 1, `same ver: no re-bake (bakes ${bakes})`);
  pose = 'B'; step(false, 2);
  report(bakes === 1 && lk.position.y === -5, 'ver 2 but layout not ready: keeps pose A, no bake');
  step(true, 2);
  report(bakes === 2 && lk.position.y === 90 && lk.position.x === 7, `ver 2: re-baked once, pose B applied (bakes ${bakes})`);
  step(true, 2);
  report(bakes === 2, 'ver 2 again: no further bake');
  report(!threw, `liveCam never read (${threw || 'ok'})`);
  const st2 = {}, lk2 = mkLock(); let b2 = 0;
  H.steadyPanel(st2, lk2, trapCam(), false, () => { b2++; });
  const r1 = H.steadyPanel(st2, lk2, trapCam(), true, () => { b2++; lk2.position.set(1, 2, 3); });
  H.steadyPanel(st2, lk2, trapCam(), true, () => { b2++; });
  report(b2 === 1 && r1 === 'baked' && lk2.visible === true, '5-arg call (ver undefined) unchanged: hidden until ready, baked once');
}

// (c) photo-tv.js place(): comment-stripped source assertions + real execution
// Strip // and /* */ comments, string-aware ('...', "...", `...`, and regex literals), so commented-out code cannot satisfy a regex.
const stripComments = (code) => {
  let out = '', i = 0, prev = '';   // prev = last significant (non-space, non-comment) char, to tell a regex literal from division
  while (i < code.length) {
    const ch = code[i], nx = code[i + 1];
    if (ch === '/' && nx === '/') { while (i < code.length && code[i] !== '\n') i++; continue; }
    if (ch === '/' && nx === '*') { const e = code.indexOf('*/', i + 2); out += ' '; i = e < 0 ? code.length : e + 2; continue; }
    if (ch === '"' || ch === "'" || ch === '`') {
      let k = i + 1;
      while (k < code.length && code[k] !== ch) { if (code[k] === '\\') k++; k++; }
      out += code.slice(i, k + 1); i = k + 1; prev = ch; continue;
    }
    if (ch === '/' && (prev === '' || '(,=:[!&|?{};+-*%<>~^'.includes(prev))) {
      let k = i + 1, cls = false;
      while (k < code.length && code[k] !== '\n') { const c = code[k]; if (c === '\\') k++; else if (c === '[') cls = true; else if (c === ']') cls = false; else if (c === '/' && !cls) break; k++; }
      k++; while (k < code.length && /[a-z]/i.test(code[k])) k++;
      out += code.slice(i, k); i = k; prev = ')'; continue;
    }
    out += ch; if (!/\s/.test(ch)) prev = ch; i++;
  }
  return out;
};
{
  const t = stripComments("a = 'x // y'; /* cmt */ b = /\\/\\//.test(s); // tail\nc = `//z`; d = 4 / 2; // e");
  report(!/cmt|tail|\/\/ e/.test(t) && t.includes("'x // y'") && t.includes('`//z`') && t.includes('/\\/\\//') && t.includes('4 / 2'), 'stripComments: strips comments, keeps strings / regex literals / division');
}
const src = fs.readFileSync(path.join(root, 'photo-tv/photo-tv.js'), 'utf8');
const pl = src.match(/const place = \([\s\S]*?\n    \};/);
report(!!pl, 'photo-tv.js: place() found');
if (pl) {
  const raw = pl[0], p = stripComments(raw);
  const m = p.match(/steadyPanel\(\s*poseState\s*,\s*lock\s*,\s*c0\s*,([^;]*)\)\s*;/);
  report(!!m, 'place() calls steadyPanel(poseState, lock, c0, ...) (comments stripped)');
  const args = m ? m[1] : '';
  report(/orbitReady/.test(args) && /&&/.test(args), 'steadyPanel readiness arg combines orbitReady with the layout condition');
  report(/__homeLayoutVer/.test(args), 'steadyPanel gets window.__homeLayoutVer as the version arg');
  report(/__layoutRuntime/.test(p) && /__homeLayoutFileOk/.test(p) && /__homeLayoutGaveUp/.test(p) && /__amp7Home/.test(p), 'place() checks layout file loaded / gave up, __layoutRuntime.ready, __amp7Home.done (outside comments)');

  // Execute the RAW source (what the browser parses), with stubs.
  const KEYS = ['__homeLayoutFileOk', '__homeLayoutGaveUp', '__homeLayoutVer', '__layoutRuntime', '__amp7Home'];
  const poseState = { tag: 'poseState' }, lock = { tag: 'lock' }, bakePanel = () => { }, cam = { isPerspectiveCamera: true };
  const rd = { ready: true }, dn = { done: true };
  const scenarios = [
    ['a new doc.js, file loaded', { __homeLayoutFileOk: true, __homeLayoutVer: 1, __layoutRuntime: rd, __amp7Home: dn }, true, 1],
    ['b first fetch failed, retries running (FileOk false)', { __homeLayoutFileOk: false, __homeLayoutVer: 0, __layoutRuntime: rd, __amp7Home: dn }, false, 0],
    ['b2 first fetch failed (FileOk undefined)', { __homeLayoutVer: 0, __layoutRuntime: rd, __amp7Home: dn }, false, 0],
    ['c new doc.js gave up', { __homeLayoutGaveUp: true, __homeLayoutVer: 0, __layoutRuntime: rd, __amp7Home: dn }, true, 0],
    ['d runtime not ready', { __homeLayoutFileOk: true, __homeLayoutVer: 1 }, false, 1],
    ['e orbit centre still easing', { __homeLayoutFileOk: true, __homeLayoutVer: 1, __layoutRuntime: rd, __amp7Home: { done: false } }, false, 1],
    ['f orbit not ready', { __homeLayoutFileOk: true, __homeLayoutVer: 1, __layoutRuntime: rd, __amp7Home: dn }, false, 1, { ok: false, R: 5 }],
    ['g old cached doc.js (mixed-cache guard)', { __layoutRuntime: rd, __amp7Home: dn }, true, 0],
  ];
  let place = null;
  const calls2 = [];
  const steadyPanel = (...a) => { calls2.push(a); };
  const dbg = { homeOrbit: { ok: true, R: 5 } };
  try { place = new Function('dbg', 'poseState', 'lock', 'bakePanel', 'steadyPanel', raw + '\nreturn place;')(dbg, poseState, lock, bakePanel, steadyPanel); }
  catch (e) { report(false, 'place() source does not evaluate: ' + e.message); }
  report(typeof place === 'function', 'place() evaluates to a function');
  if (typeof place === 'function') {
    for (const [name, fields, wantReady, wantVer, orbit] of scenarios) {
      for (const k of KEYS) delete globalThis[k];
      Object.assign(globalThis, fields);
      dbg.homeOrbit = orbit || { ok: true, R: 5 };
      calls2.length = 0;
      let threw = null;
      try { place(null, null, cam); } catch (e) { threw = e.message; }
      const c = calls2[0] || [];
      const okCall = !threw && calls2.length === 1 && c[0] === poseState && c[1] === lock && c[2] === cam && c[4] === bakePanel;
      report(okCall && c[3] === wantReady && c[5] === wantVer,
        'place() scenario ' + name + ': steadyPanel x1 refReady ' + wantReady + ' ver ' + wantVer + ' (got ' + (threw ? 'THROW ' + threw : 'x' + calls2.length + ' refReady ' + c[3] + ' ver ' + c[5]) + ')');
    }
    for (const k of KEYS) delete globalThis[k];
  }
}
console.log(fail ? 'FAIL t623u-slow-layout-panel' : 'PASS t623u-slow-layout-panel');
process.exit(fail ? 1 : 0);
