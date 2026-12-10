// t545u-vv-edgar-winter (Blake t545u, 5:18 PM ET Nov 28 2026): add The Edgar Winter Group —
// They Only Come Out at Night (Epic, 1972; the record with "Frankenstein") to Vinyl Vault.
// Runs: Node, no browser, no deps. Runtime < 1 s. Exit 0 = PASS, 1 = FAIL.
// t963u MEASUREMENT CHANGE: git baseline 589a2eb read (:88) + 'records equal 589a2eb minus 081/102/111' (:92-93) + exact COLL_NODE string / collectionSize 111 (:172-173) ->
//   (1) ONE data fingerprint (sha256 of canonical JSON) of the 110 records other than 114, (2) per-record validation of ALL records (required fields, unique ascending ids,
//   https non-search service links, cover is a real JPEG of about 600x600 (all 111 within 10 px; 114 exactly 600x600)), (3) the index.html Collection node PARSED from its JSON-LD (type, id, creator #blake, collectionSize === records.length),
//   (4) every '111' literal is records.length (collection.jsonld, llms.txt, sitemap); t802u-removed-records is used only for absence.
// Protects: record id 114 is present with verified artist/album/year, cover file, and
// Spotify / Apple Music / YouTube album URLs (https, not search); tracks include
// Frankenstein; sitemap + collection.jsonld include the new album; collection size is 114;
// first 113 records stay identical to live main 589a2eb; film grain remains a CSS overlay
// (covers are not pre-baked with grain).
// Evidence (new check: FAIL before, PASS after), logs under
// /workspace/website/vv-edgar-winter-notes/logs/ and checks/logs/:
//   before (untouched 589a2eb tree): t545u-vv-edgar-winter-before.log -> FAIL
//   after  (this commit):             t545u-vv-edgar-winter-after.log  -> PASS
// MEASUREMENT CHANGE (Blake, Dec 4 2026, t802u; approved by name 10:49 AM ET Dec 4 2026): Vinyl Vault removed records 081 Kansas — Two
//   for the Show, 102 Bad Company — Bad Company and 111 Bruce Springsteen & the E Street Band — Live/1975–85 (catalog 114 -> 111).
//   Changed: only the count / id assertions that depend on those three records. Every 114 count becomes 111 (records, collection.jsonld collectionSize and MusicAlbum count, llms.txt "111 albums", index.html Collection node); "records
//   001–113 unchanged / adds only id 114" becomes: records equal the 589a2eb list MINUS ids 081/102/111 (same order, deep-equal)
//   PLUS exactly id 114 They Only Come Out at Night appended last; new assertion that the three removed ids and their artist+album
//   are absent. Not changed: every other assertion, threshold, regex, byte-identity check, gzip budget, first-paint check, exclusion
//   and ban. Gate for the removal itself: checks/t802u-vv-remove-three.mjs.
//   Evidence (.t802u-notes/retarget/ and checks/logs/): <id>-t802u-oldfile.log (old file on the 111 tree: FAIL, only the retargeted
//   assertions), <id>-t802u-after.log (new file, 111 tree: PASS exit 0), <id>-t802u-before.log (new file, 92ef57b 114-record tree: FAIL).
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { isRemoved as t802uIsRemoved } from './t802u-removed-records.mjs'; // t802u: the one owner of the removed-records set

