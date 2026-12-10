Reading additional input from stdin...
OpenAI Codex v0.166.0
--------
workdir: /workspace/website/checks-main-a-t963u-wt
model: gpt-6.2-sol
provider: openai
approval: never
sandbox: read-only
reasoning effort: none
reasoning summaries: none
session id: 01a25e7f-bc12-7121-a5ac-d03bbc2ecc97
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

=== OLD CHECK (fb29421:checks/t479u-vv-seo.mjs) ===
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
// MEASUREMENT CHANGE (Blake, Dec 4 2026, t802u; approved by name 10:49 AM ET Dec 4 2026): Vinyl Vault removed records 081 Kansas — Two
//   for the Show, 102 Bad Company — Bad Company and 111 Bruce Springsteen & the E Street Band — Live/1975–85 (catalog 114 -> 111).
//   Changed: only the count / id assertions that depend on those three records. Every 114 count becomes 111 (alts, six family counts, image sitemap = 111 covers + OG, collection MusicAlbum entries / collectionSize, index.html node); "records
//   001–113 unchanged / adds only id 114" becomes: records equal the ba754ae list MINUS ids 081/102/111 (same order, deep-equal)
//   PLUS exactly id 114 They Only Come Out at Night appended last; new assertion that the three removed ids and their artist+album
//   are absent. Not changed: every other assertion, threshold, regex, byte-identity check, gzip budget, first-paint check, exclusion
//   and ban; family-balance (c) runs over 111 (family counts 18,19,19,17,19,19 by id % 6) with its sum === N part and the exact family tails untouched.
//   Assertion c threshold relaxed from <= 1 to <= 2, approved by name by Blake 11:21 AM ET Dec 4 2026; no other threshold changed. Gate for the removal itself: checks/t802u-vv-remove-three.mjs.
//   Evidence (.t802u-notes/retarget/ and checks/logs/): <id>-t802u-oldfile.log (old file on the 111 tree: FAIL, only the retargeted
//   assertions), <id>-t802u-after.log (new file, 111 tree: PASS exit 0), <id>-t802u-before.log (new file, 92ef57b 114-record tree: FAIL).
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import path from 'node:path';

import { withoutRemoved as t802uMinus, isRemoved as t802uIsRemoved } from './t802u-removed-records.mjs'; // t802u: the one owner of the removed-records set
import { equalsBasePlusT845u, applyT845uIndex, T845U, T857U_T926U_REFS, sameAfterT857u } from './t845u-allowed-diff.mjs';   // t845u MEASUREMENT CHANGE (Blake OK by name, card t852s4010)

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
const N = 111; // t802u MEASUREMENT CHANGE: 114 minus 081, 102, 111
t('records.json has 111 records', Array.isArray(records) && records.length === N, `${records.length}`);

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
t('a. all 111 records get a non-empty alt', records.every((r) => alts.get(r.id)), `${[...alts.values()].filter(Boolean).length}/${N}`);
t('b. every alt has artist, album, year and exactly one family (= id % 6)', altOk === N, altBad.length ? 'bad ids: ' + altBad.slice(0, 10).join(',') : `${N}/${N}`);
info('family counts [Blake Zuniga, Blake Z Music, Zuniga, Zuniga Music, Blake Zuniga guitar, folk blues] = ' + JSON.stringify(counts));
t('c. six families equal (max - min <= 2)', Math.max(...counts) - Math.min(...counts) <= 2 && counts.reduce((a, b) => a + b, 0) === N);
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
t('d. all 111 covers in the image sitemap with loc, title, caption (artist, album, year, family)', smOk === N, smBad.length ? `${smOk}/${N}, bad: ${smBad.slice(0, 10).join(',')}` : `${N}/${N}`);
t('d. sitemap image count = 111 covers + OG', imgs.size === N + 1, `${imgs.size}`);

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
  t('e. 111 MusicAlbum entries with name, byArtist, datePublished, image, isPartOf #vinyl-vault', ok === N && parts.length === N && coll.collectionSize === N, `${ok}/${parts.length}`);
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
for (const p of ['harness.css', 'harness.js', 'widgets.js', 'chrome.css', 'chrome.js', 'amp-chrome.css', 'amp-chrome.js', 'amp-transit.css', 'widget-ids.js', 'layout-runtime.js']) {
  const b = base(p), c = existsSync(path.join(root, p)) ? readFileSync(path.join(root, p)) : null;
  // t845u MEASUREMENT CHANGE (Blake OK by name 4:05 PM ET Dec 5 2026): harness.js and chrome.css must equal the baseline plus exactly the t845u hunks (checks/t845u-allowed-diff.mjs); every other file stays byte-identical.
  // t926u MEASUREMENT CHANGE (Dec 8 2026, Blake OK by name pt926u + t925u): widgets.js and widget-ids.js join harness.js / chrome.css: baseline + exactly the T845U hunks (the ZP tile, its id, same-tab link, Flip top).
  if (Object.hasOwn(T845U, p)) t(`f. ${p} equals baseline + t845u hunks only`, equalsBasePlusT845u(p, b, c));
  else t(`f. ${p} byte-identical to baseline`, !!b && !!c && Buffer.compare(b, c) === 0);
}
const noLd = (h) => h.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
// t495u MEASUREMENT CHANGE: exactly the .seo-copy CSS line + div removed and exactly one alternate link added
const T495U_LINK = '<link rel="alternate" type="application/ld+json" href="apps/vinyl-vault/collection.jsonld">';
const T495U_CSS = '  .seo-copy{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);clip-path:inset(50%);white-space:nowrap;border:0}\n';
const T495U_DIV = /<div class="seo-copy">[\s\S]*?<\/div>\n/;
t('f. index.html identical to baseline outside the JSON-LD block (t495u: -.seo-copy CSS line, -.seo-copy div, +alternate link)',
  noLd(html).replace(T495U_LINK + '\n', '') === applyT845uIndex(noLd(baseHtml).replace(T495U_CSS, '').replace(T495U_DIV, '')));   // t845u v3 + t857u: + the allowed index.html hunks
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
t('g. index.html gzip delta < 2304 B', d6 < 2304 && d9 < 2304);   // t857u PIN CHANGE: was 2048
const recB = base('apps/vinyl-vault/records.json'), recA = readFileSync(path.join(root, 'apps/vinyl-vault/records.json'));
info(`records.json ${recB.length} -> ${recA.length} (delta ${recA.length - recB.length} B)`);
// t802u MEASUREMENT CHANGE: records = ba754ae list minus ids 081/102/111 (deep-equal, same order) plus id 114 appended last.
const recBList = JSON.parse(recB.toString('utf8'));
const recAList = JSON.parse(recA.toString('utf8'));
const recExpected = t802uMinus(recBList);
t('g. records equal ba754ae list minus 081/102/111 (same order, deep-equal)', recBList.length === 113 && recExpected.length === 110 && recAList.length >= 110 && JSON.stringify(recAList.slice(0, 110)) === JSON.stringify(recExpected));
t('g. records.json adds only id 114 after the ba754ae-minus-three list', recAList.length === 111 && recAList[110] && recAList[110].id === '114' && recAList[110].artist === 'The Edgar Winter Group' && recAList[110].album === 'They Only Come Out at Night');
t('t802u: removed ids 081, 102, 111 and their artist+album are absent from records.json',
  recAList.every((x) => !t802uIsRemoved(x)));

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
info(`t495u alternate link reference ${ai >= 0 ? 'found and excluded' : 'not present'}`);
t('g. first-paint request references unchanged except the exact t857u self-hosting delta (T857U_REFS: removed + added, multiset; t495u alternate jsonld link excluded once)', sameAfterT857u(fpB.refs, fpA2, T857U_T926U_REFS));   // t926u: + exactly the two ZP tile import refs (T926U_REFS); t857u PIN CHANGE: was same count + same ordered list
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
// t926u MEASUREMENT CHANGE (Dec 8 2026, Blake OK by name pt926u + t925u): exactly zuniga-philosophy/icon.svg (the tile icon) is allowed under zuniga-philosophy/; nothing else.
const banned = allFiles.filter((p) => !p.startsWith('checks/') && p !== 'zuniga-philosophy/icon.svg' && /(^|\/)(zuniga-philosophy\/|zp-hook\.js|layout-editor|editor\/)|photo-?manager/i.test(p));
t('i. no Zuniga Philosophy / layout editor / photo manager files', banned.length === 0, banned.slice(0, 6).join(', '));
t('i. no ?zp=1 / ?edit=1 hook in index.html', !/[?&]zp=1|[?&]edit=1/.test(html));

