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
