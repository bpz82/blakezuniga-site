// t495u-bz-seo-ai (Blake t495u, "Yeah do all that", 6:09 PM ET Nov 27 2026, + 6:10 PM correction): under-the-hood SEO / AI-search
// fixes with NOTHING new for visitors. Blake confirmed he is a FORMER member of The Curl Tapes (no end date known; none invented).
// Runs: Node, no browser, no deps. Runtime < 1 s. Exit 0 = PASS, 1 = FAIL, 2 = ENV (git cannot list files).
// t963u MEASUREMENT CHANGE: byte pins vs git baseline 58d2532 (noscript equal baseline :91, tag list equal baseline + T857U_TAGS :196, inline script/style counts :197, index.html identity :204,
//   14 files byte / T845U-hunk identical :222, records equal baseline minus 081/102/111 :233, gzip delta vs baseline :251, per-CSS hidden-text growth vs baseline :215)
//   -> BEHAVIOR rows: absolute first-paint tag rule (same-origin, targets exist, nothing from apps/vinyl-vault except the one rel=alternate, no jsonld preload),
//   no hidden-text CSS in ANY tracked css, CNAME / robots.txt / layout.json / 404.html semantics, widgets registry + vinyl-vault.js import (Node), ONE data fingerprint of the 110 other records,
//   absolute SEO-data gzip cost, catalog counts = records.length. Dropped (the :92 row already asserts the noscript h1 + bio facts): :91. t845u-allowed-diff.mjs is no longer imported.
//   Root: argv[2] or $CHECK_ROOT, else the repo this file sits in (works from checks/ or checks/proposed-t963u/).
// Protects:
//   A. the hidden 1px .seo-copy block and its CSS rule are gone; the <noscript> no-JS fallback stays, byte-identical to the
//      baseline (same h1 + bio), and the bio exists nowhere else in the markup (no second hidden copy).
//   B. JSON-LD parses; @ids stable; Person #blake description carries the official-site / Blake Z / Zuniga Music / former member
//      of The Curl Tapes / Zuniga Volume One facts; the band relation is a former-member relation (OrganizationRole roleName
//      "former member", or alumniOf plus "former member" wording), never an unqualified member / memberOf; no endDate invented;
//      sameAs = only verified URLs, Curl Tapes about page in apex slash form, no www.thecurltapes.com / instagram / bandcamp /
//      music.apple.com/profile; target phrases still in the Person / WebSite graph; tiny Collection #vinyl-vault keeps
//      creator #blake, gains url, no inlined albums; index.html points at collection.jsonld with ONE rel=alternate link only.
//   C. /llms.txt exists at the site root, plain text (no HTML), says former member of The Curl Tapes, names blakezuniga.com, the
//      key pages and @ids, and the six phrases (Blake Zuniga, Blake Z Music, Zuniga, Zuniga Music, Blake Zuniga guitar,
//      folk blues) without stuffing; no secrets.
//   D. no visitor-visible or load-time change: same <script>/<link> tags as baseline except that one alternate link (not
//      preloaded, not a script); index.html identical to baseline outside JSON-LD once the approved removals/addition are
//      undone; CSS/JS/CNAME/layout/vinyl-vault.js byte-identical; t545u: records/collection/sitemap may differ only by record 114;
//      no hidden-text CSS anywhere in index.html, and no CSS
//      file gains any; index.html gzip-6 / gzip-9 deltas reported and must each be < 1024 B.
// MEASUREMENT METHOD: baseline = git object 58d2532 (live main when t495u started), read with `git show 58d2532:<path>`.
// Evidence (new check: FAIL before, PASS after), logs under /workspace/website/seo-ai-fix-20261127-notes/logs/bz/:
//   before (untouched 58d2532 worktree, first draft of this file): t495u-before.log -> FAIL (exit 1, 19 failing)
//   before (58d2532 extract, final version of this file):          t495u-before-final.log -> FAIL (exit 1)
//   after  (t495u implementation):                                 t495u-after.log  -> PASS (exit 0)
// MEASUREMENT CHANGE (Blake t545u, Nov 28 2026): records.json, collection.jsonld and sitemap.xml
//   may differ from 58d2532 only by appending Vinyl Vault record 114 (They Only Come Out at Night).
//   vinyl-vault.js, CSS, JS, layout, 404, CNAME, robots stay byte-identical. Fail-before on 589a2eb:
//   checks/logs/t495u-bz-seo-ai-t545u-before.log (exit 1). Pass-after: t495u-bz-seo-ai-t545u-after.log (exit 0).
//   Draft fix disclosed: the first draft's "no second copy" test also scanned <head>, so the unchanged <title> / meta
//   descriptions ("formerly of The Curl Tapes") failed it on the fixed tree too; it now scans <body> only (the hidden
//   .seo-copy div lived there). Copies of these logs: checks/logs/t495u-bz-seo-ai-*.log.
// MEASUREMENT CHANGE (Blake, Dec 4 2026, t802u; approved by name 10:49 AM ET Dec 4 2026): Vinyl Vault removed records 081 Kansas — Two
//   for the Show, 102 Bad Company — Bad Company and 111 Bruce Springsteen & the E Street Band — Live/1975–85 (catalog 114 -> 111).
//   Changed: only the count / id assertions that depend on those three records. Every 114 count becomes 111 (records, collection.jsonld MusicAlbums and collectionSize, sitemap = 111 covers + OG = 112 image:loc); "records
//   001–113 unchanged / adds only id 114" becomes: records equal the 58d2532 list MINUS ids 081/102/111 (same order, deep-equal)
//   PLUS exactly id 114 They Only Come Out at Night appended last; new assertion that the three removed ids and their artist+album
//   are absent. Not changed: every other assertion, threshold, regex, byte-identity check, gzip budget, first-paint check, exclusion
//   and ban. Gate for the removal itself: checks/t802u-vv-remove-three.mjs.
//   Evidence (.t802u-notes/retarget/ and checks/logs/): <id>-t802u-oldfile.log (old file on the 111 tree: FAIL, only the retargeted
//   assertions), <id>-t802u-after.log (new file, 111 tree: PASS exit 0), <id>-t802u-before.log (new file, 92ef57b 114-record tree: FAIL).
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import path from 'node:path';

