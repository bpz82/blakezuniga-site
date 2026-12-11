// t802u-vv-remove-three (Blake t802u, Dec 4 2026): remove three records from Vinyl Vault, 114 -> 111.
// Removed: 081 Kansas / Two for the Show, 102 Bad Company / Bad Company,
//          111 Bruce Springsteen & the E Street Band / Live/1975-85.
// Kept unchanged: 063 Bad Company / Straight Shooter, 089 Bruce Springsteen / Born in the U.S.A.,
//          114 The Edgar Winter Group / They Only Come Out at Night. No renumbering (id gaps stay).
// Runs: Node, no browser, no deps. Runtime < 2 s. Exit 0 = PASS, 1 = FAIL.
// Base for "unchanged" comparisons is 92ef57b read with git show; set T802U_BASE_REPO to a git repo path
// when running from an extracted tree that has no .git.
// MEASUREMENT CHANGE (Blake t996u, Dec 11 2026): Vinyl Vault adds ids 115-118 after 114 (111 -> 115). Changed: only the assertions the four records
//   move (records 111 -> 115, remaining-ids list gains 115-118 at the end, collection.jsonld size/hasPart, sitemap covers/loc, index.html node, llms.txt).
//   Not changed: every removal / keeper / deep-equal assertion. Gate for the addition: checks/t996u-vv-add-4.mjs.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { REMOVED } from './t802u-removed-records.mjs'; // the one owner of the removed-records set
import { equalsBasePlusT845u } from './t845u-allowed-diff.mjs';   // t845u MEASUREMENT CHANGE (Blake OK by name, card t852s4010)

const BASE = '92ef57b';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const gitRepo = process.env.T802U_BASE_REPO || root;
const V = 'apps/vinyl-vault/';
const read = (p) => readFileSync(path.join(root, p), 'utf8');
const base = (p) => execFileSync('git', ['-C', gitRepo, 'show', BASE + ':' + p], { maxBuffer: 1 << 28 });

