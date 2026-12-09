// checks/lib/t921u-vv-motion-mutation-runner.mjs (t921u piece 3). NOT a registered check: proves checks/t921u-vv-motion.mjs can fail. For each injected bug it copies the files the check needs
// into .vv-notes/mut-motion (overwriting, never deleting), changes ONE thing, runs the check there (git history for the CSS references via GIT_DIR) and records whether it went red.
// Usage: node checks/lib/t921u-vv-motion-mutation-runner.mjs > checks/logs/t921u-vv-motion-mutation.log
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WORK = path.join(ROOT, '.vv-notes/mut-motion');
const COPY = ['apps/vinyl-vault', 'checks/lib', 'checks/t921u-vv-motion.mjs'];
const M = 'apps/vinyl-vault/vv-motion.js', V = 'apps/vinyl-vault/vinyl-vault.js';

const MUTATIONS = [
  ['startViewTransition is never used (always the FLIP path)', M, "typeof o.doc.startViewTransition === 'function'", 'false'],
  ['the view-transition-name is never cleared after the movement', M, "const clear = () => { try {", 'const clear = () => { return; try {'],
  ['the view-transition-name is the same on every open (not unique)', M, "'vv-m' + (++seq)", "'vv-m' + seq"],
  ['the View Transition overlay blocks input (pointer-events:none dropped)', M, '::view-transition{pointer-events:none}', '::view-transition{}'],
  ['prefers-reduced-motion is ignored', M, 'prefersReduced(o.win) || !o.src', '!o.src'],
  ['the popup waits for the 200 ms FLIP before showing (not usable at once)', M, "o.change();                                   // shown at once", "setTimeout(o.change, 200); (() => 0)();                  // shown at once"],
  ['an off-screen cell still morphs on open', M, "if (!seen && o.dir === 'open') { o.change(); return null; }", ''],
  ['close does not pass taps through while it moves (pointer-events kept)', M, "  pop.style.pointerEvents = 'none';\n  const a = [card.animate(kf.slice()", "  const a = [card.animate(kf.slice()"],
  ['the FLIP close never hides the popup (onfinish dropped)', M, 'a[0].onfinish = end;', ''],
  ['opening pushes TWO history entries', V, "history.pushState({ vvPop: 1 }, ''); pushed = true;", "history.pushState({ vvPop: 1 }, ''); history.pushState({ vvPop: 2 }, ''); pushed = true;"],
  ['Back (popstate) does not close the popup', V, "window.addEventListener('popstate', onPop);", ''],
  ['X / Escape / backdrop leave their history entry behind', V, 'history.back();\n          clearTimeout(backTimer);', 'void 0;\n          clearTimeout(backTimer);'],
  ['focus is not returned to the tapped cell on close', V, "try { if (lastCell) lastCell.focus({ preventScroll: true }); } catch (_) { /* ignore */ }\n      try { if ((scroller", "try { if (0) lastCell.focus({ preventScroll: true }); } catch (_) { /* ignore */ }\n      try { if ((scroller"],
  ['the scroll position is not restored on close', V, 'if ((scroller.scrollTop || 0) !== scrollAt) scroller.scrollTop = scrollAt;', ''],
  ['a popup opened right after a close is killed by the echo of that close (no deferral)', V, 'if (backs > 0) { wantPush = true; return; }', ''],
  ['Discover does not push its history entry', V, "      pushEntry();\n      const v = ++ver;", "      if (!discover) pushEntry();\n      const v = ++ver;"],
  ['the first screen is 13 covers, not 12', V, 'const FIRST_SCREEN = 12;', 'const FIRST_SCREEN = 13;'],
  ['the first screen is not made eager (all lazy)', V, "imgs.get(order[i]).loading = 'eager'", "imgs.get(order[i]).loading = 'lazy'"],
  ['covers decode synchronously', V, "img.decoding = 'async';", "img.decoding = 'sync';"],
  ['the scroll listener stops being passive', V, "scroller.addEventListener('scroll', onScroll, { passive: true });", "scroller.addEventListener('scroll', onScroll);"],
  ['a look rule changes at rest (grid goes to 3 columns)', V, '.vv-grid{display:grid;grid-template-columns:repeat(2,', '.vv-grid{display:grid;grid-template-columns:repeat(3,'],
  ['a look rule is removed (the card shadow)', V, 'box-shadow:0 24px 70px rgba(0,0,0,.7);animation:vv-pop .18s ease both}', 'animation:vv-pop .18s ease both}'],
  ['a new look rule is added on another selector (.vv-cover opacity)', V, '.vv-cell{content-visibility:auto;', '.vv-cover{opacity:.99}.vv-cell{content-visibility:auto;'],
];

const only = process.argv[2] ? Number(process.argv[2]) : null;
let red = 0, total = 0;
console.log('t921u-vv-motion mutation run: each line injects ONE bug into a fresh copy of the tree and runs checks/t921u-vv-motion.mjs there (expected: exit 1)');
MUTATIONS.forEach(([label, file, from, to], i) => {
  if (only !== null && only !== i) return;
  total++;
  mkdirSync(WORK, { recursive: true });
  for (const rel of COPY) cpSync(path.join(ROOT, rel), path.join(WORK, rel), { recursive: true, force: true });
  const p = path.join(WORK, file);
  const src = readFileSync(p, 'utf8');
  const hits = src.split(from).length - 1;
  if (hits !== 1) { console.log(`MUTATION ${i + 1} NOT APPLIED (${hits} matches) ${label}`); return; }
  writeFileSync(p, src.replace(from, () => to));
  const r = spawnSync(process.execPath, [path.join(WORK, 'checks/t921u-vv-motion.mjs')], { encoding: 'utf8', cwd: WORK, env: { ...process.env, GIT_DIR: path.join(ROOT, '.git') } });
  const firstFail = (r.stdout + r.stderr).split('\n').find((l) => l.startsWith('FAIL ') && !l.startsWith('FAIL t921u')) || (r.status === 1 ? '(crash)' : '');
  const isRed = r.status === 1;
  if (isRed) red++;
  console.log(`${isRed ? 'RED ' : 'GREEN(!)'} mutation ${i + 1}: ${label}  -> exit ${r.status}  first failing: ${firstFail.slice(0, 150)}`);
});
console.log(`${red} of ${total} injected bugs turned the check red`);
process.exit(red === total ? 0 : 1);
