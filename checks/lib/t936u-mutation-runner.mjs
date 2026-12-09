// checks/lib/t936u-mutation-runner.mjs (t936u). NOT a registered check: proves checks/t936u-vv-h10-ui.mjs can fail. For each injected bug it copies the files the check needs into
// .vv-notes/mut-t936 (overwriting, never deleting), changes ONE thing, runs the check there (git history for the fa11c60 diff via GIT_DIR) and records whether it went red.
// Usage: node checks/lib/t936u-mutation-runner.mjs > checks/logs/t936u-mutation.log
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WORK = path.join(ROOT, '.vv-notes/mut-t936');
const COPY = ['apps/vinyl-vault', 'checks/lib', 'checks/t936u-vv-h10-ui.mjs', 'shared', 'functions', 'migrations'];
const V = 'apps/vinyl-vault/vinyl-vault.js', C = 'apps/vinyl-vault/vault-community.js', A = 'apps/vinyl-vault/vault-account.js', I = 'apps/vinyl-vault/vv-icons.js', API = 'apps/vinyl-vault/vault-api.js';

const MUTATIONS = [
  ['circles lose their round shape (border-radius 50% -> 12px)', V, 'min-height:44px;padding:0;border-radius:50%', 'min-height:44px;padding:0;border-radius:12px'],
  ['the circle size is 48px, not 44px', V, '.vv-ico{flex:0 0 44px;width:44px;height:44px;', '.vv-ico{flex:0 0 44px;width:48px;height:48px;'],
  ['the row is not centred', V, 'align-items:center;justify-content:center;gap:8px;margin-top:14px}\n.vv-actions .vv-only', 'align-items:center;justify-content:flex-start;gap:8px;margin-top:14px}\n.vv-actions .vv-only'],
  ['the svg marks lose aria-hidden', I, "viewBox: '0 0 24 24', 'aria-hidden': 'true'", "viewBox: '0 0 24 24'"],
  ['a circle shows its name as visible text', V, "const a = el('a', 'vv-btn vv-ico');", "const a = el('a', 'vv-btn vv-ico', label);"],
  ['service links lose rel=noopener noreferrer', V, "a.rel = 'noopener noreferrer';", "a.rel = '';"],
  ['the "Not on X" sentence changes', V, "' \\u2014 try searching it by name.'));", "' - try searching.'));"],
  ['Copy never says Copied (status words dropped)', V, "copyStatus.textContent = 'Copied';", "copyStatus.textContent = '';"],
  ['Copy never flips back to the copy mark', V, "copyTimer = setTimeout(() => { if (copyBtn) resetCopy(); }, 1800);", 'void 0;'],
  ['a service path string is pasted into vinyl-vault.js', V, "import { icon } from './vv-icons.js';", "import { icon } from './vv-icons.js';\nconst SPOT = 'M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22ZM6.1 10.1a1 1 0 0 1-.5-1.9';"],
  ['the sign-in control moves above the circle row', V, 'card.append(popCov, x, popTitle, popYear, popTrack, btns, spinBtn, acctBtn, fb);', 'card.append(popCov, x, popTitle, popYear, popTrack, acctBtn, btns, spinBtn, fb);'],
  ['the rating block comes first (before the composer)', C, 'box.append(comp, note, list, more, rating);', 'box.append(rating, comp, note, list, more);'],
  ['a Report button comes back on others\' comments', C, "const acts = [];\n    if (S.owner && c.state !== 'posting') {", "const acts = [];\n    if (!c.mine) acts.push(['Report', 'approve']);\n    if (S.owner && c.state !== 'posting') {"],
  ['a Delete button comes back on own comments', C, "const acts = [];\n    if (S.owner && c.state !== 'posting') {", "const acts = [];\n    if (c.mine) acts.push(['Delete', 'hide']);\n    if (S.owner && c.state !== 'posting') {"],
  ['the owner chips show for everyone', C, "if (S.owner && c.state !== 'posting') {", "if (c.state !== 'posting') {"],
  ['a comment body is set through innerHTML', C, "row.append(avatar, meta, el('p', 'vv-cm-body', c.body));", "const bp = el('p', 'vv-cm-body'); bp.innerHTML = c.body; row.append(avatar, meta, bp);"],
  ['the avatar carries a letter', C, "const avatar = el('span', 'vv-cm-avatar');", "const avatar = el('span', 'vv-cm-avatar', c.username[0]);"],
  ['the byline is not stacked (username not in its own element)', C, "meta.append(el('span', 'vv-cm-u', c.username), ' · '", "meta.append(c.username, ' · '"],
  ['a refused rating is not rolled back', C, 'S.mine = before; paintTop(); say(failText(r));', 'paintTop(); say(failText(r));'],
  ['the rating is not optimistic (waits for the server)', C, "S.mine = n; paintTop(); say('');\n    const r = await call('rate'", "say('');\n    const r = await call('rate'"],
  ['a signed-out tap sends the rating anyway', C, "{ const who = account(); if (!who.signedIn || !who.username) { pending = { type: 'rate', score: n }; say(''); askSignIn(); return; } }", ''],
  ['the score bounds are typed in the client (1..10), not the server\'s', C, 'buildSquares(b.scoreMin, b.scoreMax)', 'buildSquares(1, 10)'],
  ['the meter never shows a partial segment', C, 'const f = avg ? Math.max(0, Math.min(1, S.avg - (lo - 1) - i)) : 0;', 'const f = avg ? (S.avg - (lo - 1) - i >= 1 ? 1 : 0) : 0;'],
  ['the "Be the first to rate" words change', C, "return 'Be the first to rate';", "return 'No ratings yet';"],
  ['the area injects a style on every mount (not idempotent)', API, 'if (Array.from(parent.children || []).some((c) => c.id === id)) return;', ''],
  ['the sheet primary button loses its H10 class', A, "const go = el('button', 'vv-btn vv-spin vv-sh-btn vv-sh-primary');", "const go = el('button', 'vv-btn vv-spin vv-sh-btn');"],
  ['the sheet primary radius is 4px, not 10px', A, '.vv-sheet .vv-sh-primary{border-radius:10px;', '.vv-sheet .vv-sh-primary{border-radius:4px;'],
  ['the sheet wording changes ("Save name" -> "Save")', A, "go.textContent = 'Save name';", "go.textContent = 'Save';"],
  ['a server file is touched (shared/vault-community.js)', 'shared/vault-community.js', 'commentMax: 500,', 'commentMax: 500, '],
  ['the report endpoint file is removed from the tree (emptied)', 'functions/api/vault/report.js', 'export', '// gone\nexport'],
];

