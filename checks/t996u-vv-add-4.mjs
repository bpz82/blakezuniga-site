// t996u-vv-add-4 (Blake t996u, Dec 11 2026 3:08 PM ET): add four records to Vinyl Vault and ONLY that (111 -> 115):
//   115 The Wes Montgomery Trio - The Wes Montgomery Trio (Riverside RLP 12-310, 1959; note "Mono, 1959 original."),
//   116 Willie Nelson - Stardust, 117 Stevie Ray Vaughan & Double Trouble - Couldn't Stand the Weather, 118 Black Sabbath - Paranoid.
// Runs: Node, no browser, no network, no deps. Runtime < 2 s. Exit 0 = PASS, 1 = FAIL.
// Protects: the four records with every schema field (cover 600x600 JPEG on disk, https non-search album links that were verified
// against each provider by id when the record was added, track lists with deep links); 115 everywhere the count is written
// (records.json, collection.jsonld size + hasPart, image sitemap, llms.txt, index.html Collection node); the pressing note is a
// schema field shown on the record sheet (real vinyl-vault.js on the DOM stand-in) ONLY for a record that has one, reusing the
// .vv-y year style with no new CSS; and NO shelf-photo capture code exists in the tree (Blake: do not ship the camera feature).
// Link rule = the t545u rule (checks/t545u-vv-edgar-winter.mjs httpOk): https, not a /search URL, the exact album URL (constants below).
// Evidence: .vv-notes/t996u/ (before-run on 8a28185 FAIL, after-run PASS) and checks/logs/t996u-vv-add-4-{before,after}.log.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { install } from './lib/t921u-fake-dom.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const read = (rel) => { try { return readFileSync(path.join(ROOT, rel), 'utf8'); } catch (_) { return ''; } };
const tick = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };

const V = 'apps/vinyl-vault/';
const NEW = [
  { id: '115', artist: 'The Wes Montgomery Trio', album: 'The Wes Montgomery Trio', year: 1959, pressing: 'Mono, 1959 original.',
    cover: 'covers/115-the-wes-montgomery-trio-the-wes-montgomery-trio.jpg',
    spotify: 'https://open.spotify.com/album/2zE1tcOmkMTiZM1dQYKz8K', apple: 'https://music.apple.com/us/album/the-wes-montgomery-trio/1442211396',
    youtube: 'https://www.youtube.com/playlist?list=OLAK5uy_k36WKVAFc0mL7Jo2bOzeS0SBQdrtPm41A', ntracks: 9, first: "'Round Midnight", last: 'Jingles' },
  { id: '116', artist: 'Willie Nelson', album: 'Stardust', year: 1978, cover: 'covers/116-willie-nelson-stardust.jpg',
    spotify: 'https://open.spotify.com/album/38uGoW7jS8jjJMvZA26sRq', apple: 'https://music.apple.com/us/album/stardust/886949216',
    youtube: 'https://www.youtube.com/playlist?list=OLAK5uy_kV93Y4QRzNYIFVNo83unlOX0U6T-Ux96k', ntracks: 10, first: 'Stardust', last: 'Someone to Watch Over Me' },
  { id: '117', artist: 'Stevie Ray Vaughan & Double Trouble', album: "Couldn't Stand the Weather", year: 1984,
    cover: 'covers/117-stevie-ray-vaughan-double-trouble-couldn-t-stand-the-weather.jpg',
    spotify: 'https://open.spotify.com/album/3RSthEmpWaVNVIDG7b2WaI', apple: 'https://music.apple.com/us/album/couldnt-stand-the-weather/930563048',
    youtube: 'https://www.youtube.com/playlist?list=OLAK5uy_nEykpnN-YPwKlDO5vr-y3Ntutm5FItDsg', ntracks: 8, first: "Scuttle Buttin'", last: "Stang's Swang" },
  { id: '118', artist: 'Black Sabbath', album: 'Paranoid', year: 1970, cover: 'covers/118-black-sabbath-paranoid.jpg',
    spotify: 'https://open.spotify.com/album/714ndVxSx8lIWhQxdbcXIs', apple: 'https://music.apple.com/us/album/paranoid/785232473',
    youtube: 'https://www.youtube.com/playlist?list=OLAK5uy_l-gXxtv23EojUteRu5Zq1rKW3InI_bwsU', ntracks: 8, first: "War Pigs / Luke's Wall", last: 'Jack the Stripper / Fairies Wear Boots' },
];
const httpsOk = (u) => typeof u === 'string' && /^https:\/\//.test(u) && !/\/search/i.test(u);   // the t545u rule

