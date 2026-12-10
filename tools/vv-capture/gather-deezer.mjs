// tools/vv-capture/gather-deezer.mjs : t947u stage 1. Gathers CATALOG metadata + 1000px artwork (resized to 600) for the 111 targets and >=1000 distractors
// from Deezer's free, no-key public API. WHY not iTunes: this box's egress IP gets intermittent 403s from itunes.apple.com (about 1 request in 3 after a short burst),
// which made a ~300-request bulk gather take hours. The browser runtime still uses iTunes (it sends CORS headers); Deezer is a BUILD-TIME source only.
// Reads ONLY text fields (id/artist/album) of apps/vinyl-vault/records.json. It never opens apps/vinyl-vault/covers (those are the test queries).
// Writes <cache>/catalog/items.json (same schema build-index.mjs reads) and <cache>/catalog/art/*.jpg. Resumable (raw replies cached on disk).
// Usage: node tools/vv-capture/gather-deezer.mjs [--cache /abs/cache] [--distractors 1500]
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bestTextMatch, norm, textSim, mbSearchReleaseGroups } from '../../shared/vault-capture/catalog.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const CACHE = arg('cache', join(HERE, '../../../cache')), WANT = Number(arg('distractors', 1500));
const CAT = join(CACHE, 'catalog'), ART = join(CAT, 'art'), RAW = join(CAT, 'raw-deezer');
mkdirSync(ART, { recursive: true }); mkdirSync(RAW, { recursive: true });
const sha = (b) => createHash('sha256').update(b).digest('hex'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const records = JSON.parse(readFileSync(join(HERE, '../../apps/vinyl-vault/records.json'), 'utf8')).map((r) => ({ id: r.id, artist: r.artist, album: r.album, year: r.year }));

let last = 0;
async function dz(path) {
  const url = 'https://api.deezer.com' + path, f = join(RAW, sha(Buffer.from(url)).slice(0, 24) + '.json');
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  for (let a = 0; a < 8; a++) {
    const w = Math.max(0, last + 160 - Date.now()); if (w) await sleep(w); last = Date.now();
    try { const r = await fetch(url); const j = await r.json(); if (j.error) { if (j.error.code === 4 || j.error.code === 700) { await sleep(2500 * (a + 1)); continue; } return { data: [] }; } writeFileSync(f, JSON.stringify(j)); return j; }
    catch { await sleep(1500 * (a + 1)); }
  }
  return { data: [] };
}
const toItem = (a) => ({ source: 'deezer', id: 'deezer:' + a.id, artist: a.artist?.name || a.contributors?.[0]?.name || '', album: a.title, year: a.release_date ? Number(String(a.release_date).slice(0, 4)) : null,
  artistId: a.artist?.id || null, artworkUrl: a.cover_xl || a.cover_big || null, recordType: a.record_type });

const items = new Map(), add = (it, role, extra = {}) => { if (!it.artworkUrl || /\/images\/cover\/\/|d41d8cd98f00b204e9800998ecf8427e/.test(it.artworkUrl)) return null; if (!items.has(it.id)) items.set(it.id, { ...it, role, ...extra }); return items.get(it.id); };

// 1) targets: look each record up in the matched ARTIST's own discography first (artist search -> /artist/<id>/albums), then fall back to album text search
const artistIds = new Map(), strip = (s) => s.replace(/"/g, ''), discoCache = new Map();
async function artistIdFor(name) { const j = await dz('/search/artist?limit=5&q=' + encodeURIComponent(strip(name))); const hit = j.data.find((a) => norm(a.name) === norm(name)); return hit ? hit.id : null; }
async function disco(aid, name) {
  if (discoCache.has(aid)) return discoCache.get(aid); const out = [];
  for (let idx = 0; idx < 400; idx += 100) { const j = await dz('/artist/' + aid + '/albums?limit=100&index=' + idx); if (!j.data.length) break; for (const a of j.data) out.push(toItem({ ...a, artist: a.artist || { name, id: aid } })); if (j.data.length < 100) break; }
  discoCache.set(aid, out); return out;
}
const aliasNames = (a) => { const n = [a]; const first = a.split(/ & | and /)[0]; if (first !== a) n.push(first); if (/wings/i.test(a)) n.push('Paul McCartney'); if (/devadip/i.test(a)) n.push('Santana'); if (/^carlos santana/i.test(a)) n.push('Santana'); if (/edgar winter/i.test(a)) n.push('Edgar Winter'); if (/^nilsson$/i.test(a)) n.push('Harry Nilsson'); return [...new Set(n)]; };
for (const r of records) {
  const various = r.artist === 'Various Artists'; let m = null, usedAid = null;
  if (!various) for (const nm of aliasNames(r.artist)) { const aid = await artistIdFor(nm); if (!aid) continue; const found = bestTextMatch((await disco(aid, nm)).map((x) => ({ ...x, artist: x.artist || nm })), r.artist, r.album, 0.5, { strict: true }); if (found) { m = found; usedAid = aid; break; } }
  if (!m) { const c0 = (await dz('/search/album?limit=15&q=' + encodeURIComponent(various ? strip(r.album) : 'artist:"' + strip(r.artist.split(/ & | and /)[0]) + '" album:"' + strip(r.album) + '"'))).data.map(toItem); m = bestTextMatch(c0, r.artist, r.album, 0.5, { strict: true }); }
  if (!m) { const c1 = (await dz('/search/album?limit=25&q=' + encodeURIComponent(strip(r.artist) + ' ' + strip(r.album)))).data.map(toItem); m = bestTextMatch(c1, r.artist, r.album, 0.5, { strict: true }); }
  if (!m) { const c2 = (await dz('/search/album?limit=25&q=' + encodeURIComponent(strip(r.album)))).data.map(toItem); m = bestTextMatch(c2, r.artist, r.album, 0.5, { strict: true }); }
  const rec = { recordId: r.id, wantArtist: r.artist, wantAlbum: r.album };
  if (!m) {   // fallback catalog: MusicBrainz release-group search + Cover Art Archive front image (1 req/s etiquette)
    await sleep(1100);
    try {
      const mbf = async (u) => { let r2; for (let a = 0; a < 4; a++) { r2 = await fetch(u, { headers: { 'User-Agent': 'vv-capture-t947u/0.1' } }); if (r2.ok) return r2; await sleep(2500); } return r2; };
      const words = r.album.replace(/\b(volume|vol\.?)\s*(one|1|two|2)\b/ig, '').trim();
      const mb = await mbSearchReleaseGroups(mbf, r.artist, words, { limit: 8 }); const mm = bestTextMatch(mb, r.artist, r.album, 0.5, { strict: true });
      if (mm && textSim(mm.album, r.album) >= 0.85) { m = { ...mm, genre: null, artistId: null, via: 'musicbrainz+caa' }; console.log('MB/CAA fallback for', r.id, m.artist, '|', m.album); }
    } catch (e) { console.error('mb fallback failed', r.id, e.message); }
  }
  if (m && add(m, 'target', rec)) { if (m.artistId && !various) artistIds.set(m.artistId, r.artist); else if (usedAid) artistIds.set(usedAid, r.artist); }
  else { console.error('NO MATCH', r.id, r.artist, '|', r.album); items.set('missing:' + r.id, { id: 'missing:' + r.id, role: 'target-missing', ...rec }); }
}
console.log('targets matched', [...items.values()].filter((x) => x.role === 'target').length, '/', records.length);
// two records can map to one catalog album only if the catalog collapses them; flag it
const seenTarget = new Map(); for (const x of items.values()) if (x.role === 'target') seenTarget.set(x.id, (seenTarget.get(x.id) || 0) + 1);
const targetNorm = new Set([...items.values()].filter((x) => x.role === 'target').map((x) => norm(x.artist) + '|' + norm(x.album)));
const isTargetDup = (c) => targetNorm.has(norm(c.artist) + '|' + norm(c.album)) || records.some((r) => textSim(r.album, c.album) >= 0.85 && textSim(r.artist, c.artist) >= 0.4);

// 2) same-artist distractors (every other album by the same artists)
let nd = 0; const seenAlb = new Set();
for (const [aid, name] of artistIds) {
  for (let idx = 0; idx < 300; idx += 100) {
    const j = await dz('/artist/' + aid + '/albums?limit=100&index=' + idx); if (!j.data.length) break;
    for (const a of j.data) { const c = toItem({ ...a, artist: a.artist || { name, id: aid } }); c.artist = c.artist || name; const key = c.artistId + '|' + norm(c.album); if (isTargetDup(c) || items.has(c.id) || seenAlb.has(key) || !['album', 'compile', 'ep'].includes(c.recordType || 'album')) continue; seenAlb.add(key); if (add(c, 'distractor', { why: 'same-artist:' + name })) nd++; }
    if (j.data.length < 100) break;
  }
}
console.log('same-artist distractors', nd);
// 3) popular albums of the same genres/eras
const TERMS = ['classic rock', 'blues rock', 'blues', 'jazz', 'jazz fusion', 'soul', 'funk', 'country rock', 'outlaw country', 'folk', 'folk rock', 'singer-songwriter', 'progressive rock', 'psychedelic rock', 'hard rock', 'heavy metal', 'southern rock', 'new wave', 'punk', 'reggae', 'bossa nova', 'latin', 'soft rock', 'yacht rock', 'americana', 'indie rock', 'alternative', 'grunge', 'greatest hits', 'best of', 'live', 'unplugged', '1970s', '1980s', '1960s', 'eric clapton', 'rolling stones', 'david bowie', 'neil young', 'van morrison', 'the doors', 'the kinks', 'elton john', 'joni mitchell', 'bob marley', 'miles davis', 'johnny cash', 'ray charles', 'marvin gaye', 'prince', 'michael jackson', 'nirvana', 'radiohead', 'u2', 'the police', 'the cure', 'creedence clearwater revival', 'deep purple', 'the band', 'bonnie raitt', 'steve miller band', 'doobie brothers', 'chicago', 'boston', 'journey', 'foreigner', 'heart', 'kansas', 'genesis', 'peter gabriel', 'phil collins', 'cream', 'stevie ray vaughan', 'b.b. king', 'muddy waters', 'chuck berry', 'elvis presley', 'buddy holly', 'velvet underground', 'lou reed', 'patti smith', 'ramones', 'blondie', 'the clash', 'david gilmour', 'van halen', 'aerosmith', 'kiss', 'ac dc', 'metallica', 'guns n roses', 'tom jones', 'dolly parton', 'willie nelson', 'waylon jennings', 'merle haggard', 'george strait', 'carole king', 'cat stevens', 'harry chapin', 'gordon lightfoot', 'leonard cohen', 'bruce hornsby', 'hall and oates', 'the byrds', 'the beach boys', 'the monkees', 'the turtles', 'cheap trick', 'joe walsh', 'peter frampton', 'rod stewart', 'billy idol', 'duran duran', 'the smiths', 'depeche mode', 'pixies', 'sonic youth', 'wilco', 'the black keys', 'tame impala', 'arctic monkeys', 'amy winehouse', 'adele', 'taylor swift', 'beyonce', 'kendrick lamar', 'frank ocean'];
const popular = new Set();
for (const t of TERMS) {
  if (popular.size >= Math.max(500, WANT - nd)) break;
  const j = await dz('/search/album?limit=50&q=' + encodeURIComponent(t));
  for (const a of j.data) { const c = toItem(a), key = c.artistId + '|' + norm(c.album); if (isTargetDup(c) || items.has(c.id) || seenAlb.has(key)) continue; seenAlb.add(key); if (add(c, 'distractor', { why: 'term:' + t })) { nd++; popular.add(c.id); } }
}
console.log('distractors total', nd, '(popular/other-artist', popular.size + ')');

// 4) artwork: download 1000px, re-encode to 600x600 q88 (matches the shape of iTunes art; the stored file is catalog art, never a repo cover)
const list = [...items.values()].filter((x) => x.artworkUrl); let done = 0, failed = 0;
async function dl(it) {
  const file = join(ART, it.id.replace(/[^a-z0-9]/gi, '_') + '.jpg');
  if (!existsSync(file)) {
    for (let a = 0; a < 4; a++) {
      try { const r = await fetch(it.artworkUrl); if (!r.ok) throw new Error(r.status); const raw = Buffer.from(await r.arrayBuffer()); it.rawSha256 = sha(raw); writeFileSync(file, await sharp(raw).resize(600, 600, { fit: 'cover' }).jpeg({ quality: 88 }).toBuffer()); break; }
      catch { if (a === 3) { failed++; it.artFile = null; return; } await sleep(1200 * (a + 1)); }
    }
  }
  it.artFile = file; it.artSha256 = sha(readFileSync(file)); done++;
}
const q = [...list]; await Promise.all(Array.from({ length: 20 }, async () => { while (q.length) await dl(q.shift()); }));
console.log('art downloaded', done, 'failed', failed);
writeFileSync(join(CAT, 'items.json'), JSON.stringify([...items.values()].filter((x) => x.artFile || x.role === 'target-missing'), null, 1));
console.log('wrote', join(CAT, 'items.json'));
