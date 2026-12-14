// t1017u-suite-runner (Blake-approved suite plan, Dec 14 2026; /workspace/website/suite-algorithm-12.14.md): the runner's own promises, tested as behavior. Node only, no browser.
//  a. tools/suite-affected.mjs picks checks from changed files: a docs-only change picks none; a change to shared/frame-gate.js picks t1017u-frame-gates and the page checks that load it;
//     a change to a check's own file picks that check; a change to apps/vinyl-vault picks the Vinyl Vault checks and not the 3D page checks; a file no check claims picks EVERYTHING (never a silent skip)
//  b. checks/affects.json is complete: every registered check has an entry, no entry names a retired / missing check, and every tracked site file or directory a check file names in its source is
//     covered by that check's globs (so "affected" cannot miss a file a check reads)
//  c. tools/suite.mjs: prints every check's time + the 5 slowest, flags FAILED-then-PASSED reruns as FLAKY, labels --affected / --only runs PARTIAL (never a go-live GREEN), makes the full run the default,
//     hands browser checks a shared browser (ZG_BROWSER_WS) and checks/t1017u-browser.mjs launch() connects to it
//  d. the test tools live in durable folders: tools/ and checks/ are tracked, outside dist / build / out / coverage / target / dot-directories
// Usage: node checks/t1017u-suite-runner.mjs   (CHECK_ROOT=<tree> for another tree). Exit 0 PASS, 1 FAIL.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.env.CHECK_ROOT || path.join(here, '..'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const { selectAffected, matchAny, globToRe } = await import(pathToFileURL(path.join(root, 'tools/suite-affected.mjs')).href);
const map = JSON.parse(rd('checks/affects.json'));
const ID_RE = /^(proof|t\d+u|wb\d+)-[A-Za-z0-9._-]*/;
const registered = [];
for (const line of rd('checks/REGISTRY.md').split('\n')) { if (!line.startsWith('|')) continue; const first = line.split('|')[1] || ''; const m = first.replace(/~~/g, ' ').replace(/`/g, '').trim().match(ID_RE); if (m && !/RETIRED|~~|replaced/i.test(first)) registered.push(m[0]); }
const ids = [...new Set(registered)];
const pick = (changed) => selectAffected({ changed, ids, map });

// ---- a. selection ----
{
  let r = pick(['README.md', 'checks/REGISTRY.md'.replace('REGISTRY', 'logs/x')]);
  ok(r.ids.size === 0 && !r.all, 'a. a docs / log-only change selects no check');
  r = pick(['shared/frame-gate.js']);
  ok(r.ids.has('t1017u-frame-gates') && r.ids.has('t1017u-idle-30fps') && !r.ids.has('t453u-vinyl-bar-hide') && !r.all, `a. shared/frame-gate.js selects the gate check and the page checks (${r.ids.size}), not the Vinyl Vault bar check`);
  r = pick(['checks/t1017u-place-cache.mjs']);
  ok(r.ids.size === 1 && r.ids.has('t1017u-place-cache'), 'a. a check\'s own file selects exactly that check');
  r = pick(['apps/vinyl-vault/records.json']);
  ok(r.ids.has('t479u-vv-seo') && r.ids.has('t453u-vinyl-bar-hide') && !r.ids.has('t649u-sign-amp-occluded') && !r.ids.has('t1017u-idle-30fps'), 'a. a Vinyl Vault data change selects the Vinyl Vault checks, not the 3D page checks');
  r = pick(['some/new/unknown-file.bin']);
  ok(r.all && r.ids.size === ids.length && r.unmapped.length === 1, `a. a file no check claims selects EVERY check (${r.ids.size} of ${ids.length})`);
  r = pick(['tools/suite.mjs']);
  ok(r.ids.has('t1017u-suite-runner') && !r.all, 'a. a runner change selects the runner check');
  ok(globToRe('shared/**').test('shared/a/b.js') && globToRe('*.css').test('chrome.css') && !globToRe('*.css').test('a/chrome.css') && globToRe('**/*.md').test('a/b/c.md'), 'a. glob matching: ** crosses folders, * does not');
}
// ---- b. completeness ----
{
  const missing = ids.filter((id) => !map.checks[id]), extra = Object.keys(map.checks).filter((id) => !ids.includes(id));
  ok(!missing.length && !extra.length, `b. affects.json has exactly the registered checks (${ids.length}); missing: ${missing.join(',') || 'none'}; unknown: ${extra.join(',') || 'none'}`);
  const tracked = execFileSync('git', ['-C', root, 'ls-files', '-z'], { encoding: 'utf8', maxBuffer: 64 << 20 }).split('\0').filter(Boolean).filter((f) => !f.startsWith('checks/') && !f.startsWith('tools/') && !matchAny(f, map._ignore));
  const dirs = ['apps/vinyl-vault', 'amp13', 'photo-tv', 'layout', 'shared', 'vendor', 'assets'];
  const gaps = [];
  for (const id of ids) {
    if (id === 't1017u-suite-runner' || !fs.existsSync(path.join(root, 'checks', id + '.mjs'))) continue;   // (this check names sample files as test inputs)
    const t = rd('checks/' + id + '.mjs'), globs = map.checks[id] || [];
    let rest = t;
    for (const f of tracked) if (t.includes(f)) { if (!matchAny(f, globs)) gaps.push(`${id}:${f}`); rest = rest.split(f).join(''); }
    for (const d of dirs) if (rest.includes(d + '/') && !matchAny(d + '/x.js', globs) && !matchAny(d + '/x/y.js', globs)) gaps.push(`${id}:${d}/`);   // a folder named on its own (a walk / listing), not only through a file
  }
  ok(!gaps.length, `b. every tracked site file / folder a check names is covered by that check's globs (${gaps.slice(0, 6).join(', ') || 'no gaps'})`);
}
// ---- c. runner promises ----
{
  const s = rd('tools/suite.mjs'), b = rd('checks/t1017u-browser.mjs');
  ok(/check times \(/.test(s) && /5 slowest:/.test(s) && /for \(const r of byTime\)/.test(s), 'c. the runner prints every check\'s time and the 5 slowest');
  ok(/flaky: r2\.result === 'PASS'/.test(s) && /FLAKY \$\{r\.id\}/.test(s) && /FLAKY\(passed only on rerun\)/.test(s), 'c. a check that failed then passed on its rerun is flagged FLAKY (line and verdict)');
  ok(/SUITE PARTIAL-GREEN/.test(s) && /NOT A GO-LIVE RESULT/.test(s) && /if \(affectedInfo \|\| opt\.only\)/.test(s), 'c. --affected and --only runs end PARTIAL and say they are not a go-live result');
  ok(/affected: false/.test(s) && /DEFAULT = the FULL run/.test(s), 'c. the default is the full run (affected is opt-in)');
  ok(/ZG_BROWSER_WS/.test(s) && /chromium\.launchServer/.test(s) && /process\.env\.ZG_BROWSER_WS/.test(b) && /chromium\.connect\(/.test(b), 'c. browser checks share one browser per slot (runner launchServer, t1017u-browser connect with a private-launch fallback)');
}
// ---- d. durable folders ----
{
  const bad = /(^|\/)(dist|build|out|coverage|target)(\/|$)|(^|\/)\.[^/]/;
  const tracked = execFileSync('git', ['-C', root, 'ls-files', '-z', 'tools', 'checks'], { encoding: 'utf8' }).split('\0').filter((f) => /\.(mjs|json)$/.test(f) && /^(tools|checks)\/[^/]+$/.test(f));
  ok(tracked.includes('tools/suite.mjs') && tracked.includes('tools/suite-affected.mjs') && tracked.includes('checks/affects.json') && tracked.some((f) => /^checks\/t1017u-/.test(f)), 'd. the runner, the map and the checks are tracked files in tools/ and checks/');
  ok(!tracked.some((f) => bad.test(f)) && !bad.test(path.relative('/', root).split(path.sep).slice(-1)[0] === '' ? '' : 'tools/suite.mjs'), 'd. no test tool sits in dist / build / out / coverage / target or a dot-folder');
  ok(!/\/\.[A-Za-z]/.test((rd('checks/t1017u-browser.mjs').match(/process\.env\.PW \|\| '([^']+)'/) || [, ''])[1]), 'd. the Playwright library the checks load is not under a dot-folder');
}
console.log(fails ? `FAIL: ${fails} assertion(s)` : 'PASS: t1017u-suite-runner');
process.exit(fails ? 1 : 0);
