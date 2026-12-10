// checks/lib/t947u-s1-run.mjs : runs the four t947u stage-1 checks against a tree and writes one combined log (fail-before / pass-after evidence). Helper, NOT a registered check.
// Usage: node checks/lib/t947u-s1-run.mjs <treeRoot> <logFile> [--skip-accuracy]
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
const [root, logFile] = [process.argv[2], process.argv[3]], skipAcc = process.argv.includes('--skip-accuracy');
const names = ['t947u-capture-contract', 't947u-capture-leak', 't947u-capture-determinism', ...(skipAcc ? [] : ['t947u-capture-accuracy'])];
const out = ['tree: ' + path.resolve(root), 'date: ' + new Date().toISOString().slice(0, 10)]; const codes = {};
for (const n of names) {
  const r = spawnSync(process.execPath, [path.join(root, 'checks', n + '.mjs')], { cwd: root, encoding: 'utf8', timeout: 900000, maxBuffer: 64 * 1024 * 1024 });
  codes[n] = r.status; const body = (r.stdout || '') + (r.stderr || '');
  out.push('', '===== ' + n + ' (exit ' + r.status + ') =====', n === 't947u-capture-accuracy' ? body.split('\n').filter((l) => !/^photo-\d+\.jpg \|/.test(l)).join('\n') + '(every per-sleeve miss line is in checks/logs/t947u-capture-accuracy.log)' : body.trimEnd());
}
out.push('', 'SUMMARY ' + JSON.stringify(codes));
writeFileSync(logFile, out.join('\n') + '\n'); console.log(out.slice(-1)[0]);