const ID = '114';
const ARTIST = 'The Edgar Winter Group';
const ALBUM = 'They Only Come Out at Night';
const YEAR = 1972;
const COVER = 'covers/114-the-edgar-winter-group-they-only-come-out-at-night.jpg';
const SPOTIFY = 'https://open.spotify.com/album/4CNEJF5wYGqhOYEKq8ciu8';
const APPLE = 'https://music.apple.com/us/album/they-only-come-out-at-night/157273658';
const YOUTUBE = 'https://www.youtube.com/playlist?list=OLAK5uy_leM-T4nw999Gqj6jciZkx2QSkC_JvTSWE';
const TRACKS = [
  "Hangin' Around",
  'When It Comes',
  'Alta Mira',
  'Free Ride',
  'Undercover Man',
  'Round & Round',
  "Rock 'N' Roll Boogie Woogie Blues",
  'Autumn',
  'We All Had a Real Good Time',
  'Frankenstein',
];
const APPLE_I = {
  "Hangin' Around": '157273696',
  'When It Comes': '157273781',
  'Alta Mira': '157273862',
  'Free Ride': '157273940',
  'Undercover Man': '157273967',
  'Round & Round': '157274020',
  "Rock 'N' Roll Boogie Woogie Blues": '157274126',
  'Autumn': '157274181',
  'We All Had a Real Good Time': '157274240',
  'Frankenstein': '157274264',
};
const SPOTIFY_T = {
  "Hangin' Around": '6OgjxwgHIV3wkV5Ob1QnUN',
  'When It Comes': '0ioBPWjycIjuOsgkR1pGuN',
  'Alta Mira': '5IMKUqcjzYxOFEXqnJNBiE',
  'Free Ride': '4DhbiXEuV7JxSR0wuqetTa',
  'Undercover Man': '42hzWCxyE5J3mbacF3cGsu',
  'Round & Round': '0jEaUBrA2rWXftgxg9uYam',
  "Rock 'N' Roll Boogie Woogie Blues": '4v8E3P2nP4f0mDo9dxUaND',
  'Autumn': '6SNlTf6KerUekcoOFABvBE',
  'We All Had a Real Good Time': '2MPi4nlrTKNBWO16RVVcpi',
  'Frankenstein': '2l0Z9fY1E8Bep8opmhmDhq',
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => readFileSync(path.join(root, p), 'utf8');
const rdB = (p) => (existsSync(path.join(root, p)) ? readFileSync(path.join(root, p)) : null);
let fails = 0;
const t = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const info = (s) => console.log(`     ${s}`);

// t963u round 2 (O1): a missing/unreadable/unparseable records.json is a FAIL (exit 1), never a skip or a crash.
let records = [];
try { records = JSON.parse(rd('apps/vinyl-vault/records.json')); } catch (e) { t('records.json is readable JSON', false, String(e.message).slice(0, 80)); }
const N = Array.isArray(records) ? records.length : 0;
t('records.json is a non-empty list of records', Array.isArray(records) && N > 0, `${Array.isArray(records) ? N : typeof records}`);
if (!Array.isArray(records)) records = [];
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((q) => [q, x[q]])) : x));
const sha = (v) => createHash('sha256').update(canon(v)).digest('hex');
const rest = records.filter((x) => String(x.id) !== ID);
// DATA FINGERPRINT (reason: the catalog text a visitor sees; a changed year / album / link / track on any other record must be a deliberate edit). Provenance: = the 589a2eb list minus 081/102/111.
t('data fingerprint: the 110 records other than 114 are unchanged (sha256 of canonical JSON)', rest.length === 110 && sha(rest) === '32efd6521366a7f1f6d360aeedade5c39443f4323b681dbf1bb6822893ea85e0', `${rest.length}: ${sha(rest).slice(0, 12)}`);
t('id 114 is the last record', String(records[N - 1] && records[N - 1].id) === ID);
t('t802u: removed ids 081, 102, 111 and their artist+album are absent from records.json',
  records.every((x) => !t802uIsRemoved(x)));
