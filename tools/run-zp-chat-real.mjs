// tools/run-zp-chat-real.mjs <checks/name.mjs> (t787u): runs one real-data chat check with the data env baked in (paths only, no secret).
// (Same job as a small shell script with exports; a node wrapper so it runs wherever `node checks/x.mjs` runs.)
// t770u-zp-chat-sage must NOT get ZP_CHAT_DATA_DIR: run it with plain `node checks/t770u-zp-chat-sage.mjs`.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

process.env.ZP_CHAT_DATA_DIR = '/workspace/website/preview-zp-light-chat-t727u/build-t640u/zp-chat-data-t780u';
process.env.T780U_AUDIT = '/workspace/website/preview-zp-light-chat-t727u/build-t640u/audit-t780u/audit-before-85daf1a.json';
const target = process.argv[2];
if (!target) { console.error('usage: run-zp-chat-real.mjs <checks/name.mjs>'); process.exit(2); }
process.argv.splice(1, 2, path.resolve(target));
await import(pathToFileURL(path.resolve(target)).href);
