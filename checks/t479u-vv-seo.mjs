// t479u-vv-seo (Blake t479u / t482u): Vinyl Vault SEO with ZERO visitor-visible change and ZERO load-time change.
// Every cover gets a descriptive alt (artist, album, year + ONE of six collection-phrase families, rotated by id % 6),
// all 114 covers are in the image sitemap (loc + title + caption), a generated schema.org Collection of MusicAlbum lives in
// apps/vinyl-vault/collection.jsonld (not linked from any page), and index.html gains at most one tiny Collection node linked to #blake.
// Runs: Node (no browser, source / static checks). Runtime < 2 s. Exits nonzero on fail (2 = ENV, e.g. git missing).
// MEASUREMENT METHOD (disclosed):
//   - Baseline = git object ba754ae (live main when t479u started), read with `git show ba754ae:<path>`.
//   - Alts: imports coverAlt() from apps/vinyl-vault/vinyl-vault.js (the same pure function the grid and popup call) and
//     classifies each alt by an independent table of exact family tails kept in THIS file (not imported from the helper).
//   - "No visual change": harness.css, widgets.js, harness.js, chrome.css/js, amp-chrome.css/js, amp-transit.css are byte-identical
//     to baseline; index.html is identical once <script type="application/ld+json"> blocks are removed; vinyl-vault.js is identical
//     to baseline once full-line // comments, the marked t479u helper block and the img/popImg .alt assignment lines are removed.
//   - Sizes: index.html raw bytes and gzip bytes (zlib gzipSync level 6 and level 9) vs baseline. FAIL if gzip delta >= 2048.
//   - First-paint requests: static count of URL references (script src, link href, img src, static/dynamic import specifiers,
//     fetch('...') / new URL('...') literals) in index.html plus every local module it loads through <script src> and static
//     imports (dynamic import() targets are counted but not followed; the vault is only dynamically imported). Before == after.
// Evidence (new check: FAIL before the change, PASS after):
//   before (ba754ae tree + this check only): checks/logs/t479u-vv-seo-before.log -> FAIL (exit 1)
//     produced with the final version of this file run inside `git archive ba754ae` (extracted outside the repo, GIT_DIR set to
//     this repo so the baseline reads still work). An earlier draft was also run on the untouched worktree: FAIL (exit 1).
//   after  (t479u implementation):          checks/logs/t479u-vv-seo-after.log  -> PASS (exit 0)
// MEASUREMENT CHANGE (Blake t495u, Nov 27 2026; same commit as the t495u fix, gate for the new parts: checks/t495u-bz-seo-ai.mjs).
//   t495u intentionally (1) removes the hidden 1px .seo-copy div and its CSS line from index.html (noscript kept),
//   (2) adds ONE <link rel="alternate" type="application/ld+json" href="apps/vinyl-vault/collection.jsonld"> (browsers never
//   download alternate links), (3) changes Person #blake description / sameAs and wraps alumniOf in an OrganizationRole
//   ("former member") around the SAME band node, and (4) gives the tiny Collection node a url. Only the assertions those four
//   edits touch are adjusted, each to accept exactly that edit and nothing else:
//     e. "existing graph unchanged": WebSite, MusicGroup #zuniga, ProfilePage still byte-equal to ba754ae; Person equal outside
//        description / sameAs / alumniOf; alumniOf.alumniOf deep-equal to the ba754ae alumniOf band node; every ba754ae sameAs
//        kept (www no-slash Curl Tapes URL accepted only in its apex slash form). Collection node test unchanged (url allowed).
//     f. "index.html identical outside JSON-LD": the exact .seo-copy CSS line + div are removed from the baseline and the exact
//        alternate link line from the current file before comparing; any other byte change still FAILS.
//     f. "index.html does not reference collection.jsonld": that one exact alternate link is the only allowed reference.
//     g. "first-paint references unchanged": that one link:apps/vinyl-vault/collection.jsonld entry is removed (once) from
//        the after list before comparing; every other reference, the count and the order must still match.
//   Not changed: alts, families, image sitemap, collection.jsonld contents, records.json immutability, byte-identity of
//   harness / widgets / chrome / amp files and vinyl-vault.js, gzip < 2048 B, robots, ZP / editor bans.
//   Evidence: checks/logs/t479u-vv-seo-t495u-base.log (old file, 58d2532 tree: PASS exit 0),
//             checks/logs/t479u-vv-seo-t495u-oldfile-after.log (old file, t495u tree: FAIL exit 1, only the four assertions above),
//             checks/logs/t479u-vv-seo-t495u-after.log (this file, t495u tree: PASS exit 0).
// MEASUREMENT CHANGE (Blake t545u, Nov 28 2026): Vinyl Vault gained record 114, The Edgar Winter
//   Group — They Only Come Out at Night. Catalog size assertions move from 113 to 114 (alts, six
//   family counts, image sitemap = 114 covers + OG, collection.jsonld collectionSize / hasPart).
//   records.json may differ from ba754ae only by appending id 114; records 001–113 stay deep-equal
//   to the ba754ae list (was: byte-identical, delta 0). Strength of the alt / sitemap / collection
//   shape checks is unchanged. Gate for the new album itself: checks/t545u-vv-edgar-winter.mjs.
//   Fail-before on 589a2eb: checks/logs/t479u-vv-seo-t545u-before.log (exit 1).
//   Pass-after: checks/logs/t479u-vv-seo-t545u-after.log (exit 0).
// MEASUREMENT CHANGE (t640u step 1 + 2; Blake t667u re-baseline of the step-1 modulepreload only; Blake t668u photosWidget()
//   deletion; WEBSITE decides under t667u, Claude review pending). Two assertions changed, each tightened to one exact edit:
//     f. widgets.js: byte-identical to ba754ae, OR re-inserting the exact photosWidget() block from `git show 42c407f:widgets.js`
//        (1047 B, sha256 pinned below) at its ba754ae offset gives ba754ae byte for byte. Any other byte (comment, whitespace,
//        code) still FAILS. The "widgets.js does not reference collection.jsonld or the build script" test is unchanged.
//     g. first-paint: the one index:link:shared/assets.js reference is dropped once, only if index.html holds exactly one
//        <link rel="modulepreload" href="shared/assets.js">; an info line now prints the remaining added / removed refs.
//   NOT changed: "index.html identical outside JSON-LD" (still FAILS on this tree, as on 42c407f) and every other assertion.
//   g. tight extension (WEBSITE t667u: direct consequences of approved steps 1 + 2; Claude review pending). Five more refs,
//   each at most once and only under its own gate; the ordered comparison is otherwise unchanged:
//     + index.html:import:./shared/assets.js and layout/doc.js:import:../shared/assets.js: only when the preload exclusion
//       above applied (exactly one assets modulepreload tag). Missing / duplicated tag: NOT excluded.
//     - widgets.js:dynimport:./photos.js and widgets.js:url:photos/photos.json: only when widgets.js is exactly baseline minus
//       photosWidget() (t640uOnlyPhotosWidgetDeleted). Any other widgets.js change: NOT accepted.
//     - photo-tv/boot.js:dynimport:./speed-layout.js: only when boot.js exists and has no import('./speed-layout.js').
//   Any other added / removed / reordered first-paint ref still FAILS.
//   Evidence: checks/logs/t479u-vv-seo-t640u-rebaseline-before.log (old file, exit 1, 3 failing),
//             checks/logs/t479u-vv-seo-t640u-rebaseline-after.log (this file, exit 1, 1 failing: index.html identity only),
//             checks/logs/t479u-t495u-t640u-rebaseline-plants.log (planted edits in a /tmp copy; sections W*, F*, T*).
// MEASUREMENT CHANGE (t640u step 6, D1; WEBSITE decides under Blake t667u, Claude review pending). g. tight extension for the ONE
//   new shared module shared/device.js (no new request beyond it; amp-chrome.js stays byte-identical and does not import it):
//     - index.html:link:shared/device.js dropped once, only if index.html holds exactly one
//       <link rel="modulepreload" href="shared/device.js"> AND the assets.js preload exclusion above applied;
//     - index.html:import:./shared/device.js dropped at most TWICE (one specifier per inline module script: the guitar script and
//       the amp-loader script), only when that device preload exclusion applied. A third specifier, a device import from any other
//       first-paint file, a missing / duplicated preload tag: NOT excluded (FAIL).
//   Every other added / removed / reordered first-paint ref still FAILS. "index.html identical outside JSON-LD" NOT changed (still FAILS).
//   Evidence: checks/logs/t479u-vv-seo-t640u-step6-before.log (old file, step-6 tree: exit 1, 2 failing),
//             checks/logs/t479u-vv-seo-t640u-step6-after.log (this file: exit 1, 1 failing: index.html identity only),
//             checks/logs/t479u-t495u-t640u-step6-plants.log (planted edits in a /tmp copy).
// MEASUREMENT CHANGE (t640u step 7, D1; WEBSITE decides under Blake t667u, Claude review pending). g. tight extension for the ONE
//   new shared module shared/skin.js (amp-chrome.js stays byte-identical):
//     - index.html:link:shared/skin.js dropped once, only if index.html holds exactly one
//       <link rel="modulepreload" href="shared/skin.js"> AND the device.js preload exclusion above applied (skin gate);
//     - under the skin gate, each at most ONCE: index.html:import:./shared/skin.js, index.html:import:./models/guitar.skin.js
//       (data-only manifest; it imports nothing) and shared/skin.js:import:./assets.js (the already-preloaded module).
//   A second specifier, any other new ref (e.g. the manifest importing something), a missing / duplicated skin preload: FAIL.
//   (index.html:import:./shared/assets.js is now absent: index.html no longer imports assets.js directly; its gated drop is a no-op.)
//   Every other added / removed / reordered first-paint ref still FAILS. "index.html identical outside JSON-LD" NOT changed (still FAILS).
//   Evidence: checks/logs/t479u-vv-seo-t640u-step7-before.log (old file, step-7 tree: exit 1, 2 failing),
//             checks/logs/t479u-vv-seo-t640u-step7-after.log (this file: exit 1, 1 failing: index.html identity only),
//             checks/logs/t479u-t495u-t640u-step7-plants.log (planted edits in a /tmp copy).
// MEASUREMENT CHANGE (t640u step 8, D1; WEBSITE decides under Blake t667u, Claude review pending). g. tight extension for the new
//   shared modules shared/orbit.js (+ its dependency shared/math.js, not preloaded; amp-chrome.js stays byte-identical):
//     - index.html:link:shared/orbit.js dropped once, only if index.html holds exactly one
//       <link rel="modulepreload" href="shared/orbit.js"> AND the skin.js preload exclusion above applied (orbit gate);
//     - under the orbit gate, each at most as often as listed: index.html:import:./shared/orbit.js x2 (guitar script + amp-loader
//       script), index.html:import:./shared/math.js x1, shared/orbit.js:import:./math.js x1, layout/title.js:import:../shared/orbit.js
//       x1, layout/camera.js:import:../shared/orbit.js x1.
//   A third orbit specifier, any other new ref (e.g. math.js importing something), a missing / duplicated orbit preload: FAIL.
//   NOT changed: "index.html identical outside JSON-LD" (still FAILS), every other assertion.
//   Evidence: checks/logs/t479u-vv-seo-t640u-step8-before.log (old file, step-8 tree: exit 1, 2 failing),
//             checks/logs/t479u-vv-seo-t640u-step8-after.log (this file: exit 1, 1 failing: index.html identity only),
//             checks/logs/t479u-t495u-t640u-step8-plants.log (planted edits in a /tmp copy).
// MEASUREMENT CHANGE (t640u step 9, D1; WEBSITE decides under Blake t667u, Claude review pending). g. tight extension for the new
//   shared module shared/stage.js (it imports nothing: THREE + postprocessing are handed in as deps; amp-chrome.js stays byte-identical):
//     - index.html:link:shared/stage.js dropped once, only if index.html holds exactly one
//       <link rel="modulepreload" href="shared/stage.js"> AND the orbit.js preload exclusion above applied (stage gate);
//     - under the stage gate, index.html:import:./shared/stage.js at most ONCE (guitar script).
//   A second stage specifier, any ref shared/stage.js gains, a missing / duplicated stage preload: FAIL.
//   NOT changed: "index.html identical outside JSON-LD" (still FAILS), every other assertion.
//   Evidence: checks/logs/t479u-vv-seo-t640u-step9-before.log (old file, step-9 tree: exit 1, 2 failing),
//             checks/logs/t479u-vv-seo-t640u-step9-after.log (this file: exit 1, 1 failing: index.html identity only),
//             checks/logs/t479u-t495u-t640u-step9-plants.log (planted edits in a /tmp copy).
// MEASUREMENT CHANGE (t640u step 10, D1 + Decision 15; WEBSITE decides under Blake t667u, Claude review pending).
//   g. tight extension for the new shared module shared/signals.js (it imports nothing):
//     - index.html:link:shared/signals.js dropped once, only if index.html holds exactly one
//       <link rel="modulepreload" href="shared/signals.js"> AND the stage.js preload exclusion above applied (signals gate);
//     - under the signals gate, each at most ONCE: index.html:import:./shared/signals.js (guitar script alias import),
//       harness.js:import:./shared/signals.js, amp-chrome.js:import:./shared/signals.js (both first-paint module scripts).
//   f. harness.js / amp-chrome.js byte-identity re-pinned tightly: byte-identical, OR exactly baseline + the one
//     `import { setReveal|setMode } from './shared/signals.js';` line at its pinned spot + the one fallback hunk (harness: the
//     5-line try { classList.add('zg-reveal-done') } -> setReveal('done'); amp-chrome.js: dataset.mode = 'show' -> setMode('show')).
//   A second signals specifier, any ref signals.js gains, a missing / duplicated preload, any other byte in harness.js /
//   amp-chrome.js: FAIL. NOT changed: "index.html identical outside JSON-LD" (still FAILS), every other assertion.
//   Evidence: checks/logs/t479u-vv-seo-t640u-step10-before-d1.log (old file, step-10 tree: exit 1, 4 failing),
//             checks/logs/t479u-vv-seo-t640u-step10-after.log (this file: exit 1, 1 failing: index.html identity only),
//             checks/logs/t479u-t495u-t640u-step10-plants.log (planted edits in a /tmp copy).
// MEASUREMENT CHANGE (t640u step 11, D1; Decision 13 intro 1.5 s; WEBSITE decides under Blake t667u, Claude review pending).
//   g. tight extension: index.html:import:./layout/title.js dropped at most ONCE, only under the step-10 signals gate (the guitar
//     script's `import { INTRO } from './layout/title.js'`). layout/title.js is already first-paint via layout/index.js; no new
//     modulepreload. A second title.js specifier anywhere in index.html, any new ref title.js gains, the signals gate off: FAIL.
//   NOT changed: "index.html identical outside JSON-LD" (still FAILS), harness.js / amp-chrome.js pins, every other assertion.
//   Evidence: checks/logs/t479u-vv-seo-t640u-step11-before-d1.log (old file, step-11 tree: exit 1, 2 failing),
//             checks/logs/t479u-vv-seo-t640u-step11-after.log (this file: exit 1, 1 failing: index.html identity only),
//             checks/logs/t479u-t495u-t640u-step11-plants.log (planted edits in a /tmp copy).
// MEASUREMENT CHANGE (t640u step 14, D1; Decision 14 amp avoids the real apps row; WEBSITE decides under Blake t667u, Claude review pending).
//   g. tight extension: index.html:import:./apps-row.js dropped at most ONCE, only under the step-10 signals gate AND only while
//     harness.js:import:./apps-row.js is in the after list (the amp-loader script's `import { GAP, rowLayout } from './apps-row.js'`;
//     apps-row.js is already first-paint via harness.js, same module instance, no new request; no new modulepreload). A second
//     apps-row.js specifier anywhere in index.html, any ref apps-row.js gains, harness.js no longer importing it, the signals gate off: FAIL.
//   NOT changed: "index.html identical outside JSON-LD" (still FAILS), harness.js / amp-chrome.js pins, every other assertion.
//   Evidence: checks/logs/t479u-vv-seo-t640u-step14-before-d1.log (old file, step-14 tree: exit 1, 2 failing),
//             checks/logs/t479u-vv-seo-t640u-step14-after.log (this file: exit 1, 1 failing: index.html identity only),
//             checks/logs/t479u-t495u-t640u-step14-plants.log (planted edits in a /tmp copy).
// t564u MEASUREMENT CHANGE (Blake OK by name, pt564u 29 Nov 2026 4:05 PM ET): Blake approved the Zuniga Philosophy landing page + home tile on
//   branch preview-zp-landing (t560u). Exactly what changed in this check, and why:
//   1. f. byte-identity of harness.css, harness.js, widgets.js, widget-ids.js: the baseline is no longer ba754ae. Each file is now pinned by sha256
//      to its content at preview-zp-landing HEAD 5689f16 (sha256 of `git show 5689f16:<file>`, computed with node; the working files were
//      verified unmodified vs HEAD with git diff first). Same strength: any single changed byte still fails. The other six files in that list
//      (chrome.css/js, amp-chrome.css/js, amp-transit.css, layout-runtime.js) stay byte-identical to ba754ae.
//   2. g. first-paint request references: the new harness.js imports './apps-row.js' (t560u row maths, pure). That ONE extra reference
//      ('harness.js:import:./apps-row.js') is excluded from the after list once, exactly like the t495u alternate link; any other new reference still fails.
//   3. i. banned-files list: the folder zuniga-philosophy/ is now allowed (the page). zp-hook.js, layout-editor, editor/ and photo-manager stay banned;
//      apps/zuniga-philosophy/ (legacy app dir) stays banned; the ?zp=1 / ?edit=1 hook ban in index.html is unchanged.
//   EVERY OTHER assertion is unchanged (VV alt text, sitemap, collection.jsonld, JSON-LD graph, no hidden text, records, sizes, robots, ...).
//   Evidence: original check on this tree -> checks/logs/t479u-vv-seo-t564u-before.log (FAIL); updated -> checks/logs/t479u-vv-seo-t564u-after.log (PASS);
//   still-bites scratch runs: checks/logs/t479u-vv-seo-t564u-bites-*.log (scratch trees under checks/logs/t564u-scratch/).
// t677u SF-7 MEASUREMENT CHANGE (Blake t677u 7:57 PM ET Dec 1 2026, Claude review pending): after the local rebase of a copy of
//   preview-zp-landing onto t640u-build (dc27357) as preview-zp-landing-t640u (official preview-zp-landing left at 4de7c3a).
//   f. harness.css and widget-ids.js stay pinned by sha256 to 5689f16 (unchanged). harness.js passes iff it is 5689f16, or 5689f16
//   plus the two t640u step-10 signals hunks. widgets.js passes iff it is 5689f16, or 5689f16 minus the pinned photosWidget() block.
//   The photosWidget first-paint gate uses the 5689f16 widgets.js baseline. Every other assertion unchanged (index.html identity still FAILS).
//   Evidence: checks/logs/t479u-vv-seo-t677u-rebase-before-repin.log (old pins, exit 1, 6 failing),
//             checks/logs/t479u-vv-seo-t677u-rebase-after-repin.log (this file: exit 1, 1 failing: index.html identity only).
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import path from 'node:path';

