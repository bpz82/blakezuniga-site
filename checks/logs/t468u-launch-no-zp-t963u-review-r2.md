Reading additional input from stdin...
OpenAI Codex v0.166.0
--------
workdir: /workspace/website/checks-main-b-t963u-wt
model: gpt-6.2-sol
provider: openai
approval: never
sandbox: read-only
reasoning effort: none
reasoning summaries: none
session id: 01a25e80-6024-7051-8caa-997de53b5523
--------
user
[BOT: WEBSITE] You are the independent reviewer of a converted site check (t963u). Judge the NEW check ONLY against the claims the OLD check made.

RUBRIC
1. List every assertion (claim) the OLD check made: each row / expect / PASS-FAIL condition, as a short numbered list O1, O2, ...
2. For each, answer: is that behavior still caught by the NEW check? yes/no, and name the NEW row (or the plant in the plants log that proves it is caught). A claim is "caught" if breaking the behavior would make the NEW check exit nonzero; the plants log is evidence of that.
3. Decorative values are NOT required: exact hex/px literals retyped from the owning module, comments, log wording, ordering. Do not fail the review for them.
4. New nice-to-have suggestions go under a heading OPTIONAL and never make the review FAIL.
5. Be strict about real behavior: a claim only "caught" by a weaker proxy (a string present, a file exists) when the old one measured the behavior is NOT caught.
6. Round: 2. Your output MUST end with exactly ONE final line, either:
   REVIEW PASS
   or
   REVIEW FAIL: <numbered list of old claims no longer caught, e.g. 1) O3 ... 2) O7 ...>
   Nothing after that line.

=== OLD CHECK (fb29421:checks/t468u-launch-no-zp.mjs) ===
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