const fails = [];
let n = 0;
const ok = (c, m) => { n++; if (!c) fails.push(m); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// order-insensitive deep equal (key order does not matter)
const canon = (v) => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;
const deq = (a, b) => same(canon(a), canon(b));
// en-dash / hyphen / spacing / &amp; variants compare equal
const norm = (s) => String(s).toLowerCase().replace(/[‐-―−]/g, '-').replace(/\s*\/\s*/g, '/')
  .replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

const KEEP = [
  { id: '063', artist: 'Bad Company', album: 'Straight Shooter', cover: 'covers/063-bad-company-straight-shooter.jpg' },
  { id: '089', artist: 'Bruce Springsteen', album: 'Born in the U.S.A.', cover: 'covers/089-bruce-springsteen-born-in-the-u-s-a.jpg' },
  { id: '114', artist: 'The Edgar Winter Group', album: 'They Only Come Out at Night', cover: 'covers/114-the-edgar-winter-group-they-only-come-out-at-night.jpg' },
];
const key = (a, b) => norm(a) + '|' + norm(b);
const removedKeys = REMOVED.map((r) => key(r.artist, r.album));
const URL114 = {
  spotify: 'https://open.spotify.com/album/4CNEJF5wYGqhOYEKq8ciu8',
  apple: 'https://music.apple.com/us/album/they-only-come-out-at-night/157273658',
  youtube: 'https://www.youtube.com/playlist?list=OLAK5uy_leM-T4nw999Gqj6jciZkx2QSkC_JvTSWE',
};

// ---- records.json ----
const recs = JSON.parse(read(V + 'records.json'));
const baseRecs = JSON.parse(base(V + 'records.json').toString('utf8'));
ok(Array.isArray(recs), 'records.json is a list');
ok(recs.length === 115, 'records.json has exactly 115 records, 111 + t996u ids 115-118 (got ' + recs.length + ')');
ok(baseRecs.length === 114, 'base ' + BASE + ' records.json has 114 (got ' + baseRecs.length + ')');
const ids = recs.map((r) => String(r.id));
ok(new Set(ids).size === ids.length, 'record ids are unique');
for (const r of REMOVED) {
  ok(!ids.includes(r.id), 'id ' + r.id + ' removed from records.json');
  ok(!recs.some((x) => removedKeys.includes(key(x.artist, x.album))), r.artist + ' / ' + r.album + ' absent by artist+album');
  ok(!recs.some((x) => x.cover === r.cover), 'no record points at ' + r.cover);
  ok(!existsSync(path.join(root, V + r.cover)), 'cover file ' + V + r.cover + ' is gone');
}
for (const k of KEEP) {
  const r = recs.find((x) => String(x.id) === k.id);
  const b = baseRecs.find((x) => String(x.id) === k.id);
  ok(!!r, 'keeper ' + k.id + ' present');
  if (!r) continue;
  ok(r.artist === k.artist && r.album === k.album, 'keeper ' + k.id + ' artist/album');
  ok(r.cover === k.cover, 'keeper ' + k.id + ' cover path');
  ok(existsSync(path.join(root, V + k.cover)), 'keeper ' + k.id + ' cover file exists');
  ok(b && r.year === b.year, 'keeper ' + k.id + ' year unchanged');
  ok(b && deq(r, b), 'keeper ' + k.id + ' deep-equal to ' + BASE);
}
const r114 = recs.find((x) => String(x.id) === '114');
if (r114) {
  ok(r114.year === 1972, '114 year 1972');
  for (const s of ['spotify', 'apple', 'youtube']) ok(r114[s] === URL114[s], '114 ' + s + ' album URL');
}
const expectIds = baseRecs.map((r) => String(r.id)).filter((i) => !REMOVED.some((x) => x.id === i));
ok(same(ids, expectIds.concat(['115', '116', '117', '118'])), 'remaining ids are exactly base ids minus 081/102/111, same order, then t996u ids 115-118, no extras, no renumbering');
for (const b of baseRecs) {
  if (REMOVED.some((x) => x.id === String(b.id))) continue;
  const r = recs.find((x) => String(x.id) === String(b.id));
  ok(r && deq(r, b), 'record ' + b.id + ' deep-equal to ' + BASE);
}

// ---- collection.jsonld ----
const coll = JSON.parse(read(V + 'collection.jsonld'));
const parts = coll.hasPart || [];
ok(coll.collectionSize === 115, 'collection.jsonld collectionSize 115 (got ' + coll.collectionSize + ')');
ok(parts.length === 115, 'collection.jsonld hasPart 115 (got ' + parts.length + ')');
const pArtist = (p) => (Array.isArray(p.byArtist) ? p.byArtist[0] : p.byArtist || {}).name || '';
const pKeys = parts.map((p) => key(pArtist(p), p.name));
for (const r of REMOVED) {
  ok(!pKeys.includes(key(r.artist, r.album)), 'collection.jsonld lacks ' + r.artist + ' / ' + r.album);
  ok(!parts.some((p) => String(p.image || '').endsWith('/' + r.cover)), 'collection.jsonld lacks image ' + r.cover);
}
for (const k of KEEP) {
  ok(pKeys.includes(key(k.artist, k.album)), 'collection.jsonld has ' + k.artist + ' / ' + k.album);
  ok(parts.some((p) => p.image === 'https://blakezuniga.com/' + V + k.cover), 'collection.jsonld has image ' + k.cover);
}

// ---- sitemap.xml ----
const sm = read('sitemap.xml');
const locs = [...sm.matchAll(/<image:loc>([^<]*)<\/image:loc>/g)].map((m) => m[1]);
const covers = locs.filter((l) => l.startsWith('https://blakezuniga.com/' + V + 'covers/'));
ok(covers.length === 115, 'sitemap has 115 vault cover image:loc (got ' + covers.length + ')');
ok(locs.length === 116, 'sitemap has 115 covers + OG = 116 image:loc (got ' + locs.length + ')');
ok(locs.includes('https://blakezuniga.com/assets/og/blake-zuniga-og.jpg'), 'sitemap keeps the OG image');
for (const r of REMOVED) ok(!sm.includes(r.cover), 'sitemap lacks ' + r.cover);
for (const k of KEEP) ok(covers.includes('https://blakezuniga.com/' + V + k.cover), 'sitemap has ' + k.cover);

// ---- index.html Collection node ----
const html = read('index.html');
const ld = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch (e) { return null; } });
const nodes = ld.filter(Boolean).flatMap((j) => (j['@graph'] ? j['@graph'] : [j]));
const cn = nodes.find((x) => x['@id'] === 'https://blakezuniga.com/#vinyl-vault');
ok(!!cn, 'index.html has Collection #vinyl-vault');
ok(cn && cn.collectionSize === 115, 'index.html Collection collectionSize 115 (got ' + (cn && cn.collectionSize) + ')');

// ---- llms.txt ----
const llms = read('llms.txt');
ok(/\b115 albums\b/.test(llms), 'llms.txt says 115 albums');
ok(!/\b114 albums\b/.test(llms), 'llms.txt no longer says 114 albums');

// ---- untouched files ----
const frozen = ['apps/vinyl-vault/vinyl-vault.js', 'apps/vinyl-vault/build-seo.mjs', 'harness.js', 'harness.css', 'widgets.js', 'chrome.js', 'chrome.css',
  'amp-chrome.js', 'amp-chrome.css', 'amp-transit.css', 'CNAME'];
for (const f of frozen) {
  let eq = false;
  // t845u MEASUREMENT CHANGE (Blake OK by name 4:05 PM ET Dec 5 2026): harness.js and chrome.css must equal the baseline plus exactly the t845u hunks (checks/t845u-allowed-diff.mjs); every other file stays byte-identical.
  const t845 = f === 'harness.js' || f === 'chrome.css';
  try { const cur = readFileSync(path.join(root, f)), b0 = base(f); eq = t845 ? equalsBasePlusT845u(f, b0, cur) : Buffer.compare(cur, b0) === 0; } catch (e) { /* missing */ }
  ok(eq, f + (t845 ? ' equals ' + BASE + ' + t845u hunks only' : ' byte-identical to ' + BASE));
}

if (fails.length) {
  console.log('t802u-vv-remove-three: FAIL (' + fails.length + ' of ' + n + ' assertions)');
  for (const f of fails) console.log('  - ' + f);
  process.exit(1);
}
console.log('t802u-vv-remove-three: PASS (' + n + ' assertions)');