const BASE = 'ba754aea4f2ba7b85faf1e527056f2d8336a3121';
const SITE = 'https://blakezuniga.com/';
const VAULT = SITE + 'apps/vinyl-vault/';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => readFileSync(path.join(root, p), 'utf8');
const rdOpt = (p) => (existsSync(path.join(root, p)) ? rd(p) : null);
let fails = 0;
const t = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const info = (s) => console.log(`     ${s}`);
const baseCache = new Map();
function base(p) {
  if (baseCache.has(p)) return baseCache.get(p);
  let v;
  try { v = execFileSync('git', ['-C', root, 'show', `${BASE}:${p}`], { encoding: 'buffer', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); }
  catch (_) { v = null; }
  baseCache.set(p, v);
  return v;
}
if (!base('index.html')) { console.log(`ENV cannot read baseline ${BASE} with git`); process.exit(2); }

// ---------- the six families: exact tails (independent of the helper) ----------
const TAILS = [
  ["part of Blake Zuniga's collection", "from Blake Zuniga's record collection"],
  ["in Blake Z Music's record collection", 'from the Blake Z Music vinyl collection'],
  ["from Zuniga's vinyl collection", "in Zuniga's record collection"],
  ['from the Zuniga Music vinyl vault', 'in the Zuniga Music record collection'],
  ["part of guitarist Blake Zuniga's collection", 'from the vinyl collection behind the Blake Zuniga guitar sound'],
  ['from the folk blues vinyl vault of Blake Zuniga', 'in the folk blues record collection of Blake Zuniga'],
];
const PHRASE = [/Blake Zuniga/, /Blake Z Music/, /Zuniga/, /Zuniga Music/, /Blake Zuniga guitar|guitarist Blake Zuniga/, /folk blues/];
// markers that only their own family may use (anti-stacking)
const EXCLUSIVE = [[1, /Blake Z Music/i], [3, /Zuniga Music/i], [4, /guitar/i], [5, /folk blues|blues folk/i]];
const famOfId = (id) => { const n = parseInt(id, 10); return Number.isFinite(n) ? n % 6 : -1; };
const head = (r) => `${r.artist} – ${r.album} (${r.year})`;
// returns family index of the alt (or -1), requiring: fixed head, exactly one known tail, no foreign exclusive marker in the tail
function classify(r, text, prefix) {
  const start = prefix + ', ';
  if (!text.startsWith(start)) return -1;
  const tail = text.slice(start.length);
  const hits = [];
  TAILS.forEach((ts, f) => { if (ts.includes(tail)) hits.push(f); });
  if (hits.length !== 1) return -1;
  const f = hits[0];
  if (!PHRASE[f].test(tail)) return -1;
  for (const [g, re] of EXCLUSIVE) if (g !== f && re.test(tail)) return -1;
  return f;
}

const records = JSON.parse(rd('apps/vinyl-vault/records.json'));
const N = 114; // t545u MEASUREMENT CHANGE: catalog gained They Only Come Out at Night
t('records.json has 114 records', Array.isArray(records) && records.length === N, `${records.length}`);

// ---------- a/b/c: alts ----------
const vvPath = 'apps/vinyl-vault/vinyl-vault.js';
const vv = rd(vvPath);
let coverAlt = null;
try {
  const mod = await import(pathToFileURL(path.join(root, vvPath)).href);
  coverAlt = typeof mod.coverAlt === 'function' ? mod.coverAlt : null;
} catch (e) { info('import vinyl-vault.js failed: ' + e.message); }
t('a. vinyl-vault.js exports pure coverAlt(record)', !!coverAlt);
const counts = [0, 0, 0, 0, 0, 0];
let altOk = 0, altBad = [];
const alts = new Map();
for (const r of records) {
  // runtime shape (parseRecords): id is a String, year an integer
  let alt = '';
  try { alt = coverAlt ? coverAlt({ id: String(r.id), artist: r.artist.trim(), album: r.album.trim(), year: r.year }) : ''; } catch (_) { alt = ''; }
  alts.set(r.id, alt);
  const has = !!alt && alt.includes(r.artist) && alt.includes(r.album) && alt.includes(String(r.year));
  const f = alt ? classify(r, alt, head(r) + ' vinyl record cover') : -1;
  if (has && f >= 0 && f === famOfId(r.id)) { altOk++; counts[f]++; } else altBad.push(r.id);
}
t('a. all 114 records get a non-empty alt', records.every((r) => alts.get(r.id)), `${[...alts.values()].filter(Boolean).length}/${N}`);
t('b. every alt has artist, album, year and exactly one family (= id % 6)', altOk === N, altBad.length ? 'bad ids: ' + altBad.slice(0, 10).join(',') : `${N}/${N}`);
info('family counts [Blake Zuniga, Blake Z Music, Zuniga, Zuniga Music, Blake Zuniga guitar, folk blues] = ' + JSON.stringify(counts));
t('c. six families equal (max - min <= 1)', Math.max(...counts) - Math.min(...counts) <= 1 && counts.reduce((a, b) => a + b, 0) === N);
const alt002 = alts.get('002');
if (alt002) info('example 002: ' + alt002);

// wiring: grid + popup use the helper, no empty alts left
t('a. grid img.alt = coverAlt(r)', /\n\s*img\.alt = coverAlt\(r\);/.test(vv));
t('a. show() sets popImg.alt = coverAlt(r)', (() => {
  const i = vv.indexOf('function show(');
  const j = i >= 0 ? vv.indexOf('\n    }\n', i) : -1;
  return i >= 0 && j > i && /popImg\.alt = coverAlt\(r\);/.test(vv.slice(i, j));
})());
t("a. no empty alt assignments left (.alt = '')", !/\.alt\s*=\s*(''|""|``)/.test(vv));
t('a. no other alt wording left', (vv.match(/\.alt\s*=/g) || []).length === 2, `${(vv.match(/\.alt\s*=/g) || []).length} assignments`);

// ---------- d: image sitemap ----------
const sm = rd('sitemap.xml');
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
t('d. sitemap.xml: no bare & (well-formed entities)', !/&(?!amp;|lt;|gt;|quot;|apos;)/.test(sm));
t('d. sitemap.xml declares the image namespace', sm.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));
const urls = [...sm.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
const home = urls.find((u) => (u.match(/<loc>([^<]*)<\/loc>/) || [])[1] === SITE) || '';
t('d. homepage <url> present', !!home);
const imgs = new Map();
for (const m of home.matchAll(/<image:image>([\s\S]*?)<\/image:image>/g)) {
  const g = (tag) => { const x = m[1].match(new RegExp(`<image:${tag}>([^<]*)</image:${tag}>`)); return x ? unesc(x[1]) : ''; };
  imgs.set(g('loc'), { title: g('title'), caption: g('caption') });
}
t('d. OG image entry still present', imgs.has(SITE + 'assets/og/blake-zuniga-og.jpg'));
let smOk = 0; const smBad = [];
for (const r of records) {
  const e = imgs.get(VAULT + r.cover);
  const f = famOfId(r.id);
  const good = e && existsSync(path.join(root, 'apps/vinyl-vault', r.cover)) &&
    classify(r, e.title, head(r) + ' vinyl') === f && classify(r, e.caption, head(r) + ' vinyl record cover') === f;
  if (good) smOk++; else smBad.push(r.id);
}
t('d. all 114 covers in the image sitemap with loc, title, caption (artist, album, year, family)', smOk === N, smBad.length ? `${smOk}/${N}, bad: ${smBad.slice(0, 10).join(',')}` : `${N}/${N}`);
t('d. sitemap image count = 114 covers + OG', imgs.size === N + 1, `${imgs.size}`);

// ---------- e: JSON-LD ----------
const ldBlocks = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const BLAKE = SITE + '#blake', COLL = SITE + '#vinyl-vault';
const jl = rdOpt('apps/vinyl-vault/collection.jsonld');
let coll = null;
try { coll = jl ? JSON.parse(jl) : null; } catch (e) { info('collection.jsonld parse error: ' + e.message); }
t('e. apps/vinyl-vault/collection.jsonld exists and parses', !!coll);
if (coll) {
  t('e. collection.jsonld: schema.org Collection #vinyl-vault, creator #blake', coll['@context'] === 'https://schema.org' && coll['@type'] === 'Collection' &&
    coll['@id'] === COLL && coll.creator && coll.creator['@id'] === BLAKE);
  const parts = Array.isArray(coll.hasPart) ? coll.hasPart : [];
  let ok = 0;
  for (const r of records) {
    const a = parts.find((p) => p && p.image === VAULT + r.cover);
    if (a && a['@type'] === 'MusicAlbum' && a.name === r.album && a.byArtist && a.byArtist.name === r.artist &&
      a.datePublished === String(r.year) && a.isPartOf && a.isPartOf['@id'] === COLL) ok++;
  }
  t('e. 114 MusicAlbum entries with name, byArtist, datePublished, image, isPartOf #vinyl-vault', ok === N && parts.length === N && coll.collectionSize === N, `${ok}/${parts.length}`);
}
const html = rd('index.html'), baseHtml = base('index.html').toString('utf8');
const graphOf = (h) => { try { return ldBlocks(h).flatMap((b) => JSON.parse(b)['@graph'] || []); } catch (_) { return null; } };
const g1 = graphOf(html), g0 = graphOf(baseHtml);
t('e. index.html JSON-LD parses', !!g1);
if (g1 && g0) {
  const others = g1.filter((n) => n['@id'] !== COLL);
  // t495u MEASUREMENT CHANGE: Person description / sameAs / alumniOf (former-member role around the same band node) may change
  const T495U_KEYS = ['description', 'sameAs', 'alumniOf'];
  const omit = (n) => Object.fromEntries(Object.entries(n).filter(([k]) => !(n['@id'] === BLAKE && T495U_KEYS.includes(k))));
  const p1 = others.find((n) => n['@id'] === BLAKE) || {}, p0 = g0.find((n) => n['@id'] === BLAKE) || {};
  const role = p1.alumniOf || {};
  const apex = (u) => u === 'https://www.thecurltapes.com/aboutpage/blakezuniga' ? 'https://thecurltapes.com/aboutpage/blakezuniga/' : u;
  t('e. existing graph (WebSite, Person #blake, MusicGroup, ProfilePage) unchanged outside the t495u Person edits',
    JSON.stringify(others.map(omit)) === JSON.stringify(g0.map(omit)));
  t('e. t495u: Person alumniOf = OrganizationRole "former member" around the unchanged baseline band node',
    role['@type'] === 'OrganizationRole' && role.roleName === 'former member' && JSON.stringify(role.alumniOf) === JSON.stringify(p0.alumniOf));
  t('e. t495u: every baseline Person sameAs kept (Curl Tapes about URL in apex slash form)',
    Array.isArray(p1.sameAs) && (p0.sameAs || []).every((u) => p1.sameAs.includes(apex(u))));
  const n = g1.find((x) => x['@id'] === COLL);
  t('e. index.html has one tiny Collection node linked to #blake (no inlined albums)', !!n && n['@type'] === 'Collection' &&
    n.creator && n.creator['@id'] === BLAKE && n.collectionSize === records.length && !('hasPart' in n) && JSON.stringify(n).length < 600,
  n ? `${JSON.stringify(n).length} bytes` : 'missing');
}

// ---------- f: no visual / load-path change ----------
// t640u MEASUREMENT CHANGE (Blake t668u, WEBSITE t667u): widgets.js passes if byte-identical, OR if re-inserting the exact
// photosWidget() block deleted in t640u step 2 (taken from `git show 42c407f:widgets.js`, sha256 pinned) at its baseline
// offset makes the current file byte-identical to the baseline. Any other byte change still FAILS.
const T640U_PW_REV = '42c407f', T640U_PW_SHA = '51518185be2580685dcbbe6bfed63bbf7aafb6b4135357b7c9a40cd4db241705';
// pt832u (operator ask 'ZP button -> zp host', Blake pt832u Dec 5 2026) MEASUREMENT CHANGE (same strictness): widgets.js = baseline-minus-photosWidget plus EXACTLY
// three hunks (the ZP_HOME import line, the ZP tile comment, href + sameTab). Each hunk is reverted once (anchor found exactly once) and the result must
// still satisfy the unchanged byte-identical / photosWidget() predicate below. Any other byte change still FAILS.
function pt832uRevertZpButton(c) {
  let s = c.toString('utf8');
  const H = [
    ["import { ZP_HOME } from './shared/zp-home.js';   // the ZP tile's destination (one owner; operator ask 'ZP button -> zp host', Blake pt832u Dec 5 2026)\n\n", ''],
    ["// Zuniga Philosophy tile (t560u; Blake pt832u Dec 5 2026: \"When they click ZP it should just launch them to everything we already\n// built, just a fresh page with the right domain\"). The tile is a same-tab <a> (full navigation, no overlay) to the ZP landing page on\n// the zp host: ZP_HOME.landingUrl (shared/zp-home.js). sameTab: true lets the harness take an https href in the same tab.\n// mount is unused (the harness never opens a panel for an href tile).",
     "// t560u preview (Blake): Zuniga Philosophy landing page. The tile is a same-tab <a> to the relative page zuniga-philosophy/\n// (harness validPageHref); mount is unused (the harness never opens a panel for an href tile)."],
    ["    href: ZP_HOME.landingUrl,\n    sameTab: true,\n", "    href: 'zuniga-philosophy/',\n"],
  ];
  for (const [n, o] of H) { if (s.split(n).length !== 2) return null; s = s.replace(n, () => o); }
  return Buffer.from(s, 'utf8');
}
function t640uOnlyPhotosWidgetDeleted(b, c) {
  let src;
  try { src = execFileSync('git', ['-C', root, 'show', `${T640U_PW_REV}:widgets.js`], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); } catch (_) { return false; }
  const head = Buffer.from('function photosWidget() {\n');
  const s = src.indexOf(head), e = s >= 0 ? src.indexOf(Buffer.from('\n}\n'), s) : -1;
  if (s < 0 || e < 0) return false;
  const blk = src.subarray(s, e + 3);
  if (createHash('sha256').update(blk).digest('hex') !== T640U_PW_SHA) return false;
  const i = b.indexOf(blk);
  if (i < 0 || b.indexOf(blk, i + 1) >= 0) return false;
  return Buffer.compare(Buffer.concat([c.subarray(0, i), blk, c.subarray(i)]), b) === 0;
}
// t640u step 10 MEASUREMENT CHANGE (D1, Decision 15, WEBSITE under Blake t667u, Claude review pending): harness.js and amp-chrome.js
// pass if byte-identical, OR if the current file is byte-for-byte the baseline with EXACTLY the step-10 hunks applied (each anchor
// found exactly once in the baseline): one `import { setReveal|setMode } from './shared/signals.js';` line at a pinned spot, plus
// the one fallback line replaced (harness: the 5-line try { classList.add('zg-reveal-done') } -> setReveal('done');
// amp-chrome.js: `document.body.dataset.mode = 'show';` -> `setMode('show');`). Any other byte change still FAILS.
const T640U_SIG_REPIN = {
  'harness.js': [
    ["import { widgets, brokenWidget } from './widgets.js';\n", "import { widgets, brokenWidget } from './widgets.js';\nimport { setReveal } from './shared/signals.js';\n"],
    ["        try {\n          document.body.classList.add('zg-reveal-done');\n        } catch (_) {\n          /* ignore */\n        }\n", "        setReveal('done');\n"]],
  'amp-chrome.js': [
    ["// The walk joystick (#amp-joy) is created by amp-walk.js; its look lives in amp-chrome.css.\n", "// The walk joystick (#amp-joy) is created by amp-walk.js; its look lives in amp-chrome.css.\nimport { setMode } from './shared/signals.js';\n"],
    ["    else if (document.body.dataset.mode === 'amp') document.body.dataset.mode = 'show';\n", "    else if (document.body.dataset.mode === 'amp') setMode('show');\n"]]
};
function t640uOnlySignalsHunks(p, b, c) {
  let s = b.toString('utf8');
  for (const [from, to] of T640U_SIG_REPIN[p]) { const k = s.indexOf(from); if (k < 0 || s.indexOf(from, k + 1) >= 0) return false; s = s.slice(0, k) + to + s.slice(k + from.length); }
  return Buffer.compare(Buffer.from(s), c) === 0;
}
// t640u predicates step MEASUREMENT CHANGE (D1 tight extension, Blake via the parent 2:05 AM ET Dec 2; WEBSITE, Claude review pending):
// harness.js may ALSO be exactly 5689f16 + the two step-10 signals hunks + EXACTLY these three hunks (each anchor found exactly once
// after the signals hunks): one `import { widthOnlyPhone } from './shared/device.js';` line right after the apps-row.js import, and
// the three width-only `vw < 600` uses replaced by `widthOnlyPhone(vw)` (same predicate, one owner: shared/device.js). Any other byte
// (a partial hunk, the predicates hunks without the signals hunks, an extra comment) still FAILS.
const T640U_PRED_REPIN = [
  ["import { GAP, rowLayout, activeDot, pagePositions, dotsPlacement } from './apps-row.js';   // t560u pass 3: pure row maths (no shrink, peek, dots)\n",
    "import { GAP, rowLayout, activeDot, pagePositions, dotsPlacement } from './apps-row.js';   // t560u pass 3: pure row maths (no shrink, peek, dots)\nimport { widthOnlyPhone } from './shared/device.js';   // t640u predicates step: the H9 width-only phone rule (vw < 600), one owner\n"],
  ['  const ph = vw < 600;\n', '  const ph = widthOnlyPhone(vw);\n'],
  ['  const margin = vw < 600 ? 16 : 24;\n  const phone = vw < 600;\n', '  const margin = widthOnlyPhone(vw) ? 16 : 24;\n  const phone = widthOnlyPhone(vw);\n']];
function t640uSignalsPlusPredHunks(b, c) {
  let s = b.toString('utf8');
  for (const [from, to] of [...T640U_SIG_REPIN['harness.js'], ...T640U_PRED_REPIN]) { const k = s.indexOf(from); if (k < 0 || s.indexOf(from, k + 1) >= 0) return false; s = s.slice(0, k) + to + s.slice(k + from.length); }
  return Buffer.compare(Buffer.from(s), c) === 0;
}
let harnessPredGate = false;   // set below: harness.js is exactly 5689f16 + signals hunks + the predicates hunks
// t677u SF-7 re-pin (Blake t677u 7:57 PM ET Dec 1 2026): after preview-zp-landing (4de7c3a) was rebased onto t640u-build (dc27357)
// as new branch preview-zp-landing-t640u. Official preview-zp-landing left at 4de7c3a. The four t564u files use 5689f16 as their
// ZP baseline (sha256 pinned; 5689f16 remains reachable in this repo via preview-zp-landing, it is not an ancestor of this branch):
//   harness.css and widget-ids.js are byte-identical to 5689f16 (t640u did not edit them);
//   harness.js is exactly 5689f16 plus the two t640u step-10 signals hunks (import + setReveal('done') fallback);
//   widgets.js is exactly 5689f16 minus the t640u step-2 photosWidget() block (same pinned block).
// Any other byte still FAILS. amp-chrome.js and the other six files stay on the ba754ae / t640u step-10 pins.
const T564U_REV = '5689f16';
const T564U_PINS = {
  'harness.css': '266cedf342819c7da48b8680729029c56cc6c7f5eab3431f4d7ee81ec5f704d0',
  'harness.js': '772d171d64d71f23db4ed555006b2df08441c473490f61c3cc85a9ddc9c387c5',
  'widgets.js': '574c76ac20b5ff689b329ce7e81baa39d230f7f2e1b0197f01691175be660993',
  'widget-ids.js': '26aaf4e6144b32c34a29a4b18e7f1d9053a281e3ae8f81136d2e421c49aa8a38',
};
function baseZp(p) {
  if (!T564U_PINS[p]) return null;
  let buf;
  try { buf = execFileSync('git', ['-C', root, 'show', `${T564U_REV}:${p}`], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); } catch (_) { return null; }
  if (createHash('sha256').update(buf).digest('hex') !== T564U_PINS[p]) return null;
  return buf;
}
for (const p of ['harness.css', 'harness.js', 'widgets.js', 'chrome.css', 'chrome.js', 'amp-chrome.css', 'amp-chrome.js', 'amp-transit.css', 'widget-ids.js', 'layout-runtime.js']) {
  const c = existsSync(path.join(root, p)) ? readFileSync(path.join(root, p)) : null;
  if (p === 'harness.css' || p === 'widget-ids.js') {
    const got = c ? createHash('sha256').update(c).digest('hex') : null, want = T564U_PINS[p];
    t(`f. ${p} byte-identical to the t564u baseline (sha256 of 5689f16:${p}; t677u SF-7: unchanged vs 5689f16)`, got === want, got === want ? '' : `sha256 ${got}`);
    continue;
  }
  if (p === 'harness.js') {
    const b = baseZp(p), same = !!b && !!c && Buffer.compare(b, c) === 0, hk = !same && !!b && !!c && t640uOnlySignalsHunks(p, b, c);
    const hp = !same && !hk && !!b && !!c && t640uSignalsPlusPredHunks(b, c);
    harnessPredGate = hp;
    info(`${p}: ${same ? 'byte-identical to 5689f16' : hk ? '5689f16 + exactly the t640u step-10 signals.js import + fallback hunk' : hp ? '5689f16 + exactly the t640u step-10 signals hunks + the t640u predicates widthOnlyPhone import + 3 call hunks' : 'differs from 5689f16 beyond the t640u step-10 + predicates hunks'}`);
    t(`f. ${p} byte-identical to the t564u baseline (t677u SF-7: or exactly 5689f16 + the shared/signals.js import + the one fallback hunk; t640u predicates: + optionally exactly the widthOnlyPhone import + 3 call hunks)`, same || hk || hp);
    continue;
  }
  if (p === 'widgets.js') {
    const b = baseZp(p), c0 = c ? pt832uRevertZpButton(c) : null, same = !!b && !!c0 && Buffer.compare(b, c0) === 0, pw = !same && !!b && !!c0 && t640uOnlyPhotosWidgetDeleted(b, c0);
    info(`widgets.js: ${same ? 'byte-identical to 5689f16' : pw ? '5689f16 minus the exact t640u photosWidget() block' : 'differs from 5689f16 beyond the t640u photosWidget() deletion'}`);
    t('f. widgets.js byte-identical to the t564u baseline (t677u SF-7: or exactly 5689f16 minus the deleted photosWidget() block)', same || pw);
    continue;
  }
  const b = base(p);
  if (T640U_SIG_REPIN[p]) {
    const same = !!b && !!c && Buffer.compare(b, c) === 0, hk = !same && !!b && !!c && t640uOnlySignalsHunks(p, b, c);
    info(`${p}: ${same ? 'byte-identical' : hk ? 'baseline + exactly the t640u step-10 signals.js import + fallback hunk' : 'differs from baseline beyond the t640u step-10 hunks'}`);
    t(`f. ${p} byte-identical to baseline (t640u step 10: or exactly baseline + the shared/signals.js import + the one fallback hunk)`, same || hk);
    continue;
  }
  if (p !== 'widgets.js') { t(`f. ${p} byte-identical to baseline`, !!b && !!c && Buffer.compare(b, c) === 0); continue; }
  const same = !!b && !!c && Buffer.compare(b, c) === 0, pw = !same && !!b && !!c && t640uOnlyPhotosWidgetDeleted(b, c);
  info(`widgets.js: ${same ? 'byte-identical' : pw ? 'baseline minus the exact t640u photosWidget() block' : 'differs from baseline beyond the t640u photosWidget() deletion'}`);
  t('f. widgets.js byte-identical to baseline (t640u: or exactly baseline minus the deleted photosWidget() block)', same || pw);
}
const noLd = (h) => h.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
// t495u MEASUREMENT CHANGE: exactly the .seo-copy CSS line + div removed and exactly one alternate link added
const T495U_LINK = '<link rel="alternate" type="application/ld+json" href="apps/vinyl-vault/collection.jsonld">';
const T495U_CSS = '  .seo-copy{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);clip-path:inset(50%);white-space:nowrap;border:0}\n';
const T495U_DIV = /<div class="seo-copy">[\s\S]*?<\/div>\n/;
t('f. index.html identical to baseline outside the JSON-LD block (t495u: -.seo-copy CSS line, -.seo-copy div, +alternate link)',
  noLd(html).replace(T495U_LINK + '\n', '') === noLd(baseHtml).replace(T495U_CSS, '').replace(T495U_DIV, ''));
const normVV = (s) => s.replace(/\n[ \t]*\/\/ t479u-seo-begin[\s\S]*?\/\/ t479u-seo-end[^\n]*/g, '')
  .split('\n').filter((l) => !/^\s*\/\//.test(l) && !/^\s*(img|popImg)\.alt = .*;\s*$/.test(l)).join('\n');
const baseVV = base(vvPath).toString('utf8');
t('f. vinyl-vault.js identical to baseline except comments, alt assignments and the helper block', normVV(vv) === normVV(baseVV));
const helper = (vv.match(/\/\/ t479u-seo-begin([\s\S]*?)\/\/ t479u-seo-end/) || [])[1] || '';
t('f. helper block is pure (no fetch / import / URL / src / DOM / style)', !!helper && !/fetch|import|URL|\.src|document|window|createElement|style|innerHTML|preload/.test(helper));
const net = (s) => ['fetch(', 'import(', 'new URL(', '.src =', 'preload', 'createElement(\'img\')'].map((k) => s.split(k).length - 1).join(',');
t('f. vinyl-vault.js network primitives unchanged (fetch, import(), new URL, .src, preload, img)', net(vv) === net(baseVV), `${net(baseVV)} -> ${net(vv)}`);
for (const p of ['index.html', 'widgets.js', 'harness.js', 'apps/vinyl-vault/vinyl-vault.js', '404.html']) {
  let s = rdOpt(p) || '';
  if (p === 'index.html') s = s.replace(T495U_LINK, ''); // t495u MEASUREMENT CHANGE: that one alternate link only (once)
  t(`f. ${p} does not reference collection.jsonld or the build script${p === 'index.html' ? ' (except the one t495u alternate link)' : ''}`, !/collection\.jsonld|build-seo/.test(s));
}

// ---------- g: sizes + first-paint requests ----------
const rawB = Buffer.byteLength(baseHtml), rawA = Buffer.byteLength(html);
const gz = (s, level) => gzipSync(Buffer.from(s), { level }).length;
const d6 = gz(html, 6) - gz(baseHtml, 6), d9 = gz(html, 9) - gz(baseHtml, 9);
info(`index.html raw ${rawB} -> ${rawA} (delta ${rawA - rawB} B); gzip-6 ${gz(baseHtml, 6)} -> ${gz(html, 6)} (delta ${d6} B); gzip-9 ${gz(baseHtml, 9)} -> ${gz(html, 9)} (delta ${d9} B)`);
t('g. index.html gzip delta < 2048 B', d6 < 2048 && d9 < 2048);
const recB = base('apps/vinyl-vault/records.json'), recA = readFileSync(path.join(root, 'apps/vinyl-vault/records.json'));
info(`records.json ${recB.length} -> ${recA.length} (delta ${recA.length - recB.length} B)`);
// t545u MEASUREMENT CHANGE: 001–113 stay deep-equal to ba754ae; only id 114 may be appended.
const recBList = JSON.parse(recB.toString('utf8'));
const recAList = JSON.parse(recA.toString('utf8'));
t('g. records 001–113 unchanged vs ba754ae', recBList.length === 113 && JSON.stringify(recAList.slice(0, 113)) === JSON.stringify(recBList));
t('g. records.json adds only id 114 after the ba754ae list', recAList.length === 114 && recAList[113] && recAList[113].id === '114' && recAList[113].artist === 'The Edgar Winter Group' && recAList[113].album === 'They Only Come Out at Night');

function firstPaintRefs(readF) {
  const refs = [];
  const seen = new Set();
  const scan = (src, file) => {
    const add = (kind, u) => refs.push(`${file}:${kind}:${u}`);
    const local = [];
    if (file.endsWith('.html')) {
      for (const m of src.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)/g)) { add('script', m[1]); local.push(m[1]); }
      for (const m of src.matchAll(/<link\b[^>]*\bhref=["']([^"']+)/g)) add('link', m[1]);
      for (const m of src.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)/g)) add('img', m[1]);
    }
    for (const m of src.matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)) { add('import', m[1]); local.push(m[1]); }
    for (const m of src.matchAll(/\bimport\s*['"]([^'"]+)['"]/g)) { add('import', m[1]); local.push(m[1]); }
    for (const m of src.matchAll(/\bimport\s*\(\s*['"]([^'"]+)/g)) add('dynimport', m[1]);
    for (const m of src.matchAll(/\bfetch\s*\(\s*['"`]([^'"`]+)/g)) add('fetch', m[1]);
    for (const m of src.matchAll(/new URL\(\s*['"`]([^'"`]+)/g)) add('url', m[1]);
    for (const u of local) {
      if (/^[a-z]+:|^\/\//i.test(u) || !/^\.{0,2}\/|^[\w-]+(\/[\w.-]+)*\.m?js$/.test(u)) continue; // bare / remote: not followed
      const p = path.posix.normalize(path.posix.join(path.posix.dirname(file), u));
      if (seen.has(p)) continue;
      seen.add(p);
      const s = readF(p);
      if (s != null) scan(s, p);
    }
  };
  scan(readF('index.html'), 'index.html');
  return { refs, files: [...seen] };
}
const fpA = firstPaintRefs((p) => rdOpt(p));
const fpB = firstPaintRefs((p) => { const b = base(p); return b ? b.toString('utf8') : null; });
info(`first-paint URL references: before ${fpB.refs.length} (${fpB.files.length} local modules) -> after ${fpA.refs.length} (${fpA.files.length} local modules)`);
// t495u MEASUREMENT CHANGE: drop the one rel=alternate jsonld link (never downloaded by browsers) from the after list, once
const altRef = 'index.html:link:apps/vinyl-vault/collection.jsonld';
const fpA2 = fpA.refs.slice(); const ai = fpA2.indexOf(altRef); if (ai >= 0) fpA2.splice(ai, 1);
// t564u MEASUREMENT CHANGE: the one new import harness.js -> ./apps-row.js (t560u) is excluded once
const appsRowRef = 'harness.js:import:./apps-row.js';
const ri = fpA2.indexOf(appsRowRef); if (ri >= 0) fpA2.splice(ri, 1);
info(`t564u apps-row.js import reference ${ri >= 0 ? 'found and excluded' : 'not present'}`);
info(`t495u alternate link reference ${ai >= 0 ? 'found and excluded' : 'not present'}`);
// t640u MEASUREMENT CHANGE (Blake t667u): drop the one step-1 modulepreload reference, once, and only if index.html has
// exactly one <link rel="modulepreload" href="shared/assets.js"> tag. Every other added / removed reference still FAILS.
const T640U_PRELOAD = '<link rel="modulepreload" href="shared/assets.js">';
const preRef = 'index.html:link:shared/assets.js';
const pi = html.split(T640U_PRELOAD).length - 1 === 1 ? fpA2.indexOf(preRef) : -1; if (pi >= 0) fpA2.splice(pi, 1);
info(`t640u shared/assets.js modulepreload reference ${pi >= 0 ? 'found and excluded' : 'not present'}`);
// t640u MEASUREMENT CHANGE (WEBSITE t667u tight extension, Claude review pending): five more refs, each dropped at most once
// and only under its own gate. Added: the two import specifiers of that same preloaded module, only when the preload
// exclusion above applied. Removed (taken out of the BASELINE list): photosWidget()'s two refs, only when widgets.js is
// exactly baseline minus photosWidget(); boot.js's ./speed-layout.js dynamic import, only when boot.js still exists and has
// no import('./speed-layout.js'). The ordered list comparison below is otherwise unchanged.
const fpB2 = fpB.refs.slice();
const dropOnce = (list, r, ok) => { const k = ok ? list.indexOf(r) : -1; if (k >= 0) list.splice(k, 1); return k >= 0; };
const T640U_ADD = ['index.html:import:./shared/assets.js', 'layout/doc.js:import:../shared/assets.js'];
const T640U_PW_REFS = ['widgets.js:dynimport:./photos.js', 'widgets.js:url:photos/photos.json'];
const T640U_SL_REF = 'photo-tv/boot.js:dynimport:./speed-layout.js';
const wB = baseZp('widgets.js'), wC = existsSync(path.join(root, 'widgets.js')) ? readFileSync(path.join(root, 'widgets.js')) : null;
const pwGate = !!wB && !!wC && Buffer.compare(wB, wC) !== 0 && t640uOnlyPhotosWidgetDeleted(wB, wC);
const bootSrc = rdOpt('photo-tv/boot.js');
const slGate = bootSrc != null && !/\bimport\s*\(\s*['"`]\.\/speed-layout\.js['"`]/.test(bootSrc);
for (const r of T640U_ADD) info(`t640u ${r} ${dropOnce(fpA2, r, pi >= 0) ? 'excluded once (preload exclusion applied)' : pi >= 0 ? 'not present' : 'NOT excluded (preload exclusion did not apply)'}`);
for (const r of T640U_PW_REFS) info(`t640u removed ${r} ${dropOnce(fpB2, r, pwGate) ? 'accepted once (widgets.js = baseline minus photosWidget())' : pwGate ? 'not in baseline' : 'NOT accepted (widgets.js gate does not hold)'}`);
info(`t640u removed ${T640U_SL_REF} ${dropOnce(fpB2, T640U_SL_REF, slGate) ? 'accepted once (boot.js present, no ./speed-layout.js dynamic import)' : slGate ? 'not in baseline' : 'NOT accepted (boot.js missing or still imports ./speed-layout.js)'}`);
// t640u step 6 MEASUREMENT CHANGE (D1, WEBSITE under Blake t667u, Claude review pending): the one shared/device.js preload (exactly one
// tag, and only after the assets.js preload exclusion applied) and at most two index.html import specifiers of it (one per inline
// module script), each dropped only under that gate. Nothing else is excluded.
const T640U_DEV_PRELOAD = '<link rel="modulepreload" href="shared/device.js">';
const devRef = 'index.html:link:shared/device.js', T640U_DEV_IMPORT = 'index.html:import:./shared/device.js';
const devGate = pi >= 0 && html.split(T640U_DEV_PRELOAD).length - 1 === 1 && dropOnce(fpA2, devRef, true);
info(`t640u shared/device.js modulepreload reference ${devGate ? 'found and excluded' : 'NOT excluded (needs exactly one device preload tag and the assets preload exclusion)'}`);
for (let k = 0; k < 2; k++) info(`t640u ${T640U_DEV_IMPORT} #${k + 1} ${dropOnce(fpA2, T640U_DEV_IMPORT, devGate) ? 'excluded once (device preload exclusion applied)' : devGate ? 'not present' : 'NOT excluded (device preload exclusion did not apply)'}`);
// t640u step 7 MEASUREMENT CHANGE (D1, WEBSITE under Blake t667u, Claude review pending): the ONE shared/skin.js preload (exactly one
// tag, and only after the device preload exclusion applied), then each at most ONCE and only under that skin gate: the index.html
// import specifier of shared/skin.js, the index.html import of the data-only guitar manifest ./models/guitar.skin.js (it imports
// nothing; any ref it gained would show as added and FAIL), and shared/skin.js's own import of the already-preloaded ./assets.js.
// Nothing else is excluded.
const T640U_SKIN_PRELOAD = '<link rel="modulepreload" href="shared/skin.js">';
const skinRef = 'index.html:link:shared/skin.js';
const T640U_SKIN_ADD = ['index.html:import:./shared/skin.js', 'index.html:import:./models/guitar.skin.js', 'shared/skin.js:import:./assets.js'];
const skinGate = devGate && html.split(T640U_SKIN_PRELOAD).length - 1 === 1 && dropOnce(fpA2, skinRef, true);
info(`t640u shared/skin.js modulepreload reference ${skinGate ? 'found and excluded' : 'NOT excluded (needs exactly one skin preload tag and the device preload exclusion)'}`);
for (const r of T640U_SKIN_ADD) info(`t640u ${r} ${dropOnce(fpA2, r, skinGate) ? 'excluded once (skin preload exclusion applied)' : skinGate ? 'not present' : 'NOT excluded (skin preload exclusion did not apply)'}`);
// t640u step 8 MEASUREMENT CHANGE (D1, WEBSITE under Blake t667u, Claude review pending): the ONE shared/orbit.js preload (exactly one
// tag, and only after the skin preload exclusion applied), then, only under that orbit gate and each at most as often as listed:
// index.html:import:./shared/orbit.js x2 (one per inline module script: the guitar script and the amp-loader script),
// index.html:import:./shared/math.js x1 (damp moved out of the guitar script), shared/orbit.js:import:./math.js x1,
// layout/title.js:import:../shared/orbit.js x1 and layout/camera.js:import:../shared/orbit.js x1 (H5 home-camera reads).
// shared/math.js imports nothing (any ref it gained would show as added and FAIL). Nothing else is excluded.
const T640U_ORBIT_PRELOAD = '<link rel="modulepreload" href="shared/orbit.js">';
const orbitRef = 'index.html:link:shared/orbit.js';
const T640U_ORBIT_ADD = ['index.html:import:./shared/orbit.js', 'index.html:import:./shared/orbit.js', 'index.html:import:./shared/math.js',
  'shared/orbit.js:import:./math.js', 'layout/title.js:import:../shared/orbit.js', 'layout/camera.js:import:../shared/orbit.js'];
const orbitGate = skinGate && html.split(T640U_ORBIT_PRELOAD).length - 1 === 1 && dropOnce(fpA2, orbitRef, true);
info(`t640u shared/orbit.js modulepreload reference ${orbitGate ? 'found and excluded' : 'NOT excluded (needs exactly one orbit preload tag and the skin preload exclusion)'}`);
for (const r of T640U_ORBIT_ADD) info(`t640u ${r} ${dropOnce(fpA2, r, orbitGate) ? 'excluded once (orbit preload exclusion applied)' : orbitGate ? 'not present' : 'NOT excluded (orbit preload exclusion did not apply)'}`);
// t640u step 9 MEASUREMENT CHANGE (D1, WEBSITE under Blake t667u, Claude review pending): the ONE shared/stage.js preload (exactly one
// tag, and only after the orbit preload exclusion applied), then, only under that stage gate, index.html:import:./shared/stage.js
// at most ONCE (the guitar script). shared/stage.js imports nothing (THREE + postprocessing come in as deps; any ref it gained would
// show as added and FAIL). Nothing else is excluded.
const T640U_STAGE_PRELOAD = '<link rel="modulepreload" href="shared/stage.js">';
const stageRef = 'index.html:link:shared/stage.js';
const T640U_STAGE_ADD = ['index.html:import:./shared/stage.js'];
const stageGate = orbitGate && html.split(T640U_STAGE_PRELOAD).length - 1 === 1 && dropOnce(fpA2, stageRef, true);
info(`t640u shared/stage.js modulepreload reference ${stageGate ? 'found and excluded' : 'NOT excluded (needs exactly one stage preload tag and the orbit preload exclusion)'}`);
for (const r of T640U_STAGE_ADD) info(`t640u ${r} ${dropOnce(fpA2, r, stageGate) ? 'excluded once (stage preload exclusion applied)' : stageGate ? 'not present' : 'NOT excluded (stage preload exclusion did not apply)'}`);
// t640u step 10 MEASUREMENT CHANGE (D1, WEBSITE under Blake t667u, Claude review pending): the ONE shared/signals.js preload (exactly
// one tag, and only after the stage preload exclusion applied), then, only under that signals gate, each at most ONCE:
// index.html:import:./shared/signals.js (the guitar script's alias import), harness.js:import:./shared/signals.js and
// amp-chrome.js:import:./shared/signals.js (both first-paint module scripts; Decision 15 fallbacks). shared/signals.js imports
// nothing (any ref it gained would show as added and FAIL). A second specifier anywhere, a missing / duplicated preload: FAIL.
const T640U_SIG_PRELOAD = '<link rel="modulepreload" href="shared/signals.js">';
const sigRef = 'index.html:link:shared/signals.js';
const T640U_SIG_ADD = ['index.html:import:./shared/signals.js', 'harness.js:import:./shared/signals.js', 'amp-chrome.js:import:./shared/signals.js'];
const sigGate = stageGate && html.split(T640U_SIG_PRELOAD).length - 1 === 1 && dropOnce(fpA2, sigRef, true);
info(`t640u shared/signals.js modulepreload reference ${sigGate ? 'found and excluded' : 'NOT excluded (needs exactly one signals preload tag and the stage preload exclusion)'}`);
for (const r of T640U_SIG_ADD) info(`t640u ${r} ${dropOnce(fpA2, r, sigGate) ? 'excluded once (signals preload exclusion applied)' : sigGate ? 'not present' : 'NOT excluded (signals preload exclusion did not apply)'}`);
// t640u step 11 MEASUREMENT CHANGE (D1, Decision 13; WEBSITE under Blake t667u, Claude review pending): only under the signals gate,
// index.html:import:./layout/title.js at most ONCE (the guitar script's `import { INTRO } from './layout/title.js'`; title.js is
// already first-paint via layout/index.js, so no preload). A second specifier, or any ref title.js gains, shows as added: FAIL.
const T640U_INTRO_ADD = ['index.html:import:./layout/title.js'];
for (const r of T640U_INTRO_ADD) info(`t640u ${r} ${dropOnce(fpA2, r, sigGate) ? 'excluded once (signals gate applied; step 11 INTRO import)' : sigGate ? 'not present' : 'NOT excluded (signals gate did not apply)'}`);
// t640u step 14 MEASUREMENT CHANGE (D1, Decision 14; WEBSITE under Blake t667u, Claude review pending): only under the signals gate and
// only while harness.js still imports ./apps-row.js (so apps-row.js is already first-paint), index.html:import:./apps-row.js at most
// ONCE (the amp-loader script's rowLayout import). No preload. A second specifier, or any ref apps-row.js gains, shows as added: FAIL.
const T640U_ROW_ADD = 'index.html:import:./apps-row.js';
const rowGate = sigGate && fpA.refs.includes(appsRowRef);
info(`t640u ${T640U_ROW_ADD} ${dropOnce(fpA2, T640U_ROW_ADD, rowGate) ? 'excluded once (signals gate + harness.js apps-row.js import; step 14 rowLayout import)' : rowGate ? 'not present' : 'NOT excluded (signals gate or harness.js apps-row.js import missing)'}`);
// t640u predicates step MEASUREMENT CHANGE (D1 tight extension, Blake via the parent 2:05 AM ET Dec 2; WEBSITE, Claude review pending):
// shared/device.js is already first-paint (the device modulepreload + the index.html guitar-script import, devGate). Only under the
// signals gate (which implies devGate) AND only while harness.js is exactly 5689f16 + signals hunks + the predicates hunks (f above),
// each at most ONCE: harness.js:import:./shared/device.js and (only while harness.js still imports ./apps-row.js)
// apps-row.js:import:./shared/device.js (widthOnlyPhone; same module instance, no new request, no new preload). A second specifier,
// any ref device.js gains, harness.js differing from that exact hunk set: shows as added, FAIL.
const T640U_PRED_ADD = [['harness.js:import:./shared/device.js', sigGate && harnessPredGate], ['apps-row.js:import:./shared/device.js', rowGate && harnessPredGate]];
for (const [r, ok] of T640U_PRED_ADD) info(`t640u ${r} ${dropOnce(fpA2, r, ok) ? 'excluded once (signals gate + harness.js = 5689f16 + signals + predicates hunks)' : ok ? 'not present' : 'NOT excluded (signals gate or the harness.js predicates identity gate does not hold)'}`);
{
  const left = fpB2.slice(), extra = [];
  for (const r of fpA2) { const k = left.indexOf(r); if (k >= 0) left.splice(k, 1); else extra.push(r); }
  info(`first-paint diff vs baseline after exclusions: added ${JSON.stringify(extra)}; removed ${JSON.stringify(left)}`);
}
t('g. first-paint request references unchanged (same count, same order; t495u alternate jsonld link, t640u shared/assets.js modulepreload + its 2 import specifiers, t640u shared/device.js modulepreload + its <= 2 index.html import specifiers, t640u step 7 shared/skin.js modulepreload + its 3 specifiers, t640u step 8 shared/orbit.js modulepreload + its 6 listed specifiers, t640u step 9 shared/stage.js modulepreload + its 1 index.html specifier, t640u step 10 shared/signals.js modulepreload + its 3 listed specifiers (index.html, harness.js, amp-chrome.js; each once), t640u step 11 index.html import of ./layout/title.js (INTRO; once, under the signals gate), t640u step 14 index.html import of ./apps-row.js (rowLayout; once, under the signals gate while harness.js imports it), the t640u predicates harness.js + apps-row.js imports of ./shared/device.js (once each, under the signals gate and the harness.js predicates identity gate), and the t640u photosWidget()/speed-layout removals excluded once each under their gates)', fpA2.length === fpB2.length && fpA2.join('\n') === fpB2.join('\n'));
t('g. vinyl-vault.js not in the first-paint module set', !fpA.files.includes('apps/vinyl-vault/vinyl-vault.js'));

// ---------- h: robots ----------
t('h. robots.txt keeps Sitemap: https://blakezuniga.com/sitemap.xml', /^Sitemap: https:\/\/blakezuniga\.com\/sitemap\.xml\s*$/m.test(rd('robots.txt')));

// ---------- i: no ZP / editor / photo manager ----------
const allFiles = [];
const walk = (d) => {
  for (const e of readdirSync(path.join(root, d), { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'node_modules') continue;
    const p = d ? d + '/' + e.name : e.name;
    if (e.isDirectory()) walk(p); else allFiles.push(p);
  }
};
walk('');
const banned = allFiles.filter((p) => !p.startsWith('checks/') && /(^|\/)(apps\/zuniga-philosophy\/|zp-hook\.js|layout-editor|editor\/)|photo-?manager/i.test(p)); // t564u: zuniga-philosophy/ (landing page folder) allowed; apps/zuniga-philosophy/ still banned
t('i. no apps/zuniga-philosophy legacy app / zp-hook.js / layout editor / photo manager files (t564u: zuniga-philosophy/ page allowed)', banned.length === 0, banned.slice(0, 6).join(', '));
t('i. no ?zp=1 / ?edit=1 hook in index.html', !/[?&]zp=1|[?&]edit=1/.test(html));

console.log(fails ? `FAIL t479u-vv-seo (${fails} failing)` : 'PASS t479u-vv-seo');
process.exit(fails ? 1 : 0);
