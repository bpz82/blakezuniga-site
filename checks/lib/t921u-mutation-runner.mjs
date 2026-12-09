// checks/lib/t921u-mutation-runner.mjs (t921u). NOT a registered check: proves checks/t921u-vault-community.mjs can fail. For each injected bug it copies the files the check
// needs into .vv-notes/mut (overwriting, never deleting), changes ONE thing, runs the check there, and records whether it went red (exit 1) and on which assertion.
// Usage: node checks/lib/t921u-mutation-runner.mjs > checks/logs/t921u-vault-community-mutation.log
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WORK = path.join(ROOT, '.vv-notes/mut');
const COPY = ['shared', 'functions', 'migrations', 'checks/lib', 'checks/t921u-vault-community.mjs', 'apps/vinyl-vault/records.json', 'apps/vinyl-vault/vault-community.js', 'apps/vinyl-vault/vault-api.js'];

const MUTATIONS = [
  ['rating accepts a non-whole score (5.5)', 'shared/vault-community.js', '!Number.isInteger(a.score) || ', ''],
  ['average shown from 2 ratings instead of 3', 'shared/vault-community.js', 'minRatingsForAvg: 3', 'minRatingsForAvg: 2'],
  ['a young account\'s first comment is no longer held', 'shared/vault-community.js', '(?7 = 1 AND NOT EXISTS', '(?7 = 9 AND NOT EXISTS'],
  ['the first-comment hold stops seeing the account\'s own comments in the same instant (check-then-insert style race)', 'shared/vault-community.js', 'NOT EXISTS (SELECT 1 FROM comments WHERE user_id = ?3)', 'NOT EXISTS (SELECT 1 FROM comments WHERE user_id = ?3 AND created_at < ?5)'],
  ['a nameless account may report', 'shared/vault-community.js', "open(a, 'named');   // a name is required", "open(a, 'user');   // a name is required"],
  ['the client dead-ends a nameless signed-in user on a 403', 'apps/vinyl-vault/vault-community.js', "if (!who.signedIn || !who.username) { pending = { type: 'rate'", "if (!who.signedIn) { pending = { type: 'rate'"],
  ['a lone surrogate is no longer made well-formed', 'shared/vault-community.js', 'raw.toWellFormed().replace', 'raw.replace'],
  ['2 reports hide a comment instead of 3', 'shared/vault-community.js', 'reportsToHide: 3', 'reportsToHide: 2'],
  ['moderate no longer checks the owner role', 'shared/vault-community.js', 'if (!isOwner(user)) return fail(403, COPY.forbidden);', ''],
  ['deleteOwn no longer checks the author', 'shared/vault-community.js', 'if (row.user_id !== user.id) return fail(403, COPY.forbidden);', ''],
  ['the blocklist is ignored', 'shared/vault-community.js', "if (BLOCK_RE.test(s)) return 'blocklist';", ''],
  ['auto-hide logs the wrong actor', 'shared/vault-community.js', "'auto', 'auto_hide'", "'system', 'auto_hide'"],
  ['held comments are visible to everybody', 'shared/vault-community.js', "(c.state = 'held' AND (c.user_id = ?2 OR ?3 = 1))", "(c.state = 'held')"],
  ['any string is accepted as a record_key', 'shared/vault-community.js', "typeof k === 'string' && keys.has(k)", "typeof k === 'string'"],
  ['comment limit is 11 an hour instead of 10', 'shared/rate-limit.js', 'commentPerHour: Object.freeze({ limit: 10', 'commentPerHour: Object.freeze({ limit: 11'],
  ['deleteOwn hard-deletes the row', 'shared/vault-community.js', "if (row.state === 'hidden') return res(200, { ok: true, id: a.comment_id, state: 'hidden', already: true });", "await c.db.prepare('DELETE FROM comments WHERE id = ?1').bind(a.comment_id).run();\n    if (row.state === 'hidden') return res(200, { ok: true, id: a.comment_id, state: 'hidden', already: true });"],
  ['the client puts the comment body in through innerHTML', 'apps/vinyl-vault/vault-community.js', "const body = el('p', 'vv-only', c.body);", "const body = el('p', 'vv-only'); body.innerHTML = c.body;"],
  ['the client does not roll back a refused rating', 'apps/vinyl-vault/vault-community.js', 'S.mine = before; paintTop(); say(fail(r));', 'say(fail(r));'],
  ['the migration lets the same person report twice', 'migrations/vault/0002_community.sql', 'UNIQUE (comment_id, reporter_id)', 'UNIQUE (id, reporter_id)'],
  ['mod_log loses its append-only triggers', 'migrations/vault/0002_community.sql', "CREATE TRIGGER mod_log_no_delete BEFORE DELETE ON mod_log BEGIN SELECT RAISE(ABORT, 'mod_log is append-only'); END;", ''],
];

const only = process.argv[2] ? Number(process.argv[2]) : null;
let red = 0, total = 0;
console.log(`t921u-vault-community mutation run: each line injects ONE bug into a fresh copy of the tree and runs checks/t921u-vault-community.mjs there (expected: exit 1)`);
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
  const r = spawnSync(process.execPath, [path.join(WORK, 'checks/t921u-vault-community.mjs')], { encoding: 'utf8', cwd: WORK });
  const firstFail = (r.stdout + r.stderr).split('\n').find((l) => l.startsWith('FAIL ') && !l.startsWith('FAIL t921u')) || (r.status === 1 ? '(crash)' : '');
  const isRed = r.status === 1;
  if (isRed) red++;
  console.log(`${isRed ? 'RED ' : 'GREEN(!)'} mutation ${i + 1}: ${label}  -> exit ${r.status}  first failing: ${firstFail.slice(0, 150)}`);
});
console.log(`${red} of ${total} injected bugs turned the check red`);
process.exit(red === total ? 0 : 1);
