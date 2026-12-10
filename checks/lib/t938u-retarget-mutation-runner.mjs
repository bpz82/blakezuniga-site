// checks/lib/t938u-retarget-mutation-runner.mjs (t938u). NOT a registered check: proves the three RETARGETED t921u checks (vv-motion, vault-community, vault-popup-unchanged) can still fail.
// For each injected bug it copies the files the check needs into .vv-notes/mut-t938 (overwriting, never deleting), changes ONE thing, runs the named check there (git history via GIT_DIR) and
// records whether it went red. A control run (no change) must be green first, else the proof is void.
// Usage: node checks/lib/t938u-retarget-mutation-runner.mjs <vv-motion|vault-community|vault-popup-unchanged>   (log it to checks/logs/t938u-retarget-<name>.log)
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WORK = path.join(ROOT, '.vv-notes/mut-t938');
const COPY = ['apps/vinyl-vault', 'checks/lib', 'shared', 'functions', 'migrations'];
const V = 'apps/vinyl-vault/vinyl-vault.js', C = 'apps/vinyl-vault/vault-community.js', A = 'apps/vinyl-vault/vault-account.js';
const MQ = '@media (min-width:900px) and (min-height:520px){\n  .vv-card{--vv-cov';

const MUTATIONS = {
  'vv-motion': [
    ['an OLD css rule changes (.vv-btn min-height 44px -> 40px)', V, '.vv-btn{display:flex;align-items:center;justify-content:center;min-height:44px;', '.vv-btn{display:flex;align-items:center;justify-content:center;min-height:40px;'],
    ['a NEW rule outside the allow-list is added (.vv-search colour)', V, '.vv-sr{position:absolute;', '.vv-search{color:#fff}\n.vv-sr{position:absolute;'],
    ['a rule for a non-listed selector is added INSIDE the t938u media query (.vv-grid gap)', V, '  .vv-signin{margin:20px 0 10px}\n}', '  .vv-signin{margin:20px 0 10px}\n  .vv-grid{gap:0}\n}'],
    ['the t938u media query is changed (min-width 900 -> 600), so its rules are no longer the allowed ones', V, '@media (min-width:900px) and (min-height:520px){\n  .vv-card{--vv-cov', '@media (min-width:600px) and (min-height:520px){\n  .vv-card{--vv-cov'],
    ['an old rule is deleted (.vv-cell:hover .vv-cover)', V, '.vv-cell:hover .vv-cover{transform:translateY(-2px)}\n', ''],
  ],
  'vault-community': [
    ['a Report button comes back on others\' comments', C, "const acts = [];\n    if (S.owner && c.state !== 'posting') {", "const acts = [];\n    if (!c.mine) acts.push(['Report', 'approve']);\n    if (S.owner && c.state !== 'posting') {"],
    ['a Delete button comes back on own comments', C, "const acts = [];\n    if (S.owner && c.state !== 'posting') {", "const acts = [];\n    if (c.mine) acts.push(['Delete', 'hide']);\n    if (S.owner && c.state !== 'posting') {"],
    ['a comment body is set through innerHTML', C, "row.append(avatar, meta, el('p', 'vv-cm-body', c.body));", "const bp = el('p', 'vv-cm-body'); bp.innerHTML = c.body; row.append(avatar, meta, bp);"],
    ['a refused rating is not rolled back', C, 'S.mine = before; paintTop(); say(failText(r));', 'paintTop(); say(failText(r));'],
    ['the rating block comes first (before the composer) (OUT OF SCOPE: this check does not pin block order; t936u-vv-h10-ui does)', C, 'box.append(comp, note, list, more, rating);', 'box.append(rating, comp, note, list, more);', 'OUT'],
  ],
  'vault-popup-unchanged': [
    ['a service link points elsewhere (href gets a suffix)', V, "a.href = href;", "a.href = href + '?x=1';"],
    ['a service circle is dropped (YouTube never shown)', V, "        items.push(a);\n", "        if (key !== 'youtube') items.push(a);\n"],
    ['the "Not on X" sentence changes (OUT OF SCOPE: the four sampled records have all links, so no sentence is drawn; t936u-vv-h10-ui pins the wording)', V, "' \\u2014 try searching it by name.'));", "' - try searching.'));", 'OUT'],
    ['links lose target=_blank', V, "a.target = '_blank';", "a.target = '';"],
    ['the sign-in control moves above the service row', V, 'card.append(popCov, x, popTitle, popYear, popTrack, btns, spinBtn, acctBtn, fb);', 'card.append(popCov, x, popTitle, popYear, popTrack, acctBtn, btns, spinBtn, fb);'],
    ['an OLD css rule changes (.vv-t font-size 17px -> 18px) (OUT OF SCOPE: this check compares markup, not CSS values; t921u-vv-motion pins old rules)', V, '.vv-t{margin:12px 2px 0;font-size:17px;', '.vv-t{margin:12px 2px 0;font-size:18px;', 'OUT'],
    ['Copy circle is dropped from the row', V, 'items.push(copyBtn, copyStatus);', 'items.push(copyStatus);'],
    ['the community box is placed after the hidden text field instead of before it', V, 'popCard.insertBefore(commBox, fb);', 'popCard.append(commBox);'],
  ],
};