// per-record validation of ALL records
{
  const ids = records.map((x) => String(x.id));
  t('every record has an id; ids are unique and ascending', ids.every((x) => /^\d{3}$/.test(x)) && new Set(ids).size === N && ids.every((x, k) => k === 0 || Number(x) > Number(ids[k - 1])));
  const missing = records.filter((x) => !(typeof x.artist === 'string' && x.artist.trim() && typeof x.album === 'string' && x.album.trim() && Number.isInteger(x.year) && x.year > 1900 && x.year < 2100 && typeof x.cover === 'string' && /^covers\/\d{3}-[^/]+\.jpg$/.test(x.cover)));
  t('every record has artist, album, integer year and a covers/<id>-slug.jpg cover', missing.length === 0, missing.slice(0, 4).map((x) => x.id).join(','));
  const badUrl = records.filter((x) => ['spotify', 'apple', 'youtube'].some((k) => x[k] != null && !(typeof x[k] === 'string' && /^https:\/\//.test(x[k]) && !/\/search/i.test(x[k]))));
  t('every service link that is present is https and not a search URL', badUrl.length === 0, badUrl.slice(0, 4).map((x) => x.id).join(','));
  const jpg = (b) => { let w = 0, h = 0; for (let i = 2; i < b.length - 8;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m === 0xc0 || m === 0xc1 || m === 0xc2) { h = b.readUInt16BE(i + 5); w = b.readUInt16BE(i + 7); break; } if (m === 0xd8 || m === 0xd9 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; } i += 2 + b.readUInt16BE(i + 2); } return { ok: b[0] === 0xff && b[1] === 0xd8, w, h }; };
  const badCover = records.filter((x) => { const b = rdB('apps/vinyl-vault/' + x.cover); if (!b || b.length < 1000) return true; const d = jpg(b); return !d.ok || Math.abs(d.w - 600) > 10 || Math.abs(d.h - 600) > 10; });
  t('every cover file exists and is a real JPEG of about 600x600 (within 10 px; id 114 is checked at exactly 600x600 below)', badCover.length === 0, badCover.slice(0, 4).map((x) => x.id).join(','));
}

const r = Array.isArray(records) ? records.find((x) => String(x.id) === ID) : null;
t('record 114 exists', !!r);
if (r) {
  t('artist is The Edgar Winter Group', r.artist === ARTIST, JSON.stringify(r.artist));
  t('album is They Only Come Out at Night', r.album === ALBUM, JSON.stringify(r.album));
  t('year is 1972 (integer)', r.year === YEAR, String(r.year));
  t('cover path is the 114 slug', r.cover === COVER, String(r.cover));
  t('source is itunes (same as most vault covers)', r.source === 'itunes', String(r.source));
  t('copyText uses an em dash', r.copyText === `${ARTIST} \u2014 ${ALBUM}`, JSON.stringify(r.copyText));
  const httpsOk = (u) => typeof u === 'string' && /^https:\/\//.test(u) && !/\/search/i.test(u);
  t('spotify album URL is the verified album (not a search)', r.spotify === SPOTIFY && httpsOk(r.spotify), String(r.spotify));
  t('apple album URL is the verified US album (not a search)', r.apple === APPLE && httpsOk(r.apple), String(r.apple));
  t('youtube URL is the official album playlist (OLAK, not a search)', r.youtube === YOUTUBE && httpsOk(r.youtube), String(r.youtube));
  t('tracks are the 10 verified titles, ending with Frankenstein',
    Array.isArray(r.tracks) && JSON.stringify(r.tracks) === JSON.stringify(TRACKS),
    Array.isArray(r.tracks) ? r.tracks.join(' | ') : 'no tracks');
  let linksOk = Array.isArray(r.tracks) && r.trackLinks && typeof r.trackLinks === 'object';
  const bad = [];
  if (linksOk) {
    for (const name of TRACKS) {
      const L = r.trackLinks[name] || {};
      const appleWant = `${APPLE}?i=${APPLE_I[name]}`;
      const spotWant = `https://open.spotify.com/track/${SPOTIFY_T[name]}`;
      if (L.apple !== appleWant || L.spotify !== spotWant) {
        linksOk = false;
        bad.push(name);
      }
    }
  }
  t('each track has verified Apple and Spotify deep links', linksOk, bad.slice(0, 4).join(', '));
  t('Frankenstein is on the track list (the reason Blake named this record)',
    Array.isArray(r.tracks) && r.tracks.includes('Frankenstein'));
}

const coverBuf = rdB('apps/vinyl-vault/' + COVER);
t('cover file exists under apps/vinyl-vault/covers/', !!coverBuf && coverBuf.length > 1000, coverBuf ? `${coverBuf.length} B` : 'missing');
if (coverBuf) {
  const isJpeg = coverBuf[0] === 0xff && coverBuf[1] === 0xd8;
  t('cover is a JPEG', isJpeg);
  // SOF0/SOF2 dimensions
  let w = 0, h = 0;
  for (let i = 2; i < coverBuf.length - 8;) {
    if (coverBuf[i] !== 0xff) { i++; continue; }
    const marker = coverBuf[i + 1];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      h = coverBuf.readUInt16BE(i + 5);
      w = coverBuf.readUInt16BE(i + 7);
      break;
    }
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
    i += 2 + coverBuf.readUInt16BE(i + 2);
  }
  t('cover is 600×600 (same size as the rest of the vault)', w === 600 && h === 600, `${w}x${h}`);
}

const vv = rd('apps/vinyl-vault/vinyl-vault.js');
t('film grain is still a CSS overlay (GRAIN_URL / grain.png), not baked into covers',
  /GRAIN_URL/.test(vv) && /grain\.png/.test(vv));

let coll = null;
try { coll = JSON.parse(rd('apps/vinyl-vault/collection.jsonld')); } catch (e) { info('collection.jsonld: ' + e.message); }
t('collection.jsonld collectionSize = records.length', !!coll && coll.collectionSize === N, coll ? String(coll.collectionSize) : 'missing');
const parts = coll && Array.isArray(coll.hasPart) ? coll.hasPart : [];
const hit = parts.find((p) => p && p.name === ALBUM && p.byArtist && p.byArtist.name === ARTIST);
t('collection.jsonld includes They Only Come Out at Night by The Edgar Winter Group', !!hit);
t('collection.jsonld MusicAlbum count = records.length', parts.length === N, String(parts.length));

const sm = rd('sitemap.xml');
const coverLoc = 'https://blakezuniga.com/apps/vinyl-vault/' + COVER;
t('sitemap.xml lists the new cover loc', sm.includes(`<image:loc>${coverLoc}</image:loc>`));
t('llms.txt says the collection has records.length albums', rd('llms.txt').includes(`collection of ${N} albums`));

const html = rd('index.html');
// The tiny Collection node, parsed from the page's JSON-LD (was: the exact string build-seo.mjs writes).
const ldGraph = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => { try { return JSON.parse(m[1])['@graph'] || []; } catch (_) { return []; } });
const cn = ldGraph.find((n) => n && n['@id'] === 'https://blakezuniga.com/#vinyl-vault');
t('index.html tiny Collection node (parsed JSON-LD) has collectionSize = records.length, name, url, creator #blake, no inlined albums',
  !!cn && cn['@type'] === 'Collection' && cn.name === "Blake Zuniga's Vinyl Vault" && cn.url === 'https://blakezuniga.com/' && cn.creator && cn.creator['@id'] === 'https://blakezuniga.com/#blake' && cn.collectionSize === N && !('hasPart' in cn), cn ? `collectionSize ${cn.collectionSize}` : 'missing');

console.log(fails ? `FAIL t545u-vv-edgar-winter (${fails} failing)` : 'PASS t545u-vv-edgar-winter');
process.exit(fails ? 1 : 0);
