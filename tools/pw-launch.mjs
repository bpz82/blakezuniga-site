// tools/pw-launch.mjs (t963u, MAIN line copy of tools/zp-pw-launch.mjs: the name has no "zp" because t468u forbids ZP-named files on this line): the one Playwright loader + Chrome launch for dev tools
// (tools/zp-pay-browser-pass.mjs and tools/zp-stripe-e2e.mjs). Software GL (swiftshader), the same args as checks/t640u-zp-adopts-shared.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const LAUNCH_ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'];

export function loadPlaywright() {
  for (const base of ['/workspace/website/node-checks/', HERE + '/', process.cwd() + '/']) {
    const req = createRequire(base + 'x.js');
    for (const n of ['playwright', 'playwright-core']) { try { return req(n); } catch (_) { } }
  }
  return null;
}

export function browserCandidates() {
  const out = [], pw = path.join(os.homedir(), '.cache', 'ms-playwright');
  try {
    const dirs = fs.readdirSync(pw).sort((a, b) => (+b.split('-').pop() || 0) - (+a.split('-').pop() || 0));
    for (const d of dirs) if (/^chromium-\d+$/.test(d)) out.push(path.join(pw, d, 'chrome-linux64', 'chrome'));
    for (const d of dirs) if (/^chromium_headless_shell-\d+$/.test(d)) out.push(path.join(pw, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
  } catch (_) { }
  out.unshift('/usr/bin/google-chrome', '/usr/bin/chromium');
  return out.filter((p) => fs.existsSync(p));
}

export async function launchBrowser(PW) {
  for (const exe of browserCandidates()) { try { return await PW.chromium.launch({ args: LAUNCH_ARGS, executablePath: exe }); } catch (_) { } }
  return PW.chromium.launch({ args: LAUNCH_ARGS });
}