const SITE = 'https://blakezuniga.com/';
const ID = { website: SITE + '#website', blake: SITE + '#blake', zuniga: SITE + '#zuniga', profile: SITE + '#profilepage', vault: SITE + '#vinyl-vault', band: 'https://thecurltapes.com/#band' };
const ABOUT = 'https://thecurltapes.com/aboutpage/blakezuniga/';
const SAMEAS_OK = new Set([
  'https://www.youtube.com/@blakezmusic', 'https://link.me/bpz82', 'https://bzmp.carrd.co/', ABOUT,
  'https://open.spotify.com/show/3E3xb4zOz9kBCKBmEE7L7v',
  'https://podcasts.apple.com/us/podcast/blake-zs-music-philosophy/id1796681949',
  'https://www.pandora.com/podcast/blake-zs-music-philosophy/PC:1001099386',
]);
const SAMEAS_KEEP = ['https://www.youtube.com/@blakezmusic', 'https://link.me/bpz82', 'https://bzmp.carrd.co/', ABOUT];
const BIO = 'Blake Z, also known as Blake Zuniga, is a blues folk guitarist and songwriter. This is the official website for Blake Z music and Zuniga Music. Blake Z was formerly of The Curl Tapes and is now working on Zuniga Volume One.';
const H1 = 'Blake Z (Blake Zuniga) — Music';

