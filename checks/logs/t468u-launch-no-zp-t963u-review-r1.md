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
session id: 01a25e14-09bd-7020-bbba-192a69b9a572
--------
user
[BOT: WEBSITE] You are the independent reviewer of a converted site check (t963u). Judge the NEW check ONLY against the claims the OLD check made.

RUBRIC
1. List every assertion (claim) the OLD check made: each row / expect / PASS-FAIL condition, as a short numbered list O1, O2, ...
2. For each, answer: is that behavior still caught by the NEW check? yes/no, and name the NEW row (or the plant in the plants log that proves it is caught). A claim is "caught" if breaking the behavior would make the NEW check exit nonzero; the plants log is evidence of that.
3. Decorative values are NOT required: exact hex/px literals retyped from the owning module, comments, log wording, ordering. Do not fail the review for them.
4. New nice-to-have suggestions go under a heading OPTIONAL and never make the review FAIL.
5. Be strict about real behavior: a claim only "caught" by a weaker proxy (a string present, a file exists) when the old one measured the behavior is NOT caught.
6. Round: 1. Your output MUST end with exactly ONE final line, either:
   REVIEW PASS
   or
   REVIEW FAIL: <numbered list of old claims no longer caught, e.g. 1) O3 ... 2) O7 ...>
   Nothing after that line.

=== OLD CHECK (012b430:checks/t468u-launch-no-zp.mjs) ===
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
  const others = widgets.filter((w) => w.id !== 'zuniga-philosophy' && (zpText.test(defText(w)) || (w.href && String(w.href).startsWith(ZP_HOME.origin))));
  t('no other widget mentions ZP (id, title, href, icon, mount code)', others.length === 0, others.map((w) => w.id).join(', '));
}
if (ACTIVE && RETIRED) {
  const zids = ACTIVE.filter((id) => /zuniga-philosophy|zp/i.test(id));
  t("widget-ids: ACTIVE has exactly one ZP id, 'zuniga-philosophy'", zids.length === 1 && zids[0] === 'zuniga-philosophy', zids.join(', ') || 'none');
  t('widget-ids: no ZP id in RETIRED', !RETIRED.some((id) => /zuniga-philosophy|zp/i.test(id)), RETIRED.join(', '));
}
// the rest of each file: cut out the tile function, its import and its list entry (structurally), the remainder must hold no ZP text
const cutTile = (src) => src
  .replace(/^import \{ ZP_HOME \}[^\n]*\n/m, '')
  .replace(/function zunigaPhilosophyWidget\(\) \{[\s\S]*?\n\}\n/, '')
  .replace(/^[ \t]*zunigaPhilosophyWidget\(\),[^\n]*\n/m, '');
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
codex
I’ll compare each old assertion with the new rows and use the plants log to check which regressions it demonstrates.
exec
/bin/bash -lc "rg -n 'zunigaPhilosophyWidget|ZP_HOME|zuniga-philosophy' checks/t845u-allowed-diff.mjs widgets.js widget-ids.js" in /workspace/website/checks-main-b-t963u-wt
 succeeded in 221ms:
