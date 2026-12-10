// shared/vault-capture/catalog.js : free, no-key catalog lookups for the Vinyl Vault recognizer (t947u).
// Sources: Apple iTunes Search/Lookup (artwork), MusicBrainz + Cover Art Archive (artwork fallback). ES module, no globals;
// every function takes an injectable `fetchFn` (browser fetch or an instrumented Node fetch) so tests can prove what leaves the device.
// Only TEXT queries (artist/album words) are ever sent. Image bytes are never passed to any fetch here (asserted by t947u-s1 checks).
// DISCLOSURE for the stage-2 UI: OCR text read from the user's photo is sent to Apple inside the iTunes search URL (?term=...). Text only, never pixels; the UI should say so.
// Second use (stage 3 verified Apple/Spotify links) will promote this to shared/vault-catalog.js; until then it is single-use and stays here.

const ITUNES = 'https://itunes.apple.com';

/** Lowercase, strip accents/punctuation/edition noise so "Abbey Road (Remastered)" ~ "abbey road". */
export function norm(s) {
  return String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\b(deluxe|remaster(ed)?|edition|expanded|anniversary|version|bonus|tracks?|mono|stereo|super|collector'?s?)\b/g, ' ')
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Token-set Dice similarity 0..1 between two already-or-not normalised strings. */
export function textSim(a, b) {
  const A = new Set(norm(a).split(' ').filter(Boolean)), B = new Set(norm(b).split(' ').filter(Boolean));
  if (!A.size || !B.size) return 0;
  let n = 0; for (const t of A) if (B.has(t)) n++;
  return (2 * n) / (A.size + B.size);
}

/** iTunes gives artworkUrl100; the same path serves any size. */
export function itunesArtwork(url, px = 600) { return url ? String(url).replace(/\/\d+x\d+(bb)?\.(jpg|png)$/, '/' + px + 'x' + px + 'bb.jpg') : null; }

function fromItunes(r) {
  return {
    source: 'itunes', id: 'itunes:' + r.collectionId, artist: r.artistName, album: r.collectionName,
    year: r.releaseDate ? Number(String(r.releaseDate).slice(0, 4)) : null,
    genre: r.primaryGenreName || null, artistId: r.artistId || null, artworkUrl: itunesArtwork(r.artworkUrl100, 600),
    trackCount: r.trackCount || null,
  };
}

async function getJson(fetchFn, url) {
  const res = await fetchFn(url, { method: 'GET' });   // no body, no image bytes: text queries only
  if (!res.ok) { const e = new Error('catalog ' + res.status + ' ' + url); e.status = res.status; throw e; }
  return res.json();
}

/** Text search for albums. */
export async function itunesSearchAlbums(fetchFn, term, { limit = 10, country = 'us' } = {}) {
  const u = ITUNES + '/search?media=music&entity=album&limit=' + limit + '&country=' + country + '&term=' + encodeURIComponent(term);
  const j = await getJson(fetchFn, u);
  return (j.results || []).filter((r) => r.collectionId && r.artworkUrl100).map(fromItunes);
}

/** All albums by an iTunes artist id (used to build same-artist distractors). */
export async function itunesArtistAlbums(fetchFn, artistId, { limit = 200, country = 'us' } = {}) {
  const u = ITUNES + '/lookup?entity=album&limit=' + limit + '&country=' + country + '&id=' + encodeURIComponent(artistId);
  const j = await getJson(fetchFn, u);
  return (j.results || []).filter((r) => r.wrapperType === 'collection' && r.artworkUrl100).map(fromItunes);
}

/** MusicBrainz release-group text search (1 req/s etiquette is the caller's job); returns [{mbid, artist, album, year}]. */
export async function mbSearchReleaseGroups(fetchFn, artist, album, { limit = 5 } = {}) {
  const q = 'releasegroup:"' + String(album).replace(/"/g, '') + '" AND artist:"' + String(artist).replace(/"/g, '') + '"';
  const j = await getJson(fetchFn, 'https://musicbrainz.org/ws/2/release-group?fmt=json&limit=' + limit + '&query=' + encodeURIComponent(q));
  return (j['release-groups'] || []).map((g) => ({
    source: 'musicbrainz', id: 'mb:' + g.id, mbid: g.id, album: g.title,
    artist: (g['artist-credit'] || []).map((c) => c.name + (c.joinphrase || '')).join(''),
    year: g['first-release-date'] ? Number(String(g['first-release-date']).slice(0, 4)) : null,
    artworkUrl: 'https://coverartarchive.org/release-group/' + g.id + '/front-500',
  }));
}

const NUMWORD = { one: '1', two: '2', three: '3', four: '4', five: '5', i: '1', ii: '2', iii: '3', iv: '4', v: '5' };
/** Volume/part numbers in a title ("Volume One" -> '1'); two titles with different numbers are different albums. */
export function titleNumbers(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((t) => /^\d{1,2}$/.test(t) || NUMWORD[t]).map((t) => NUMWORD[t] || t).sort().join(','); }

const STOP = new Set(['the', 'and', 'a', 'of']);
const ARTIST_ALIASES = { wings: ['paul mccartney'], 'paul mccartney': ['wings'] };   // same act, different credit on different catalogs
const artistTokens = (s) => norm(s).split(' ').filter((t) => t && !STOP.has(t));
/** Do two artist credits plausibly name the same act? ("Santana" ~ "Carlos Santana", "Wings" ~ "Paul McCartney"). "Various Artists" matches anything. */
export function artistCompatible(want, got) {
  if (/^various/i.test(want) || /^various/i.test(got)) return true;
  const a = artistTokens(want), bt = artistTokens(got), b = new Set(bt), shared = a.filter((t) => b.has(t)).length;
  if (shared && (2 * shared / (a.length + bt.length) > 0.5 || shared === bt.length || (shared === a.length && bt.length - a.length <= 1))) return true;   // 'Santana' ~ 'Carlos Santana', but 'Steely Dan' !~ 'Dan Seals'
  const w = norm(want), g = norm(got); return (ARTIST_ALIASES[w] || []).some((x) => g.includes(x)) || (ARTIST_ALIASES[g] || []).some((x) => w.includes(x));
}

/** Best candidate for (artist, album) text among a candidate list, or null. strict: the album must match closely AND the artist must be compatible. */
export function bestTextMatch(cands, artist, album, min = 0.6, { strict = false, minAlbum = 0.8 } = {}) {
  let best = null, bs = 0; const wantNums = titleNumbers(album);
  for (const c of cands) {
    const cn = titleNumbers(c.album); if (wantNums && cn && wantNums !== cn) continue;   // Volume 2 is not Volume One
    if (strict && (textSim(c.album, album) < minAlbum || !artistCompatible(artist, c.artist))) continue;
    const s = 0.65 * textSim(c.album, album) + 0.35 * textSim(c.artist, artist);
    if (s > bs) { bs = s; best = c; }
  }
  return best && bs >= min ? { ...best, textScore: bs } : null;
}