const only = process.argv[2] ? Number(process.argv[2]) : null;
let red = 0, total = 0;
console.log('t936u mutation run: each line injects ONE bug into a fresh copy of the tree and runs checks/t936u-vv-h10-ui.mjs there (expected: exit 1)');
MUTATIONS.forEach(([label, file, from, to], i) => {
  if (only !== null && only !== i) return;
  total++;
  mkdirSync(WORK, { recursive: true });
  for (const rel of COPY) cpSync(path.join(ROOT, rel), path.join(WORK, rel), { recursive: true, force: true });
  const p = path.join(WORK, file);
  const src = readFileSync(p, 'utf8');
  const hits = src.split(from).length - 1;
  if (hits < 1 || (hits !== 1 && file !== 'functions/api/vault/report.js')) { console.log(`MUTATION ${i + 1} NOT APPLIED (${hits} matches) ${label}`); return; }
  writeFileSync(p, src.replace(from, () => to));
  const r = spawnSync(process.execPath, [path.join(WORK, 'checks/t936u-vv-h10-ui.mjs')], { encoding: 'utf8', cwd: WORK, env: { ...process.env, GIT_DIR: path.join(ROOT, '.git') } });
  const firstFail = (r.stdout + r.stderr).split('\n').find((l) => l.startsWith('FAIL ') && !l.startsWith('FAIL t936u')) || (r.status === 1 ? '(crash)' : '');
  const isRed = r.status === 1;
  if (isRed) red++;
  console.log(`${isRed ? 'RED ' : 'GREEN(!)'} mutation ${i + 1}: ${label}  -> exit ${r.status}  first failing: ${firstFail.slice(0, 150)}`);
});
console.log(`${red} of ${total} injected bugs turned the check red`);
process.exit(red === total ? 0 : 1);