=== NEW CHECK (/workspace/website/checks-main-b-t963u-wt/checks/t468u-launch-no-zp.mjs) ===
// t468u-launch-no-zp (Blake ask t468u "Make sure the most recent website is live but don't include philosophy"):
// The launch/published tree must not contain Zuniga Philosophy: no apps/zuniga-philosophy/ directory or files,
// no zp-hook.js, and no ?zp=1 hook in index.html or the home/widget sources (widgets.js, widget-ids.js,
// harness.js, sitemap.xml, 404.html). Mentions inside checks/ do not count.
// Optional root: argv[2] or $CHECK_ROOT, else the repo root (parent of checks/).
// t963u MEASUREMENT CHANGE: the frozen allowed-diff hunks (T845U text reverted before the scan) -> the real exports: widgets.js (exactly one
//   tile, id 'zuniga-philosophy', href ZP_HOME.landingUrl, sameTab true, no other widget mentioning ZP) and widget-ids.js ACTIVE (that id once, no other ZP id);
//   the rest of the two files must still pass the no-ZP scan (the tile function, its import and its list entry are cut out structurally, not by frozen text).
// Exits nonzero on fail. Runs: Node (no browser). Runtime < 1 s.
// Evidence (new check: FAIL before the launch-without-ZP tree, PASS after):
//   before (preview head fe8aea0, has ZP): checks/logs/t468u-launch-no-zp-before.log -> FAIL (exit 1)
//   after  (launch candidate, no ZP):      checks/logs/t468u-launch-no-zp-after.log  -> PASS (exit 0)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';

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
// no other ZP file. t963u: the tile and the id are asserted as what the modules export; the rest of each file must pass the no-ZP scan.
let widgets = null, ACTIVE = null, RETIRED = null, ZP_HOME = null;
try { ({ widgets } = await import(pathToFileURL(path.join(root, 'widgets.js')).href)); } catch (e) { t('widgets.js importable', false, e.message); }
try { ({ ACTIVE, RETIRED } = await import(pathToFileURL(path.join(root, 'widget-ids.js')).href)); } catch (e) { t('widget-ids.js importable', false, e.message); }
try { ({ ZP_HOME } = await import(pathToFileURL(path.join(root, 'shared/zp-home.js')).href)); } catch (e) { t('shared/zp-home.js importable', false, e.message); }
const zpText = /zuniga[-\s]?philosophy|\bzp\b|zp-hook|ZP_HOME/i;
const defText = (w) => [w.id, w.title, w.href, w.iconSrc, String(w.mount), String(w.unmount)].join('\n');
if (widgets && ZP_HOME) {
  const tiles = widgets.filter((w) => w.id === 'zuniga-philosophy');
  t('widgets: exactly one tile with id zuniga-philosophy', tiles.length === 1, `${tiles.length} tile(s)`);
  const z = tiles[0] || {};
  t('ZP tile href is ZP_HOME.landingUrl', typeof z.href === 'string' && z.href === ZP_HOME.landingUrl, `href ${z.href}, want ${ZP_HOME.landingUrl}`);
  t('ZP tile opens in the same tab (sameTab true)', z.sameTab === true, `sameTab ${z.sameTab}`);
  t('ZP tile icon is the one allowed file zuniga-philosophy/icon.svg and it exists', z.iconSrc === 'zuniga-philosophy/icon.svg' && fs.existsSync(path.join(root, 'zuniga-philosophy/icon.svg')), `iconSrc ${z.iconSrc}`);
  t("ZP tile title is 'Zuniga Philosophy' (the visitor-facing label)", z.title === 'Zuniga Philosophy', `title ${z.title}`);
  const others = widgets.filter((w) => w.id !== 'zuniga-philosophy' && (zpText.test(defText(w)) || (w.href && String(w.href).startsWith(ZP_HOME.origin))));
  t('no other widget mentions ZP (id, title, href, icon, mount code)', others.length === 0, others.map((w) => w.id).join(', '));
}
if (ACTIVE && RETIRED) {
  const zids = ACTIVE.filter((id) => /zuniga-philosophy|zp/i.test(id));
  t("widget-ids: ACTIVE has exactly one ZP id, 'zuniga-philosophy'", zids.length === 1 && zids[0] === 'zuniga-philosophy', zids.join(', ') || 'none');
  t('widget-ids: no ZP id in RETIRED', !RETIRED.some((id) => /zuniga-philosophy|zp/i.test(id)), RETIRED.join(', '));
}
// the rest of each file: cut out the tile function, its import and its list entry (structurally), the remainder must hold no ZP text
// round 2: only the exact allowed tokens are removed (the import STATEMENT, the list ENTRY, the tile's own id and icon property);
// the tile function body, the rest of the import/entry lines and every comment stay in the scanned text, so an added hook there fails.
const cutTile = (src) => src
  .replace(/^import \{ ZP_HOME \} from '\.\/shared\/zp-home\.js';/m, '')
  .replace(/^([ \t]*)zunigaPhilosophyWidget\(\),/m, '$1')
  .replace(/(function zunigaPhilosophyWidget\(\) \{[\s\S]*?)\n[ \t]*id: 'zuniga-philosophy',/, '$1')
  .replace(/(function zunigaPhilosophyWidget\(\) \{[\s\S]*?)\n[ \t]*iconSrc: 'zuniga-philosophy\/icon\.svg',/, '$1');
const cutId = (src) => src.replace(/'zuniga-philosophy',\s*/, '');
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
    src = rel === 'widgets.js' ? cutTile(src) : cutId(src);
    const ids = (fs.readFileSync(p, 'utf8').match(/'zuniga-philosophy'/g) || []).length;
    if (rel === 'widgets.js') {   // the one tile is built by one function (declared once) and listed once
      const orig = fs.readFileSync(p, 'utf8'), calls = (orig.match(/zunigaPhilosophyWidget\s*\(/g) || []).length, titles = (orig.match(/title:\s*['"]Zuniga Philosophy/g) || []).length;
      t('widgets.js: the ZP tile function is declared once and listed once, one ZP title', calls <= 2 && titles <= 1, `calls ${calls}, titles ${titles}`);
    }
    t(`${rel}: tile id typed at most once`, ids <= 1, `ids ${ids}`);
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

=== PLANTS LOG (/workspace/website/checks-main-b-t963u-wt/checks/logs/t468u-launch-no-zp-t963u-plants.log) ===
plant-1: OLD FAIL [FAIL widgets.js: the ZP tile function is declared once and listed once, one ZP title — calls 3, titles 1 | FAIL t468u-launch-no-zp]  ||  NEW FAIL [FAIL widgets: exactly one tile with id zuniga-philosophy — 2 tile(s) | FAIL widgets.js: the ZP tile function is declared once and listed once, one ZP title — 
plant-2: OLD FAIL [FAIL widgets.js has no ZP hook — matched zuniga-philosophy | FAIL t468u-launch-no-zp]  ||  NEW FAIL [FAIL ZP tile href is ZP_HOME.landingUrl — href https://example.com/, want https://zp.blakezuniga.com/zuniga-philosophy/ | FAIL t468u-launch-no-zp]
plant-3: OLD FAIL [FAIL widgets.js has no ZP hook — matched zuniga-philosophy | FAIL t468u-launch-no-zp]  ||  NEW FAIL [FAIL ZP tile opens in the same tab (sameTab true) — sameTab false | FAIL t468u-launch-no-zp]
plant-4: OLD FAIL [FAIL widget-ids.js has no ZP hook — matched zuniga-philosophy | FAIL t468u-launch-no-zp]  ||  NEW FAIL [FAIL widget-ids: ACTIVE has exactly one ZP id, 'zuniga-philosophy' — zuniga-philosophy, zp-extra | FAIL t468u-launch-no-zp]
plant-5: OLD FAIL [FAIL widgets.js has no ZP hook — matched ?zp=1 | FAIL t468u-launch-no-zp]  ||  NEW FAIL [FAIL widgets.js has no ZP hook — matched ?zp=1 | FAIL t468u-launch-no-zp]
plant-6: OLD FAIL [FAIL harness.js has no ZP hook — matched zp-hook.js | FAIL t468u-launch-no-zp]  ||  NEW FAIL [FAIL harness.js has no ZP hook — matched zp-hook.js | FAIL t468u-launch-no-zp]
plant-7: OLD PASS  ||  NEW FAIL [FAIL no other widget mentions ZP (id, title, href, icon, mount code) — zp2 | FAIL t468u-launch-no-zp]
plant-8: OLD FAIL [FAIL widgets.js has no ZP hook — matched zuniga-philosophy | FAIL t468u-launch-no-zp]  ||  NEW FAIL [FAIL ZP tile icon is the one allowed file zuniga-philosophy/icon.svg and it exists — iconSrc zuniga-philosophy/icon2.svg | FAIL t468u-launch-no-zp]
plant-9: OLD FAIL [FAIL widgets.js has no ZP hook — matched zuniga-philosophy | FAIL t468u-launch-no-zp]  ||  NEW PASS
plant-10: OLD FAIL [FAIL widgets.js has no ZP hook — matched zuniga-philosophy | FAIL t468u-launch-no-zp]  ||  NEW PASS

legend: 1 widgets.js list: second zunigaPhilosophyWidget() entry | 2 widgets.js tile href -> https://example.com/ | 3 widgets.js tile sameTab false | 4 widget-ids.js ACTIVE adds 'zp-extra' | 5 widgets.js adds '?zp=1' | 6 harness.js adds zp-hook.js text | 7 widgets.js adds a second tile id zp2 on the zp host | 8 widgets.js tile iconSrc -> icon2.svg (missing) | 9 HARMLESS comment text on the tile comment | 10 HARMLESS whitespace in 'sameTab:   true'
behavior plants 1-8: NEW FAIL all 8. Harmless 9,10: OLD FAIL (frozen T845U hunk text no longer matches), NEW PASS. OLD = git HEAD version run from plant dir as checks/t468u-launch-no-zp-OLD.mjs (imports t845u-allowed-diff.mjs).

=== ROUND 2 (R1/PREV = the version in HEAD before round 2: for t468u the round-1 conversion; for t473u the launch original, because the round-1 t473u conversion was dropped by the rebase; NEW = round-2 file) ===
plant-1: R1/PREV PASS  ||  NEW FAIL(exit 1) [FAIL widgets.js has no ZP hook — matched get('zp') | FAIL t468u-launch-no-zp]
   (widgets.js: hook get(zp) appended to the ZP_HOME import line)
plant-2: R1/PREV PASS  ||  NEW FAIL(exit 1) [FAIL widgets.js has no ZP hook — matched get('zp') | FAIL t468u-launch-no-zp]
   (widgets.js: hook get(zp) inside the ZP tile mount code)
plant-3: R1/PREV PASS  ||  NEW FAIL(exit 1) [FAIL ZP tile title is 'Zuniga Philosophy' (the visitor-facing label) — title Philosophy | FAIL t468u-launch-no-zp]
   (widgets.js: ZP tile title changed)
plant-4: R1/PREV PASS  ||  NEW FAIL(exit 1) [FAIL widgets.js has no ZP hook — matched ?zp=1 | FAIL t468u-launch-no-zp]
   (widgets.js: hook text on the list-entry line)
plant-5: R1/PREV FAIL(exit 1) [FAIL widgets.js has no ZP hook — matched zp-hook.js | FAIL t468u-launch-no-zp]  ||  NEW FAIL(exit 1) [FAIL widgets.js has no ZP hook — matched zp-hook.js | FAIL t468u-launch-no-zp]
   (widgets.js: extra ZP tile property naming zp-hook.js)
plant-6: R1/PREV FAIL(exit 1) [FAIL widgets.js has no ZP hook — matched ?zp=1 | FAIL t468u-launch-no-zp]  ||  NEW FAIL(exit 1) [FAIL widgets.js has no ZP hook — matched ?zp=1 | FAIL t468u-launch-no-zp]
   (widgets.js: HARMLESS-looking? hook text in the tile comment (a real ?zp=1 mention))
plant-7: R1/PREV PASS  ||  NEW PASS
   (widgets.js: HARMLESS comment reword)
codex
I’ll map each old row to the new checks and look for behavior changes the plants don’t cover.
exec
/bin/bash -lc "rg -n -C 5 'zunigaPhilosophyWidget|ZP_HOME|zuniga-philosophy' checks/t845u-allowed-diff.mjs widgets.js widget-ids.js" in /workspace/website/checks-main-b-t963u-wt
 succeeded in 74ms:
widget-ids.js-11-// Ids that may be registered.
widget-ids.js-12-// 'selftest-broken' is TEST-ONLY: it is registered only when the page URL has ?selftest=1.
widget-ids.js-13-// amp12 (Blake t208u): 'photos' added (the Photos module, photos.js)
widget-ids.js-14-// t307u: 'photos' retired (moved to RETIRED), replaced by the 3D photo TV (photo-tv/)
widget-ids.js-15-// Vinyl Vault (Blake, 23 Nov 2026): 'vinyl-vault' added (apps/vinyl-vault/vinyl-vault.js)
widget-ids.js:16:export const ACTIVE = ['contact', 'collaborative-projects', 'vinyl-vault', 'zuniga-philosophy', 'selftest-broken'];
widget-ids.js-17-
widget-ids.js-18-// Ids that were once used and are now retired. Never remove an id from this list.
widget-ids.js-19-export const RETIRED = ['about', 'music', 'videos', 'shop', 'photos'];
--
widgets.js-4- *   { id, title, icon, iconSrc?, mount(el, api), unmount? }
widgets.js-5- * Retired placeholders stay in this file (no deleting) but are not in the
widgets.js-6- * exported `widgets` list, so they do not appear on the home ring.
widgets.js-7- */
widgets.js-8-
widgets.js:9:import { ZP_HOME } from './shared/zp-home.js';   // t926u: the ZP tile's destination (one owner)
widgets.js-10-
widgets.js-11-const CONTACT_ENDPOINT = 'https://thecurltapes.netlify.app/api/bz-contact';
widgets.js-12-const MAILTO_FALLBACK = 'blake@blakezuniga.com';
widgets.js-13-
widgets.js-14-const CONTACT_CSS =
--
widgets.js-287-    },
widgets.js-288-  };
widgets.js-289-}
widgets.js-290-
widgets.js-291-// t926u: Zuniga Philosophy tile (Blake OK pt926u): a same-tab link to the ZP landing page on the zp host. mount is unused.
widgets.js:292:function zunigaPhilosophyWidget() {
widgets.js-293-  return {
widgets.js:294:    id: 'zuniga-philosophy',
widgets.js-295-    title: 'Zuniga Philosophy',
widgets.js:296:    iconSrc: 'zuniga-philosophy/icon.svg',
widgets.js:297:    href: ZP_HOME.landingUrl,
widgets.js-298-    sameTab: true,
widgets.js-299-    mount() { /* no in-page popup */ },
widgets.js-300-  };
widgets.js-301-}
widgets.js-302-
widgets.js-303-export const widgets = [
widgets.js-304-  contactWidget(),
widgets.js-305-  collaborativeProjectsWidget(),
widgets.js-306-  // photosWidget() retired t307u, unhooked, files kept (the 3D photo TV in photo-tv/ replaces it)
widgets.js-307-  vinylVaultWidget(),   // Vinyl Vault (Blake, 23 Nov 2026)
widgets.js:308:  zunigaPhilosophyWidget(),   // t926u
widgets.js-309-
widgets.js-310-];
widgets.js-311-
widgets.js-312-// TEST-ONLY: deliberately broken widget, registered only with ?selftest=1.
widgets.js-313-export const brokenWidget = {
--
checks/t845u-allowed-diff.mjs-6-// what it was before t845u). index.html may differ from the baseline (outside JSON-LD, after the two t495u edits) only by the T845U_INDEX hunks: the v3 intro gate
checks/t845u-allowed-diff.mjs-7-// (word module) + the t857u hunks (self-hosted three: relative imports, no import map, no CDN preconnect; head guard; modulepreload set; boot scheduler).
checks/t845u-allowed-diff.mjs-8-// T857U_TAGS / T857U_REFS enumerate EXACTLY the first-paint tag / reference changes (removed and added, as multisets) that the t857u hunks cause.
checks/t845u-allowed-diff.mjs-9-// The same hunks are the only copy of these values; the three checks import equalsBasePlusT845u(); t479u and t495u also import applyT845uIndex() / T857U_*.
checks/t845u-allowed-diff.mjs-10-// t926u MEASUREMENT CHANGE (Dec 8 2026, Blake OK by name pt926u + t925u): the main site gets the Zuniga Philosophy home tile + the Flip Guitar top fix.
checks/t845u-allowed-diff.mjs:11:// harness.js (same-tab https link, only when the def says sameTab: true), chrome.css (#flip top = Home / ? top), widgets.js (the ONE 'zuniga-philosophy' tile,
checks/t845u-allowed-diff.mjs:12:// href ZP_HOME.landingUrl, sameTab true) and widget-ids.js (the ONE ACTIVE id) now equal the baseline plus EXACTLY the hunks below (same strictness as before:
checks/t845u-allowed-diff.mjs-13-// every OLD occurs once in the baseline, any other byte difference fails). T926U_REFS is the exact first-paint reference delta those hunks cause
checks/t845u-allowed-diff.mjs-14-// (widgets.js imports shared/zp-home.js, which imports shared/zp-origin.js). Still no landing pages / apps / functions / zp-hook / ?zp=1 (t468u).
checks/t845u-allowed-diff.mjs-15-export const T845U = {
checks/t845u-allowed-diff.mjs-16-  'chrome.css': [
checks/t845u-allowed-diff.mjs-17-    ["/* #flip keeps its existing top-right position (no position/top/right set here) */\nbody #flip {\n", "/* #flip: the index.html <style> rule #flip (1,0,0) sets position/right and a top 36px lower than Home; this rule (1,0,1) wins, so Flip lines up with #zg-home / #zg-walk-help-btn (t926u) */\nbody #flip {\n  top: max(16px, env(safe-area-inset-top));\n"],
--
checks/t845u-allowed-diff.mjs-22-    ["iconSrc, href, mount, unmount: unmount || null", "iconSrc, href, sameTab, mount, unmount: unmount || null"],
checks/t845u-allowed-diff.mjs-23-    ["  const { id, title, icon, iconSrc, href } = entry.def;\n  const b = href ? document.createElement('a') : document.createElement('button');\n  if (href) {\n    b.href = href;\n    b.target", "  const { id, title, icon, iconSrc, href, sameTab } = entry.def;\n  const b = href ? document.createElement('a') : document.createElement('button');\n  if (href && sameTab) {\n    b.href = href;\n  } else if (href) {\n    b.href = href;\n    b.target"],
checks/t845u-allowed-diff.mjs-24-    ["    if (entry.def.href) {\n      // Synchronous", "    if (entry.def.href && entry.def.sameTab) {\n      try { window.location.assign(entry.def.href); } catch (_) { /* ignore */ }\n      return;\n    }\n    if (entry.def.href) {\n      // Synchronous"],
checks/t845u-allowed-diff.mjs-25-  ],
checks/t845u-allowed-diff.mjs-26-  'widgets.js': [
checks/t845u-allowed-diff.mjs:27:    ["const CONTACT_ENDPOINT", "import { ZP_HOME } from './shared/zp-home.js';   // t926u: the ZP tile's destination (one owner)\n\nconst CONTACT_ENDPOINT"],
checks/t845u-allowed-diff.mjs:28:    ["export const widgets = [", "// t926u: Zuniga Philosophy tile (Blake OK pt926u): a same-tab link to the ZP landing page on the zp host. mount is unused.\nfunction zunigaPhilosophyWidget() {\n  return {\n    id: 'zuniga-philosophy',\n    title: 'Zuniga Philosophy',\n    iconSrc: 'zuniga-philosophy/icon.svg',\n    href: ZP_HOME.landingUrl,\n    sameTab: true,\n    mount() { /* no in-page popup */ },\n  };\n}\n\nexport const widgets = ["],
checks/t845u-allowed-diff.mjs:29:    ["  vinylVaultWidget(),   // Vinyl Vault (Blake, 23 Nov 2026)\n", "  vinylVaultWidget(),   // Vinyl Vault (Blake, 23 Nov 2026)\n  zunigaPhilosophyWidget(),   // t926u\n"],
checks/t845u-allowed-diff.mjs-30-  ],
checks/t845u-allowed-diff.mjs-31-  'widget-ids.js': [
checks/t845u-allowed-diff.mjs:32:    ["'vinyl-vault', 'selftest-broken'];", "'vinyl-vault', 'zuniga-philosophy', 'selftest-broken'];"],
checks/t845u-allowed-diff.mjs-33-  ],
checks/t845u-allowed-diff.mjs-34-};
checks/t845u-allowed-diff.mjs-35-export const T926U_REFS = { removed: [], added: ["widgets.js:import:./shared/zp-home.js", "shared/zp-home.js:import:./zp-origin.js"] };
checks/t845u-allowed-diff.mjs-36-// index.html: applied to the baseline-derived text the two SEO checks compare against; every OLD must occur exactly once at its turn.
checks/t845u-allowed-diff.mjs-37-export const T845U_INDEX = [

exec
/bin/bash -lc "rg -n 'unmount|def\\.mount|function register' harness.js" in /workspace/website/checks-main-b-t963u-wt
 succeeded in 0ms:
11: * register({ id, title, icon, iconSrc, mount(el, api), unmount() }) -> boolean
25: *   unmount  optional function(), called when the panel closes.
96:  const { id, title, icon, mount, unmount } = def;
116:  if (unmount !== undefined && unmount !== null && typeof unmount !== 'function') {
117:    return reject('unmount must be a function for "' + id + '"');
128:  return { id, title, icon: icon || '', iconSrc, href, sameTab, mount, unmount: unmount || null, wide: def.panel === 'wide', full: def.panel === 'full' };
145:export function register(def) {
510:    const m = def.mount; // detach so `this` is not the harness entry
546:  const un = session.entry.def.unmount;
551:      console.error('[zg] widget "' + session.entry.def.id + '" unmount failed', err);
712:    if (current) closePanel(current); // unmount runs as usual

codex
1. **O1 — `apps/zuniga-philosophy/` is absent, even if empty. Yes.** NEW row `apps/zuniga-philosophy/ absent`.
2. **O2 — No `zp-hook.js` file outside the excluded directories. Yes.** NEW row `no zp-hook.js file`.
3. **O3 — No ZP hook in `index.html` when present. Yes.** NEW row `index.html has no ZP hook`.
4. **O4 — `widgets.js` has at most two `zunigaPhilosophyWidget(` occurrences and one ZP title declaration. Yes.** NEW retains both counts in `widgets.js: the ZP tile function is declared once and listed once, one ZP title`. The first plants batch, plant 1, confirms the duplicate-entry failure.
5. **O5 — `widgets.js` permits at most one copy of each allowed hunk and one single-quoted ZP ID. No.** NEW retains the ID cap in `widgets.js: tile id typed at most once` but drops the duplicate-hunk check. A second copy of the allowed import hunk inside an exported module-source template literal passes NEW because the remaining import text matches no hook pattern.
6. **O6 — No ZP hook in `widgets.js` outside the allowed tile changes. No.** NEW catches the logged href, same-tab, icon, title, and explicit hook mutations. It still passes if the tile factory adds `globalThis.zpLanding = ZP_HOME.landingUrl`. That adds a runtime side effect without changing the checked tile fields or matching the hook regex. OLD fails because the modified factory no longer matches the allowed hunk, leaving the tile’s ZP ID visible to the scan.
7. **O7 — `widget-ids.js` permits at most one copy of its allowed hunk and one single-quoted ZP ID. Yes.** NEW row `widget-ids.js: tile id typed at most once` catches both violations because each copy of the allowed hunk contains that literal.
8. **O8 — No ZP hook in `widget-ids.js` outside the allowed `ACTIVE` change. No.** NEW strips the first matching ID literal wherever it occurs. For example, `export const FEATURED = ['zuniga-philosophy', 'contact'];` plus `FEATURED[0]` in place of the literal in `ACTIVE` passes NEW. OLD flags the ZP reference in the extra exported list.
9. **O9 — No ZP hook in `harness.js` when present. Yes.** NEW row `harness.js has no ZP hook`, confirmed by the first plants batch, plant 6.
10. **O10 — No ZP hook in `sitemap.xml` when present. Yes.** NEW row `sitemap.xml has no ZP hook`.
11. **O11 — No ZP hook in `404.html` when present. Yes.** NEW row `404.html has no ZP hook`.
12. **O12 — No ZP hook in `chrome.js` when present. Yes.** NEW row `chrome.js has no ZP hook`.
13. **O13 — No ZP hook in `chrome.css` when present. Yes.** NEW row `chrome.css has no ZP hook`.
14. **O14 — No ZP hook in `layout-runtime.js` when present. Yes.** NEW row `layout-runtime.js has no ZP hook`.
15. **O15 — No ZP hook in `layout/index.js` when present. Yes.** NEW row `layout/index.js has no ZP hook`.
16. **O16 — No other ZP-named file outside the excluded directories and three allowlisted paths. Yes.** NEW row `no other ZP file` retains the same walk and allowlist.

REVIEW FAIL: 1) O5 Duplicate allowed widgets.js import hunk can pass. 2) O6 Additional ZP tile runtime behavior can pass. 3) O8 A ZP ID in an extra exported list can pass.
