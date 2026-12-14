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
// UNION (Dec 14 2026, Blake-approved suite plan /workspace/website/suite-algorithm-12.14.md): t802u-vv-remove-three was merged into this check,
//   every row kept with its label (t802u rows have no letter prefix; they sit in the 't802u block' below). ONE git tree listing, ONE static server,
//   ONE headless Chrome launch; the two stand-in mounts use separate contexts/pages. t802u (Blake t802u, Dec 4 2026) removed three records, 114 -> 111:
//   081 Kansas / Two for the Show, 102 Bad Company / Bad Company, 111 Bruce Springsteen & the E Street Band / Live/1975-85; kept unchanged: 063 Bad Company /
//   Straight Shooter, 089 Bruce Springsteen / Born in the U.S.A., 114 The Edgar Winter Group / They Only Come Out at Night; no renumbering (id gaps stay).
//   t802u rows: (1) ONE data fingerprint of the 110 non-114 records (also the id-order / no-renumbering pin) and of record 114 as a whole (+ 1972, three album URLs);
//   (2) per-record schema and consistency (unique ascending ids, artist/album/integer year, https non-search links, cover is a real JPEG, every record exactly once in
//   collection.jsonld and in the sitemap); removed ids / titles / covers absent from records.json, collection.jsonld, sitemap, llms.txt says 111; (3) the REAL
//   vinyl-vault.js mounted in Chrome: 111 cells, no removed title, the three keepers rendered and their popups (title, year, cover, service links), every cover decodes,
//   no 4xx/5xx under apps/vinyl-vault/, removed cover URLs answer 404; (4) the served tree (git-listed files outside checks/ and vendor/) holds no removed cover filename or
//   removed record id/title; (5) the REAL apps/vinyl-vault/build-seo.mjs run in a temp copy regenerates sitemap.xml, collection.jsonld and the index.html Collection node
//   identical to the shipped ones; CNAME names the site host. Missing / unparseable input is a failing row, never a crash. REMOVED comes from t802u-removed-records.mjs.
//   Fixed pauses removed: browser waits are ready signals (waitForFunction), except the 'load + 2 s' quiet window of the real-home-page request row, which IS the measured
//   window and is timed on the page's own clock (waitForFunction on performance.now()).
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, cpSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
let root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || here);
if (!process.argv[2] && !process.env.CHECK_ROOT) while (!existsSync(path.join(root, 'index.html')) && path.dirname(root) !== root) root = path.dirname(root);
const { withoutRemoved: t802uMinus, isRemoved: t802uIsRemoved, REMOVED } = await import(pathToFileURL(path.join(root, 'checks/t802u-removed-records.mjs')).href); // the one owner of the removed-records set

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

