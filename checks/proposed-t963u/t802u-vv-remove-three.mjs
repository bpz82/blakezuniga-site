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