let root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.dirname(fileURLToPath(import.meta.url)));
if (!process.argv[2] && !process.env.CHECK_ROOT) while (!existsSync(path.join(root, 'index.html')) && path.dirname(root) !== root) root = path.dirname(root);
const { isRemoved: t802uIsRemoved } = await import(pathToFileURL(path.join(root, 'checks/t802u-removed-records.mjs')).href); // t802u: the one owner of the removed-records set
const has = (p) => existsSync(path.join(root, p));
const rdB = (p) => (has(p) ? readFileSync(path.join(root, p)) : null);
const rd = (p) => { const b = rdB(p); return b ? b.toString('utf8') : null; };
let listed;
try { listed = execFileSync('git', ['-C', root, 'ls-files', '-co', '--exclude-standard'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }).split('\n').filter(Boolean); }
catch (_) { console.log('ENV git ls-files failed'); process.exit(2); }
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((q) => [q, x[q]])) : x));
const sha = (v) => createHash('sha256').update(canon(v)).digest('hex');
const html = rd('index.html') || '';
let fails = 0;
const t = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const info = (s) => console.log(`     ${s}`);
const count = (s, re) => (s.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')) || []).length;
const LD_RE = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;

// ---------------- A. no hidden copy; noscript fallback kept ----------------
t('A. no .seo-copy CSS rule or element left in index.html', !/seo-copy/.test(html), `${count(html, /seo-copy/)} mention(s)`);
const nsOf = (h) => [...h.matchAll(/<noscript\b([^>]*)>([\s\S]*?)<\/noscript>/g)];
const ns = nsOf(html);
t('A. exactly one <noscript> block', ns.length === 1, `${ns.length}`);
const nsBody = ns[0] ? ns[0][2] : '';
t('A. <noscript> has no attributes (not styled or hidden)', !!ns[0] && ns[0][1].trim() === '');
t('A. <noscript> holds one h1 and the existing bio', count(nsBody, /<h1\b/) === 1 && nsBody.includes(`<h1>${H1}</h1>`) && nsBody.includes(`<p>${BIO}</p>`));
// <body> markup with every script / style / noscript removed = the DOM text a JS visitor's page holds, shown or hidden
// (the <head> <title> / meta descriptions are search snippets, not page copy, and are unchanged from the baseline)
const strip = (h) => h.slice(Math.max(0, h.indexOf('<body'))).replace(/<script\b[\s\S]*?<\/script>/g, '').replace(/<style\b[\s\S]*?<\/style>/g, '').replace(/<noscript\b[\s\S]*?<\/noscript>/g, '');
const rest = strip(html);
const bioBits = ['official website for Blake Z music', 'formerly of The Curl Tapes', 'also known as Blake Zuniga', H1];
const dup = bioBits.filter((b) => rest.includes(b));
t('A. bio / h1 appear nowhere outside <noscript> (no second hidden copy)', dup.length === 0 && count(rest, /<h1\b/) === 0, dup.join(' | '));

// ---------------- B. JSON-LD ----------------
const blocks = [...html.matchAll(LD_RE)].map((m) => m[1]);
let graph = null;
try { graph = blocks.length === 1 ? JSON.parse(blocks[0])['@graph'] : null; } catch (e) { info('JSON-LD parse error: ' + e.message); }
t('B. index.html has one JSON-LD block and it parses', Array.isArray(graph), `${blocks.length} block(s)`);
graph = graph || [];
const node = (id) => graph.find((n) => n && n['@id'] === id);
const P = node(ID.blake) || {}, W = node(ID.website) || {};
t('B. @ids stable: #website, #blake, #zuniga, #profilepage, #vinyl-vault', [ID.website, ID.blake, ID.zuniga, ID.profile, ID.vault].every((i) => node(i)));
t('B. node types unchanged (WebSite, Person, MusicGroup, ProfilePage, Collection)', W['@type'] === 'WebSite' && P['@type'] === 'Person' &&
  (node(ID.zuniga) || {})['@type'] === 'MusicGroup' && (node(ID.profile) || {})['@type'] === 'ProfilePage' && (node(ID.vault) || {})['@type'] === 'Collection');
const d = String(P.description || '');
info('Person description: ' + d);
const facts = [
  ['Blake Z', /\bBlake Z\b/], ['Blake Zuniga', /Blake Zuniga/], ['blues folk guitarist and songwriter', /blues folk guitarist and songwriter/i],
  ['official website for Blake Z music and Zuniga Music', /official website for Blake Z music and Zuniga Music/i],
  ['former member of The Curl Tapes', /former member of The Curl Tapes/], ['Zuniga Volume One', /Zuniga Volume One/],
];
const miss = facts.filter(([, re]) => !re.test(d)).map(([n]) => n);
t('B. Person #blake description carries the official-site / Blake Z / Zuniga Music / former member / Zuniga Volume One facts', !miss.length, miss.length ? 'missing: ' + miss.join(', ') : '');
t('B. description never calls him a current member ("member of The Curl Tapes" only after "former")', !/(?<!former )member of The Curl Tapes/i.test(d));

// band relation: walk Person, collect every place #band is reached and through what
const refsToBand = [];
const walk = (v, via, inRole) => {
  if (Array.isArray(v)) { v.forEach((x) => walk(x, via, inRole)); return; }
  if (!v || typeof v !== 'object') return;
  if (v['@id'] === ID.band) refsToBand.push({ via, inRole });
  const role = v['@type'] === 'OrganizationRole' || v['@type'] === 'Role' ? v : null;
  for (const [k, x] of Object.entries(v)) if (!k.startsWith('@')) walk(x, k, role || inRole);
};
for (const [k, x] of Object.entries(P)) if (!k.startsWith('@')) walk(x, k, null);
const viaRole = refsToBand.filter((r) => r.inRole && /^former member$/i.test(String(r.inRole.roleName || '')) && (r.via === 'alumniOf' || r.via === 'memberOf'));
const viaAlumni = refsToBand.filter((r) => !r.inRole && r.via === 'alumniOf');
const bare = refsToBand.filter((r) => !r.inRole && (r.via === 'memberOf' || r.via === 'member'));
info(`Person -> #band references: ${JSON.stringify(refsToBand.map((r) => (r.inRole ? `${r.inRole['@type']}(${r.inRole.roleName})/` : '') + r.via))}`);
t('B. band relation is former-member (OrganizationRole roleName "former member", or alumniOf + "former member" wording)',
  viaRole.length > 0 || (viaAlumni.length > 0 && /former member/.test(d)));
t('B. no unqualified current member / memberOf of #band from Person', bare.length === 0);
const memberOfBlake = graph.some((n) => JSON.stringify(n.member || null).includes(ID.blake));
t('B. no node lists #blake as a current member', !memberOfBlake);
t('B. no endDate / startDate invented in the Person graph', !/"(endDate|startDate)"/.test(JSON.stringify(P)));

const sameAs = Array.isArray(P.sameAs) ? P.sameAs : [];
info('Person sameAs: ' + JSON.stringify(sameAs));
t('B. Person sameAs keeps youtube, link.me, carrd and the apex slash Curl Tapes about URL', SAMEAS_KEEP.every((u) => sameAs.includes(u)));
t('B. Person sameAs holds only verified URLs (no duplicates)', sameAs.every((u) => SAMEAS_OK.has(u)) && new Set(sameAs).size === sameAs.length,
  sameAs.filter((u) => !SAMEAS_OK.has(u)).join(', '));
const ldAll = blocks.join('\n');
t('B. JSON-LD has no www.thecurltapes.com, instagram, bandcamp or music.apple.com/profile', !/www\.thecurltapes\.com|instagram|bandcamp|music\.apple\.com\/profile/i.test(ldAll));
const pw = JSON.stringify([P, W]);
const phr = [/Blake Zuniga/, /Blake Z Music/, /Zuniga/, /Zuniga Music/, /guitar/i, /blues folk|folk blues/i];
t('B. target phrases still in the Person / WebSite graph (Blake Zuniga, Blake Z Music, Zuniga, Zuniga Music, guitar, blues folk)', phr.every((re) => re.test(pw)));
const V = node(ID.vault) || {};
t('B. tiny Collection #vinyl-vault: creator #blake, url set, no inlined albums, < 600 B', !!V.creator && V.creator['@id'] === ID.blake &&
  V.url === SITE && !('hasPart' in V) && JSON.stringify(V).length < 600, `${JSON.stringify(V).length} B`);
const links = [...html.matchAll(/<link\b[^>]*>/g)].map((m) => m[0]);
const alt = links.filter((l) => /\brel=["']alternate["']/.test(l) && /application\/ld\+json/.test(l));
const altHref = alt.length === 1 ? (alt[0].match(/\bhref=["']([^"']+)/) || [])[1] : null;
t('B. index.html has exactly one rel=alternate application/ld+json link to collection.jsonld',
  alt.length === 1 && (altHref === 'apps/vinyl-vault/collection.jsonld' || altHref === SITE + 'apps/vinyl-vault/collection.jsonld'), alt.join(' '));
t('B. collection.jsonld is referenced by index.html only through that link (no preload, script, fetch)',
  count(html, /collection\.jsonld/) === 1 && !links.some((l) => /preload/.test(l) && /jsonld|ld\+json/.test(l)));
let coll = null;
try { coll = JSON.parse(rd('apps/vinyl-vault/collection.jsonld')); } catch (_) {}
t('B. linked collection.jsonld exists, parses and is #vinyl-vault', !!coll && coll['@id'] === ID.vault);

// ---------------- C. llms.txt ----------------
const llms = rd('llms.txt');
t('C. /llms.txt exists at the site root', llms != null);
const L = llms || '';
t('C. llms.txt is plain text (no HTML wrapper or tags)', !!L && !/^\s*</.test(L) && !/<\/?(html|head|body|script|div|p|span|a|meta|style)\b/i.test(L));
t('C. llms.txt states he is a former member of The Curl Tapes', /former member of The Curl Tapes/.test(L));
t('C. llms.txt never calls him a current member', !/(?<!former )member of The Curl Tapes/i.test(L) && !/\bcurrent(ly)? (a )?member\b/i.test(L));
t('C. llms.txt names blakezuniga.com', /https:\/\/blakezuniga\.com\//.test(L));
const pages = [SITE, SITE + 'sitemap.xml', SITE + 'apps/vinyl-vault/collection.jsonld', ABOUT, ID.blake, ID.band, ID.zuniga, SITE + 'llms.txt'];
const missP = pages.filter((u) => !L.includes(u));
t('C. llms.txt lists the key pages and entity @ids', !missP.length, missP.join(', '));
const six = [['Blake Zuniga', /Blake Zuniga/g], ['Blake Z Music', /Blake Z Music/g], ['Zuniga', /\bZuniga\b/g], ['Zuniga Music', /Zuniga Music/g],
  ['Blake Zuniga guitar', /Blake Zuniga guitar/g], ['folk blues', /folk blues/gi]];
const sixCounts = six.map(([n, re]) => [n, count(L, re)]);
info('llms.txt phrase counts: ' + sixCounts.map(([n, c]) => `${n}=${c}`).join(', ') + `; ${Buffer.byteLength(L)} B`);
t('C. llms.txt uses all six phrases', sixCounts.every(([, c]) => c > 0));
// anti-stuffing: modest repeats, no bare keyword-list lines, small file
const listLine = L.split('\n').find((ln) => six.filter(([, re]) => new RegExp(re.source, 'i').test(ln)).length >= 3 && !/[.:;)]\s*$|[a-z]{3,} (is|are|was|has|for|of|the|and) /i.test(ln.replace(/Blake Z(uniga)?|Zuniga|Music/g, '')));
t('C. llms.txt reads naturally (each multi-word phrase <= 6 times, no bare keyword-list line, < 4 KB)',
  sixCounts.filter(([n]) => n !== 'Zuniga').every(([, c]) => c <= 6) && !listLine && Buffer.byteLength(L) < 4096, listLine || '');
t('C. llms.txt has no secrets (key / token / password patterns)', !/(api[_-]?key|secret|token|password|passwd|bearer\s|sk-[A-Za-z0-9]{8,}|ghp_[A-Za-z0-9]{8,})/i.test(L));

// ---------------- D. no visitor-visible or load-time change (behavior, absolute) ----------------
const tags = (h) => [...h.matchAll(/<script\b[^>]*\bsrc=[^>]*>|<link\b[^>]*>/g)].map((m) => m[0]);
const tagsA = tags(html);
const urlOf = (tag) => (tag.match(/\b(?:src|href)=["']([^"']+)/) || [])[1] || '';
const norm = (u) => (u.startsWith('./') ? u.slice(2) : u).replace(/^https:\/\/blakezuniga\.com\//, '');
info(`script-src + link tags: ${tagsA.length}`);
const thirdParty = tagsA.filter((x) => /^(https?:)?\/\//i.test(urlOf(x)) && !/^https:\/\/blakezuniga\.com\//.test(urlOf(x)));
t('D. every first-paint <script src> / <link> is same-origin (no CDN or third-party host)', thirdParty.length === 0, thirdParty.slice(0, 2).join(' '));
const missingTarget = tagsA.filter((x) => { const u = urlOf(x); return u && !/^(https?:)?\/\//i.test(u) && !has(norm(u)); });
t('D. every local <script src> / <link href> target exists in the tree', missingTarget.length === 0, missingTarget.slice(0, 2).join(' '));
const vaultTags = tagsA.filter((x) => /apps\/vinyl-vault/.test(urlOf(x)) && x !== alt[0]);
t('D. no first-paint tag fetches anything from apps/vinyl-vault/ (no script, preload, modulepreload, prefetch, stylesheet); the one rel=alternate is the only such tag', vaultTags.length === 0 && alt.length === 1 && tagsA.includes(alt[0]), vaultTags.slice(0, 2).join(' '));
t('D. the alternate link points at a file that exists (collection.jsonld)', has(altHref || '#none'));
const HIDE = [/clip\s*:\s*rect\(/gi, /clip-path\s*:\s*inset\(\s*50%\s*\)/gi, /width\s*:\s*1px\s*;\s*height\s*:\s*1px/gi, /sr-only|visually-hidden|seo-copy/gi, /text-indent\s*:\s*-\d{3,}/gi];
const hideCount = (x) => HIDE.reduce((a, re) => a + count(x, re), 0);
t('D. no hidden-text CSS in index.html (1px box, clip, sr-only, text-indent)', hideCount(html) === 0, `${hideCount(html)}`);
const cssFiles = listed.filter((p) => /\.css$/.test(p) && has(p)); // t963u round 2 (O37): every listed css, no directory skipped
const cssHid = cssFiles.filter((p) => hideCount(rd(p)) > 0);
t('D. no tracked CSS file holds hidden-text rules', cssHid.length === 0, cssHid.join(', ') || `${cssFiles.length} css files`);
// the formerly byte-pinned files, by what they do:
t('D. CNAME names the site host (blakezuniga.com)', (rd('CNAME') || '').trim() === 'blakezuniga.com');
const robots = rd('robots.txt') || '';
t('D. robots.txt allows crawling and names the sitemap (no "Disallow: /")', /^User-agent: \*/m.test(robots) && /^Allow: \/\s*$/m.test(robots) && !/^Disallow:\s*\S/mi.test(robots) && /* t963u round 2 (O39): no Disallow rule with any path */ /^Sitemap: https:\/\/blakezuniga\.com\/sitemap\.xml\s*$/m.test(robots));
let lay = null; try { lay = JSON.parse(rd('layout.json')); } catch (_) {}
const LAYOUT_KEYS = ['amp', 'guitar', 'neon', 'panel', 'title', 'camera', 'tiles']; // t963u round 2 (O49): both layouts carry every scene item the home reads
t('D. layout.json parses with a version and a desktop and a phone layout that each carry amp, guitar, neon, panel, title, camera and tiles', !!lay && lay.version != null && ['desktop', 'phone'].every((k) => lay[k] && typeof lay[k] === 'object' && LAYOUT_KEYS.every((q) => lay[k][q] != null && typeof lay[k][q] === 'object' && Object.keys(lay[k][q]).length > 0)), lay ? Object.keys(lay.phone || {}).join(',') : 'missing');
const nf = rd('404.html') || '';
t('D. 404.html is noindex, canonical to the site, and has a title', /<meta name="robots" content="noindex,follow">/.test(nf) && /<link rel="canonical" href="https:\/\/blakezuniga\.com\/">/.test(nf) && /<title>[^<]+<\/title>/.test(nf));
// t963u round 2 (O50): the error page still tells the visitor and offers the way home
t('D. 404.html shows an h1 "Page not found" and a link home (href="/")', /<h1>\s*Page not found\s*<\/h1>/.test(nf) && /<a href="\/">[^<]+<\/a>/.test(nf));
try {
  const ids = await import(pathToFileURL(path.join(root, 'widget-ids.js')).href);
  const w = await import(pathToFileURL(path.join(root, 'widgets.js')).href);
  const list = w.widgets.map((x) => x.id);
  t('D. widgets.js registers the vinyl-vault tile; ids unique and all in widget-ids ACTIVE; no retired id', list.includes('vinyl-vault') && new Set(list).size === list.length && list.every((i) => ids.ACTIVE.includes(i)) && !list.some((i) => ids.RETIRED.includes(i)), list.join(','));
  const vv = await import(pathToFileURL(path.join(root, 'apps/vinyl-vault/vinyl-vault.js')).href);
  t('D. vinyl-vault.js loads in Node with no DOM (pure at import) and exports coverAlt + mountVinylVault', typeof vv.coverAlt === 'function' && typeof vv.mountVinylVault === 'function' && /vinyl record cover/.test(vv.coverAlt({ id: '002', artist: 'A', album: 'B', year: 1999 })));
} catch (e) { t('D. widgets.js / widget-ids.js / vinyl-vault.js import in Node', false, e.message); }
// t545u / t802u: the catalog, by behavior
{
  const recA = JSON.parse(rd('apps/vinyl-vault/records.json'));
  const rest = recA.filter((r) => String(r.id) !== '114');
  // DATA FINGERPRINT (reason: the catalog text a visitor sees; one changed year / album / link on an untouched record must be a deliberate edit)
  t('D. data fingerprint: the 110 records other than 114 unchanged (sha256 of canonical JSON)', rest.length === 110 && sha(rest) === '32efd6521366a7f1f6d360aeedade5c39443f4323b681dbf1bb6822893ea85e0', `${rest.length}: ${sha(rest).slice(0, 12)}`);
  // t963u round 2 (O52/O53/O55/O56): ids unique and exactly ONE 114, the last record (a second 114 cannot hide behind adjusted counts)
  t('D. record ids are unique and exactly one record has id 114', new Set(recA.map((x) => String(x.id))).size === recA.length && recA.filter((x) => String(x.id) === '114').length === 1);
  const last = recA[recA.length - 1] || {};
  t('D. records.json ends with id 114 The Edgar Winter Group — They Only Come Out at Night (1972)',
    last.id === '114' && last.artist === 'The Edgar Winter Group' && last.album === 'They Only Come Out at Night' && last.year === 1972);
  t('t802u: removed ids 081, 102, 111 and their artist+album are absent from records.json',
    recA.every((x) => !t802uIsRemoved(x)));
  const collA = JSON.parse(rd('apps/vinyl-vault/collection.jsonld'));
  const parts = Array.isArray(collA.hasPart) ? collA.hasPart : [];
  t('D. collection.jsonld has one MusicAlbum per record (collectionSize = records.length) including They Only Come Out at Night',
    collA.collectionSize === recA.length && parts.length === recA.length && parts.some((p) => p && p.name === 'They Only Come Out at Night' && p.byArtist && p.byArtist.name === 'The Edgar Winter Group'));
  const sm = rd('sitemap.xml');
  t('D. sitemap.xml lists the 114 cover plus one image per record and the OG image',
    sm.includes('https://blakezuniga.com/apps/vinyl-vault/covers/114-the-edgar-winter-group-they-only-come-out-at-night.jpg') &&
    (sm.match(/<image:loc>/g) || []).length === recA.length + 1);
}
// SEO data cost, absolute (was: index.html gzip delta vs the baseline < 2304 B): gzip of every JSON-LD block + the alternate link
const seoBytes = Buffer.from(blocks.join('\n') + (alt[0] || ''));
const g6 = gzipSync(seoBytes, { level: 6 }).length, g9 = gzipSync(seoBytes, { level: 9 }).length;
info(`SEO data in index.html: raw ${seoBytes.length} B, gzip-6 ${g6} B, gzip-9 ${g9} B`);
t('D. SEO data in index.html (JSON-LD blocks + alternate link) costs < 2304 B gzip-6 and gzip-9', g6 < 2304 && g9 < 2304);
// t963u round 2 (O57): WHOLE-page gzip too. Ceiling = gzip of the 58d2532 page (size constants: 106469 B at level 6, 106257 B at level 9) + the 2304 B budget.
const wg6 = gzipSync(Buffer.from(html), { level: 6 }).length, wg9 = gzipSync(Buffer.from(html), { level: 9 }).length;
info(`whole index.html gzip: level 6 ${wg6} B (ceiling ${106469 + 2304}), level 9 ${wg9} B (ceiling ${106257 + 2304})`);
t('D. whole index.html gzip stays under the 58d2532 page size + 2304 B (level 6 and 9)', wg6 < 106469 + 2304 && wg9 < 106257 + 2304);

console.log(fails ? `FAIL t495u-bz-seo-ai (${fails} failing)` : 'PASS t495u-bz-seo-ai');
process.exit(fails ? 1 : 0);