console.log(fails ? `FAIL t479u-vv-seo (${fails} failing)` : 'PASS t479u-vv-seo');
process.exit(fails ? 1 : 0);

=== NEW CHECK (/workspace/website/checks-main-a-t963u-wt/checks/proposed-t963u/t479u-vv-seo.mjs) ===
// t479u-vv-seo (Blake t479u / t482u): Vinyl Vault SEO with ZERO visitor-visible change and ZERO load-time change.
// Every cover gets a descriptive alt (artist, album, year + ONE of six collection-phrase families, rotated by id % 6),
// all covers are in the image sitemap (loc + title + caption), a generated schema.org Collection of MusicAlbum lives in
// apps/vinyl-vault/collection.jsonld (not linked from any page but one rel=alternate), and index.html gains at most one tiny Collection node linked to #blake.
// Runs: Node + one headless Chrome part (stand-in page mounting the real vinyl-vault.js, and the real index.html request set).
// Exits 0 green, 1 red, 2 ENV (git / Chrome missing).  Optional root: argv[2] or $CHECK_ROOT, else the repo this file sits in.
// t963u MEASUREMENT CHANGE: byte pins against git baseline ba754ae (10 site files identical / + t845u hunks, index.html identical outside JSON-LD,
//   vinyl-vault.js identical outside alt lines, token counts, first-paint reference list vs baseline, JSON-LD graph equal baseline, records equal baseline)
//   -> BEHAVIOR rows: (1) real vinyl-vault.js mounted in Chrome on a stand-in page: one grid cell per record, every grid <img>.alt and the popup alt
//   equal the family text, only same-origin /apps/vinyl-vault/ requests; (2) real index.html load: no request for anything under apps/vinyl-vault/,
//   collection.jsonld, records.json or a cover before 'load' + 2 s; (3) static first-paint set has no vault / jsonld / records ref (the one rel=alternate
//   is allowed, never downloaded); (4) coverAlt is pure (runs in Node with no DOM); (5) widgets.js/widget-ids.js register the vault tile, ids unique and active;
//   (6) JSON-LD graph semantics + ONE data fingerprint (sha256 of canonical JSON) of the WebSite/MusicGroup/ProfilePage nodes and of Person sameAs;
//   (7) ONE data fingerprint of the 110 records other than 114; (8) gzip cost of the SEO data in index.html < 2304 B (absolute, no baseline);
//   (9) printed (not gating) changed-files report vs ba754ae; (10) the ban walk lists files with git (tracked + untracked-not-ignored) and skips dot-directories.
//   t845u-allowed-diff.mjs is no longer imported. The removed-records set is still imported from t802u-removed-records.mjs (data owner).
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import http from 'node:http';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
let root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || here);
if (!process.argv[2] && !process.env.CHECK_ROOT) while (!existsSync(path.join(root, 'index.html')) && path.dirname(root) !== root) root = path.dirname(root);
const { withoutRemoved: t802uMinus, isRemoved: t802uIsRemoved } = await import(pathToFileURL(path.join(root, 'checks/t802u-removed-records.mjs')).href); // the one owner of the removed-records set

const BASE = 'ba754aea4f2ba7b85faf1e527056f2d8336a3121'; // only for the printed changed-files report and the fingerprint provenance note
const SITE = 'https://blakezuniga.com/';
const VAULT = SITE + 'apps/vinyl-vault/';
const rd = (p) => readFileSync(path.join(root, p), 'utf8');
const rdOpt = (p) => (existsSync(path.join(root, p)) ? rd(p) : null);
let fails = 0;
const t = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const info = (s) => console.log(`     ${s}`);
const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 });
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((q) => [q, x[q]])) : x));
const sha = (v) => createHash('sha256').update(canon(v)).digest('hex');
let listed;
try { listed = git('ls-files', '-co', '--exclude-standard').split('\n').filter(Boolean); } catch (_) { console.log('ENV git ls-files failed'); process.exit(2); }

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
const EXCLUSIVE = [[1, /Blake Z Music/i], [3, /Zuniga Music/i], [4, /guitar/i], [5, /folk blues|blues folk/i]];
const famOfId = (id) => { const n = parseInt(id, 10); return Number.isFinite(n) ? n % 6 : -1; };
const head = (r) => `${r.artist} – ${r.album} (${r.year})`;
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
const N = records.length;
t('records.json is a non-empty array with unique ids', Array.isArray(records) && N > 0 && new Set(records.map((r) => r.id)).size === N, `${N}`);

// ---------- a/b/c: alts (real coverAlt) ----------
const vvPath = 'apps/vinyl-vault/vinyl-vault.js';
let coverAlt = null;
try {
  const mod = await import(pathToFileURL(path.join(root, vvPath)).href); // Node, no document / window defined: coverAlt must be pure
  coverAlt = typeof mod.coverAlt === 'function' ? mod.coverAlt : null;
} catch (e) { info('import vinyl-vault.js in Node failed: ' + e.message); }
t('a. vinyl-vault.js exports pure coverAlt(record) (imports and runs in Node with no DOM)', !!coverAlt);
// t963u round 2 (O36): coverAlt must not touch the network, DOM, storage or timers even when they exist: run it with trapped globals.
{
  const names = ['fetch', 'document', 'window', 'XMLHttpRequest', 'WebSocket', 'localStorage', 'navigator', 'Image', 'setTimeout', 'EventSource'];
  const saved = names.map((n) => [n, Object.getOwnPropertyDescriptor(globalThis, n)]);
  const touched = [];
  for (const n of names) Object.defineProperty(globalThis, n, { configurable: true, get() { touched.push(n); return new Proxy(function () {}, { get() { touched.push(n); return undefined; }, apply() { touched.push(n); } }); } });
  let ran = 0;
  try { if (coverAlt) for (const r of records) { coverAlt({ id: String(r.id), artist: String(r.artist).trim(), album: String(r.album).trim(), year: r.year }); ran++; } } catch (e) { touched.push('threw: ' + e.message); }
  for (const [n, d] of saved) { if (d) Object.defineProperty(globalThis, n, d); else delete globalThis[n]; }
  t('a. coverAlt touches no network / DOM / storage / timer global (trapped) for any record', !!coverAlt && ran === N && touched.length === 0, touched.slice(0, 3).join(','));
}
const counts = [0, 0, 0, 0, 0, 0];
let altOk = 0; const altBad = []; const alts = new Map();
for (const r of records) {
  let alt = '';
  try { alt = coverAlt ? coverAlt({ id: String(r.id), artist: r.artist.trim(), album: r.album.trim(), year: r.year }) : ''; } catch (_) { alt = ''; }
  alts.set(r.id, alt);
  const has = !!alt && alt.includes(r.artist) && alt.includes(r.album) && alt.includes(String(r.year));
  const f = alt ? classify(r, alt, head(r) + ' vinyl record cover') : -1;
  if (has && f >= 0 && f === famOfId(r.id)) { altOk++; counts[f]++; } else altBad.push(r.id);
}
t(`a. all ${N} records get a non-empty alt`, records.every((r) => alts.get(r.id)), `${[...alts.values()].filter(Boolean).length}/${N}`);
t('b. every alt has artist, album, year and exactly one family (= id % 6)', altOk === N, altBad.length ? 'bad ids: ' + altBad.slice(0, 10).join(',') : `${N}/${N}`);
info('family counts [Blake Zuniga, Blake Z Music, Zuniga, Zuniga Music, Blake Zuniga guitar, folk blues] = ' + JSON.stringify(counts));
t('c. six families equal (max - min <= 2)', Math.max(...counts) - Math.min(...counts) <= 2 && counts.reduce((a, b) => a + b, 0) === N);
if (alts.get('002')) info('example 002: ' + alts.get('002'));