const records = JSON.parse(read(V + 'records.json') || '[]');
t('records.json is a list of 115 records', Array.isArray(records) && records.length === 115, String(records.length));
t('the four new ids are last, in order, after id 114 (Edgar Winter)', records.slice(-5).map((r) => r.id).join() === '114,115,116,117,118', records.slice(-5).map((r) => r.id).join());
t('record ids stay unique', new Set(records.map((r) => r.id)).size === records.length);

// ---- each record, every schema field ----
const FIELDS = ['id', 'artist', 'album', 'year', 'cover', 'source', 'confidence', 'spotify', 'apple', 'youtube', 'copyText', 'matchedAs', 'tracks', 'trackLinks'];
for (const w of NEW) {
  const r = records.find((x) => x.id === w.id);
  t(`${w.id} exists`, !!r);
  if (!r) continue;
  t(`${w.id} ${w.artist} / ${w.album}: artist, album, year (integer), cover path`, r.artist === w.artist && r.album === w.album && r.year === w.year && Number.isInteger(r.year) && r.cover === w.cover, `${r.artist} / ${r.album} / ${r.year} / ${r.cover}`);
  t(`${w.id} has exactly the schema fields (${w.pressing ? 'plus pressing' : 'no pressing'})`, JSON.stringify(Object.keys(r).sort()) === JSON.stringify(FIELDS.concat(w.pressing ? ['pressing'] : []).sort()), Object.keys(r).join());
  t(`${w.id} source itunes, confidence 1, copyText and matchedAs "artist — album"`, r.source === 'itunes' && r.confidence === 1 && r.copyText === `${w.artist} — ${w.album}` && r.matchedAs === r.copyText);
  for (const s of ['spotify', 'apple', 'youtube']) t(`${w.id} ${s} link is the verified album URL (https, not a search)`, r[s] === w[s] && httpsOk(r[s]), String(r[s]));
  t(`${w.id} youtube is an official album playlist (OLAK5uy id)`, /[?&]list=OLAK5uy_[A-Za-z0-9_-]{30,}$/.test(r.youtube));
  t(`${w.id} ${w.ntracks} tracks (${w.first} ... ${w.last})`, Array.isArray(r.tracks) && r.tracks.length === w.ntracks && r.tracks[0] === w.first && r.tracks[r.tracks.length - 1] === w.last, Array.isArray(r.tracks) ? String(r.tracks.length) : 'none');
  const aid = w.apple.split('/').pop();
  const tl = r.trackLinks || {};
  t(`${w.id} every track has a deep link: Apple ?i= on this album, Spotify /track/ id, https`, r.tracks.every((n) => tl[n] && new RegExp('^' + w.apple.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\?i=\\d+$').test(tl[n].apple) && /^https:\/\/open\.spotify\.com\/track\/[A-Za-z0-9]{22}$/.test(tl[n].spotify)) && Object.keys(tl).every((n) => r.tracks.includes(n)) && aid.length > 5);
  const buf = existsSync(path.join(ROOT, V + w.cover)) ? readFileSync(path.join(ROOT, V + w.cover)) : null;
  let wd = 0, ht = 0;
  if (buf) for (let i = 2; i < buf.length - 9;) { if (buf[i] !== 0xff) { i++; continue; } const m = buf[i + 1]; if (m === 0xc0 || m === 0xc1 || m === 0xc2) { ht = buf.readUInt16BE(i + 5); wd = buf.readUInt16BE(i + 7); break; } if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; } i += 2 + buf.readUInt16BE(i + 2); }
  t(`${w.id} cover exists, is a JPEG, 600x600`, !!buf && buf[0] === 0xff && buf[1] === 0xd8 && wd === 600 && ht === 600, buf ? `${buf.length} B ${wd}x${ht}` : 'missing');
}

// ---- Wes note: exactly as Blake wrote it, on that record only ----
t('The Wes Montgomery Trio carries pressing "Mono, 1959 original." exactly', (records.find((r) => r.id === '115') || {}).pressing === 'Mono, 1959 original.');
t('no other record has a pressing field', records.filter((r) => 'pressing' in r).map((r) => r.id).join() === '115', records.filter((r) => 'pressing' in r).map((r) => r.id).join());

// ---- the count, everywhere it is written ----
let coll = {}; try { coll = JSON.parse(read(V + 'collection.jsonld')); } catch (_) {}
const parts = Array.isArray(coll.hasPart) ? coll.hasPart : [];
t('collection.jsonld collectionSize 115 and 115 MusicAlbum entries', coll.collectionSize === 115 && parts.length === 115, `${coll.collectionSize}/${parts.length}`);
t('collection.jsonld names the four albums with their cover images', NEW.every((w) => parts.some((p) => p.name === w.album && p.byArtist && p.byArtist.name === w.artist && p.datePublished === String(w.year) && p.image === 'https://blakezuniga.com/' + V + w.cover)));
const sm = read('sitemap.xml');
const locs = [...sm.matchAll(/<image:loc>([^<]*)<\/image:loc>/g)].map((m) => m[1]);
t('sitemap.xml has 115 vault covers + the OG image (116 image:loc), the four new ones included', locs.length === 116 && NEW.every((w) => locs.includes('https://blakezuniga.com/' + V + w.cover)), String(locs.length));
t('llms.txt says "collection of 115 albums" and no stale 111', /collection of 115 albums/.test(read('llms.txt')) && !/\b111 albums\b/.test(read('llms.txt')));
const html = read('index.html');
t('index.html Collection node says collectionSize 115 (and no 111)', /"@type":"Collection"[^\n]*?"collectionSize":115\b/.test(html) && !/"collectionSize":111\b/.test(html));

// ---- the record sheet: real vinyl-vault.js on the DOM stand-in ----
const vv = await import(pathToFileURL(path.join(ROOT, V + 'vinyl-vault.js')).href);
const RECORDS_TXT = read(V + 'records.json');
async function open(rec) {
  Math.random = () => 0.37;
  const dom = install({});
  globalThis.fetch = async (url) => (String(url).endsWith('records.json') ? new Response(RECORDS_TXT, { status: 200, headers: { 'Content-Type': 'application/json' } }) : new Response('', { status: 404 }));
  const host = new (dom.document.createElement('div').constructor)('div');
  const h = vv.mountVinylVault(host, { recordsUrl: 'https://blakezuniga.com/apps/vinyl-vault/records.json' });
  await tick();
  const rootEl = host.children.find((c) => c.tagName === 'DIV');
  await rootEl.all((e) => e.has('vv-cell')).find((c) => c.all((e) => e.has('vv-a'))[0].textContent === rec.artist && c.all((e) => e.has('vv-b'))[0].textContent === rec.album).click();
  await tick(40);
  const pop = rootEl.all((e) => e.has('vv-pop'))[0];
  return { h, rootEl, pop };
}
const pressEls = (pop) => pop.all((e) => e.has('vv-press'));
try {
  const wes = records.find((r) => r.id === '115');
  const A = await open(wes);
  const pe = pressEls(A.pop);
  const title = A.pop.all((e) => e.has('vv-t'))[0], year = A.pop.all((e) => e.has('vv-y') && !e.has('vv-press'))[0];
  t('115: the sheet renders the pressing note "Mono, 1959 original." in exactly one element', pe.length === 1 && pe[0].textContent === 'Mono, 1959 original.' && !pe[0].hidden, pe.map((e) => e.textContent).join('|'));
  t('115: the note sits right under the year line, above the track/buttons (card order title, year, note)', (() => { const kids = pe[0] ? pe[0].parent.children : []; return kids.indexOf(title) + 2 === kids.indexOf(year) + 1 && kids.indexOf(pe[0]) === kids.indexOf(year) + 1; })());
  t('115: the note reuses the existing .vv-y style (class "vv-y vv-press") - no new colour, size or font', pe[0] && pe[0].has('vv-y'));
  A.h.unmount();
  for (const id of ['114', '116', '117', '118', '001']) {
    const r = records.find((x) => x.id === id);
    if (!r) { t(`${id}: record present for the no-note render check`, false); continue; }
    const B = await open(r);
    t(`${id} ${r.album}: no pressing element is rendered on the sheet`, pressEls(B.pop).length === 0 && !B.pop.all((e) => /original\./.test(e.textContent || '') && e.children.length === 0).length);
    B.h.unmount();
  }
  // switching records on an open sheet: the note follows the record (no stale note after 115)
  const C = await open(wes);
  const spin = C.pop.all((e) => e.has('vv-spin') && !e.has('vv-signin'))[0];
  await spin.click(); await tick(40);
  const shown = C.pop.all((e) => e.has('vv-t'))[0].textContent;
  const rec2 = records.find((r) => r.artist + ' — ' + r.album === shown);
  t('Pull Another Record: the sheet follows the new record (note only if it has one)', !!rec2 && pressEls(C.pop).length === (rec2.pressing ? 1 : 0), shown);
  C.h.unmount();
} catch (e) { t('the record sheet opens on the DOM stand-in', false, String(e && e.stack || e).slice(0, 300)); }
const VVJS = read(V + 'vinyl-vault.js');
t('vinyl-vault.js adds no CSS rule for the pressing line (it reuses .vv-y)', !/\n\.vv-press\b/.test(VVJS) && !/[{};,]\s*\.vv-press\b/.test(VVJS.replace(/\/\/[^\n]*/g, '')));
t('pressing is parsed with the same str() as the other text fields (optional, max 120 chars)', /const pressing = str\(r\.pressing, 120\)/.test(VVJS));

// ---- negative: no shelf-photo capture code anywhere in the tree ----
const SKIP = new Set(['.git', 'node_modules', '.vv-notes', 'logs', 'logs-t981u']);
const hits = [];
const NEEDLES = ['vault_collection', '/api/vault/collection'];
const walk = (dir) => {
  for (const n of readdirSync(path.join(ROOT, dir))) {
    if (SKIP.has(n)) continue;
    const rel = dir ? dir + '/' + n : n; const full = path.join(ROOT, rel);
    let st; try { st = statSync(full); } catch (_) { continue; }
    if (/^(shared\/vault-capture|tools\/vv-capture)/.test(rel)) hits.push('path ' + rel);
    if (st.isDirectory()) { walk(rel); continue; }
    if (rel === 'checks/t996u-vv-add-4.mjs' || st.size > 2e6 || /\.(jpe?g|png|webp|glb|gltf|bin|woff2?|mp3|mp4)$/i.test(n)) continue;
    let txt = ''; try { txt = readFileSync(full, 'utf8'); } catch (_) { continue; }
    for (const nd of NEEDLES) if (txt.includes(nd)) hits.push(`${nd} in ${rel}`);
  }
};
walk('');
t('no capture code: no shared/vault-capture, tools/vv-capture, vault_collection or /api/vault/collection anywhere in the tree', hits.length === 0, hits.slice(0, 5).join('; '));
t('no capture UI in the vault: no camera / getUserMedia / capture input in apps/vinyl-vault/*.js', !/getUserMedia|capture=|type=.?file/.test(readdirSync(path.join(ROOT, 'apps/vinyl-vault')).filter((n) => n.endsWith('.js')).map((n) => read(V + n)).join('\n')));

console.log(fails ? `FAIL t996u-vv-add-4 (${fails} failing)` : 'PASS t996u-vv-add-4');
process.exit(fails ? 1 : 0);