widget-ids.js:16:export const ACTIVE = ['contact', 'collaborative-projects', 'vinyl-vault', 'zuniga-philosophy', 'selftest-broken'];
widgets.js:9:import { ZP_HOME } from './shared/zp-home.js';   // t926u: the ZP tile's destination (one owner)
widgets.js:290:function zunigaPhilosophyWidget() {
widgets.js:292:    id: 'zuniga-philosophy',
widgets.js:294:    iconSrc: 'zuniga-philosophy/icon.svg',
widgets.js:295:    href: ZP_HOME.landingUrl,
widgets.js:306:  zunigaPhilosophyWidget(),   // t926u
checks/t845u-allowed-diff.mjs:11:// harness.js (same-tab https link, only when the def says sameTab: true), chrome.css (#flip top = Home / ? top), widgets.js (the ONE 'zuniga-philosophy' tile,
checks/t845u-allowed-diff.mjs:12:// href ZP_HOME.landingUrl, sameTab true) and widget-ids.js (the ONE ACTIVE id) now equal the baseline plus EXACTLY the hunks below (same strictness as before:
checks/t845u-allowed-diff.mjs:27:    ["const CONTACT_ENDPOINT", "import { ZP_HOME } from './shared/zp-home.js';   // t926u: the ZP tile's destination (one owner)\n\nconst CONTACT_ENDPOINT"],
checks/t845u-allowed-diff.mjs:28:    ["export const widgets = [", "// t926u: Zuniga Philosophy tile (Blake OK pt926u): a same-tab link to the ZP landing page on the zp host. mount is unused.\nfunction zunigaPhilosophyWidget() {\n  return {\n    id: 'zuniga-philosophy',\n    title: 'Zuniga Philosophy',\n    iconSrc: 'zuniga-philosophy/icon.svg',\n    href: ZP_HOME.landingUrl,\n    sameTab: true,\n    mount() { /* no in-page popup */ },\n  };\n}\n\nexport const widgets = ["],
checks/t845u-allowed-diff.mjs:29:    ["  vinylVaultWidget(),   // Vinyl Vault (Blake, 23 Nov 2026)\n", "  vinylVaultWidget(),   // Vinyl Vault (Blake, 23 Nov 2026)\n  zunigaPhilosophyWidget(),   // t926u\n"],
checks/t845u-allowed-diff.mjs:32:    ["'vinyl-vault', 'selftest-broken'];", "'vinyl-vault', 'zuniga-philosophy', 'selftest-broken'];"],

codex
1. **O1. `apps/zuniga-philosophy/` is absent, even if empty. Yes.** The `apps/zuniga-philosophy/ absent` row retains the same check.
2. **O2. No `zp-hook.js` file exists in the scanned tree. Yes.** The `no zp-hook.js file` row retains the same traversal and exclusions.
3. **O3. `index.html` has no ZP hook. Yes.** `index.html has no ZP hook`.
4. **O4. `widgets.js` has at most two `zunigaPhilosophyWidget(` occurrences and at most one Zuniga Philosophy title declaration. Yes.** The `widgets.js: the ZP tile function is declared once and listed once, one ZP title` row retains both limits. Plant 1 demonstrates rejection of a duplicate list entry.
5. **O5. `widgets.js` has no duplicate allowed tile hunks or repeated literal tile ID. Yes.** Duplicate imports or function declarations fail `widgets.js importable`. A duplicate list entry fails the function occurrence limit, as in plant 1. Repeated literal IDs fail `widgets.js: tile id typed at most once`.
6. **O6. `widgets.js` has no ZP hook outside the allowed tile changes. No.** The new `widgets.js has no ZP hook` row scans after removing the entire tile function and the entire import and list-entry lines. An added query hook such as `new URLSearchParams(globalThis.location?.search).get('zp')` in executable code appended to the import line is removed before scanning. With the original import comment retained, the old check would still see the added `get('zp')` and fail. The new rows also let the exported tile title change from `Zuniga Philosophy` to `Philosophy`, which the old scan rejected because the changed hunk left the tile ID visible. Plants 2, 3, and 8 confirm that destination, same-tab behavior, and icon changes are still caught. Plant 5 confirms hook detection outside the removed regions.
7. **O7. `widget-ids.js` has at most one allowed ACTIVE hunk and one literal tile ID. Yes.** `widget-ids.js: tile id typed at most once` catches duplicate literals, and `widget-ids: ACTIVE has exactly one ZP id, 'zuniga-philosophy'` checks the exported list.
8. **O8. `widget-ids.js` has no ZP hook outside the allowed ACTIVE entry. Yes.** `widget-ids.js has no ZP hook` scans the remainder, and the ACTIVE and RETIRED rows check the exported lists. Plant 4 demonstrates rejection of an extra ACTIVE ID.
9. **O9. `harness.js` has no ZP hook. Yes.** `harness.js has no ZP hook`, demonstrated by plant 6.
10. **O10. `sitemap.xml` has no ZP hook. Yes.** `sitemap.xml has no ZP hook`.
11. **O11. `404.html` has no ZP hook. Yes.** `404.html has no ZP hook`.
12. **O12. `chrome.js` has no ZP hook. Yes.** `chrome.js has no ZP hook`.
13. **O13. `chrome.css` has no ZP hook. Yes.** `chrome.css has no ZP hook`.
14. **O14. `layout-runtime.js` has no ZP hook. Yes.** `layout-runtime.js has no ZP hook`.
15. **O15. `layout/index.js` has no ZP hook. Yes.** `layout/index.js has no ZP hook`.
16. **O16. No other ZP-named files exist beyond the three allowlisted paths. Yes.** The `no other ZP file` row retains the same traversal and allowlist.
17. **O17. A failed assertion produces a nonzero exit. Yes.** Failed rows still increment `fails`, and the check exits with status 1 when `fails` is nonzero.

REVIEW FAIL: 1) O6 The new check can miss added ZP hooks in removed widget source and changes to the ZP tile title.
