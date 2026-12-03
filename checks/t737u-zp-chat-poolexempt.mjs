#!/usr/bin/env node
// checks/t737u-zp-chat-poolexempt.mjs (t737u fix2) — tools/stage-zp-chat-verify.mjs pool-leak scan exempts ONLY pool questions
// byte-identical to a question in the public shared/zp-chat-calibration-probes.js lists. Offline, fixture notes only.
// T737U_VERIFY=<path> runs the check against another copy of the verify (used for the fail-before log).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const VERIFY = process.argv[2] ? path.resolve(process.argv[2]) : process.env.T737U_VERIFY || path.join(ROOT, 'tools/stage-zp-chat-verify.mjs');
const FIXTURE = path.join(HERE, 'fixtures', 'zp-chat-semantic.fixture.json');
const P = await import(pathToFileURL(path.join(ROOT, 'shared/zp-chat-calibration-probes.js')).href);
const R = await import(pathToFileURL(path.join(ROOT, 'shared/zp-chat-retrieval.js')).href);
let pass = 0;
const failures = [];
const expect = (name, cond, extra = '') => { if (cond) { pass++; console.log(`PASS ${name}`); } else { failures.push(name); console.log(`FAIL ${name} ${extra}`); } };
const sh = (a) => spawnSync(a[0], a.slice(1), { encoding: 'utf8', timeout: 300000 });

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't737u-poolx-'));
const stg = path.join(tmp, 'stage');
const st = sh(['bash', path.join(ROOT, 'tools/stage-zp-chat-preview.sh'), stg, FIXTURE]);
expect('baseline fixture stage exits 0 (verify PASS)', st.status === 0, (st.stdout || '').split('\n').filter((l) => /FAIL/.test(l)).join(' / '));

const LISTED = P.CHECK_QUESTIONS[0].q;                 // read from the public list, never copied
const LISTED_NAMED = P.NAMED_CHECK_QUESTIONS.at(-1).q;
const LISTED_TOPICAL = P.TOPICAL_PROBES.find((q) => q.length >= 20);
const LISTED_OFF = P.OFF_TOPIC_PROBES.find((q) => q.length >= 20);
const NOT_LISTED = 'What do the notes say about zzxq quietly?';
const SUBSTR = `${LISTED} And also zzxq?`;              // contains a listed question, is not equal to one
const poolFile = path.join(stg, 'zp-chat-data', R.DATA_FILES.suggestions);
const siteFile = path.join(stg, 'site', 'planted.html');
const run = (poolQs, siteQs) => {
  fs.writeFileSync(poolFile, JSON.stringify({ pool: poolQs.map((q) => ({ q })) }));
  fs.writeFileSync(siteFile, `<p>${siteQs.join('</p><p>')}</p>`);
  const r = sh(['node', VERIFY, stg]);
  const o = r.stdout || '';
  return { status: r.status, out: o, poolFail: /FAIL \d+ site file\(s\) contain pool questions/.test(o), flagged: /pool question in site\/planted\.html/.test(o) };
};

// (a) one listed + one not listed. Fail-before: both flagged together, so the listed-only rows fail before the fix.
const a = run([LISTED, NOT_LISTED], [LISTED, NOT_LISTED]);
expect('(a) listed + non-listed pool questions both in site/: verify exits 1 with the pool-question FAIL', a.status === 1 && a.poolFail && a.flagged);
const a2 = run([LISTED, LISTED_NAMED, LISTED_TOPICAL, LISTED_OFF], [LISTED, LISTED_NAMED, LISTED_TOPICAL, LISTED_OFF]);
expect('(a) only listed questions (check, named-check, topical, off-topic) in site/: NOT flagged', !a2.poolFail && !a2.flagged);
const a3 = run([LISTED, NOT_LISTED], [LISTED]);
expect('(a) the listed question alone in site/ (non-listed absent): not flagged, verify exits 0', !a3.poolFail && !a3.flagged && a3.status === 0);
const a4 = run([LISTED, NOT_LISTED], [NOT_LISTED]);
expect('(a) the non-listed question alone in site/: flagged, exit 1', a4.poolFail && a4.flagged && a4.status === 1);
// (b) every pool question is absent from site/ or listed -> PASS
const b = run([LISTED, LISTED_NAMED, NOT_LISTED], [LISTED, LISTED_NAMED]);
expect('(b) pool questions all listed-or-absent: verify exits 0, no FAIL line', b.status === 0 && /PASS no pool question \(\d+ checked/.test(b.out) && !/^FAIL/m.test(b.out), b.out.split('\n').filter((l) => /FAIL/.test(l)).join(' / '));
// (c) exact match only
const c = run([SUBSTR], [SUBSTR]);
expect('(c) a pool question that merely CONTAINS a listed question is still flagged (exit 1)', c.poolFail && c.flagged && c.status === 1);
const lower = LISTED.toLowerCase().replace('?', '');
const c3 = run([lower], [lower]);
expect('(c) a case/punctuation variant of a listed question is not exempt (no normalizing)', c3.poolFail && c3.flagged);

fs.rmSync(tmp, { recursive: true, force: true });   // only the temp dir this check created
console.log(failures.length ? `FAIL t737u-zp-chat-poolexempt (${failures.length} failing, ${pass} passing)` : `PASS t737u-zp-chat-poolexempt (${pass} checks)`);
process.exit(failures.length ? 1 : 0);
