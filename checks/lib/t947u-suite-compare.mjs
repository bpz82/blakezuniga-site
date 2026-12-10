// checks/lib/t947u-suite-compare.mjs : runs every registered Node check (all checks/t*.mjs except the new t947u ones) in two trees and lists the results by name,
// flagging any whose exit code differs. Helper, NOT a registered check. Usage: node checks/lib/t947u-suite-compare.mjs <baseTree> <tipTree> <logFile>
import { spawnSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const [base, tip, logFile] = process.argv.slice(2);
const names = readdirSync(path.join(tip, 'checks')).filter((f) => /^t\d+u-.*\.mjs$/.test(f) && !f.startsWith('t947u-')).sort();
const run = (root, f) => { const t = Date.now(), r = spawnSync(process.execPath, [path.join(root, 'checks', f)], { cwd: root, encoding: 'utf8', timeout: 180000, maxBuffer: 64 * 1024 * 1024 }); return { code: r.status === null ? 'TIMEOUT/ENV' : r.status, ms: Date.now() - t, tail: ((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-1)[0].slice(0, 140) }; };
const lines = ['base: ' + base, 'tip:  ' + tip, 'date: ' + new Date().toISOString().slice(0, 10), '', 'check | base exit | tip exit | changed?'], changed = [], red = [];
for (const f of names) {
  const a = run(base, f), b = run(tip, f); const same = String(a.code) === String(b.code);
  lines.push(f.replace(/\.mjs$/, '') + ' | ' + a.code + ' (' + a.ms + ' ms) | ' + b.code + ' (' + b.ms + ' ms) | ' + (same ? 'same' : 'CHANGED'));
  if (!same) changed.push(f); if (String(b.code) !== '0') red.push(f.replace(/\.mjs$/, '') + ' [tip exit ' + b.code + ': ' + b.tail + ']');
  console.log(f, a.code, b.code, same ? '' : 'CHANGED');
}
lines.push('', 'CHANGED vs base: ' + (changed.length ? changed.join(', ') : 'none'), 'NOT GREEN on the tip: ' + (red.length ? '\n  ' + red.join('\n  ') : 'none'));
writeFileSync(logFile, lines.join('\n') + '\n');
