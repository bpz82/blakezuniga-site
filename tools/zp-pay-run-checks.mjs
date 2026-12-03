#!/usr/bin/env node
// WB-38 helper (not deployed): run the existing ZP / boundary checks + the WB-38 proofs and save one log per check.
// Usage: node tools/zp-pay-run-checks.mjs <label: before|after> [log dir] [--only name,name] [--out <file> (with one --only name)] [--root <tree dir>]
// Each log starts with the command line, the tree + HEAD and the worktree change count, and ends with "exit <code>".
// Default set is Node only (t640u-zp-adopts-shared runs with --no-browser); the WB-38 proofs make no network call.
// '-browser' entries run only when named with --only (they load three.js from the page's importmap CDN, as those checks were written).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const label = args[0] || 'run';
const dir = args[1] && !args[1].startsWith('--') ? args[1] : '/workspace/website/module-system-notes/build-t640u/zp-pay-notes';
const onlyIx = args.indexOf('--only');
const only = onlyIx >= 0 ? new Set(args[onlyIx + 1].split(',')) : null;
const outIx = args.indexOf('--out'); // --out <file>: write the (single) selected check's log to exactly this path
const outFile = outIx >= 0 ? args[outIx + 1] : null;
const rootIx = args.indexOf('--root'); // --root <dir>: pass a tree root to checks that take one as argv[2] (proof-zp-pay, wb38-*)
const treeRoot = rootIx >= 0 ? args[rootIx + 1] : null;
fs.mkdirSync(dir, { recursive: true });

const git = (...a) => spawnSync('git', ['-C', ROOT, ...a], { encoding: 'utf8' }).stdout.trim();
const rev = git('rev-parse', '--short', 'HEAD');
const dirty = git('status', '--porcelain').split('\n').filter(Boolean).length;

const CHECKS = [
  ['t560u-zp-landing', ['checks/t560u-zp-landing.mjs']],
  ['t619u-zp-one-screen', ['checks/t619u-zp-one-screen.mjs']],
  ['t640u-module-boundaries', ['checks/t640u-module-boundaries.mjs']],
  ['t640u-zp-adopts-shared-nobrowser', ['checks/t640u-zp-adopts-shared.mjs', '--no-browser']],
  ['t640u-zp-adopts-shared-plants', ['checks/t640u-zp-adopts-shared-plants.mjs']],
  ['t640u-zp-harness', ['checks/t640u-zp-harness.mjs']],
  ['t640u-zp-no-blink', ['checks/t640u-zp-no-blink.mjs']],
  ['t640u-zp-orbit-mirror', ['checks/t640u-zp-orbit-mirror.mjs']],
  ['t640u-skin-manifests', ['checks/t640u-skin-manifests.mjs']],
  ['wb38-zp-join-one-screen', ['checks/wb38-zp-join-one-screen.mjs']],
  ['proof-zp-pay', ['checks/proof-zp-pay.mjs']],
  // browser (only with --only; real three from the importmap CDN, as the check was written): (C) pixel rows
  ['t640u-zp-adopts-shared-browser', ['checks/t640u-zp-adopts-shared.mjs']],
  ['zp-pay-pass-browser', ['tools/zp-pay-browser-pass.mjs']],
];

for (let [name, cmd] of CHECKS) {
  if (only ? !only.has(name) : name.endsWith('-browser')) continue;
  const t0 = Date.now();
  if (treeRoot) cmd = name.startsWith('t640u-zp-adopts-shared') ? cmd.concat(['--root', treeRoot]) : cmd.concat(treeRoot);
  const r = spawnSync(process.execPath, cmd, { cwd: ROOT, encoding: 'utf8', timeout: 900000, maxBuffer: 64 << 20 });
  const code = r.status == null ? `signal ${r.signal}` : r.status;
  const body = `$ node ${cmd.join(' ')}  (checks from ${ROOT} at ${rev}; tree root ${treeRoot || ROOT}${treeRoot ? '' : ', worktree changed paths: ' + dirty}; ${label})\n` +
    (r.stdout || '') + (r.stderr || '') + `exit ${code}  (${((Date.now() - t0) / 1000).toFixed(1)} s)\n`;
  const file = outFile || path.join(dir, `${label}-${name}.log`);
  fs.writeFileSync(file, body);
  const last = (r.stdout || '').trim().split('\n').pop();
  console.log(`${name}: exit ${code} | ${last}`);
}
