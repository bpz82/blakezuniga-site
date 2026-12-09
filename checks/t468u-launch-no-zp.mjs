// t468u-launch-no-zp (Blake ask t468u "Make sure the most recent website is live but don't include philosophy"):
// The launch/published tree must not contain Zuniga Philosophy: no apps/zuniga-philosophy/ directory or files,
// no zp-hook.js, and no ?zp=1 hook in index.html or the home/widget sources (widgets.js, widget-ids.js,
// harness.js, sitemap.xml, 404.html). Mentions inside checks/ do not count.
// Optional root: argv[2] or $CHECK_ROOT, else the repo root (parent of checks/).
// Exits nonzero on fail. Runs: Node (no browser). Runtime < 1 s.
// Evidence (new check: FAIL before the launch-without-ZP tree, PASS after):
//   before (preview head fe8aea0, has ZP): checks/logs/t468u-launch-no-zp-before.log -> FAIL (exit 1)
//   after  (launch candidate, no ZP):      checks/logs/t468u-launch-no-zp-after.log  -> PASS (exit 0)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { T845U } from './t845u-allowed-diff.mjs';   // t926u: the one copy of the allowed ZP tile hunks

const checksDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(checksDir, '..'));

let fails = 0;
const t = (name, ok, extra = '') => {
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
};

const zpDir = path.join(root, 'apps', 'zuniga-philosophy');
let zpFiles = [];
if (fs.existsSync(zpDir)) {
  const walk = (d) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, ent.name);
      if (ent.isDirectory()) walk(p);
      else zpFiles.push(path.relative(root, p));
    }
  };
  walk(zpDir);
}
t('apps/zuniga-philosophy/ absent', !fs.existsSync(zpDir) && zpFiles.length === 0,
  zpFiles.length ? `${zpFiles.length} file(s): ${zpFiles.slice(0, 8).join(', ')}${zpFiles.length > 8 ? '…' : ''}` : '');

const hookFiles = [];
const walkHooks = (d, relBase = '') => {
  let ents;
  try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
  for (const ent of ents) {
    if (ent.name === '.git' || ent.name === 'node_modules' || ent.name === 'checks') continue;
    const p = path.join(d, ent.name);
    const rel = relBase ? relBase + '/' + ent.name : ent.name;
    if (ent.isDirectory()) walkHooks(p, rel);
    else if (ent.name === 'zp-hook.js' || ent.name.endsWith('/zp-hook.js')) hookFiles.push(rel);
  }
};
walkHooks(root);
t('no zp-hook.js file', hookFiles.length === 0, hookFiles.join(', '));

// t926u MEASUREMENT CHANGE (Dec 8 2026, Blake OK by name pt926u + t925u): the main site may carry exactly ONE Zuniga Philosophy home tile
// (widgets.js: id 'zuniga-philosophy', href ZP_HOME.landingUrl, sameTab true) and exactly ONE ACTIVE id (widget-ids.js), and exactly the file
// zuniga-philosophy/icon.svg (+ shared/zp-home.js, shared/zp-origin.js). Nothing else: no apps/zuniga-philosophy/, no zp-hook.js, no ?zp=1,
// no other ZP file. Mechanism: in widgets.js / widget-ids.js each allowed hunk (the NEW text in T845U) is reverted to its OLD text (it must be present
// at most once), and the rest of the file must still pass the unchanged no-ZP scan below.
const revertAllowed = (rel, src) => {
  let s = src, n = 0;
  for (const [o, nw] of (T845U[rel] || [])) {
    if (!/zuniga-philosophy|ZP_HOME|sameTab/i.test(nw)) continue;   // only the ZP-tile hunks are allowed to hold ZP text
    const parts = s.split(nw);
    if (parts.length > 2) { n += 99; continue; }
    if (parts.length === 2) { s = parts.join(o); n++; }
  }
  return { s, n };
};
const hookRe = /zp-hook\.js|\bzuniga-philosophy\b|\?zp=1|get\(\s*['"]zp['"]\s*\)/;
const scanList = [
  'index.html', 'widgets.js', 'widget-ids.js', 'harness.js', 'sitemap.xml', '404.html',
  'chrome.js', 'chrome.css', 'layout-runtime.js', 'layout/index.js',
];
for (const rel of scanList) {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) {
    console.log(`skip ${rel} (not present)`);
    continue;
  }
  let src = fs.readFileSync(p, 'utf8');
  if (rel === 'widgets.js' || rel === 'widget-ids.js') {
    const r = revertAllowed(rel, src);
    src = r.s;
    const ids = (fs.readFileSync(p, 'utf8').match(/'zuniga-philosophy'/g) || []).length;
    if (rel === 'widgets.js') {   // the one tile is built by one function (declared once) and listed once
      const orig = fs.readFileSync(p, 'utf8'), calls = (orig.match(/zunigaPhilosophyWidget\s*\(/g) || []).length, titles = (orig.match(/title:\s*['"]Zuniga Philosophy/g) || []).length;
      t('widgets.js: the ZP tile function is declared once and listed once, one ZP title', calls <= 2 && titles <= 1, `calls ${calls}, titles ${titles}`);
    }
    t(`${rel}: at most one allowed ZP tile hunk set, tile id typed once`, r.n < 99 && ids <= 1, `hunks ${r.n}, ids ${ids}`);
  }
  const hit = src.match(hookRe);
  t(`${rel} has no ZP hook`, !hit, hit ? `matched ${hit[0]}` : '');
}

// t926u: the only ZP file outside apps/ and hooks is exactly zuniga-philosophy/icon.svg; shared/ holds only zp-home.js and zp-origin.js.
const zpAny = [];
const walkZp = (d, relBase = '') => {
  let ents;
  try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
  for (const ent of ents) {
    if (ent.name === '.git' || ent.name === 'node_modules' || ent.name === 'checks' || ent.name.startsWith('.t9')) continue;
    const rel = relBase ? relBase + '/' + ent.name : ent.name;
    if (ent.isDirectory()) walkZp(path.join(d, ent.name), rel);
    else if (/zuniga-philosophy|(^|\/)zp[-_.]|\/zp[-_.]/i.test(rel) && !['zuniga-philosophy/icon.svg', 'shared/zp-home.js', 'shared/zp-origin.js'].includes(rel)) zpAny.push(rel);
  }
};
walkZp(root);
t('no other ZP file (only zuniga-philosophy/icon.svg, shared/zp-home.js, shared/zp-origin.js allowed)', zpAny.length === 0, zpAny.slice(0, 8).join(', '));

console.log(fails ? 'FAIL t468u-launch-no-zp' : 'PASS t468u-launch-no-zp');
process.exit(fails ? 1 : 0);
