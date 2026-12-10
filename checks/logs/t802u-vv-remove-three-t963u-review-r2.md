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
session id: 01a25e7f-c994-7a70-8130-18cbbc5914c2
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

=== OLD CHECK (fb29421:checks/t802u-vv-remove-three.mjs) ===
// t802u-vv-remove-three (Blake t802u, Dec 4 2026): remove three records from Vinyl Vault, 114 -> 111.
// Removed: 081 Kansas / Two for the Show, 102 Bad Company / Bad Company,
//          111 Bruce Springsteen & the E Street Band / Live/1975-85.
// Kept unchanged: 063 Bad Company / Straight Shooter, 089 Bruce Springsteen / Born in the U.S.A.,
//          114 The Edgar Winter Group / They Only Come Out at Night. No renumbering (id gaps stay).
// Runs: Node, no browser, no deps. Runtime < 2 s. Exit 0 = PASS, 1 = FAIL.
// Base for "unchanged" comparisons is 92ef57b read with git show; set T802U_BASE_REPO to a git repo path
// when running from an extracted tree that has no .git.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { REMOVED } from './t802u-removed-records.mjs'; // the one owner of the removed-records set
import { equalsBasePlusT845u, T845U } from './t845u-allowed-diff.mjs';   // t845u MEASUREMENT CHANGE (Blake OK by name, card t852s4010)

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
ok(recs.length === 111, 'records.json has exactly 111 records (got ' + recs.length + ')');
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
ok(same(ids, expectIds), 'remaining ids are exactly base ids minus 081/102/111, same order, no extras, no renumbering');
for (const b of baseRecs) {
  if (REMOVED.some((x) => x.id === String(b.id))) continue;
  const r = recs.find((x) => String(x.id) === String(b.id));
  ok(r && deq(r, b), 'record ' + b.id + ' deep-equal to ' + BASE);
}

// ---- collection.jsonld ----
const coll = JSON.parse(read(V + 'collection.jsonld'));
const parts = coll.hasPart || [];
ok(coll.collectionSize === 111, 'collection.jsonld collectionSize 111 (got ' + coll.collectionSize + ')');
ok(parts.length === 111, 'collection.jsonld hasPart 111 (got ' + parts.length + ')');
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
ok(covers.length === 111, 'sitemap has 111 vault cover image:loc (got ' + covers.length + ')');
ok(locs.length === 112, 'sitemap has 111 covers + OG = 112 image:loc (got ' + locs.length + ')');
ok(locs.includes('https://blakezuniga.com/assets/og/blake-zuniga-og.jpg'), 'sitemap keeps the OG image');
for (const r of REMOVED) ok(!sm.includes(r.cover), 'sitemap lacks ' + r.cover);
for (const k of KEEP) ok(covers.includes('https://blakezuniga.com/' + V + k.cover), 'sitemap has ' + k.cover);

// ---- index.html Collection node ----
const html = read('index.html');
const ld = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch (e) { return null; } });
const nodes = ld.filter(Boolean).flatMap((j) => (j['@graph'] ? j['@graph'] : [j]));
const cn = nodes.find((x) => x['@id'] === 'https://blakezuniga.com/#vinyl-vault');
ok(!!cn, 'index.html has Collection #vinyl-vault');
ok(cn && cn.collectionSize === 111, 'index.html Collection collectionSize 111 (got ' + (cn && cn.collectionSize) + ')');

// ---- llms.txt ----
const llms = read('llms.txt');
ok(/\b111 albums\b/.test(llms), 'llms.txt says 111 albums');
ok(!/\b114 albums\b/.test(llms), 'llms.txt no longer says 114 albums');

// ---- untouched files ----
const frozen = ['apps/vinyl-vault/vinyl-vault.js', 'apps/vinyl-vault/build-seo.mjs', 'harness.js', 'harness.css', 'widgets.js', 'widget-ids.js', 'chrome.js', 'chrome.css',
  'amp-chrome.js', 'amp-chrome.css', 'amp-transit.css', 'CNAME'];
for (const f of frozen) {
  let eq = false;
  // t845u MEASUREMENT CHANGE (Blake OK by name 4:05 PM ET Dec 5 2026): harness.js and chrome.css must equal the baseline plus exactly the t845u hunks (checks/t845u-allowed-diff.mjs); every other file stays byte-identical.
  // t926u MEASUREMENT CHANGE (Dec 8 2026, Blake OK by name pt926u + t925u): widgets.js and widget-ids.js join harness.js / chrome.css (baseline + exactly the T845U hunks).
  const t845 = Object.hasOwn(T845U, f);
  try { const cur = readFileSync(path.join(root, f)), b0 = base(f); eq = t845 ? equalsBasePlusT845u(f, b0, cur) : Buffer.compare(cur, b0) === 0; } catch (e) { /* missing */ }
  ok(eq, f + (t845 ? ' equals ' + BASE + ' + t845u hunks only' : ' byte-identical to ' + BASE));
}

if (fails.length) {
  console.log('t802u-vv-remove-three: FAIL (' + fails.length + ' of ' + n + ' assertions)');
  for (const f of fails) console.log('  - ' + f);
  process.exit(1);
}
console.log('t802u-vv-remove-three: PASS (' + n + ' assertions)');

