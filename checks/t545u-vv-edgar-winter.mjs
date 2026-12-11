// t545u-vv-edgar-winter (Blake t545u, 5:18 PM ET Nov 28 2026): add The Edgar Winter Group —
// They Only Come Out at Night (Epic, 1972; the record with "Frankenstein") to Vinyl Vault.
// Runs: Node, no browser, no deps. Runtime < 1 s. Exit 0 = PASS, 1 = FAIL.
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
// MEASUREMENT CHANGE (Blake t996u, Dec 11 2026): Vinyl Vault adds ids 115-118 (111 -> 115). Changed: only the count assertions the four records move
//   (records 111 -> 115, "id 114 last" -> "id 114 at index 110" with the first 110 still deep-equal to the live list, collection.jsonld size and
//   MusicAlbum count, llms.txt albums, index.html Collection node: 111 -> 115). Not changed: every Edgar Winter assertion, link rule, cover check.
//   Gate for the addition itself: checks/t996u-vv-add-4.mjs.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { withoutRemoved as t802uMinus, isRemoved as t802uIsRemoved } from './t802u-removed-records.mjs'; // t802u: the one owner of the removed-records set

const LIVE = '589a2eb03921e45576002e44132c716c5cdb8c9c';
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

let liveRecs = null;
try {
  liveRecs = JSON.parse(execFileSync('git', ['-C', root, 'show', `${LIVE}:apps/vinyl-vault/records.json`], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20,
  }));
} catch (_) {}
t('can read live-main records.json from git ' + LIVE.slice(0, 7), Array.isArray(liveRecs) && liveRecs.length === 113);

const records = JSON.parse(rd('apps/vinyl-vault/records.json'));
t('records.json is a list of 115 records', Array.isArray(records) && records.length === 115, `${Array.isArray(records) ? records.length : typeof records}`);
t('records equal live main 589a2eb minus 081/102/111 (same order, deep-equal), then id 114 at index 110',
  Array.isArray(liveRecs) && JSON.stringify(records.slice(0, 110)) === JSON.stringify(t802uMinus(liveRecs)) && t802uMinus(liveRecs).length === 110 && records.length === 115 && String(records[110] && records[110].id) === ID);
t('t802u: removed ids 081, 102, 111 and their artist+album are absent from records.json',
  records.every((x) => !t802uIsRemoved(x)));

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
t('collection.jsonld collectionSize is 115', !!coll && coll.collectionSize === 115, coll ? String(coll.collectionSize) : 'missing');
const parts = coll && Array.isArray(coll.hasPart) ? coll.hasPart : [];
const hit = parts.find((p) => p && p.name === ALBUM && p.byArtist && p.byArtist.name === ARTIST);
t('collection.jsonld includes They Only Come Out at Night by The Edgar Winter Group', !!hit);
t('collection.jsonld MusicAlbum count is 115', parts.length === 115, String(parts.length));

const sm = rd('sitemap.xml');
const coverLoc = 'https://blakezuniga.com/apps/vinyl-vault/' + COVER;
t('sitemap.xml lists the new cover loc', sm.includes(`<image:loc>${coverLoc}</image:loc>`));
t('llms.txt says the collection has 115 albums', /collection of 115 albums/.test(rd('llms.txt')));

const html = rd('index.html');
// The tiny Collection node is one compact JSON object; creator has a nested {} so a [^}]* scan
// cannot reach collectionSize. Match the exact node build-seo.mjs writes (draft regex disclosed).
const COLL_NODE = '{"@type":"Collection","@id":"https://blakezuniga.com/#vinyl-vault","name":"Blake Zuniga\'s Vinyl Vault","url":"https://blakezuniga.com/","creator":{"@id":"https://blakezuniga.com/#blake"},"collectionSize":115}';
t('index.html tiny Collection node has collectionSize 115', html.includes(COLL_NODE));

console.log(fails ? `FAIL t545u-vv-edgar-winter (${fails} failing)` : 'PASS t545u-vv-edgar-winter');
process.exit(fails ? 1 : 0);
