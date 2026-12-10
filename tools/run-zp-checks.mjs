// tools/run-zp-checks.mjs [name ...] (t787u): runs the ZP proofs + chat checks one after another and prints "<name> exit=<n> | <last PASS/FAIL line>".
// Env baked in for the real-data chat checks only (paths only, no secret): ZP_CHAT_DATA_DIR + T780U_AUDIT (set REAL below). Every other check, including
// t770u-zp-chat-sage, runs WITHOUT ZP_CHAT_DATA_DIR (the stage script would otherwise copy the real pool into a fixture stage).
// Calls no live model. Full outputs are not kept (the last line is the verdict); run a check alone to see its rows.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = '/workspace/website/preview-zp-light-chat-t727u/build-t640u/zp-chat-data-t780u';
const AUDIT = '/workspace/website/preview-zp-light-chat-t727u/build-t640u/audit-t780u/audit-before-85daf1a.json';
const ALL = ['proof-zp-paytoken', 'proof-zp-accept-gate', 'proof-zp-email2', 'proof-zp-email1', 'proof-zp-pay', 'proof-zp-sending', 'proof-zp-apply-addon', 'proof-zp-apply-shell', 'proof-zp-no-price', 'proof-zp-price-owner', 'proof-zp-light', 'proof-zp-light-pay', 'proof-zp-light-chat', 'proof-zp-gold-gif', 't560u-zp-landing', 't619u-zp-one-screen', 't640u-module-boundaries', 't468u-launch-no-zp', 'wb38-zp-join-one-screen', 't721u-zp-chat', 't721u-zp-chat-ui', 't721u-zp-chat-ui-browser', 't721u-zp-chat-realnotes', 't737u-zp-chat-poolexempt', 't737u-zp-chat-real', 't737u-zp-chat-semantic', 't754u-zp-chat-beta', 't754u-zp-chat-eval-tool', 't754u-zp-chat-eval', 't754u-zp-chat-probes', 't756u-zp-chat-exclude', 't759u-zp-chat-tune', 't770u-zp-chat-sage', 't780u-zp-chat-grounded', 'proof-zp-notes-page', 'proof-zp-members-app', 'proof-zp-signin', 't640u-zp-adopts-shared', 't640u-zp-no-blink', 'proof-zp-return-t970u', 't973u-zp-intro-fast'];
// only these get the real-data env; every other check runs without it (the ones that stage a fixture would otherwise copy the real pool in)
const REAL = new Set(['t721u-zp-chat-realnotes', 't737u-zp-chat-poolexempt', 't737u-zp-chat-real', 't754u-zp-chat-eval', 't754u-zp-chat-probes', 't756u-zp-chat-exclude', 't759u-zp-chat-tune', 't780u-zp-chat-grounded']);
const list = process.argv.length > 2 ? process.argv.slice(2) : ALL;
let bad = 0;
for (const name of list) {
  const env = { ...process.env };
  if (REAL.has(name)) { env.ZP_CHAT_DATA_DIR = DATA; env.T780U_AUDIT = AUDIT; } else { delete env.ZP_CHAT_DATA_DIR; delete env.T780U_AUDIT; }
  const r = spawnSync(process.execPath, [path.join(REPO, 'checks', name + '.mjs')], { cwd: REPO, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 900000 });
  const lines = ((r.stdout || '') + (r.stderr || '')).split('\n').filter((l) => /^(PASS|FAIL|SKIP)/.test(l));
  if (r.status !== 0) bad++;
  console.log(`${name} exit=${r.status} | ${(lines[lines.length - 1] || '(no verdict line)').slice(0, 150)}`);
}
console.log(bad ? `${bad} check(s) FAILED` : `all ${list.length} checks exit 0`);
process.exit(bad ? 1 : 0);