const name = process.argv[2];
const list = MUTATIONS[name];
if (!list) { console.log('usage: <vv-motion|vault-community|vault-popup-unchanged>'); process.exit(2); }
const checkFile = `checks/t921u-${name}.mjs`;
const run = () => spawnSync(process.execPath, [path.join(WORK, checkFile)], { encoding: 'utf8', cwd: WORK, env: { ...process.env, GIT_DIR: path.join(ROOT, '.git') }, timeout: 280000 });
const fresh = () => { mkdirSync(WORK, { recursive: true }); for (const rel of COPY) cpSync(path.join(ROOT, rel), path.join(WORK, rel), { recursive: true, force: true }); cpSync(path.join(ROOT, checkFile), path.join(WORK, checkFile), { force: true }); };

console.log(`t938u retarget proof for ${checkFile}: each line injects ONE bug into a fresh copy of the tree and runs the retargeted check there (expected: exit 1)`);
fresh();
const ctl = run();
console.log(`${ctl.status === 0 ? 'CONTROL green' : 'CONTROL NOT GREEN (!)'} unmutated copy -> exit ${ctl.status}`);
let red = 0, total = 0, void_ = ctl.status !== 0;
list.forEach(([label, file, from, to, scope], i) => {
  total++;
  fresh();
  const p = path.join(WORK, file);
  const src = readFileSync(p, 'utf8');
  const hits = src.split(from).length - 1;
  if (hits !== 1) { console.log(`MUTATION ${i + 1} NOT APPLIED (${hits} matches) ${label}`); void_ = true; return; }
  writeFileSync(p, src.replace(from, () => to));
  const r = run();
  const lines = (r.stdout + r.stderr).split('\n');
  const first = lines.find((l) => /^\s*FAIL\b/.test(l) && !/^\s*FAIL t921u/.test(l)) || (r.status !== 0 ? '(crash / nonzero exit)' : '');
  const isRed = r.status !== 0;
  if (scope === 'OUT') { total--; console.log(`${isRed ? 'RED ' : 'GREEN (as documented)'} mutation ${i + 1}: ${label}  -> exit ${r.status}`); return; }
  if (isRed) red++;
  console.log(`${isRed ? 'RED ' : 'GREEN(!)'} mutation ${i + 1}: ${label}  -> exit ${r.status}  first failing: ${first.slice(0, 170)}`);
});
console.log(`${red} of ${total} in-scope injected bugs turned ${checkFile} red${void_ ? ' (PROOF VOID: control not green or a mutation not applied)' : ''}`);
process.exit(red === total && !void_ ? 0 : 1);
