#!/usr/bin/env node
// t640u step 11 D1 plant runner (checks only, never shipped): copies this tree to a temp dir (the worktree is untouched), applies
// one planted edit at a time (restoring the edited file after each), runs checks/t479u-vv-seo.mjs and checks/t495u-bz-seo-ai.mjs
// on the copy and prints their ok / FAIL lines for the step-11 assertions (index.html INTRO import of ./layout/title.js). Each plant states what must FAIL; the runner sets exit 1
// if an expectation is not met. Log: checks/logs/t479u-t495u-t640u-step11-plants.log
// usage: node checks/t640u-d1-plants-step11.mjs > checks/logs/t479u-t495u-t640u-step11-plants.log
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const W = fs.mkdtempSync(path.join(os.tmpdir(), 't640u-plants-step11-'));
fs.cpSync(SRC, W, { recursive: true, filter: (s) => !s.includes(`${path.sep}node_modules`) && !s.includes(`${path.sep}checks${path.sep}logs`) });
fs.mkdirSync(path.join(W, 'checks', 'logs'), { recursive: true });
console.log(`# ${new Date().toISOString()} t640u step 11 tight INTRO (layout/title.js) D1 plants (WEBSITE t667u). Copy: ${W} (edited files restored per plant). Worktree untouched.`);

const KEYS = /title\.js|signals|harness\.js|amp-chrome\.js|first-paint|script\/link tags|index\.html identical|RESULT|failing\)/;
const runCheck = (c) => {
  const r = spawnSync(process.execPath, [path.join(W, 'checks', c)], { encoding: 'utf8', cwd: W });
  const out = (r.stdout || '') + (r.stderr || '');
  const lines = out.split('\n').filter((l) => KEYS.test(l)).map((l) => '  ' + l.slice(0, 260));
  return { code: r.status, out, lines };
};
const rx = {
  g: /^FAIL g\. first-paint request references/m, fH: /^FAIL f\. harness\.js/m, fA: /^FAIL f\. amp-chrome\.js byte/m,
  D: /^FAIL D\. first-paint script\/link tags/m, DH: /^FAIL D\. harness\.js/m, DA: /^FAIL D\. amp-chrome\.js byte/m,
  idx479: /^FAIL f\. index\.html identical/m, idx495: /^FAIL D\. index\.html identical/m
};
const PRE = '<link rel="modulepreload" href="shared/signals.js">\n', STAGE = '<link rel="modulepreload" href="shared/stage.js">\n';
const IMP = "import { INTRO } from './layout/title.js';", TPRE = '<link rel="modulepreload" href="layout/title.js">\n';
const plants = [
  ['T0. control: copy unmodified (expect only the two index.html identity FAILs)', null, null, { idx479: 1, idx495: 1, g: 0, fH: 0, fA: 0, D: 0, DH: 0, DA: 0 }],
  ['T1. index.html: a second ./layout/title.js import specifier (amp-loader script) (expect t479u g FAIL)', 'index.html',
    (s) => s.replace("import { coarseNow, reducedMotion } from './shared/device.js';", "import { coarseNow, reducedMotion } from './shared/device.js'; import { INTRO as I2 } from './layout/title.js';"), { g: 1 }],
  ['T2. index.html: signals modulepreload removed (signals gate off -> title.js import not excluded; expect t479u g FAIL)', 'index.html', (s) => s.replace(PRE, ''), { g: 1 }],
  ['T3. layout/title.js gains an import (../shared/device.js) (expect t479u g FAIL)', 'layout/title.js', (s) => "import '../shared/device.js';\n" + s, { g: 1 }],
  ['T4. index.html: a layout/title.js modulepreload added after signals.js (expect t479u g FAIL, t495u tags FAIL)', 'index.html', (s) => s.replace(PRE, PRE + TPRE), { g: 1, D: 1 }],
  ['T5. index.html: the INTRO import line duplicated in the guitar script (expect t479u g FAIL)', 'index.html', (s) => s.replace(IMP, IMP + "\nimport { INTRO as INTRO2 } from './layout/title.js';"), { g: 1 }]
];
let bad = 0;
for (const [name, file, mut, expect] of plants) {
  console.log(`=== ${name}`);
  const fp = file ? path.join(W, file) : null, orig = fp ? fs.readFileSync(fp, 'utf8') : null;
  if (fp) { const m = mut(orig); if (m === orig) { console.log('  PLANT NOT APPLIED'); bad++; continue; } fs.writeFileSync(fp, m); }
  const a = runCheck('t479u-vv-seo.mjs'), b = runCheck('t495u-bz-seo-ai.mjs');
  console.log(`--- checks/t479u-vv-seo.mjs exit ${a.code}`); console.log(a.lines.join('\n'));
  console.log(`--- checks/t495u-bz-seo-ai.mjs exit ${b.code}`); console.log(b.lines.join('\n'));
  const all = a.out + '\n' + b.out;
  const miss = Object.entries(expect).filter(([k, v]) => rx[k].test(all) !== !!v).map(([k, v]) => `${k} expected ${v ? 'FAIL' : 'ok'}`);
  console.log(miss.length ? `  EXPECTATION NOT MET: ${miss.join('; ')}` : `  expectation met (${Object.entries(expect).map(([k, v]) => `${k}=${v ? 'FAIL' : 'ok'}`).join(', ')})`);
  if (miss.length) bad++;
  if (fp) fs.writeFileSync(fp, orig);
}
fs.rmSync(W, { recursive: true, force: true });
console.log(bad ? `RESULT ${bad} plant expectation(s) NOT met` : 'RESULT all plant expectations met');
process.exit(bad ? 1 : 0);
