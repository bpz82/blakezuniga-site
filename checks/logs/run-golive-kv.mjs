// usage: node checks/logs/run-golive-kv.mjs <outfile>   runs the go-live KV proofs from the repo root, records every exit code
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const outFile = path.resolve(process.argv[2]);
fs.writeFileSync(outFile, '');
const names = ['proof-zp-members-kv', 't779u-zp-chat-log', 't721u-zp-chat', 't737u-zp-chat-semantic', 't737u-zp-chat-poolexempt', 't770u-zp-chat-sage', 't780u-zp-chat-grounded', 'proof-zp-sending', 'proof-zp-notes-page', 't640u-module-boundaries'];
for (const n of names) {
  const f = path.join(root, 'checks', n + '.mjs');
  if (!fs.existsSync(f)) { fs.appendFileSync(outFile, `MISSING ${n}\n`); console.log(`MISSING ${n}`); continue; }
  const r = spawnSync('node', [f], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: 590000 });
  fs.appendFileSync(outFile, `===== ${n}\n${r.stdout || ''}${r.stderr || ''}EXIT ${n} ${r.status}\n`);
  const last = (r.stdout || '').trim().split('\n').filter((l) => /PASS|FAIL/.test(l)).slice(-1)[0] || '';
  console.log(`EXIT ${n} ${r.status}   ${last.slice(0, 150)}`);
}
