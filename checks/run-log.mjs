// run-log.mjs <id> <before|after> [args...]: runs checks/<id>.mjs [args...], writes stdout+stderr and the exit code to checks/logs/<id>-<tag>.log
// (t640u step 5: optional args are passed through, e.g. a site root for checks that take one)
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const [id, tag, ...rest] = process.argv.slice(2);
const r = spawnSync(process.execPath, [path.join(dir, id + '.mjs'), ...rest], { encoding: 'utf8', timeout: 60000 });
const out = (r.stdout || '') + (r.stderr || '') + `exit ${r.status}${r.error ? ' ENV ' + r.error.message : ''}\n`;
fs.writeFileSync(path.join(dir, 'logs', `${id}-${tag}.log`), out);
process.stdout.write(out);
