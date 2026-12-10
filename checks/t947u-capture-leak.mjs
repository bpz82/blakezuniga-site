// t947u-capture-leak (Blake t947u 7:50 PM ET Dec 9 2026: "the reference index is built from CATALOG artwork, NEVER from the repo's own apps/vinyl-vault/covers files"). PREVIEW ONLY.
// Runs: Node 22+, no browser, no network, ~1 s. Exit 0 = PASS, 1 = FAIL, 2 = ENV (the built index/catalog cache is absent: build it with tools/vv-capture/*).
// BEHAVIOUR: the real built index (cache/index/dinov2-small/vv-index.json) and the real catalog manifest (cache/catalog/items.json) are checked against the sha256 of every
// repo cover file: no index entry carries a repo cover's hash; every indexed artwork file lives under the cache's catalog/art folder (never under apps/); every indexed artwork URL
// is a catalog host (Deezer / Apple iTunes / Cover Art Archive); the index holds the target albums PLUS >= 1,000 distractors. A SELF-TEST feeds the detector an index that DOES
// contain a repo cover hash (and one that contains a path into apps/vinyl-vault/covers) and requires it to be flagged, so the guard cannot pass by being blind.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const finish = () => { console.log(fails ? `FAIL t947u-capture-leak (${fails} failing)` : 'PASS t947u-capture-leak'); process.exit(fails ? 1 : 0); };
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');

const coversDir = path.join(ROOT, 'apps/vinyl-vault/covers');
const coverHashes = new Map(); for (const f of readdirSync(coversDir)) if (/\.(jpe?g|png|webp)$/i.test(f)) coverHashes.set(sha(path.join(coversDir, f)), f);
t('the repo covers are present to compare against (the 111 test queries)', coverHashes.size >= 100, String(coverHashes.size));

// the detector under test: which index entries leak a repo cover?
const CATALOG_HOST = /^https:\/\/(cdn-images\.dzcdn\.net|[a-z0-9-]+\.mzstatic\.com|itunes\.apple\.com|coverartarchive\.org|archive\.org|[a-z0-9.-]+\.archive\.org)\//i;
function findLeaks(entries, hashes) {
  const bad = [];
  for (const e of entries) {
    if (e.artSha256 && hashes.has(e.artSha256)) bad.push({ id: e.id, why: 'artwork bytes identical to repo cover ' + hashes.get(e.artSha256) });
    if (/apps\/vinyl-vault\/covers|\/covers\/\d{3}-/.test(String(e.artworkUrl || '') + String(e.artFile || ''))) bad.push({ id: e.id, why: 'points into the repo covers folder' });
    if (e.artworkUrl && !CATALOG_HOST.test(e.artworkUrl)) bad.push({ id: e.id, why: 'artwork URL is not a catalog host: ' + e.artworkUrl });
  }
  return bad;
}
{ // self-test (mutation): the detector must flag planted leaks and pass clean entries
  const [h0, f0] = [...coverHashes.entries()][0];
  const planted = [{ id: 'x:1', artSha256: h0, artworkUrl: 'https://cdn-images.dzcdn.net/a.jpg' }, { id: 'x:2', artSha256: 'f'.repeat(64), artworkUrl: 'https://example.com/apps/vinyl-vault/covers/001-a.jpg' }, { id: 'x:3', artSha256: 'e'.repeat(64), artworkUrl: 'https://cdn-images.dzcdn.net/ok.jpg' }];
  const got = findLeaks(planted, coverHashes);
  t('self-test: an entry carrying a repo cover hash is flagged', got.some((b) => b.id === 'x:1' && b.why.includes(f0)));
  t('self-test: an entry pointing into the repo covers folder / a non-catalog host is flagged', got.some((b) => b.id === 'x:2'));
  t('self-test: a clean catalog entry is not flagged', !got.some((b) => b.id === 'x:3'));
}

const CACHE = process.env.VV_CAPTURE_CACHE || path.resolve(ROOT, '..', 'cache'), MODEL = 'dinov2-small';
const metaF = path.join(CACHE, 'index', MODEL, 'vv-index.json'), itemsF = path.join(CACHE, 'catalog/items.json'), tgF = path.join(CACHE, 'index', MODEL, 'targets.json');
if (![metaF, itemsF, tgF].every(existsSync)) { console.log('ENV index/catalog cache not built at ' + CACHE + ' (node tools/vv-capture/gather-deezer.mjs; node tools/vv-capture/build-index.mjs --model ' + MODEL + ' --views 2)'); console.log('ENV t947u-capture-leak'); process.exit(2); }
const meta = JSON.parse(readFileSync(metaF, 'utf8')), items = JSON.parse(readFileSync(itemsF, 'utf8')), targets = JSON.parse(readFileSync(tgF, 'utf8'));
let IDX = null;
try { IDX = await import(new URL('../shared/vault-capture/index.js', import.meta.url).href); } catch (e) { t('the recognizer index module (shared/vault-capture/index.js) loads', false, String(e && e.message).slice(0, 160)); finish(); }
{ const bin = readFileSync(path.join(CACHE, 'index', MODEL, 'vv-index.bin')); let parsed = null, err = '';
  try { parsed = IDX.parseIndex(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength)); } catch (e) { err = String(e.message); }
  t('the built index parses with the real parseIndex and holds exactly the entries the guard inspects', !!parsed && parsed.count === meta.entries.length && parsed.views >= 1, err || (parsed ? parsed.count + ' albums x ' + parsed.views + ' views' : '')); }
const leaks = findLeaks(meta.entries, coverHashes);
t('NO index entry carries a repo cover hash, points into the repo covers, or uses a non-catalog artwork host', leaks.length === 0, leaks.slice(0, 3).map((b) => b.id + ' ' + b.why).join('; '));
t('every indexed entry has the sha256 of its catalog artwork recorded (so the guard can see it)', meta.entries.every((e) => /^[0-9a-f]{64}$/.test(e.artSha256 || '')));
const byId = new Map(items.map((x) => [x.id, x])), artRoot = path.join(CACHE, 'catalog/art') + path.sep;
const indexed = meta.entries.map((e) => byId.get(e.id)).filter(Boolean);
t('every index entry traces to a catalog manifest item', indexed.length === meta.entries.length, indexed.length + '/' + meta.entries.length);
t('every indexed artwork FILE lives under the cache catalog/art folder, never under the repo', indexed.every((x) => path.resolve(x.artFile).startsWith(artRoot)) && indexed.every((x) => !path.resolve(x.artFile).startsWith(ROOT + path.sep)));
t('the on-disk artwork still hashes to what the index recorded (no file was swapped after indexing)', meta.entries.every((e) => sha(byId.get(e.id).artFile) === e.artSha256));
{ const tIds = new Set(Object.values(targets)), nTarget = meta.entries.filter((e) => tIds.has(e.id)).length, nDis = meta.entries.length - nTarget;
  t('the index holds the target albums PLUS at least 1,000 distractor albums', nTarget >= 100 && nDis >= 1000, nTarget + ' targets (of 111 records; the rest are in no free catalog) + ' + nDis + ' distractors'); }
{ const metaText = JSON.stringify(meta.entries), names = [...coverHashes.values()], hit = names.filter((n) => metaText.includes(n));
  t('index metadata names no repo cover file (none of the 111 cover filenames appears in it)', hit.length === 0, hit.slice(0, 2).join(',')); }
finish();
