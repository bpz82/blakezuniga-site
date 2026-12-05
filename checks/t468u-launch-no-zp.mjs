// t468u-launch-no-zp (Blake ask t468u "Make sure the most recent website is live but don't include philosophy"):
// The launch/published tree must not contain Zuniga Philosophy: no apps/zuniga-philosophy/ directory or files,
// no zp-hook.js, and no ?zp=1 hook in index.html or the home/widget sources (widgets.js, widget-ids.js,
// harness.js, sitemap.xml, 404.html). Mentions inside checks/ do not count.
// Optional root: argv[2] or $CHECK_ROOT, else the repo root (parent of checks/).
// Exits nonzero on fail. Runs: Node (no browser). Runtime < 1 s.
// t564u MEASUREMENT CHANGE (Blake OK by name, pt564u 29 Nov 2026 4:05 PM ET): Blake approved the Zuniga Philosophy landing page and its
// home tile on branch preview-zp-landing (t560u), so this check now ALLOWS the page folder zuniga-philosophy/ (not scanned or banned) and the
// home tile. What changed: the blanket word ban on "zuniga-philosophy" in the scanned sources is replaced by a line-level allowance:
//   - widgets.js: only the tile lines `id: 'zuniga-philosophy',`, `iconSrc: 'zuniga-philosophy/icon.svg',`, `href: 'zuniga-philosophy/',`
//     (+ // comment lines), and exactly one tile entry with that id and exactly one with that href;
//   - widget-ids.js: only the ACTIVE list line, containing 'zuniga-philosophy' exactly once (+ // comment lines);
//   - harness.js: only // comment lines (the same-origin relative-href support, validPageHref);
//   - index.html, sitemap.xml, 404.html, chrome.js, chrome.css, layout-runtime.js, layout/index.js: the word stays banned.
// EVERY OTHER assertion is unchanged: no apps/zuniga-philosophy/ legacy app dir, no zp-hook.js file or reference, no ?zp=1, no get('zp') query hook
// in any scanned source. Nothing renamed (id and filename permanent).
// Evidence: original (backup) check on this tree -> checks/logs/t468u-launch-no-zp-t564u-before.log (FAIL); updated -> -t564u-after.log (PASS);
// still-bites scratch runs -> checks/logs/t564u-scratch/ (see logs t468u-launch-no-zp-t564u-bites-*.log).
// Evidence (new check: FAIL before the launch-without-ZP tree, PASS after):
//   before (preview head fe8aea0, has ZP): checks/logs/t468u-launch-no-zp-before.log -> FAIL (exit 1)
//   after  (launch candidate, no ZP):      checks/logs/t468u-launch-no-zp-after.log  -> PASS (exit 0)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

const hookRe = /zp-hook\.js|\?zp=1|get\(\s*['"]zp['"]\s*\)/;
const wordRe = /\bzuniga-philosophy\b/;
// t564u: the only lines where the word zuniga-philosophy may appear (besides // comment lines), per file
const ALLOWED_WORD_LINES = {
  'widgets.js': [/^\s*id: 'zuniga-philosophy',\s*$/, /^\s*iconSrc: 'zuniga-philosophy\/icon\.svg',\s*$/, /^\s*href: 'zuniga-philosophy\/',\s*$/],
  'widget-ids.js': [/^export const ACTIVE = \[[^\]\n]*'zuniga-philosophy'[^\]\n]*\];\s*$/],
  'harness.js': [],
};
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
  const src = fs.readFileSync(p, 'utf8');
  const hit = src.match(hookRe);
  t(`${rel} has no ZP hook`, !hit, hit ? `matched ${hit[0]}` : '');
  // t564u: the word zuniga-philosophy only on the allowed tile/ids lines (or // comments)
  const allowed = ALLOWED_WORD_LINES[rel] || [];
  const badLines = src.split('\n').map((l, i) => [l, i + 1]).filter(([l]) => wordRe.test(l) && !/^\s*\/\//.test(l) && !allowed.some((re) => re.test(l)));
  t(`${rel} names zuniga-philosophy only on the allowed tile/ids lines`, badLines.length === 0, badLines.slice(0, 3).map(([l, n]) => `line ${n}: ${l.trim().slice(0, 80)}`).join(' | '));
  const count = (re) => src.split('\n').filter((l) => re.test(l)).length;
  if (rel === 'widgets.js') {
    t("widgets.js has exactly one tile entry with href ZP_HOME.landingUrl (pt832u: the ZP host landing page, one owner shared/zp-home.js)", count(/^\s*href: ZP_HOME\.landingUrl,\s*$/) === 1 && count(/^\s*sameTab: true,\s*$/) === 1);
    t("widgets.js has exactly one tile entry with id 'zuniga-philosophy'", count(/^\s*id: 'zuniga-philosophy',\s*$/) === 1);
  }
  if (rel === 'widget-ids.js') t("widget-ids.js ACTIVE lists 'zuniga-philosophy' exactly once", (src.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n').match(/'zuniga-philosophy'/g) || []).length === 1 && count(/^export const ACTIVE = /) === 1);
}

console.log(fails ? 'FAIL t468u-launch-no-zp' : 'PASS t468u-launch-no-zp');
process.exit(fails ? 1 : 0);
