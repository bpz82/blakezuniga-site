// run-log-long.mjs <logName> <checkId> [args...]: runs checks/<checkId>.mjs [args...] with a 330 s limit (browser checks that outrun
// run-log.mjs's 60 s), writes stdout+stderr and the exit code to checks/logs/<logName> and echoes it. (t640u step 9)
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const [logName, id, ...rest] = process.argv.slice(2);
const r = spawnSync(process.execPath, [path.join(dir, id + '.mjs'), ...rest], { encoding: 'utf8', timeout: 330000 });
const out = (r.stdout || '') + (r.stderr || '') + `exit ${r.status}${r.error ? ' ENV ' + r.error.message : ''}\n`;
fs.writeFileSync(path.join(dir, 'logs', logName), out);
process.stdout.write(out);
