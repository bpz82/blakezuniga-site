// usage: node checks/logs/run-golive-link.mjs <outfile>  (runs the go-live link-origin proofs from the repo root, records every exit code)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = path.resolve(process.argv[2] || 'run-golive-link.log');
const PROOFS = ['proof-zp-golive-link', 'proof-zp-members-kv', 't779u-zp-chat-log', 't721u-zp-chat', 't737u-zp-chat-semantic', 't737u-zp-chat-poolexempt', 't770u-zp-chat-sage', 't780u-zp-chat-grounded', 'proof-zp-pay', 'proof-zp-paytoken', 'proof-zp-email1', 'proof-zp-email2', 'proof-zp-sending', 'proof-zp-signin', 'proof-zp-notes-page', 'proof-zp-accept-gate', 'proof-zp-apply-shell', 'proof-zp-apply-addon', 'proof-zp-members-app', 't640u-module-boundaries'];
let log = '';
const summary = [];
for (const p of PROOFS) {
  const f = path.join(ROOT, 'checks', p + '.mjs');
  if (!fs.existsSync(f)) { log += `MISSING ${p}\n`; summary.push(`MISSING ${p}`); continue; }
  const r = spawnSync('node', [f], { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  log += `===== ${p}\n${r.stdout || ''}${r.stderr || ''}EXIT ${p} ${r.status}\n`;
  const tail = (r.stdout || '').split('\n').filter((l) => /passed|PASS|FAIL .*\d+\s*(failed|\/)/.test(l)).slice(-1)[0] || '';
  summary.push(`EXIT ${p} ${r.status}   ${tail.slice(0, 140)}`);
}
fs.writeFileSync(out, log);
console.log(summary.join('\n'));