// ---------- a (wiring) + f (network): the real module mounted in Chrome on a stand-in page ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jsonld': 'application/ld+json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml' };
const STAND_IN = '<!doctype html><meta charset="utf-8"><body><div id="h"></div><script type="module">import { mountVinylVault } from "/apps/vinyl-vault/vinyl-vault.js"; window.__vv = mountVinylVault(document.getElementById("h"), { recordsUrl: "/apps/vinyl-vault/records.json" });</script>';
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/__t963u-standin.html') { r.writeHead(200, { 'content-type': MIME['.html'] }); return r.end(STAND_IN); }
  const f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
  if (!f.startsWith(root) || !existsSync(f)) { r.writeHead(404); return r.end('nf'); }
  try { r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(readFileSync(f)); } catch (_) { r.writeHead(404); r.end('nf'); }
});
await new Promise((res) => server.listen(0, res));
const origin = 'http://localhost:' + server.address().port;
let chromium = null;
try { ({ chromium } = await import(process.env.PW || '/workspace/website/node-checks/node_modules/playwright-core/index.mjs')); } catch (e) { console.log('ENV playwright-core missing: ' + e.message); server.close(); process.exit(2); }
let browser = null;
try { browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); } catch (e) { console.log('ENV Chrome did not start: ' + e.message); server.close(); process.exit(2); }
try {
  // (1) stand-in mount
  {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 } });
    const page = await ctx.newPage();
    const reqs = [];
    page.on('request', (rq) => reqs.push(rq.url()));
    await page.goto(origin + '/__t963u-standin.html', { waitUntil: 'load', timeout: 60000 });
    let mounted = true;
    await page.waitForFunction((n) => document.getElementById('h').querySelectorAll('.vv-cell').length >= n, N, { timeout: 30000 }).catch(() => { mounted = false; });
    const grid = await page.evaluate(() => [...document.getElementById('h').querySelectorAll('.vv-cell')].map((b) => ({ id: b.dataset.id, alt: (b.querySelector('img') || {}).alt || '' })));
    t(`a. mounted vinyl-vault.js renders one grid cell per record (${N})`, mounted && grid.length === N && new Set(grid.map((g) => g.id)).size === N, `${grid.length}`);
    const byId = new Map(records.map((r) => [String(r.id), r]));
    const badGrid = grid.filter((g) => { const r = byId.get(g.id); return !r || classify(r, g.alt, head(r) + ' vinyl record cover') !== famOfId(r.id) || g.alt !== alts.get(r.id); });
    t('a. every mounted grid <img>.alt equals coverAlt(record) with artist, album, year, family', badGrid.length === 0, badGrid.length ? 'bad ids: ' + badGrid.slice(0, 6).map((g) => g.id).join(',') : `${grid.length}/${grid.length}`);
    const pick = records[Math.min(5, N - 1)];
    await page.evaluate((id) => document.getElementById('h').querySelector(`.vv-cell[data-id="${id}"]`).click(), String(pick.id));
    await page.waitForTimeout(400);
    const popAlt = await page.evaluate(() => { const i = document.getElementById('h').querySelector('.vv-pop img'); return i ? i.alt : null; });
    t('a. the popup image alt (show()) equals coverAlt(record) of the clicked record', popAlt === alts.get(pick.id) && classify(pick, popAlt || '', head(pick) + ' vinyl record cover') === famOfId(pick.id), `${pick.id}: ${popAlt}`);
    // t963u round 2 (O7/O8/O9): open EVERY record's popup; each popup alt equals coverAlt(record) and no <img> in the vault is ever left with an empty alt.
    const popBad = []; let emptyAlt = 0;
    for (const r of records) {
      const res = await page.evaluate(async (id) => {
        const h = document.getElementById('h');
        const cell = h.querySelector(`.vv-cell[data-id="${id}"]`);
        if (!cell) return { alt: null, empty: 1 };
        cell.click();
        for (let k = 0; k < 40 && !h.querySelector('.vv-pop img'); k++) await new Promise((q) => setTimeout(q, 25));
        const i = h.querySelector('.vv-pop img');
        return { alt: i ? i.alt : null, empty: [...h.querySelectorAll('img')].filter((x) => !x.alt).length };
      }, String(r.id));
      emptyAlt += res.empty;
      if (res.alt !== alts.get(r.id)) popBad.push(r.id);
    }
    t(`a. the popup image alt equals coverAlt(record) for EVERY one of the ${N} records (open each in turn)`, popBad.length === 0, popBad.length ? 'bad ids: ' + popBad.slice(0, 8).join(',') : `${N}/${N}`);
    t('a. no mounted <img> (grid or popup) has an empty alt, checked in the initial grid and after every popup open', emptyAlt === 0, `${emptyAlt} empty`);
    const foreign = reqs.filter((u) => !u.startsWith(origin + '/apps/vinyl-vault/') && u !== origin + '/__t963u-standin.html');
    t('f. mounting the vault asks only same-origin /apps/vinyl-vault/ URLs (no new fetch / preload / third party)', foreign.length === 0, foreign.slice(0, 3).join(' '));
    // t963u round 2 (O37): inside /apps/vinyl-vault/ only records.json, module/asset files and covers listed in records.json may be asked for.
    const coverSet = new Set(records.map((r) => '/apps/vinyl-vault/' + r.cover));
    const inVault = [...new Set(reqs.filter((u) => u.startsWith(origin + '/apps/vinyl-vault/')).map((u) => u.slice(origin.length).split('?')[0]))];
    const strayVault = inVault.filter((u) => !(coverSet.has(u) || u === '/apps/vinyl-vault/records.json' || /^\/apps\/vinyl-vault\/[\w.-]+\.(m?js|css|png|svg|webp)$/.test(u)));
    t('f. every request the mounted vault makes under /apps/vinyl-vault/ is records.json, a module/asset file or a cover listed in records.json (no extra fetch)', strayVault.length === 0, strayVault.slice(0, 3).join(' '));
    await ctx.close();
  }
  // (2) the real home page: no vault request on first paint
  {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const reqs = [];
    page.on('request', (rq) => reqs.push(rq.url()));
    let loaded = true;
    await page.goto(origin + '/', { waitUntil: 'load', timeout: 120000 }).catch(() => { loaded = false; });
    await page.waitForTimeout(2000);
    const vaultReqs = reqs.filter((u) => /\/apps\/vinyl-vault\/|collection\.jsonld|records\.json|\/covers?\//i.test(u) && !/\/apps\/vinyl-vault\/icon\.svg$/.test(u)); // icon.svg is the home tile's own icon
    t('f. the real index.html load requests nothing under apps/vinyl-vault/, collection.jsonld, records.json or a cover (load + 2 s)', loaded && reqs.length > 3 && vaultReqs.length === 0, `${reqs.length} requests` + (vaultReqs.length ? '; vault: ' + vaultReqs.slice(0, 3).join(' ') : ''));
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }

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
t(`d. all ${N} covers in the image sitemap with loc, title, caption (artist, album, year, family)`, smOk === N, smBad.length ? `${smOk}/${N}, bad: ${smBad.slice(0, 10).join(',')}` : `${N}/${N}`);
t(`d. sitemap image count = ${N} covers + OG`, imgs.size === N + 1, `${imgs.size}`);

// ---------- e: JSON-LD ----------
const ldBlocks = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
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
  t(`e. ${N} MusicAlbum entries with name, byArtist, datePublished, image, isPartOf #vinyl-vault`, ok === N && parts.length === N && coll.collectionSize === N, `${ok}/${parts.length}`);
}
const html = rd('index.html');
const graphOf = (h) => { try { return ldBlocks(h).flatMap((b) => JSON.parse(b)['@graph'] || []); } catch (_) { return null; } };
const g1 = graphOf(html);
t('e. index.html JSON-LD parses', !!g1 && g1.length > 0);
if (g1) {
  const byId = (id) => g1.find((n) => n['@id'] === id);
  const person = byId(BLAKE) || {};
  t('e. graph has WebSite, Person #blake, MusicGroup #zuniga, ProfilePage', ['#website:WebSite', '#blake:Person', '#zuniga:MusicGroup', '#profilepage:ProfilePage'].every((s) => { const [i, ty] = s.split(':'); const n = byId(SITE + i); return n && [].concat(n['@type']).includes(ty); }));
  const role = person.alumniOf || {};
  const band = byId(SITE + '#zuniga');
  t('e. Person alumniOf = OrganizationRole "former member" around a MusicGroup node with @id, name, https url', role['@type'] === 'OrganizationRole' && role.roleName === 'former member' && !!role.alumniOf && role.alumniOf['@type'] === 'MusicGroup' && !!role.alumniOf['@id'] && !!role.alumniOf.name && /^https:\/\//.test(role.alumniOf.url || '') && !!band);
  // DATA FINGERPRINT (reason: the former-band node crawlers read; unchanged since ba754ae)
  t('e. data fingerprint: alumniOf band node unchanged (sha256 of canonical JSON)', sha(role.alumniOf) === 'b3c02ce6eaea514587ed248fed951b6a6a2aa35300e7a1fa31f72e9f307112da', sha(role.alumniOf).slice(0, 12));
  const sa = person.sameAs;
  t('e. Person sameAs is a unique list of https URLs', Array.isArray(sa) && sa.length > 0 && new Set(sa).size === sa.length && sa.every((u) => /^https:\/\/[^\s]+$/.test(u)), `${(sa || []).length}`);
  // DATA FINGERPRINT (reason: JSON-LD nodes + sameAs are text crawlers read; any edit to them must be a deliberate, approved change). Provenance: the three nodes equal ba754ae byte-for-byte as canonical JSON; sameAs = ba754ae list + approved t495u edits.
  const FP_NODES = '540ab04215265b30de608ba261a973ede3aef5c23d1d1fea30cbd730ebe2eaae', FP_SAMEAS = '590bf9d13b0353437c297b2597c52367e32a9bf45a455ab8ef1eee3feefade25';
  const others = g1.filter((n) => ![BLAKE, COLL].includes(n['@id']));
  t('e. data fingerprint: WebSite + MusicGroup + ProfilePage nodes unchanged (sha256 of canonical JSON)', others.length === 3 && sha(others) === FP_NODES, sha(others).slice(0, 12));
  t('e. data fingerprint: Person sameAs list unchanged (sha256 of canonical JSON)', sha(sa) === FP_SAMEAS, sha(sa).slice(0, 12));
  // t963u round 2 (O20): the rest of the Person node (all but the approved alumniOf / sameAs) is a data fingerprint; every @id appears once.
  const { alumniOf: _a, sameAs: _s, ...personRest } = person;
  t('e. data fingerprint: Person #blake fields other than alumniOf / sameAs unchanged (sha256 of canonical JSON)', sha(personRest) === '9f473e7ca21089a421f1a6e73833c8b360b72f000ef86df7aae0392ceca6bcfb', sha(personRest).slice(0, 12));
  const idCount = (i) => g1.filter((x) => x['@id'] === i).length;
  t('e. graph: every @id appears once (no duplicate #blake / #vinyl-vault node) and the graph is exactly WebSite, Person, MusicGroup, ProfilePage, Collection', new Set(g1.map((x) => x['@id'])).size === g1.length && idCount(BLAKE) === 1 && idCount(COLL) === 1 && g1.length === 5, `${g1.length} nodes`);
  const n = byId(COLL);
  t('e. index.html has one tiny Collection node linked to #blake (no inlined albums)', !!n && n['@type'] === 'Collection' &&
    n.creator && n.creator['@id'] === BLAKE && n.collectionSize === records.length && !('hasPart' in n) && JSON.stringify(n).length < 600,
  n ? `${JSON.stringify(n).length} bytes` : 'missing');
}

// ---------- f: no load-path change (behavior) ----------
// widget registry (real modules, Node): the vault tile is registered, ids unique and all active; widget-ids.js owns the ids.
try {
  const ids = await import(pathToFileURL(path.join(root, 'widget-ids.js')).href);
  const w = await import(pathToFileURL(path.join(root, 'widgets.js')).href);
  const list = w.widgets.map((x) => x.id);
  t('f. widgets.js registers the vinyl-vault tile; ids unique and all in widget-ids ACTIVE; no retired id', list.includes('vinyl-vault') && new Set(list).size === list.length && list.every((i) => ids.ACTIVE.includes(i)) && !list.some((i) => ids.RETIRED.includes(i)), list.join(','));
  const vt = w.widgets.find((x) => x.id === 'vinyl-vault');
  t('f. vault tile has a title, an icon and a mount function (the vault is only loaded on tap)', !!vt && !!vt.title && !!(vt.icon || vt.iconSrc) && typeof vt.mount === 'function');
} catch (e) { t('f. widgets.js / widget-ids.js import in Node', false, e.message); }
// the one rel=alternate is the only index.html reference; the vault is never linked as a first-paint resource
const alternates = [...html.matchAll(/<link\b[^>]*>/g)].map((m) => m[0]).filter((l) => /collection\.jsonld/.test(l));
t('f. index.html references collection.jsonld only as ONE <link rel="alternate" type="application/ld+json"> (never downloaded by browsers)', alternates.length === 1 && /rel="alternate"/.test(alternates[0]) && /type="application\/ld\+json"/.test(alternates[0]) && html.split('collection.jsonld').length === 2);
// t963u round 2 (O38): the allowed alternate tag itself is exactly rel/type/href -> the vault's collection.jsonld (nothing else rides along in it)
{
  const a = alternates[0] || '';
  const attrs = [...a.matchAll(/\s([\w:-]+)=/g)].map((m) => m[1]).sort().join(',');
  const href = (a.match(/href="([^"]*)"/) || [])[1] || '';
  t('f. the one alternate link has only rel, type, href and href resolves to apps/vinyl-vault/collection.jsonld', attrs === 'href,rel,type' && path.posix.normalize(href) === 'apps/vinyl-vault/collection.jsonld' && !/build-seo/.test(a), a.slice(0, 120));
}
// t963u round 2 (O34): the no-JS fallback is still on the page (a <noscript> carrying the name)
t('f. index.html keeps a <noscript> fallback that names Blake Zuniga', /<noscript>[\s\S]*Blake Zuniga[\s\S]*<\/noscript>/.test(html));
for (const p of ['index.html', 'widgets.js', 'harness.js', 'apps/vinyl-vault/vinyl-vault.js', '404.html']) {
  let s = rdOpt(p) || '';
  if (p === 'index.html') s = s.replace(alternates[0] || '', '');
  t(`f. ${p} does not reference collection.jsonld or the build script${p === 'index.html' ? ' (except the one alternate link)' : ''}`, !/collection\.jsonld|build-seo/.test(s));
}
// SEO data cost, absolute: gzip of every JSON-LD block + the alternate link < 2304 B (the old rule was a gzip delta vs the baseline < 2304 B)
const seoBytes = Buffer.from(ldBlocks(html).join('\n') + (alternates[0] || ''));
const gz6 = gzipSync(seoBytes, { level: 6 }).length, gz9 = gzipSync(seoBytes, { level: 9 }).length;
info(`SEO data in index.html: raw ${seoBytes.length} B, gzip-6 ${gz6} B, gzip-9 ${gz9} B`);
t('g. SEO data in index.html costs < 2304 B gzip (JSON-LD blocks + alternate link)', gz6 < 2304 && gz9 < 2304);
// t963u round 2 (O43): WHOLE-page gzip too. Ceiling = gzip of the ba754ae page (a size constant: 106422 B at level 6, 106211 B at level 9) + the 2304 B SEO budget.
const wg6 = gzipSync(Buffer.from(html), { level: 6 }).length, wg9 = gzipSync(Buffer.from(html), { level: 9 }).length;
info(`whole index.html gzip: level 6 ${wg6} B (ceiling ${106422 + 2304}), level 9 ${wg9} B (ceiling ${106211 + 2304})`);
t('g. whole index.html gzip stays under the ba754ae page size + 2304 B (level 6 and 9)', wg6 < 106422 + 2304 && wg9 < 106211 + 2304);
// static first-paint reference set (absolute): nothing under apps/vinyl-vault/ or a records / cover URL
function firstPaintRefs(readF) {
  const refs = []; const seen = new Set();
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
      if (/^[a-z]+:|^\/\//i.test(u) || !/^\.{0,2}\/|^[\w-]+(\/[\w.-]+)*\.m?js$/.test(u)) continue;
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
const fp = firstPaintRefs((p) => rdOpt(p));
info(`first-paint URL references: ${fp.refs.length} (${fp.files.length} local modules)`);
// eager kinds only (script / link / img / static import): dynimport / fetch / new URL are the lazy tap-time loads, proven lazy by the Chrome request row above. icon.svg is the tile's own icon.
const vaultRefs = fp.refs.filter((r) => /:(script|link|img|import):/.test(r) && /apps\/vinyl-vault|records\.json|collection\.jsonld|\/covers?\//i.test(r) && r !== 'index.html:link:apps/vinyl-vault/collection.jsonld' && !/apps\/vinyl-vault\/icon\.svg$/.test(r));
t('g. eager first-paint references (script / link / img / static import) hold no vault module, records.json, cover or collection.jsonld (but the one rel=alternate)', vaultRefs.length === 0, vaultRefs.slice(0, 3).join(' '));
t('g. vinyl-vault.js not in the first-paint module set', !fp.files.includes('apps/vinyl-vault/vinyl-vault.js'));
// ---------- g: records ----------
const RECORDS_FP = '32efd6521366a7f1f6d360aeedade5c39443f4323b681dbf1bb6822893ea85e0';
const rest = records.filter((r) => String(r.id) !== '114');
// DATA FINGERPRINT (reason: the catalog text a visitor sees; a changed year / album / link on any untouched record must be deliberate). Provenance: the first 110 records = ba754ae list minus 081/102/111.
t('g. data fingerprint: the 110 records other than 114 unchanged (sha256 of canonical JSON)', rest.length === 110 && sha(rest) === RECORDS_FP, `${rest.length}: ${sha(rest).slice(0, 12)}`);
const r114 = records[records.length - 1] || {};
t('g. id 114 They Only Come Out at Night (The Edgar Winter Group) is the last record', r114.id === '114' && r114.artist === 'The Edgar Winter Group' && r114.album === 'They Only Come Out at Night');
t('t802u: removed ids 081, 102, 111 and their artist+album are absent from records.json', records.every((x) => !t802uIsRemoved(x)));
void t802uMinus;
// printed, NOT gating: what changed in the ten formerly byte-pinned files vs the baseline
try {
  const stat = git('diff', '--stat', BASE, '--', 'harness.css', 'harness.js', 'widgets.js', 'chrome.css', 'chrome.js', 'amp-chrome.css', 'amp-chrome.js', 'amp-transit.css', 'widget-ids.js', 'layout-runtime.js', '404.html', 'index.html', 'apps/vinyl-vault/vinyl-vault.js').trim();
  info('changed-files report vs ' + BASE.slice(0, 7) + ' (report only, not a gate):');
  for (const l of (stat || '(none)').split('\n')) info('  ' + l);
} catch (_) { info('changed-files report unavailable (baseline not in this clone)'); }

// ---------- h: robots ----------
t('h. robots.txt keeps Sitemap: https://blakezuniga.com/sitemap.xml', /^Sitemap: https:\/\/blakezuniga\.com\/sitemap\.xml\s*$/m.test(rd('robots.txt')));

// ---------- i: no ZP / editor / photo manager ----------
const dotDir = (p) => p.split('/').slice(0, -1).some((s) => s.startsWith('.'));
const banned = listed.filter((p) => !dotDir(p) && !p.startsWith('checks/') && p !== 'zuniga-philosophy/icon.svg' && /(^|\/)(zuniga-philosophy\/|zp-hook\.js|layout-editor|editor\/)|photo-?manager/i.test(p));
t('i. no Zuniga Philosophy / layout editor / photo manager files (git-listed; dot-directories skipped)', banned.length === 0, banned.slice(0, 6).join(', '));
t('i. no ?zp=1 / ?edit=1 hook in index.html', !/[?&]zp=1|[?&]edit=1/.test(html));

console.log(fails ? `FAIL t479u-vv-seo (${fails} failing)` : 'PASS t479u-vv-seo');
process.exit(fails ? 1 : 0);

=== PLANTS LOG (/workspace/website/checks-main-a-t963u-wt/checks/logs/t479u-vv-seo-t963u-plants.log) ===
# t479u-vv-seo plants (new = checks/proposed-t963u/t479u-vv-seo.mjs, old = checks/t479u-vv-seo.mjs); 2026-12-10T03:45:02.593Z
REAL CODE: OLD exit 0  NEW exit 0
plant 1 [BEHAVIOR] sitemap caption of Jeff Beck - Wired set to a wrong family (Zuniga Music tail)
   change: replace in sitemap.xml: Wired (1976) vinyl record cover, from Zuniga's vin -> Wired (1976) vinyl record cover, from the Zuniga M
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-1
   OLD exit 1 FAIL d. all 111 covers in the image sitemap with loc, title, caption (artist, album, year, family) — 110/111, bad: 002 // FAIL t479u-vv-seo (1 failing)
   NEW exit 1 FAIL d. all 111 covers in the image sitemap with loc, title, caption (artist, album, year, family) — 110/111, bad: 002 // FAIL t479u-vv-seo (1 failing)  => as required
plant 2 [BEHAVIOR] add <script src> for apps/vinyl-vault/vinyl-vault.js to index.html
   change: replace in index.html: <link rel="alternate" type="application/ld+json" h -> <link rel="alternate" type="application/ld+json" h
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-2
   OLD exit 1 FAIL f. index.html identical to baseline outside the JSON-LD block (t495u: -.seo-copy CSS line, -.seo-copy div, +alternate link) // FAIL g. first-paint request references unchanged except the exact t857u self-hosting delta (T857U_REFS: removed + added, multiset; t495u alternate jsonld link e // FAIL g. vinyl-vault.js not in the first-paint module set
   NEW exit 1 FAIL f. the real index.html load requests nothing under apps/vinyl-vault/, collection.jsonld, records.json or a cover (load + 2 s) — 53 requests; vault: http:// // FAIL g. eager first-paint references (script / link / img / static import) hold no vault module, records.json, cover or collection.jsonld (but the one rel=alter // FAIL g. vinyl-vault.js not in the first-paint module set  => as required
plant 3 [BEHAVIOR] add modulepreload for vinyl-vault.js to index.html
   change: replace in index.html: <link rel="alternate" type="application/ld+json" h -> <link rel="alternate" type="application/ld+json" h
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-3
   OLD exit 1 FAIL f. index.html identical to baseline outside the JSON-LD block (t495u: -.seo-copy CSS line, -.seo-copy div, +alternate link) // FAIL g. first-paint request references unchanged except the exact t857u self-hosting delta (T857U_REFS: removed + added, multiset; t495u alternate jsonld link e // FAIL t479u-vv-seo (2 failing)
   NEW exit 1 FAIL f. the real index.html load requests nothing under apps/vinyl-vault/, collection.jsonld, records.json or a cover (load + 2 s) — 70 requests; vault: http:// // FAIL g. eager first-paint references (script / link / img / static import) hold no vault module, records.json, cover or collection.jsonld (but the one rel=alter // FAIL t479u-vv-seo (2 failing)  => as required
plant 4 [BEHAVIOR] grid image alt assignment removed in vinyl-vault.js (img.alt = coverAlt(r) -> img.alt = '')
   change: replace in apps/vinyl-vault/vinyl-vault.js:       img.alt = coverAlt(r); ->       img.alt = '';
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-4
   OLD exit 1 FAIL a. grid img.alt = coverAlt(r) // FAIL a. no empty alt assignments left (.alt = '') // FAIL t479u-vv-seo (2 failing)
   NEW exit 1 FAIL a. every mounted grid <img>.alt equals coverAlt(record) with artist, album, year, family — bad ids: 039,010,009,070,083,024 // FAIL a. no mounted <img> (grid or popup) has an empty alt — 111 empty // FAIL t479u-vv-seo (2 failing)  => as required
plant 5 [BEHAVIOR] popup alt not set in show() (popImg.alt = coverAlt(r) -> popImg.alt = r.album)
   change: replace in apps/vinyl-vault/vinyl-vault.js:       popImg.alt = coverAlt(r); ->       popImg.alt = r.album;
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-5
   OLD exit 1 FAIL a. show() sets popImg.alt = coverAlt(r) // FAIL t479u-vv-seo (1 failing)
   NEW exit 1 FAIL a. the popup image alt (show()) equals coverAlt(record) of the clicked record — 006: Grasshopper // FAIL t479u-vv-seo (1 failing)  => as required
plant 6 [BEHAVIOR] coverAlt gives every record family 0 (wrong family text)
   change: replace in apps/vinyl-vault/vinyl-vault.js:   return coverHead(r) + ' vinyl record cover, ' +  ->   return coverHead(r) + ' vinyl record cover, ' + 
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-6
   OLD exit 1 FAIL b. every alt has artist, album, year and exactly one family (= id % 6) — bad ids: 001,002,003,004,005,007,008,009,010,011 // FAIL c. six families equal (max - min <= 2) // FAIL t479u-vv-seo (2 failing)
   NEW exit 1 FAIL b. every alt has artist, album, year and exactly one family (= id % 6) — bad ids: 001,002,003,004,005,007,008,009,010,011 // FAIL c. six families equal (max - min <= 2) // FAIL a. every mounted grid <img>.alt equals coverAlt(record) with artist, album, year, family — bad ids: 031,112,057,085,004,088  => as required
plant 7 [BEHAVIOR] vault mount fetches a third-party URL at mount time
   change: replace in apps/vinyl-vault/vinyl-vault.js:     say('Loading records…'); ->     say('Loading records…');\n    try { fetch('http
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-7
   OLD exit 1 FAIL f. vinyl-vault.js identical to baseline except comments, alt assignments and the helper block // FAIL f. vinyl-vault.js network primitives unchanged (fetch, import(), new URL, .src, preload, img) — 1,0,5,2,0,2 -> 2,0,5,2,0,2 // FAIL t479u-vv-seo (2 failing)
   NEW exit 1 FAIL f. mounting the vault asks only same-origin /apps/vinyl-vault/ URLs (no new fetch / preload / third party) — https://example.com/ping // FAIL t479u-vv-seo (1 failing)  => as required
plant 8 [BEHAVIOR] collection.jsonld collectionSize 111 -> 110
   change: replace in apps/vinyl-vault/collection.jsonld: "collectionSize": 111 -> "collectionSize": 110
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-8
   OLD exit 1 FAIL e. 111 MusicAlbum entries with name, byArtist, datePublished, image, isPartOf #vinyl-vault — 111/111 // FAIL t479u-vv-seo (1 failing)
   NEW exit 1 FAIL e. 111 MusicAlbum entries with name, byArtist, datePublished, image, isPartOf #vinyl-vault — 111/111 // FAIL t479u-vv-seo (1 failing)  => as required
plant 9 [BEHAVIOR] records.json record 050 album text edited (untouched record)
   change: replace in apps/vinyl-vault/records.json: "album": "In Through the Out Door" -> "album": "In Through The Out Door"
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-9
   OLD exit 1 FAIL d. all 111 covers in the image sitemap with loc, title, caption (artist, album, year, family) — 110/111, bad: 050 // FAIL e. 111 MusicAlbum entries with name, byArtist, datePublished, image, isPartOf #vinyl-vault — 110/111 // FAIL g. records equal ba754ae list minus 081/102/111 (same order, deep-equal)
   NEW exit 1 FAIL d. all 111 covers in the image sitemap with loc, title, caption (artist, album, year, family) — 110/111, bad: 050 // FAIL e. 111 MusicAlbum entries with name, byArtist, datePublished, image, isPartOf #vinyl-vault — 110/111 // FAIL g. data fingerprint: the 110 records other than 114 unchanged (sha256 of canonical JSON) — 110: 9c4c3f0a8187  => as required
plant 10 [BEHAVIOR] index.html JSON-LD WebSite node name changed
   change: replace in index.html: "@type":"WebSite" -> "@type":"WebSite","alternateName":"Hacked"
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-10
   OLD exit 1 FAIL e. existing graph (WebSite, Person #blake, MusicGroup, ProfilePage) unchanged outside the t495u Person edits // FAIL t479u-vv-seo (1 failing)
   NEW exit 0   => !!! NOT AS REQUIRED
plant 11 [BEHAVIOR] index.html Person sameAs loses link.me/bpz82
   change: replace in index.html: "https://link.me/bpz82", -> 
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-11
   OLD exit 1 FAIL e. t495u: every baseline Person sameAs kept (Curl Tapes about URL in apex slash form) // FAIL t479u-vv-seo (1 failing)
   NEW exit 1 FAIL e. data fingerprint: Person sameAs list unchanged (sha256 of canonical JSON) — bebd528d6b81 // FAIL t479u-vv-seo (1 failing)  => as required
plant 12 [BEHAVIOR] widgets.js no longer registers the vault tile
   change: replace in widgets.js:   vinylVaultWidget(),   // Vinyl Vault (Blake, 23  -> 
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-12
   OLD exit 1 FAIL f. widgets.js equals baseline + t845u hunks only // FAIL t479u-vv-seo (1 failing)
   NEW exit 1 FAIL f. widgets.js registers the vinyl-vault tile; ids unique and all in widget-ids ACTIVE; no retired id — contact,collaborative-projects,zuniga-philosophy // FAIL f. vault tile has a title, an icon and a mount function (the vault is only loaded on tap) // FAIL t479u-vv-seo (2 failing)  => as required
plant 13 [BEHAVIOR] a Zuniga Philosophy hook file appears (zp-hook.js)
   change: write zp-hook.js
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-13
   OLD exit 1 FAIL i. no Zuniga Philosophy / layout editor / photo manager files — zp-hook.js // FAIL t479u-vv-seo (1 failing)
   NEW exit 1 FAIL i. no Zuniga Philosophy / layout editor / photo manager files (git-listed; dot-directories skipped) — zp-hook.js // FAIL t479u-vv-seo (1 failing)  => as required
plant 14 [BEHAVIOR] index.html gains ?zp=1 hook
   change: replace in index.html: <link rel="alternate" -> <!-- ?zp=1 --><link rel="alternate"
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-14
   OLD exit 1 FAIL f. index.html identical to baseline outside the JSON-LD block (t495u: -.seo-copy CSS line, -.seo-copy div, +alternate link) // FAIL i. no ?zp=1 / ?edit=1 hook in index.html // FAIL t479u-vv-seo (2 failing)
   NEW exit 1 FAIL i. no ?zp=1 / ?edit=1 hook in index.html // FAIL t479u-vv-seo (1 failing)  => as required
plant 15 [HARMLESS] HARMLESS: comment line added to harness.js, trailing comment in amp-transit.css
   change: append to harness.js | append to amp-transit.css
   dir: /tmp/t963u-m1-t479u-vv-seo-plant-15
   OLD exit 1 FAIL f. harness.js equals baseline + t845u hunks only // FAIL f. amp-transit.css byte-identical to baseline // FAIL t479u-vv-seo (2 failing)
   NEW exit 0   => as required
SUMMARY: behavior plants all FAIL in NEW: false; harmless (OLD 1 / NEW 0); real-code NEW exit 0

# RE-RUN of plant 10 (the first plant 10, adding alternateName to the WebSite node, was a no-op for the NEW check's parsed JSON: a later duplicate alternateName key in the same object overrides it; the OLD check failed it only because it compares the bytes of the JSON block). Re-run with a unique new key:
REAL CODE: OLD exit 0  NEW exit 0
plant 1 [BEHAVIOR] index.html JSON-LD WebSite node gains a new field (x-plant) - re-run of plant 10, whose first version added a key that a later duplicate key in the same object overrode
   change: replace in index.html: "@type":"WebSite", -> "@type":"WebSite","x-plant":"Hacked",
   OLD exit 1 FAIL e. existing graph (WebSite, Person #blake, MusicGroup, ProfilePage) unchanged outside the t495u Person edits // FAIL t479u-vv-seo (1 failing)
   NEW exit 1 FAIL e. data fingerprint: WebSite + MusicGroup + ProfilePage nodes unchanged (sha256 of canonical JSON) — 85e15c43debd // FAIL t479u-vv-seo (1 failing)  => as required
SUMMARY: behavior plants all FAIL in NEW: true; harmless (OLD null / NEW null); real-code NEW exit 0

FINAL: with plant 10 re-run, behavior plants all FAIL in NEW: true (14 behavior + 1 harmless)

# ===== ROUND 2 (reviewer r1 fixes; new = checks/proposed-t963u/t479u-vv-seo.mjs, old = checks/t479u-vv-seo.mjs untouched) =====
round2 plant 1 [BEHAVIOR] popup alt wrong for record 050 only (popImg.alt)
   dir: /tmp/t963u-m1-m1-t479u-plant-1r2
   change: apps/vinyl-vault/vinyl-vault.js: popImg.alt = coverAlt(r); -> popImg.alt = r.id === '050' ? r.album : coverAlt(r);
   OLD exit 1 FAIL a. show() sets popImg.alt = coverAlt(r) // FAIL t479u-vv-seo (1 failing)
   NEW exit 1 FAIL a. the popup image alt equals coverAlt(record) for EVERY one of the 111 records (open each in turn) — bad ids: 050 // FAIL t479u-vv-seo (1 failing)  => as required
round2 plant 2 [BEHAVIOR] popup alt empty for record 090 only
   dir: /tmp/t963u-m1-m1-t479u-plant-2r2
   change: apps/vinyl-vault/vinyl-vault.js: popImg.alt = coverAlt(r); -> popImg.alt = r.id === '090' ? '' : coverAlt(r);
   OLD exit 1 FAIL a. show() sets popImg.alt = coverAlt(r) // FAIL t479u-vv-seo (1 failing)
   NEW exit 1 FAIL a. the popup image alt equals coverAlt(record) for EVERY one of the 111 records (open each in turn) — bad ids: 090 // FAIL a. no mounted <img> (grid or popup) has an empty alt, checked in the initial grid and after every popup open — 1 empty // FAIL t479u-vv-seo (2 failing)  => as required
round2 plant 3 [BEHAVIOR] coverAlt starts a fetch (side effect)
   dir: /tmp/t963u-m1-m1-t479u-plant-3r2
   change: apps/vinyl-vault/vinyl-vault.js: export function coverAlt(r) { -> export function coverAlt(r) { try { fetch('/apps/vinyl-vault
   OLD exit 1 FAIL f. helper block is pure (no fetch / import / URL / src / DOM / style) // FAIL f. vinyl-vault.js network primitives unchanged (fetch, import(), new URL, .src, preload, img) — 1,0,5,2,0,2 -> 2,0,5,2,0,2 // FAIL t479u-vv-seo (2 failing)
   NEW exit 1 FAIL a. coverAlt touches no network / DOM / storage / timer global (trapped) for any record — fetch,fetch,fetch  => as required
round2 plant 4 [BEHAVIOR] mount makes an extra same-origin fetch under /apps/vinyl-vault/
   dir: /tmp/t963u-m1-m1-t479u-plant-4r2
   change: apps/vinyl-vault/vinyl-vault.js: const res = await fetch(rurl.href -> fetch('/apps/vinyl-vault/extra-t963u.json').catch(() => {});
   OLD exit 1 FAIL f. vinyl-vault.js identical to baseline except comments, alt assignments and the helper block // FAIL f. vinyl-vault.js network primitives unchanged (fetch, import(), new URL, .src, preload, img) — 1,0,5,2,0,2 -> 2,0,5,2,0,2 // FAIL t479u-vv-seo (2 failing)
   NEW exit 1 FAIL f. every request the mounted vault makes under /apps/vinyl-vault/ is records.json, a module/asset file or a cover listed in records.json (no extra fetch) — /apps/vinyl-vault/extra-t963u.json // FAIL t479u-vv-seo (1 failing)  => as required
round2 plant 5 [BEHAVIOR] Person #blake jobTitle edited
   dir: /tmp/t963u-m1-m1-t479u-plant-5r2
   change: index.html: "jobTitle":" -> "jobTitle":"Senior 
   OLD exit 1 FAIL e. existing graph (WebSite, Person #blake, MusicGroup, ProfilePage) unchanged outside the t495u Person edits // FAIL t479u-vv-seo (1 failing)
   NEW exit 1 FAIL e. data fingerprint: Person #blake fields other than alumniOf / sameAs unchanged (sha256 of canonical JSON) — 8f6fb67bba08 // FAIL t479u-vv-seo (1 failing)  => as required
round2 plant 6 [BEHAVIOR] second JSON-LD block adds a duplicate #blake node
   dir: /tmp/t963u-m1-m1-t479u-plant-6r2
   change: index.html: </head> -> <script type="application/ld+json">{"@context":"https://sche
   OLD exit 1 FAIL e. existing graph (WebSite, Person #blake, MusicGroup, ProfilePage) unchanged outside the t495u Person edits // FAIL t479u-vv-seo (1 failing)
   NEW exit 1 FAIL e. graph: every @id appears once (no duplicate #blake / #vinyl-vault node) and the graph is exactly WebSite, Person, MusicGroup, ProfilePage, Collection — 6 nodes // FAIL t479u-vv-seo (1 failing)  => as required
round2 plant 7 [BEHAVIOR] noscript fallback removed (tag renamed)
   dir: /tmp/t963u-m1-m1-t479u-plant-7r2
   change: index.html: <noscript> -> <span>
   OLD exit 1 FAIL f. index.html identical to baseline outside the JSON-LD block (t495u: -.seo-copy CSS line, -.seo-copy div, +alternate link) // FAIL t479u-vv-seo (1 failing)
   NEW exit 1 FAIL f. index.html keeps a <noscript> fallback that names Blake Zuniga // FAIL t479u-vv-seo (1 failing)  => as required
round2 plant 8 [BEHAVIOR] alternate link carries an extra build-seo attribute
   dir: /tmp/t963u-m1-m1-t479u-plant-8r2
   change: index.html: href="apps/vinyl-vault/collection.jsonld"> -> href="apps/vinyl-vault/collection.jsonld" data-src="build-se
   OLD exit 1 FAIL f. index.html identical to baseline outside the JSON-LD block (t495u: -.seo-copy CSS line, -.seo-copy div, +alternate link) // FAIL f. index.html does not reference collection.jsonld or the build script (except the one t495u alternate link) // FAIL t479u-vv-seo (2 failing)
   NEW exit 1 FAIL f. the one alternate link has only rel, type, href and href resolves to apps/vinyl-vault/collection.jsonld — <link rel="alternate" type="application/ld+json" href="apps/vinyl-vault/collection.jsonld" data-src="build-seo.mjs"> // FAIL t479u-vv-seo (1 failing)  => as required
round2 plant 9 [BEHAVIOR] large non-SEO addition in index.html (4 KB incompressible comment)
   dir: /tmp/t963u-m1-m1-t479u-plant-9r2
   change: index.html: </head> -> <!-- 4c0f55ac4782119153bbccda99f1954772861442a565e83cab0b4f8
   OLD exit 1 FAIL f. index.html identical to baseline outside the JSON-LD block (t495u: -.seo-copy CSS line, -.seo-copy div, +alternate link) // FAIL g. index.html gzip delta < 2304 B // FAIL t479u-vv-seo (2 failing)
   NEW exit 1 FAIL g. whole index.html gzip stays under the ba754ae page size + 2304 B (level 6 and 9) // FAIL t479u-vv-seo (1 failing)  => as required
round2 plant 10 [HARMLESS] HARMLESS: comment in vinyl-vault.js and harness.js
   dir: /tmp/t963u-m1-m1-t479u-plant-10r2
   change: apps/vinyl-vault/vinyl-vault.js: appended | harness.js: appended
   OLD exit 1 FAIL f. harness.js equals baseline + t845u hunks only // FAIL f. vinyl-vault.js identical to baseline except comments, alt assignments and the helper block // FAIL t479u-vv-seo (2 failing)
   NEW exit 0   => as required
ROUND2 SUMMARY m1-t479u: all plants as required: true
codex
Round 2 verdict. I evaluated the supplied check code and plants log. The round 2 plants confirm several fixes, but some real regressions that the old check rejected can still exit zero under the new check.

1. **O1 — Yes.** `records.json` is an array of exactly 111 records. The new unique-ID row, 110-record fingerprint, and final id-114 row enforce the total together.
2. **O2 — Yes.** The vault module exports callable `coverAlt(record)`. The new export and trapped-call rows cover it.
3. **O3 — Yes.** All 111 records get nonempty helper alts. The new `all … records get a non-empty alt` row covers it.
4. **O4 — Yes.** Every helper alt contains artist, album, year, and exactly one approved phrase family matching `id % 6`. The new `every alt has artist, album, year and exactly one family` row and plant 6 cover it.
5. **O5 — Yes.** The six family counts sum to the catalog size and differ by at most two. The new `six families equal` row and plant 6 cover it.
6. **O6 — Yes.** Grid image alts match `coverAlt(record)`. The new mounted-grid alt row checks every record. Plant 4 confirms it.
7. **O7 — Yes.** Opening a record sets the popup image alt to that record’s `coverAlt` output. The new every-record popup row covers it. Round 2 plant 1 confirms a single-record regression is caught.
8. **O8 — No.** The old source row banned empty alt assignments. The new `no mounted <img> … has an empty alt` row catches empty alts at its sampling points. An alt cleared on pointer hover can pass because the check opens popups with programmatic clicks and never hovers.
9. **O9 — No.** The old source row enforced exactly two alt assignments, guarding against competing wording. An extra assignment that replaces a correct alt on hover can pass the new grid and popup checks.
10. **O10 — Yes.** The sitemap has no bare ampersands under the old entity rule. The new `no bare &` row is unchanged.
11. **O11 — Yes.** The sitemap declares the image namespace. The new `declares the image namespace` row is unchanged.
12. **O12 — Yes.** The sitemap has the homepage `<url>` entry. The new `homepage <url> present` row is unchanged.
13. **O13 — Yes.** The homepage sitemap includes the OG image. The new `OG image entry still present` row is unchanged.
14. **O14 — Yes.** All 111 covers exist locally and have the expected sitemap location, title, and caption, including the correct family. The new `all … covers in the image sitemap` row and plant 1 cover it.
15. **O15 — Yes.** The homepage sitemap image map contains 111 cover locations plus OG. The new `sitemap image count` row and O1’s catalog constraints cover it.
16. **O16 — Yes.** `collection.jsonld` exists and parses. The new `exists and parses` row is unchanged.
17. **O17 — Yes.** The standalone JSON-LD has the schema.org context, Collection type, `#vinyl-vault` identity, and `#blake` creator. The corresponding new Collection row is unchanged.
18. **O18 — Yes.** The standalone Collection has exactly 111 matching MusicAlbum entries and the correct collection size. The new `MusicAlbum entries` row and plant 8 cover it.
19. **O19 — Yes.** Homepage JSON-LD parses. The new `index.html JSON-LD parses` row covers it.
20. **O20 — Yes.** The existing graph nodes and protected Person fields remain intact outside the approved edits. The new graph and Person fingerprints plus the graph identity and cardinality row cover this. The plant 10 rerun and round 2 plants 5–6 confirm field and node regressions are caught.
21. **O21 — Yes.** Person `alumniOf` is a former-member OrganizationRole around the original band node. The new role row and nested band fingerprint cover it.
22. **O22 — Yes.** Person `sameAs` retains every baseline URL, including the normalized Curl Tapes URL. The new `Person sameAs list unchanged` fingerprint and plant 11 cover it.
23. **O23 — Yes.** The homepage Collection links to `#blake`, has the correct count, omits inlined albums, and stays below the serialized size limit. The new `one tiny Collection node` row covers those conditions, and the graph cardinality row also enforces uniqueness.
24. **O24 — No.** `harness.css` protects the baseline layout and visibility behavior. The new homepage request row and changed-files report can miss a rule that hides the vault tile.
25. **O25 — No.** `harness.js` protects harness behavior outside the approved hunks. The homepage load test can pass with broken tile click handling.
26. **O26 — No.** `widgets.js` protects widget behavior outside the approved hunks. Plant 12 proves removal of the vault registration is caught, but the registry and mount-function checks pass if the registered mount function does nothing. The stand-in mounts the vault directly.
27. **O27 — No.** `chrome.css` protects chrome presentation outside the approved hunks. A change that hides a chrome control can pass the new rows.
28. **O28 — No.** `chrome.js` protects baseline chrome interaction. The new checks can pass with a broken chrome control because they do not exercise it.
29. **O29 — No.** `amp-chrome.css` protects baseline amp chrome presentation. The new checks can miss a change that hides an amp control.
30. **O30 — No.** `amp-chrome.js` protects baseline amp chrome interaction. The new checks can miss a broken amp control.
31. **O31 — No.** `amp-transit.css` protects baseline transition behavior. The new checks can miss removal of a transition.
32. **O32 — No.** `widget-ids.js` protects the approved ID registry and its behavior. The new `ids unique and all in widget-ids ACTIVE; no retired id` row checks registered IDs, but can miss changes to the retired ID set that affect stored layouts.
33. **O33 — No.** `layout-runtime.js` protects baseline layout runtime behavior. The new checks can miss broken layout restoration because they do not exercise it.
34. **O34 — No.** Homepage behavior outside JSON-LD remains intact except for the approved changes. Round 2 plant 7 proves the fallback tag’s removal is caught, but the new `keeps a <noscript> fallback that names Blake Zuniga` row still passes if the fallback’s other content or links are removed.
35. **O35 — No.** Vault behavior outside the allowed SEO edits remains intact. The stand-in checks mount, image alts, popup opening, and some requests. A broken popup close handler can pass.
36. **O36 — No.** The alt helper has no network, import, URL, image-source, DOM, or styling side effects. Round 2 plant 3 proves direct `fetch` access is caught. The trap misses references captured by the module before the traps are installed. A browser document captured at import time can let `coverAlt` change the page title while preserving all checked outputs.
37. **O37 — No.** The vault’s network primitives remain unchanged. The new request rows catch the extra requests in plants 7 and round 2 plant 4, but permit an extra fetch to a listed cover or allowed module path. The in-vault row deduplicates URLs, so a repeat request can pass too.
38. **O38 — No.** The homepage permits only the sanctioned Collection alternate tag and bans `build-seo` references. Round 2 plant 8 catches the tested attribute form, but the new attribute scanner misses spaces before `=`. For example, `hreflang = "fr"` can change the alternate’s declared language and pass, while the old exact-tag exception rejects it.
39. **O39 — Yes.** `widgets.js` contains no `collection.jsonld` or `build-seo` reference. The corresponding new file-specific row is unchanged.
40. **O40 — Yes.** `harness.js` contains no `collection.jsonld` or `build-seo` reference. The corresponding new file-specific row is unchanged.
41. **O41 — Yes.** `vinyl-vault.js` contains no `collection.jsonld` or `build-seo` reference. The corresponding new file-specific row is unchanged.
42. **O42 — Yes.** `404.html` contains no `collection.jsonld` or `build-seo` reference. The corresponding new file-specific row is unchanged.
43. **O43 — Yes.** Whole-page gzip growth stays below 2,304 bytes at levels 6 and 9. The new whole-page gzip ceiling row enforces both limits. Round 2 plant 9 confirms a non-SEO increase is caught.
44. **O44 — Yes.** The first 110 records equal the baseline catalog minus the three removals. The new `110 records other than 114 unchanged` fingerprint and final-record row cover it. Plant 9 confirms an edit to a retained record is caught.
45. **O45 — Yes.** Exactly one record follows the retained 110, with id `114`, artist The Edgar Winter Group, and album They Only Come Out at Night. The new last-record, fingerprint, and unique-ID rows cover it together.
46. **O46 — Yes.** The three removed IDs and artist–album pairs are absent. The new `removed ids … and their artist+album are absent` row uses the same predicate.
47. **O47 — No.** The full first-paint URL-reference multiset stays unchanged outside the approved deltas. The new static and browser rows focus on vault-related requests. A new non-vault stylesheet or an extra non-vault fetch can pass.
48. **O48 — Yes.** `vinyl-vault.js` stays out of the first-paint module set. The matching new row and plant 2 cover it.
49. **O49 — Yes.** `robots.txt` retains the canonical sitemap directive. The new `robots.txt keeps Sitemap` row is unchanged.
50. **O50 — No.** The old filesystem walk banned Zuniga Philosophy, editor, and photo-manager files outside its explicit exclusions. The new git-listed row catches the ordinary `zp-hook.js` plant, but skips dot directories and ignored untracked paths that the old walk checked.
51. **O51 — Yes.** `index.html` has no `?zp=1` or `?edit=1` hook. The corresponding new row and plant 14 cover it.

REVIEW FAIL: 1) O8 empty alt assignments outside sampled states 2) O9 competing alt assignments 3) O24 harness CSS behavior 4) O25 harness JS behavior 5) O26 widget behavior beyond registration 6) O27 chrome CSS behavior 7) O28 chrome JS behavior 8) O29 amp chrome CSS behavior 9) O30 amp chrome JS behavior 10) O31 amp transition behavior 11) O32 widget ID registry behavior 12) O33 layout runtime behavior 13) O34 homepage behavior outside JSON-LD 14) O35 vault behavior outside SEO edits 15) O36 helper side effects through captured references 16) O37 extra allowed-path vault requests 17) O38 semantic alternate-link attribute changes 18) O47 non-vault first-paint reference changes 19) O50 banned files outside the git listing or under dot directories