=== NEW CHECK (/workspace/website/checks-main-a-t963u-wt/checks/proposed-t963u/t802u-vv-remove-three.mjs) ===
// t802u-vv-remove-three (Blake t802u, Dec 4 2026): remove three records from Vinyl Vault, 114 -> 111.
// Removed: 081 Kansas / Two for the Show, 102 Bad Company / Bad Company,
//          111 Bruce Springsteen & the E Street Band / Live/1975-85.
// Kept unchanged: 063 Bad Company / Straight Shooter, 089 Bruce Springsteen / Born in the U.S.A.,
//          114 The Edgar Winter Group / They Only Come Out at Night. No renumbering (id gaps stay).
// Runs: Node + one headless Chrome part (the real vinyl-vault.js mounted on a stand-in page). Exit 0 = PASS, 1 = FAIL, 2 = ENV (git / Chrome missing).
// Optional root: argv[2] or $CHECK_ROOT, else the repo this file sits in (works from checks/ or checks/proposed-t963u/).
// t963u MEASUREMENT CHANGE: git baseline 92ef57b pins (:72 keepers deep-equal base, :80 ids equal base minus 3, :84 every other record deep-equal base, :54 base has 114,
//   :135 twelve frozen site files byte / T845U-hunk identical) ->
//   (1) ONE data fingerprint (sha256 of canonical JSON, in order) of the 110 non-114 records: this is also the id-order / no-renumbering pin; 114 has its own full rows (t545u + here);
//   (2) per-record schema and consistency: unique ascending ids, artist/album/integer year, https non-search links, cover is a real JPEG, every record exactly once in collection.jsonld and in the sitemap;
//   (3) the REAL vinyl-vault.js mounted on a stand-in page in Chrome: 111 cells, no removed title, the three keepers rendered, every cover request answered, removed cover URLs answer 404;
//   (4) the served tree (git-listed files outside checks/) holds no removed cover filename or removed record id/title;
//   (5) the REAL apps/vinyl-vault/build-seo.mjs run in a temp copy regenerates sitemap.xml, collection.jsonld and the index.html Collection node identical to the shipped ones
//       (replaces the byte pin on build-seo.mjs: a changed generator that writes different output fails); CNAME names the site host.
//   t845u-allowed-diff.mjs is no longer imported. REMOVED still comes from t802u-removed-records.mjs (the data owner).
import { readFileSync, existsSync, mkdtempSync, mkdirSync, cpSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
let root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || here);
if (!process.argv[2] && !process.env.CHECK_ROOT) while (!existsSync(path.join(root, 'index.html')) && path.dirname(root) !== root) root = path.dirname(root);
const { REMOVED } = await import(pathToFileURL(path.join(root, 'checks/t802u-removed-records.mjs')).href); // the one owner of the removed-records set
const V = 'apps/vinyl-vault/';
const fails = [];
let n = 0;
const ok = (c, m) => { n++; if (!c) fails.push(m); };
// t963u round 2 (missing input is FAIL): an unreadable / missing / unparseable input becomes a failing row and an empty value, never a crash or a skipped row.
const read = (p) => { try { return readFileSync(path.join(root, p), 'utf8'); } catch (e) { ok(false, 'input ' + p + ' is readable (' + e.code + ')'); return ''; } };
const readJson = (p, empty) => { const s0 = read(p); try { return JSON.parse(s0); } catch (e) { ok(false, 'input ' + p + ' parses as JSON'); return empty; } };
let listed;
try { listed = execFileSync('git', ['-C', root, 'ls-files', '-co', '--exclude-standard'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }).split('\n').filter(Boolean); }
catch (_) { console.log('ENV git ls-files failed'); process.exit(2); }

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((q) => [q, x[q]])) : x));
const sha = (v) => createHash('sha256').update(canon(v)).digest('hex');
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
const recs0 = readJson(V + 'records.json', []);
const recs = Array.isArray(recs0) ? recs0 : [];
ok(Array.isArray(recs0), 'records.json is a list');
ok(recs.length === 111, 'records.json has exactly 111 records (got ' + recs.length + ')');
const ids = recs.map((r) => String(r.id));
ok(new Set(ids).size === ids.length, 'record ids are unique');
ok(ids.every((x, k) => /^\d{3}$/.test(x) && (k === 0 || Number(x) > Number(ids[k - 1]))), 'record ids are three digits and strictly ascending (no renumbering / reordering)');
for (const r of REMOVED) {
  ok(!ids.includes(r.id), 'id ' + r.id + ' removed from records.json');
  ok(!recs.some((x) => removedKeys.includes(key(x.artist, x.album))), r.artist + ' / ' + r.album + ' absent by artist+album');
  ok(!recs.some((x) => x.cover === r.cover), 'no record points at ' + r.cover);
  ok(!existsSync(path.join(root, V + r.cover)), 'cover file ' + V + r.cover + ' is gone');
}
for (const k of KEEP) {
  const r = recs.find((x) => String(x.id) === k.id);
  ok(!!r, 'keeper ' + k.id + ' present');
  if (!r) continue;
  ok(r.artist === k.artist && r.album === k.album, 'keeper ' + k.id + ' artist/album');
  ok(r.cover === k.cover, 'keeper ' + k.id + ' cover path');
  ok(existsSync(path.join(root, V + k.cover)), 'keeper ' + k.id + ' cover file exists');
  ok(Number.isInteger(r.year) && r.year > 1900 && r.year < 2100, 'keeper ' + k.id + ' has an integer year');
}
const r114 = recs.find((x) => String(x.id) === '114');
// DATA FINGERPRINT (t963u round 2, O14/O18): the WHOLE of record 114 (every field: tracks, links, copyText, source ...) is unchanged. Provenance: the 114 record added by t545u, = the 92ef57b record.
ok(!!r114 && sha(r114) === '9ca1b247248d6aeba4d0dbcbd99c8d50d8d3e126f55b8ea981cbc49161de1cd3', 'data fingerprint: record 114 as a whole is unchanged, sha256 ' + (r114 ? sha(r114).slice(0, 12) : 'missing'));
if (r114) {
  ok(r114.year === 1972, '114 year 1972');
  for (const s of ['spotify', 'apple', 'youtube']) ok(r114[s] === URL114[s], '114 ' + s + ' album URL');
}
// DATA FINGERPRINT (reason: the catalog text a visitor sees, in order; a changed year / album / link / track / id order on any untouched record must be a deliberate edit). Provenance: = the 92ef57b list minus 081/102/111, 114 excluded (it has its own rows).
const rest = recs.filter((x) => String(x.id) !== '114');
ok(rest.length === 110 && sha(rest) === '32efd6521366a7f1f6d360aeedade5c39443f4323b681dbf1bb6822893ea85e0', 'data fingerprint: the 110 non-114 records (incl. keepers 063, 089; order = no renumbering) unchanged, sha256 ' + sha(rest).slice(0, 12));
// per-record schema and consistency
const badRec = recs.filter((x) => !(typeof x.artist === 'string' && x.artist.trim() && typeof x.album === 'string' && x.album.trim() && Number.isInteger(x.year) && x.year > 1900 && x.year < 2100 && typeof x.cover === 'string' && /^covers\/\d{3}-[^/]+\.jpg$/.test(x.cover) && x.cover.startsWith('covers/' + String(x.id) + '-')));
ok(badRec.length === 0, 'every record has artist, album, integer year and a covers/<its id>-slug.jpg cover (bad: ' + badRec.slice(0, 4).map((x) => x.id).join(',') + ')');
const badUrl = recs.filter((x) => ['spotify', 'apple', 'youtube'].some((k) => x[k] != null && !(typeof x[k] === 'string' && /^https:\/\//.test(x[k]) && !/\/search/i.test(x[k]))));
ok(badUrl.length === 0, 'every service link that is present is https and not a search URL (bad: ' + badUrl.slice(0, 4).map((x) => x.id).join(',') + ')');
const badJpg = recs.filter((x) => { try { const b = readFileSync(path.join(root, V + x.cover)); return !(b.length > 1000 && b[0] === 0xff && b[1] === 0xd8 && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9); } catch (_) { return true; } });
ok(badJpg.length === 0, 'every cover file exists and is a real JPEG (SOI + EOI markers) (bad: ' + badJpg.slice(0, 4).map((x) => x.id).join(',') + ')');

// ---- collection.jsonld ----
const coll = readJson(V + 'collection.jsonld', {});
const parts = Array.isArray(coll.hasPart) ? coll.hasPart : [];
ok(coll.collectionSize === 111, 'collection.jsonld collectionSize 111 (got ' + coll.collectionSize + ')');
ok(parts.length === 111, 'collection.jsonld hasPart 111 (got ' + parts.length + ')');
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
const onceInColl = recs.filter((x) => parts.filter((p) => p.image === 'https://blakezuniga.com/' + V + x.cover).length !== 1);
ok(onceInColl.length === 0, 'every record is in collection.jsonld exactly once (by image) (bad: ' + onceInColl.slice(0, 4).map((x) => x.id).join(',') + ')');

// ---- sitemap.xml ----
const sm = read('sitemap.xml');
const locs = [...sm.matchAll(/<image:loc>([^<]*)<\/image:loc>/g)].map((m) => m[1]);
const covers = locs.filter((l) => l.startsWith('https://blakezuniga.com/' + V + 'covers/'));
ok(covers.length === 111, 'sitemap has 111 vault cover image:loc (got ' + covers.length + ')');
ok(locs.length === 112, 'sitemap has 111 covers + OG = 112 image:loc (got ' + locs.length + ')');
ok(locs.includes('https://blakezuniga.com/assets/og/blake-zuniga-og.jpg'), 'sitemap keeps the OG image');
for (const r of REMOVED) ok(!sm.includes(r.cover), 'sitemap lacks ' + r.cover);
for (const k of KEEP) ok(covers.includes('https://blakezuniga.com/' + V + k.cover), 'sitemap has ' + k.cover);
const onceInSm = recs.filter((x) => covers.filter((l) => l === 'https://blakezuniga.com/' + V + x.cover).length !== 1);
ok(onceInSm.length === 0, 'every record cover is in the sitemap exactly once (bad: ' + onceInSm.slice(0, 4).map((x) => x.id).join(',') + ')');

// ---- index.html Collection node ----
const html = read('index.html');
const ld = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch (e) { return null; } });
const nodes = ld.filter(Boolean).flatMap((j) => (j['@graph'] ? j['@graph'] : [j]));
const cn = nodes.find((x) => x['@id'] === 'https://blakezuniga.com/#vinyl-vault');
ok(!!cn, 'index.html has Collection #vinyl-vault');
ok(cn && cn.collectionSize === 111, 'index.html Collection collectionSize 111 (got ' + (cn && cn.collectionSize) + ')');

// ---- llms.txt ----
const llms = read('llms.txt');
ok(/\b111 albums\b/.test(llms), 'llms.txt says 111 albums');
ok(!/\b114 albums\b/.test(llms), 'llms.txt no longer says 114 albums');

// ---- the served tree holds no trace of the removed records ----
const TEXT = /\.(json|jsonld|js|mjs|html|xml|txt|md|css|svg)$/i;
const served = listed.filter((p) => !p.startsWith('checks/') && !p.startsWith('vendor/') && TEXT.test(p) && existsSync(path.join(root, p)));
const traces = [];
for (const p of served) {
  let s; try { s = readFileSync(path.join(root, p), 'utf8'); } catch (_) { continue; }
  for (const r of REMOVED) {
    if (s.includes(r.cover.replace('covers/', ''))) traces.push(p + ' names ' + r.cover);
    if (/\.(json|jsonld)$/.test(p) && new RegExp('"id"\\s*:\\s*"' + r.id + '"').test(s)) traces.push(p + ' has id ' + r.id);
  }
}
ok(traces.length === 0, 'no served text file (' + served.length + ' scanned, outside checks/ and vendor/) names a removed cover file or a removed record id (' + traces.slice(0, 3).join('; ') + ')');
ok(!listed.some((p) => REMOVED.some((r) => p === V + r.cover)), 'no removed cover file is in the tree (git-listed)');

// ---- CNAME ----
ok(read('CNAME').trim() === 'blakezuniga.com', 'CNAME names the site host (blakezuniga.com)');

// ---- the real build-seo.mjs regenerates the shipped SEO files (replaces the byte pin on the generator) ----
try {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 't963u-t802u-seo-'));
  mkdirSync(path.join(tmp, 'apps'), { recursive: true });
  cpSync(path.join(root, 'apps/vinyl-vault'), path.join(tmp, 'apps/vinyl-vault'), { recursive: true, filter: (s) => !/\/covers(\/|$)/.test(s.slice(root.length)) && !/\/collection\.jsonld$/.test(s) });
  // t963u round 2 (O35): the temp copy starts WITHOUT the shipped outputs (no collection.jsonld, a stub sitemap, an index.html whose Collection node says 0),
  // so a generator that exits 0 without writing anything leaves them different from the shipped ones and fails.
  writeFileSync(path.join(tmp, 'index.html'), html.replace(/"collectionSize":\s*111/, '"collectionSize":0'));
  writeFileSync(path.join(tmp, 'sitemap.xml'), sm.replace(/<image:image>[\s\S]*<\/image:image>/, '<!-- stub -->'));
  ok(html.includes('"collectionSize"') && !existsSync(path.join(tmp, V + 'collection.jsonld')), 'the generator temp copy starts without the shipped outputs');
  const lm = (sm.match(/<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/) || [])[1];
  ok(!!lm, 'sitemap.xml has a <lastmod> date for the generator run');
  execFileSync(process.execPath, [path.join(tmp, 'apps/vinyl-vault/build-seo.mjs'), '--lastmod', lm || '2000-01-01'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const rd2 = (p) => readFileSync(path.join(tmp, p), 'utf8');
  ok(rd2('sitemap.xml') === sm, 'build-seo.mjs (real, in a temp copy) regenerates sitemap.xml identical to the shipped one');
  ok(rd2(V + 'collection.jsonld') === read(V + 'collection.jsonld'), 'build-seo.mjs regenerates collection.jsonld identical to the shipped one');
  ok(rd2('index.html') === html, 'build-seo.mjs regenerates the index.html Collection node identical to the shipped one');
} catch (e) { ok(false, 'build-seo.mjs runs in a temp copy: ' + String(e.message).split('\n')[0]); }

// ---- the real vinyl-vault.js mounted on a stand-in page ----
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.jsonld': 'application/ld+json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css' };
const STAND_IN = '<!doctype html><meta charset="utf-8"><body><div id="h"></div><script type="module">import { mountVinylVault } from "/apps/vinyl-vault/vinyl-vault.js"; window.__vv = mountVinylVault(document.getElementById("h"), { recordsUrl: "/apps/vinyl-vault/records.json" });</script>';
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/__t963u-standin.html') { r.writeHead(200, { 'content-type': MIME['.html'] }); return r.end(STAND_IN); }
  const f = path.join(root, u);
  if (!f.startsWith(root) || !existsSync(f) || !path.extname(f)) { r.writeHead(404); return r.end('nf'); }
  try { r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(readFileSync(f)); } catch (_) { r.writeHead(404); r.end('nf'); }
});
await new Promise((res) => server.listen(0, res));
const origin = 'http://localhost:' + server.address().port;
let chromium = null;
try { ({ chromium } = await import(process.env.PW || '/workspace/website/node-checks/node_modules/playwright-core/index.mjs')); } catch (e) { console.log('ENV playwright-core missing: ' + e.message); server.close(); process.exit(2); }
let browser = null;
try { browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] }); } catch (e) { console.log('ENV Chrome did not start: ' + e.message); server.close(); process.exit(2); }
try {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 } });
  const page = await ctx.newPage();
  const bad = [];
  page.on('response', (rs) => { if (rs.status() >= 400 && /\/apps\/vinyl-vault\//.test(rs.url())) bad.push(rs.status() + ' ' + rs.url().replace(origin, '')); });
  await page.goto(origin + '/__t963u-standin.html', { waitUntil: 'load', timeout: 60000 });
  let mounted = true;
  await page.waitForFunction(() => document.getElementById('h').querySelectorAll('.vv-cell').length >= 100, null, { timeout: 30000 }).catch(() => { mounted = false; });
  await page.evaluate(() => { const g = document.getElementById('h').querySelector('.vv-grid'); if (g) g.scrollIntoView(); for (const i of document.getElementById('h').querySelectorAll('img')) i.loading = 'eager'; });
  await page.waitForTimeout(2500);
  const cells = await page.evaluate(() => [...document.getElementById('h').querySelectorAll('.vv-cell')].map((b) => ({ id: b.dataset.id, label: b.getAttribute('aria-label') || '', text: b.textContent || '', ok: (() => { const i = b.querySelector('img'); return !!i && i.complete && i.naturalWidth > 0; })() })));
  ok(mounted && cells.length === 111, 'the mounted vault shows 111 cells (got ' + cells.length + ')');
  ok(new Set(cells.map((c) => c.id)).size === cells.length, 'mounted cells have unique record ids');
  for (const r of REMOVED) ok(!cells.some((c) => c.id === r.id) && !cells.some((c) => norm(c.label) === norm(r.artist + ' \u2014 ' + r.album)), 'the mounted vault shows no cell for ' + r.artist + ' / ' + r.album);
  for (const k of KEEP) { const c = cells.find((x) => x.id === k.id); ok(!!c && c.label.includes(k.artist) && c.label.includes(k.album), 'the mounted vault shows keeper ' + k.id + ' ' + k.artist + ' / ' + k.album); }
  // t963u round 2 (O34): open each keeper's popup in the mounted vault: title, year and service buttons come from the record
  for (const k of KEEP) {
    const rec = recs.find((x) => String(x.id) === k.id);
    if (!rec) continue;
    const pop = await page.evaluate(async (id) => {
      const h = document.getElementById('h');
      const cell = h.querySelector(`.vv-cell[data-id="${id}"]`);
      if (!cell) return null;
      cell.click();
      for (let q = 0; q < 40 && !h.querySelector('.vv-pop:not([hidden]) .vv-btn'); q++) await new Promise((z) => setTimeout(z, 25));
      const p = h.querySelector('.vv-pop');
      return p ? { text: p.textContent || '', hrefs: [...p.querySelectorAll('a.vv-btn')].map((a) => a.href), img: (p.querySelector('img') || {}).src || '' } : null;
    }, k.id);
    ok(!!pop && pop.text.includes(k.artist + ' \u2014 ' + k.album) && (!rec.year || pop.text.includes(String(rec.year))) && pop.img.endsWith('/' + V + k.cover), 'the mounted popup for keeper ' + k.id + ' shows its title, year and cover');
    const want = ['spotify', 'apple', 'youtube'].map((q) => rec[q]).filter(Boolean);
    ok(!!pop && want.length > 0 && want.every((u) => pop.hrefs.includes(u)), 'the mounted popup for keeper ' + k.id + ' links to the record\'s service URLs (' + (pop ? pop.hrefs.length : 0) + ' buttons)');
  }
  const broken = cells.filter((c) => !c.ok);
  ok(broken.length === 0, 'every mounted cover image decodes (broken: ' + broken.slice(0, 4).map((c) => c.id).join(',') + ')');
  ok(bad.length === 0, 'no mounted-vault request under apps/vinyl-vault/ answers 4xx/5xx (' + bad.slice(0, 3).join(', ') + ')');
  for (const r of REMOVED) { const st = await page.evaluate(async (u) => (await fetch(u, { cache: 'no-store' })).status, '/' + V + r.cover); ok(st === 404, 'the served tree answers 404 for the removed cover ' + r.cover + ' (got ' + st + ')'); }
  await ctx.close();
} finally { await browser.close(); server.close(); }

if (fails.length) {
  console.log('t802u-vv-remove-three: FAIL (' + fails.length + ' of ' + n + ' assertions)');
  for (const f of fails) console.log('  - ' + f);
  process.exit(1);
}
console.log('t802u-vv-remove-three: PASS (' + n + ' assertions)');

=== PLANTS LOG (/workspace/website/checks-main-a-t963u-wt/checks/logs/t802u-vv-remove-three-t963u-plants.log) ===
# t802u-vv-remove-three plants (new = checks/proposed-t963u/t802u-vv-remove-three.mjs, old = /tmp/t963u-old-t802u-vv-remove-three.mjs); 2026-12-10T03:53:31.929Z
REAL CODE: OLD exit 0  NEW exit 0
plant 1 [BEHAVIOR] re-add record 081 Kansas to records.json (new first element)
   change: replace in apps/vinyl-vault/records.json: [\n  {\n    "id": "001" -> [\n  {"id":"081","artist":"Kansas","album":"Two for
   dir: /tmp/t963u-m1-t802u-vv-remove-three-plant-1r
   OLD exit 1   - records.json has exactly 111 records (got 112) //   - id 081 removed from records.json //   - Kansas / Two for the Show absent by artist+album
   NEW exit 1   - records.json has exactly 111 records (got 112) //   - record ids are three digits and strictly ascending (no renumbering / reordering) //   - id 081 removed from records.json  => as required
plant 2 [BEHAVIOR] index.html Collection node collectionSize 111 -> 114
   change: replace in index.html: "collectionSize":111 -> "collectionSize":114
   dir: /tmp/t963u-m1-t802u-vv-remove-three-plant-2r
   OLD exit 1   - index.html Collection collectionSize 111 (got 114)
   NEW exit 1   - index.html Collection collectionSize 111 (got 114) //   - build-seo.mjs regenerates the index.html Collection node identical to the shipped one  => as required
plant 3 [BEHAVIOR] collection.jsonld collectionSize 111 -> 114
   change: replace in apps/vinyl-vault/collection.jsonld: "collectionSize": 111 -> "collectionSize": 114
   dir: /tmp/t963u-m1-t802u-vv-remove-three-plant-3r
   OLD exit 1   - collection.jsonld collectionSize 111 (got 114)
   NEW exit 1   - collection.jsonld collectionSize 111 (got 114) //   - build-seo.mjs regenerates collection.jsonld identical to the shipped one  => as required
plant 4 [BEHAVIOR] llms.txt says 114 albums again
   change: replace in llms.txt: collection of 111 albums -> collection of 114 albums
   dir: /tmp/t963u-m1-t802u-vv-remove-three-plant-4r
   OLD exit 1   - llms.txt says 111 albums //   - llms.txt no longer says 114 albums
   NEW exit 1   - llms.txt says 111 albums //   - llms.txt no longer says 114 albums  => as required
plant 5 [BEHAVIOR] removed cover file 081 comes back on disk
   change: write apps/vinyl-vault/covers/081-kansas-two-for-the-show.jpg
   dir: /tmp/t963u-m1-t802u-vv-remove-three-plant-5r
   OLD exit 1   - cover file apps/vinyl-vault/covers/081-kansas-two-for-the-show.jpg is gone
   NEW exit 1   - cover file apps/vinyl-vault/covers/081-kansas-two-for-the-show.jpg is gone //   - no removed cover file is in the tree (git-listed) //   - the served tree answers 404 for the removed cover covers/081-kansas-two-for-the-show.jpg (got 200)  => as required
plant 6 [BEHAVIOR] sitemap names the removed cover 102 again (comment line)
   change: replace in sitemap.xml: <!-- Vinyl Vault covers -> <!-- covers/102-bad-company-bad-company.jpg --><!-
   dir: /tmp/t963u-m1-t802u-vv-remove-three-plant-6r
   OLD exit 1   - sitemap lacks covers/102-bad-company-bad-company.jpg
   NEW exit 1   - sitemap lacks covers/102-bad-company-bad-company.jpg //   - no served text file (65 scanned, outside checks/ and vendor/) names a removed cover file or a removed record id (sitemap.xml names covers/102-bad-company-ba //   - build-seo.mjs (real, in a temp copy) regenerates sitemap.xml identical to the shipped one  => as required
plant 7 [BEHAVIOR] keeper 063 year changed (untouched record)
   change: replace in apps/vinyl-vault/records.json: "album": "Straight Shooter",\n    "year": 1975 -> "album": "Straight Shooter",\n    "year": 1976
   dir: /tmp/t963u-m1-t802u-vv-remove-three-plant-7r
   OLD exit 1   - keeper 063 year unchanged //   - keeper 063 deep-equal to 92ef57b //   - record 063 deep-equal to 92ef57b
   NEW exit 1   - data fingerprint: the 110 non-114 records (incl. keepers 063, 089; order = no renumbering) unchanged, sha256 c381305470e0 //   - build-seo.mjs (real, in a temp copy) regenerates sitemap.xml identical to the shipped one //   - build-seo.mjs regenerates collection.jsonld identical to the shipped one  => as required
plant 8 [BEHAVIOR] records re-ordered: ids 001 and 002 swap their id strings (renumbering / order)
   change: replace in apps/vinyl-vault/records.json: "id": "001" -> "id": "002x"
   dir: /tmp/t963u-m1-t802u-vv-remove-three-plant-8r
   OLD exit 1   - remaining ids are exactly base ids minus 081/102/111, same order, no extras, no renumbering //   - record 001 deep-equal to 92ef57b
   NEW exit 1   - record ids are three digits and strictly ascending (no renumbering / reordering) //   - data fingerprint: the 110 non-114 records (incl. keepers 063, 089; order = no renumbering) unchanged, sha256 335fde12aea8 //   - every record has artist, album, integer year and a covers/<its id>-slug.jpg cover (bad: 002x)  => as required
plant 9 [BEHAVIOR] build-seo.mjs writes a different image title (' vinyl, ' -> ' vinyl record, ')
   change: replace in apps/vinyl-vault/build-seo.mjs: coverHead(r) + ' vinyl, ' -> coverHead(r) + ' vinyl record, '
   dir: /tmp/t963u-m1-t802u-vv-remove-three-plant-9r
   OLD exit 1   - apps/vinyl-vault/build-seo.mjs byte-identical to 92ef57b
   NEW exit 1   - build-seo.mjs (real, in a temp copy) regenerates sitemap.xml identical to the shipped one  => as required
plant 10 [BEHAVIOR] CNAME changed
   change: write CNAME
   dir: /tmp/t963u-m1-t802u-vv-remove-three-plant-10r
   OLD exit 1   - CNAME byte-identical to 92ef57b
   NEW exit 1   - CNAME names the site host (blakezuniga.com)  => as required
plant 11 [BEHAVIOR] vinyl-vault.js mounts the list without its first record (110 cells)
   change: replace in apps/vinyl-vault/vinyl-vault.js: build(parsed.list); -> build(parsed.list.slice(1));
   dir: /tmp/t963u-m1-t802u-vv-remove-three-plant-11r
   OLD exit 1   - apps/vinyl-vault/vinyl-vault.js byte-identical to 92ef57b
   NEW exit 1   - the mounted vault shows 111 cells (got 110)  => as required
plant 12 [BEHAVIOR] a removed id 111 appears in an extra served json (apps/vinyl-vault/extra.json)
   change: write apps/vinyl-vault/extra.json
   dir: /tmp/t963u-m1-t802u-vv-remove-three-plant-12r
   OLD exit 0 
   NEW exit 1   - no served text file (66 scanned, outside checks/ and vendor/) names a removed cover file or a removed record id (apps/vinyl-vault/extra.json has id 111)  => as required
plant 13 [HARMLESS] HARMLESS: comment added to build-seo.mjs, harness.css, chrome.js (output unchanged)
   change: append to apps/vinyl-vault/build-seo.mjs | append to harness.css | append to chrome.js
   dir: /tmp/t963u-m1-t802u-vv-remove-three-plant-13r
   OLD exit 1   - apps/vinyl-vault/build-seo.mjs byte-identical to 92ef57b //   - harness.css equals 92ef57b + t845u hunks only //   - chrome.js byte-identical to 92ef57b
   NEW exit 0   => as required
SUMMARY: behavior plants all FAIL in NEW: true; harmless (OLD 1 / NEW 0); real-code NEW exit 0

# ===== ROUND 2 (reviewer r1 fixes; new = checks/proposed-t963u/t802u-vv-remove-three.mjs, old = checks/t802u-vv-remove-three.mjs untouched) =====
round2 plant 1 [BEHAVIOR] record 114 gains an extra property (full-record change)
   dir: /tmp/t963u-m1-m1-t802u-plant-1r2
   change: apps/vinyl-vault/records.json: "cover": "covers/114-the-edgar-winter-group-they-only-come-o -> "cover": "covers/114-the-edgar-winter-group-they-only-come-o
   OLD exit 1 
   NEW exit 1   => as required
round2 plant 2 [BEHAVIOR] build-seo.mjs exits 0 without writing anything
   dir: /tmp/t963u-m1-m1-t802u-plant-2r2
   change: apps/vinyl-vault/build-seo.mjs: const raw = JSON.parse( -> process.exit(0); const raw = JSON.parse(
   OLD exit 1 
   NEW exit 1   => as required
round2 plant 3 [BEHAVIOR] popup title shows only the album (artist dropped)
   dir: /tmp/t963u-m1-m1-t802u-plant-3r2
   change: apps/vinyl-vault/vinyl-vault.js: popTitle.textContent = r.artist + ' — ' + r.album; -> popTitle.textContent = r.album;
   OLD exit 1 
   NEW exit 1   => as required
round2 plant 4 [BEHAVIOR] popup has no Spotify link
   dir: /tmp/t963u-m1-m1-t802u-plant-4r2
   change: apps/vinyl-vault/vinyl-vault.js: let href = tl[key] || r[key]; -> let href = key === 'spotify' ? '' : (tl[key] || r[key]);
   OLD exit 1 
   NEW exit 1   => as required
round2 plant 5 [BEHAVIOR] records.json missing
   dir: /tmp/t963u-m1-m1-t802u-plant-5r2
   change: apps/vinyl-vault/records.json: removed
   OLD exit 1 
   NEW exit 1   => as required
round2 plant 6 [BEHAVIOR] collection.jsonld missing
   dir: /tmp/t963u-m1-m1-t802u-plant-6r2
   change: apps/vinyl-vault/collection.jsonld: removed
   OLD exit 1 
   NEW exit 1   => as required
round2 plant 7 [HARMLESS] HARMLESS: comment in vinyl-vault.js, chrome.js and amp-chrome.css
   dir: /tmp/t963u-m1-m1-t802u-plant-7r2
   change: apps/vinyl-vault/vinyl-vault.js: appended | chrome.js: appended | amp-chrome.css: appended
   OLD exit 1 
   NEW exit 0   => as required
ROUND2 SUMMARY m1-t802u: all plants as required: true

# round-2 failure reasons (the t802u check prints "  - <assertion>" lines, not FAIL lines):
round2 plant 1: NEW exit 1: data fingerprint: record 114 as a whole is unchanged, sha256 1e2310104f61
round2 plant 2: NEW exit 1: build-seo.mjs (real, in a temp copy) regenerates sitemap.xml identical to the shipped one // build-seo.mjs runs in a temp copy: ENOENT: no such file or directory, open '/tmp/t963u-t802u-seo-2EfiFT/apps/vinyl-vault/collection.jsonld'
round2 plant 3: NEW exit 1: the mounted popup for keeper 063 shows its title, year and cover // the mounted popup for keeper 089 shows its title, year and cover // the mounted popup for keeper 114 shows its title, year and cover
round2 plant 4: NEW exit 1: the mounted popup for keeper 063 links to the record's service URLs (2 buttons) // the mounted popup for keeper 089 links to the record's service URLs (2 buttons) // the mounted popup for keeper 114 links to the record's service URLs (2 buttons)
round2 plant 5: NEW exit 1: input apps/vinyl-vault/records.json is readable (ENOENT) // input apps/vinyl-vault/records.json parses as JSON // records.json has exactly 111 records (got 0) // keeper 063 present
round2 plant 6: NEW exit 1: input apps/vinyl-vault/collection.jsonld is readable (ENOENT) // input apps/vinyl-vault/collection.jsonld parses as JSON // collection.jsonld collectionSize 111 (got undefined) // collection.jsonld hasPart 111 (got 0)
round2 plant 7: NEW exit 0: t802u-vv-remove-three: PASS (96 assertions)
codex
Looped assertions are grouped by row, with the IDs they cover. The removed IDs are 081, 102, and 111. The keeper IDs are 063, 089, and 114.

| Old claim | Caught by the new check? |
|---|---|
| O1. `records.json` is a list. | Yes. `records.json is a list`. |
| O2. `records.json` contains exactly 111 records. | Yes. `records.json has exactly 111 records`; round 1 plant 1. |
| O3. The `92ef57b` baseline catalog contains exactly 114 records. | No. The fingerprints pin the retained data. No row checks the original catalog count. |
| O4. Each removed ID is absent from `records.json`. | Yes. `id … removed from records.json`, one row per removed ID. |
| O5. All three removed artist/album pairs are absent after normalization. | Yes. The `absent by artist+album` rows use the same normalized set of all three pairs. |
| O6. No record points to any of the three removed cover paths. | Yes. `no record points at …`, one row per removed cover. |
| O7. Each removed cover file is absent from disk. | Yes. `cover file … is gone`, one row per removed cover; round 1 plant 5. |
| O8. Record IDs are unique. | Yes. `record ids are unique`. |
| O9. Each keeper ID is present. | Yes. `keeper … present`. |
| O10. Each keeper has the expected artist and album. | Yes. `keeper … artist/album`. |
| O11. Each keeper has the expected cover path. | Yes. `keeper … cover path`. |
| O12. Each keeper cover file exists. | Yes. `keeper … cover file exists`. |
| O13. Each keeper’s year equals its baseline year. | Yes. The non-114 fingerprint covers 063 and 089, and the whole-record 114 fingerprint covers 114. Round 1 plant 7 demonstrates the year check. |
| O14. Each keeper’s full record equals its baseline record, ignoring object key order. | Yes. Both canonical fingerprints cover all fields; round 2 plant 1 demonstrates this for an extra field on 114. |
| O15. Record 114 has year 1972. | Yes. `114 year 1972`. |
| O16. Record 114 has the expected Spotify album URL. | Yes. `114 spotify album URL`. |
| O17. Record 114 has the expected Apple Music album URL. | Yes. `114 apple album URL`. |
| O18. Record 114 has the expected YouTube album URL. | Yes. `114 youtube album URL`. |
| O19. The remaining IDs are exactly the baseline IDs minus the three removals, in baseline order, with no extras or renumbering. | Yes. The ordered non-114 fingerprint, whole-record 114 fingerprint, and strictly ascending ID row together pin the full sequence. |
| O20. Every retained record deep-equals its baseline record, ignoring object key order. | Yes. The two canonical fingerprints cover all 111 records. |
| O21. `collection.jsonld` declares `collectionSize` 111. | Yes. `collection.jsonld collectionSize 111`; round 1 plant 3. |
| O22. `collection.jsonld` has 111 `hasPart` entries. | Yes. `collection.jsonld hasPart 111`. |
| O23. `collection.jsonld` omits each removed artist/album pair. | Yes. The `collection.jsonld lacks …` artist/album rows. |
| O24. `collection.jsonld` omits each removed cover image. | Yes. The `collection.jsonld lacks image …` rows. |
| O25. `collection.jsonld` includes each keeper artist/album pair. | Yes. The `collection.jsonld has …` artist/album rows. |
| O26. `collection.jsonld` includes each keeper’s expected absolute image URL. | Yes. The `collection.jsonld has image …` rows. |
| O27. The sitemap has 111 Vault cover `image:loc` entries. | Yes. `sitemap has 111 vault cover image:loc`. |
| O28. The sitemap has 112 total `image:loc` entries. | Yes. `sitemap has 111 covers + OG = 112 image:loc`. |
| O29. The sitemap includes the expected OG image URL. | Yes. `sitemap keeps the OG image`. |
| O30. The sitemap omits each removed cover path. | Yes. The `sitemap lacks …` rows; round 1 plant 6. |
| O31. The sitemap includes each keeper’s expected absolute cover URL. | Yes. The `sitemap has …` keeper cover rows. |
| O32. `index.html` contains the JSON-LD node with the Vinyl Vault `@id`. | Yes. `index.html has Collection #vinyl-vault`. |
| O33. That node declares `collectionSize` 111. | Yes. `index.html Collection collectionSize 111`; round 1 plant 2. |
| O34. `llms.txt` says `111 albums`. | Yes. `llms.txt says 111 albums`; round 1 plant 4. |
| O35. `llms.txt` no longer says `114 albums`. | Yes. `llms.txt no longer says 114 albums`; round 1 plant 4. |
| O36. `vinyl-vault.js` preserves the baseline implementation and behavior. | No. The stand-in mount and keeper popup rows catch the regressions in round 1 plant 11 and round 2 plants 3–4. A regression confined to a non-keeper popup can still pass. |
| O37. `build-seo.mjs` preserves the baseline implementation and behavior. | No. The regeneration rows catch output drift against the shipped files and catch a no-op generator. A generator change that alters sitemap image titles can pass if the shipped sitemap is regenerated with those same titles. |
| O38. `harness.js` equals the baseline plus exactly the approved hunks. | No. The stand-in mounts the Vault directly, so harness integration can regress without failing a row. |
| O39. `harness.css` preserves its baseline content with any approved hunks. | No. The check does not exercise the site harness styling. |
| O40. `widgets.js` equals the baseline plus exactly the approved hunks. | No. No row exercises widget behavior. |
| O41. `widget-ids.js` equals the baseline plus exactly the approved hunks. | No. No row exercises widget ID handling. |
| O42. `chrome.js` is byte-identical to the baseline. | No. No row exercises site chrome behavior. |
| O43. `chrome.css` equals the baseline plus exactly the approved hunks. | No. No row exercises site chrome styling. |
| O44. `amp-chrome.js` is byte-identical to the baseline. | No. No row exercises AMP chrome behavior. |
| O45. `amp-chrome.css` is byte-identical to the baseline. | No. No row exercises AMP chrome styling. |
| O46. `amp-transit.css` is byte-identical to the baseline. | No. No row exercises AMP transit styling. |
| O47. `CNAME` preserves the baseline hostname. | Yes. `CNAME names the site host`; round 1 plant 10. The row permits surrounding whitespace. |

REVIEW FAIL: 1) O3 baseline catalog count 2) O36 Vault behavior outside the tested mount and keeper popups 3) O37 baseline SEO output under coordinated generator and shipped-output changes 4) O38 harness integration 5) O39 harness styling 6) O40 widget behavior 7) O41 widget ID handling 8) O42 site chrome behavior 9) O43 site chrome styling 10) O44 AMP chrome behavior 11) O45 AMP chrome styling 12) O46 AMP transit styling