// ---------- t802u block (static part, merged from t802u-vv-remove-three): records, collection.jsonld, sitemap, index.html, llms, served tree, CNAME, build-seo ----------
let T802 = null;
{
  const ok = (c, m) => t(m, !!c); // same labels as the old t802u file; every row prints its label
  // t963u round 2 (missing input is FAIL): an unreadable / missing / unparseable input becomes a failing row and an empty value, never a crash or a skipped row.
  const read = (p) => { try { return readFileSync(path.join(root, p), 'utf8'); } catch (e) { ok(false, 'input ' + p + ' is readable (' + e.code + ')'); return ''; } };
  const readJson = (p, empty) => { const s0 = read(p); try { return JSON.parse(s0); } catch (e) { ok(false, 'input ' + p + ' parses as JSON'); return empty; } };
  // en-dash / hyphen / spacing / &amp; variants compare equal
  const norm = (s) => String(s).toLowerCase().replace(/[‐-―−]/g, '-').replace(/\s*\/\s*/g, '/')
    .replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const V = 'apps/vinyl-vault/';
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
  let tmp = null;
  try {
    tmp = mkdtempSync(path.join(os.tmpdir(), 't963u-t802u-seo-'));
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
  finally { if (tmp) try { rmSync(tmp, { recursive: true, force: true }); } catch (_) { } }
  T802 = { ok, norm, V, KEEP, recs };
}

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
    await page.waitForFunction(() => { const i = document.getElementById('h').querySelector('.vv-pop:not([hidden]) img'); return !!i && !!i.alt; }, null, { timeout: 10000 }).catch(() => {}); // ready signal: the popup is open with its image (a miss falls through to the alt assertion below)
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
    await page.waitForFunction(() => performance.now() >= performance.timing.loadEventEnd - performance.timing.navigationStart + 2000, null, { timeout: 30000, polling: 'raf' }).catch(() => {}); // the load + 2 s window on the page's own clock
    const vaultReqs = reqs.filter((u) => /\/apps\/vinyl-vault\/|collection\.jsonld|records\.json|\/covers?\//i.test(u) && !/\/apps\/vinyl-vault\/icon\.svg$/.test(u)); // icon.svg is the home tile's own icon
    t('f. the real index.html load requests nothing under apps/vinyl-vault/, collection.jsonld, records.json or a cover (load + 2 s)', loaded && reqs.length > 3 && vaultReqs.length === 0, `${reqs.length} requests` + (vaultReqs.length ? '; vault: ' + vaultReqs.slice(0, 3).join(' ') : ''));
    await ctx.close();
  }
  // (3) t802u block (browser part, merged from t802u-vv-remove-three): the real vinyl-vault.js mounted on its own stand-in context, same server and browser
  {
    const { ok, norm, V, KEEP, recs } = T802;
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 } });
    const page = await ctx.newPage();
    const bad = [];
    page.on('response', (rs) => { if (rs.status() >= 400 && /\/apps\/vinyl-vault\//.test(rs.url())) bad.push(rs.status() + ' ' + rs.url().replace(origin, '')); });
    await page.goto(origin + '/__t963u-standin.html', { waitUntil: 'load', timeout: 60000 });
    let mounted = true;
    await page.waitForFunction(() => document.getElementById('h').querySelectorAll('.vv-cell').length >= 100, null, { timeout: 30000 }).catch(() => { mounted = false; });
    await page.evaluate(() => { const g = document.getElementById('h').querySelector('.vv-grid'); if (g) g.scrollIntoView(); for (const i of document.getElementById('h').querySelectorAll('img')) i.loading = 'eager'; });
    // ready signal (was a 2.5 s pause): every cell image has finished loading (complete is also true for a failed load; the decode row below then fails it)
    await page.waitForFunction(() => { const im = [...document.getElementById('h').querySelectorAll('.vv-cell img')]; return im.length > 0 && im.every((i) => i.complete); }, null, { timeout: 60000 }).catch(() => {});
    const cells = await page.evaluate(() => [...document.getElementById('h').querySelectorAll('.vv-cell')].map((b) => ({ id: b.dataset.id, label: b.getAttribute('aria-label') || '', text: b.textContent || '', ok: (() => { const i = b.querySelector('img'); return !!i && i.complete && i.naturalWidth > 0; })() })));
    ok(mounted && cells.length === 111, 'the mounted vault shows 111 cells (got ' + cells.length + ')');
    ok(new Set(cells.map((c) => c.id)).size === cells.length, 'mounted cells have unique record ids');
    for (const r of REMOVED) ok(!cells.some((c) => c.id === r.id) && !cells.some((c) => norm(c.label) === norm(r.artist + ' — ' + r.album)), 'the mounted vault shows no cell for ' + r.artist + ' / ' + r.album);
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
      ok(!!pop && pop.text.includes(k.artist + ' — ' + k.album) && (!rec.year || pop.text.includes(String(rec.year))) && pop.img.endsWith('/' + V + k.cover), 'the mounted popup for keeper ' + k.id + ' shows its title, year and cover');
      const want = ['spotify', 'apple', 'youtube'].map((q) => rec[q]).filter(Boolean);
      ok(!!pop && want.length > 0 && want.every((u) => pop.hrefs.includes(u)), 'the mounted popup for keeper ' + k.id + ' links to the record\'s service URLs (' + (pop ? pop.hrefs.length : 0) + ' buttons)');
    }
    const broken = cells.filter((c) => !c.ok);
    ok(broken.length === 0, 'every mounted cover image decodes (broken: ' + broken.slice(0, 4).map((c) => c.id).join(',') + ')');
    ok(bad.length === 0, 'no mounted-vault request under apps/vinyl-vault/ answers 4xx/5xx (' + bad.slice(0, 3).join(', ') + ')');
    for (const r of REMOVED) { const st = await page.evaluate(async (u) => (await fetch(u, { cache: 'no-store' })).status, '/' + V + r.cover); ok(st === 404, 'the served tree answers 404 for the removed cover ' + r.cover + ' (got ' + st + ')'); }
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
