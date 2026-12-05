// t495u-bz-seo-ai (Blake t495u, "Yeah do all that", 6:09 PM ET Nov 27 2026, + 6:10 PM correction): under-the-hood SEO / AI-search
// fixes with NOTHING new for visitors. Blake confirmed he is a FORMER member of The Curl Tapes (no end date known; none invented).
// Runs: Node, no browser, no deps. Runtime < 1 s. Exit 0 = PASS, 1 = FAIL, 2 = ENV (git cannot read the baseline).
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
// MEASUREMENT CHANGE (t640u step 1 + 2; Blake t667u re-baseline of the step-1 modulepreload only; Blake t668u photosWidget()
//   deletion; WEBSITE decides under t667u, Claude review pending). Two assertions changed, each tightened to one exact edit:
//     D. script/link tags: after removing the one alternate jsonld link (exactly one), the list must EQUAL the 58d2532 list
//        with exactly one <link rel="modulepreload" href="shared/assets.js"> inserted immediately after the baseline's last
//        <link rel="modulepreload" tag (where the committed index.html has it). Moved earlier/later, missing, duplicated, or
//        any other added/removed/reordered tag FAILS (position pinned by WEBSITE t667u tight extension; plants F3, T11–T13).
//     D. widgets.js: byte-identical to 58d2532, OR re-inserting the exact photosWidget() block from `git show 42c407f:widgets.js`
//        (1047 B, sha256 pinned below) at its 58d2532 offset gives 58d2532 byte for byte. Any other byte still FAILS.
//   NOT changed: "index.html identical outside JSON-LD" (still FAILS on this tree, as on 42c407f) and every other assertion.
//   Evidence: checks/logs/t495u-bz-seo-ai-t640u-rebaseline-before.log (old file, exit 1, 3 failing),
//             checks/logs/t495u-bz-seo-ai-t640u-rebaseline-after.log (this file, exit 1, 1 failing: index.html identity),
//             checks/logs/t479u-t495u-t640u-rebaseline-plants.log (planted widgets.js / index.html edits in a /tmp copy).
// MEASUREMENT CHANGE (t640u step 6, D1; WEBSITE decides under Blake t667u, Claude review pending). D. script/link tags: the list
//   may ALSO equal the step-1 expected list with exactly one <link rel="modulepreload" href="shared/device.js"> inserted immediately
//   after the t640u shared/assets.js modulepreload (so: after the baseline's last modulepreload, then assets, then device). The
//   previous expected list (no device tag) still passes. Device tag moved, duplicated, before assets, or any other change FAILS.
//   NOT changed: "index.html identical outside JSON-LD" (still FAILS), amp-chrome.js byte-identity, every other assertion.
//   Evidence: checks/logs/t495u-bz-seo-ai-t640u-step6-before.log (old file, step-6 tree: exit 1, 2 failing),
//             checks/logs/t495u-bz-seo-ai-t640u-step6-after.log (this file: exit 1, 1 failing: index.html identity only),
//             checks/logs/t479u-t495u-t640u-step6-plants.log (planted edits in a /tmp copy).
// MEASUREMENT CHANGE (t640u step 7, D1; WEBSITE decides under Blake t667u, Claude review pending). D. script/link tags: the list
//   may ALSO equal the step-6 device list with exactly one <link rel="modulepreload" href="shared/skin.js"> inserted immediately
//   after the t640u shared/device.js modulepreload (baseline's last modulepreload, then assets, then device, then skin). The
//   previous expected lists still pass. Skin tag moved, duplicated, before device, without device, or any other change FAILS.
//   NOT changed: "index.html identical outside JSON-LD" (still FAILS), amp-chrome.js byte-identity, every other assertion.
//   Evidence: checks/logs/t495u-bz-seo-ai-t640u-step7-before.log (old file, step-7 tree: exit 1, 2 failing),
//             checks/logs/t495u-bz-seo-ai-t640u-step7-after.log (this file: exit 1, 1 failing: index.html identity only),
//             checks/logs/t479u-t495u-t640u-step7-plants.log (planted edits in a /tmp copy).
// MEASUREMENT CHANGE (t640u step 8, D1; WEBSITE decides under Blake t667u, Claude review pending). D. script/link tags: the list
//   may ALSO equal the step-7 skin list with exactly one <link rel="modulepreload" href="shared/orbit.js"> inserted immediately
//   after the t640u shared/skin.js modulepreload (baseline's last modulepreload, then assets, device, skin, orbit). The previous
//   expected lists still pass. Orbit tag moved, duplicated, before skin, without skin, a shared/math.js tag, or any other change FAILS.
//   NOT changed: "index.html identical outside JSON-LD" (still FAILS), amp-chrome.js byte-identity, every other assertion.
//   Evidence: checks/logs/t495u-bz-seo-ai-t640u-step8-before.log (old file, step-8 tree: exit 1, 2 failing),
//             checks/logs/t495u-bz-seo-ai-t640u-step8-after.log (this file: exit 1, 1 failing: index.html identity only),
//             checks/logs/t479u-t495u-t640u-step8-plants.log (planted edits in a /tmp copy).
// MEASUREMENT CHANGE (t640u step 9, D1; WEBSITE decides under Blake t667u, Claude review pending). D. script/link tags: the list
//   may ALSO equal the step-8 orbit list with exactly one <link rel="modulepreload" href="shared/stage.js"> inserted immediately
//   after the t640u shared/orbit.js modulepreload (baseline's last modulepreload, then assets, device, skin, orbit, stage). The
//   previous expected lists still pass. Stage tag moved, duplicated, before orbit, without orbit, or any other change FAILS.
//   NOT changed: "index.html identical outside JSON-LD" (still FAILS), amp-chrome.js byte-identity, every other assertion.
//   Evidence: checks/logs/t495u-bz-seo-ai-t640u-step9-before.log (old file, step-9 tree: exit 1, 2 failing),
//             checks/logs/t495u-bz-seo-ai-t640u-step9-after.log (this file: exit 1, 1 failing: index.html identity only),
//             checks/logs/t479u-t495u-t640u-step9-plants.log (planted edits in a /tmp copy).
// MEASUREMENT CHANGE (t640u step 10, D1 + Decision 15; WEBSITE decides under Blake t667u, Claude review pending). D. script/link
//   tags: the list may ALSO equal the step-9 stage list with exactly one <link rel="modulepreload" href="shared/signals.js">
//   inserted immediately after the t640u shared/stage.js modulepreload. D. harness.js / amp-chrome.js byte-identity: each may ALSO
//   be exactly the baseline + the one `import { setReveal|setMode } from './shared/signals.js';` line at its pinned spot + the one
//   fallback hunk (harness: try { classList.add('zg-reveal-done') } -> setReveal('done'); amp-chrome.js: dataset.mode = 'show' ->
//   setMode('show')); each anchor must occur exactly once in the baseline. Any other byte change, a moved / duplicated / missing
//   signals tag: FAIL. NOT changed: "index.html identical outside JSON-LD" (still FAILS), every other assertion.
//   Evidence: checks/logs/t495u-bz-seo-ai-t640u-step10-before-d1.log (old file, step-10 tree: exit 1, 4 failing),
//             checks/logs/t495u-bz-seo-ai-t640u-step10-after.log (this file: exit 1, 1 failing: index.html identity only),
//             checks/logs/t479u-t495u-t640u-step10-plants.log (planted edits in a /tmp copy).
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
// t564u MEASUREMENT CHANGE (Blake OK by name, pt564u 29 Nov 2026 4:05 PM ET): Blake approved the Zuniga Philosophy landing page + home tile on
//   branch preview-zp-landing (t560u). Exactly what changed in this check, and why: the "D. <file> byte-identical to baseline" assertions for
//   harness.css, harness.js and widgets.js now compare to a new byte baseline, the sha256 of each file at preview-zp-landing HEAD 5689f16
//   (sha256 of `git show 5689f16:<file>`, computed with node; the working files were verified unmodified vs HEAD first) instead of 58d2532.
//   Same strength: any single changed byte fails. The other files in that list (vinyl-vault.js, robots.txt, chrome.css/js, amp-*, layout.json,
//   404.html, CNAME) stay byte-identical to 58d2532. EVERY OTHER assertion is unchanged, especially: no hidden SEO text, no .seo-copy div or CSS,
//   noscript fallback byte-identical to 58d2532, no hidden-text CSS in index.html or any CSS file, JSON-LD / llms.txt / record-114 rules.
//   Evidence: original check on this tree -> checks/logs/t495u-bz-seo-ai-t564u-before.log (FAIL); updated -> checks/logs/t495u-bz-seo-ai-t564u-after.log (PASS);
//   still-bites scratch runs: checks/logs/t495u-bz-seo-ai-t564u-bites-*.log (scratch trees under checks/logs/t564u-scratch/).
// t677u SF-7 MEASUREMENT CHANGE (Blake t677u 7:57 PM ET Dec 1 2026, Claude review pending): after the local rebase of a copy of
//   preview-zp-landing onto t640u-build (dc27357) as preview-zp-landing-t640u (official preview-zp-landing left at 4de7c3a).
//   D. harness.css stays pinned by sha256 to 5689f16. harness.js passes iff it is 5689f16, or 5689f16 plus the two t640u step-10
//   signals hunks. widgets.js passes iff it is 5689f16, or 5689f16 minus the pinned photosWidget() block. Every other assertion
//   unchanged (index.html identity still FAILS).
//   Evidence: checks/logs/t495u-bz-seo-ai-t677u-rebase-before-repin.log (old pins + duplicate import crash),
//             checks/logs/t495u-bz-seo-ai-t677u-rebase-after-repin.log (this file).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import path from 'node:path';

const BASE = '58d2532b1ecccf4f22da5d6b5051f9b61b0b5c6e';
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
const ALT_LINK = '<link rel="alternate" type="application/ld+json" href="apps/vinyl-vault/collection.jsonld">';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const has = (p) => existsSync(path.join(root, p));
const rdB = (p) => (has(p) ? readFileSync(path.join(root, p)) : null);
const rd = (p) => { const b = rdB(p); return b ? b.toString('utf8') : null; };
function base(p) {
  try { return execFileSync('git', ['-C', root, 'show', `${BASE}:${p}`], { encoding: 'buffer', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); }
  catch (_) { return null; }
}
const baseHtmlB = base('index.html');
if (!baseHtmlB) { console.log(`ENV cannot read baseline ${BASE} with git`); process.exit(2); }
const baseHtml = baseHtmlB.toString('utf8');
const html = rd('index.html') || '';
let fails = 0;
const t = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const info = (s) => console.log(`     ${s}`);
const count = (s, re) => (s.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')) || []).length;
const LD_RE = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;

// ---------------- A. no hidden copy; noscript fallback kept ----------------
t('A. no .seo-copy CSS rule or element left in index.html', !/seo-copy/.test(html), `${count(html, /seo-copy/)} mention(s)`);
const nsOf = (h) => [...h.matchAll(/<noscript\b([^>]*)>([\s\S]*?)<\/noscript>/g)];
const ns = nsOf(html), ns0 = nsOf(baseHtml);
t('A. exactly one <noscript> block', ns.length === 1, `${ns.length}`);
const nsBody = ns[0] ? ns[0][2] : '';
t('A. <noscript> has no attributes (not styled or hidden)', !!ns[0] && ns[0][1].trim() === '');
t('A. <noscript> is byte-identical to the baseline fallback (same facts)', ns0.length === 1 && nsBody === ns0[0][2]);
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

// ---------------- D. no visitor-visible or load-time change ----------------
// t640u MEASUREMENT CHANGE (Blake t668u, WEBSITE t667u): widgets.js passes if byte-identical, OR if re-inserting the exact
// photosWidget() block deleted in t640u step 2 (taken from `git show 42c407f:widgets.js`, sha256 pinned) at its baseline
// offset makes the current file byte-identical to the baseline. Any other byte change still FAILS.
const T640U_PW_REV = '42c407f', T640U_PW_SHA = '51518185be2580685dcbbe6bfed63bbf7aafb6b4135357b7c9a40cd4db241705';
// pt832u (operator ask 'ZP button -> zp host', Blake pt832u Dec 5 2026) MEASUREMENT CHANGE (same strictness): widgets.js = baseline-minus-photosWidget plus EXACTLY
// three hunks (the ZP_HOME import line, the ZP tile comment, href + sameTab). Each hunk is reverted once (anchor found exactly once) and the result must
// still satisfy the unchanged byte-identical / photosWidget() predicate below. Any other byte change still FAILS.
function pt832uRevertZpButton(c) {
  let s = c.toString('utf8');
  const H = [
    ["import { ZP_HOME } from './shared/zp-home.js';   // the ZP tile's destination (one owner; operator ask 'ZP button -> zp host', Blake pt832u Dec 5 2026)\n\n", ''],
    ["// Zuniga Philosophy tile (t560u; Blake pt832u Dec 5 2026: \"When they click ZP it should just launch them to everything we already\n// built, just a fresh page with the right domain\"). The tile is a same-tab <a> (full navigation, no overlay) to the ZP landing page on\n// the zp host: ZP_HOME.landingUrl (shared/zp-home.js). sameTab: true lets the harness take an https href in the same tab.\n// mount is unused (the harness never opens a panel for an href tile).",
     "// t560u preview (Blake): Zuniga Philosophy landing page. The tile is a same-tab <a> to the relative page zuniga-philosophy/\n// (harness validPageHref); mount is unused (the harness never opens a panel for an href tile)."],
    ["    href: ZP_HOME.landingUrl,\n    sameTab: true,\n", "    href: 'zuniga-philosophy/',\n"],
  ];
  for (const [n, o] of H) { if (s.split(n).length !== 2) return null; s = s.replace(n, () => o); }
  return Buffer.from(s, 'utf8');
}
function t640uOnlyPhotosWidgetDeleted(b, c) {
  let src;
  try { src = execFileSync('git', ['-C', root, 'show', `${T640U_PW_REV}:widgets.js`], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); } catch (_) { return false; }
  const head = Buffer.from('function photosWidget() {\n');
  const s = src.indexOf(head), e = s >= 0 ? src.indexOf(Buffer.from('\n}\n'), s) : -1;
  if (s < 0 || e < 0) return false;
  const blk = src.subarray(s, e + 3);
  if (createHash('sha256').update(blk).digest('hex') !== T640U_PW_SHA) return false;
  const i = b.indexOf(blk);
  if (i < 0 || b.indexOf(blk, i + 1) >= 0) return false;
  return Buffer.compare(Buffer.concat([c.subarray(0, i), blk, c.subarray(i)]), b) === 0;
}
const tags = (h) => [...h.matchAll(/<script\b[^>]*\bsrc=[^>]*>|<link\b[^>]*>/g)].map((m) => m[0]);
const tagsA = tags(html), tagsB = tags(baseHtml);
const added = tagsA.filter((x) => !tagsB.includes(x)), removed = tagsB.filter((x) => !tagsA.includes(x));
info(`script-src + link tags: before ${tagsB.length} -> after ${tagsA.length}; added ${JSON.stringify(added)}; removed ${JSON.stringify(removed)}`);
// t640u MEASUREMENT CHANGE (Blake t667u; position pinned by WEBSITE t667u tight extension, Claude review pending): after
// removing the one alternate jsonld link (exactly one required), the tag list must EQUAL the baseline list with the exact
// <link rel="modulepreload" href="shared/assets.js"> inserted immediately after the baseline's last <link rel="modulepreload"
// tag. Moved earlier / later, missing, duplicated, or any other added / removed / reordered tag FAILS.
const T640U_PRELOAD = '<link rel="modulepreload" href="shared/assets.js">';
const altN = tagsA.filter((x) => x === ALT_LINK).length;
const tagsA2 = tagsA.slice(); if (altN === 1) tagsA2.splice(tagsA2.indexOf(ALT_LINK), 1);
const lastPre = tagsB.reduce((k, x, i) => (x.startsWith('<link rel="modulepreload"') ? i : k), -1);
const tagsExp = lastPre >= 0 ? [...tagsB.slice(0, lastPre + 1), T640U_PRELOAD, ...tagsB.slice(lastPre + 1)] : null;
info(`t640u assets modulepreload: expected at tag index ${lastPre + 1} (after baseline's last modulepreload); found at ${tagsA2.indexOf(T640U_PRELOAD)} (count ${tagsA2.filter((x) => x === T640U_PRELOAD).length})`);
// t640u step 6 (D1, WEBSITE under Blake t667u, Claude review pending): OR the same list with the one shared/device.js modulepreload
// immediately after the assets.js modulepreload. Nothing else is accepted.
const T640U_DEV_PRELOAD = '<link rel="modulepreload" href="shared/device.js">';
const tagsExpDev = tagsExp ? [...tagsExp.slice(0, lastPre + 2), T640U_DEV_PRELOAD, ...tagsExp.slice(lastPre + 2)] : null;
info(`t640u device modulepreload: allowed only at tag index ${lastPre + 2} (right after the assets modulepreload); found at ${tagsA2.indexOf(T640U_DEV_PRELOAD)} (count ${tagsA2.filter((x) => x === T640U_DEV_PRELOAD).length})`);
// t640u step 7 (D1, WEBSITE under Blake t667u, Claude review pending): OR the device list with the one shared/skin.js modulepreload
// immediately after the device.js modulepreload. Nothing else is accepted.
const T640U_SKIN_PRELOAD = '<link rel="modulepreload" href="shared/skin.js">';
const tagsExpSkin = tagsExpDev ? [...tagsExpDev.slice(0, lastPre + 3), T640U_SKIN_PRELOAD, ...tagsExpDev.slice(lastPre + 3)] : null;
info(`t640u skin modulepreload: allowed only at tag index ${lastPre + 3} (right after the device modulepreload); found at ${tagsA2.indexOf(T640U_SKIN_PRELOAD)} (count ${tagsA2.filter((x) => x === T640U_SKIN_PRELOAD).length})`);
// t640u step 8 (D1, WEBSITE under Blake t667u, Claude review pending): OR the skin list with the one shared/orbit.js modulepreload
// immediately after the skin.js modulepreload. Nothing else is accepted (shared/math.js gets no preload tag).
const T640U_ORBIT_PRELOAD = '<link rel="modulepreload" href="shared/orbit.js">';
const tagsExpOrbit = tagsExpSkin ? [...tagsExpSkin.slice(0, lastPre + 4), T640U_ORBIT_PRELOAD, ...tagsExpSkin.slice(lastPre + 4)] : null;
info(`t640u orbit modulepreload: allowed only at tag index ${lastPre + 4} (right after the skin modulepreload); found at ${tagsA2.indexOf(T640U_ORBIT_PRELOAD)} (count ${tagsA2.filter((x) => x === T640U_ORBIT_PRELOAD).length})`);
// t640u step 9 (D1, WEBSITE under Blake t667u, Claude review pending): OR the orbit list with the one shared/stage.js modulepreload
// immediately after the orbit.js modulepreload. Nothing else is accepted.
const T640U_STAGE_PRELOAD = '<link rel="modulepreload" href="shared/stage.js">';
const tagsExpStage = tagsExpOrbit ? [...tagsExpOrbit.slice(0, lastPre + 5), T640U_STAGE_PRELOAD, ...tagsExpOrbit.slice(lastPre + 5)] : null;
info(`t640u stage modulepreload: allowed only at tag index ${lastPre + 5} (right after the orbit modulepreload); found at ${tagsA2.indexOf(T640U_STAGE_PRELOAD)} (count ${tagsA2.filter((x) => x === T640U_STAGE_PRELOAD).length})`);
// t640u step 10 (D1, WEBSITE under Blake t667u, Claude review pending): OR the stage list with the one shared/signals.js modulepreload
// immediately after the stage.js modulepreload. Nothing else is accepted.
const T640U_SIG_PRELOAD = '<link rel="modulepreload" href="shared/signals.js">';
const tagsExpSig = tagsExpStage ? [...tagsExpStage.slice(0, lastPre + 6), T640U_SIG_PRELOAD, ...tagsExpStage.slice(lastPre + 6)] : null;
info(`t640u signals modulepreload: allowed only at tag index ${lastPre + 6} (right after the stage modulepreload); found at ${tagsA2.indexOf(T640U_SIG_PRELOAD)} (count ${tagsA2.filter((x) => x === T640U_SIG_PRELOAD).length})`);
t('D. first-paint script/link tags = baseline + the one alternate jsonld link + the one t640u shared/assets.js modulepreload right after the last baseline modulepreload (+ optionally the one t640u shared/device.js modulepreload right after it, + optionally then the one t640u shared/skin.js modulepreload right after that, + optionally then the one t640u shared/orbit.js modulepreload right after that, + optionally then the one t640u shared/stage.js modulepreload right after that, + optionally then the one t640u shared/signals.js modulepreload right after that) (same order)',
  altN === 1 && !!tagsExp && (JSON.stringify(tagsA2) === JSON.stringify(tagsExp) || JSON.stringify(tagsA2) === JSON.stringify(tagsExpDev) || JSON.stringify(tagsA2) === JSON.stringify(tagsExpSkin) || JSON.stringify(tagsA2) === JSON.stringify(tagsExpOrbit) || JSON.stringify(tagsA2) === JSON.stringify(tagsExpStage) || JSON.stringify(tagsA2) === JSON.stringify(tagsExpSig)));
t('D. inline <script> / <style> block counts unchanged', count(html, /<script\b/) === count(baseHtml, /<script\b/) && count(html, /<style\b/) === count(baseHtml, /<style\b/));
// undo the approved t495u edits, drop JSON-LD, and the page must be the baseline byte for byte
const SEO_CSS = '  .seo-copy{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);clip-path:inset(50%);white-space:nowrap;border:0}\n';
const SEO_DIV = /<div class="seo-copy">[\s\S]*?<\/div>\n/;
const noLd = (h) => h.replace(LD_RE, '');
const normA = noLd(html).replace(ALT_LINK + '\n', '');
const normB = noLd(baseHtml).replace(SEO_CSS, '').replace(SEO_DIV, '');
t('D. index.html identical to baseline outside JSON-LD except: -.seo-copy CSS line, -.seo-copy div, +alternate link', normA === normB);
const HIDE = [/clip\s*:\s*rect\(/gi, /clip-path\s*:\s*inset\(\s*50%\s*\)/gi, /width\s*:\s*1px\s*;\s*height\s*:\s*1px/gi, /sr-only|visually-hidden|seo-copy/gi, /text-indent\s*:\s*-\d{3,}/gi];
const hideCount = (s) => HIDE.reduce((a, re) => a + count(s, re), 0);
t('D. no hidden-text CSS in index.html (1px box, clip, sr-only, text-indent)', hideCount(html) === 0, `before ${hideCount(baseHtml)} -> after ${hideCount(html)}`);
const cssFiles = [];
const walkDir = (dd) => { for (const e of readdirSync(path.join(root, dd), { withFileTypes: true })) {
  if (e.name === '.git' || e.name === 'node_modules') continue;
  const p = dd ? dd + '/' + e.name : e.name;
  if (e.isDirectory()) walkDir(p); else if (/\.css$/.test(p)) cssFiles.push(p);
} };
walkDir('');
const cssGrew = cssFiles.filter((p) => { const b = base(p); return hideCount(rd(p)) > (b ? hideCount(b.toString('utf8')) : 0); });
t('D. no CSS file gains hidden-text rules', cssGrew.length === 0, cssGrew.join(', '));
const T640U_SIG_REPIN = {   // t640u step 10: the exact hunks (same pins as checks/t479u-vv-seo.mjs)
  'harness.js': [
    ["import { widgets, brokenWidget } from './widgets.js';\n", "import { widgets, brokenWidget } from './widgets.js';\nimport { setReveal } from './shared/signals.js';\n"],
    ["        try {\n          document.body.classList.add('zg-reveal-done');\n        } catch (_) {\n          /* ignore */\n        }\n", "        setReveal('done');\n"]],
  'amp-chrome.js': [
    ["// The walk joystick (#amp-joy) is created by amp-walk.js; its look lives in amp-chrome.css.\n", "// The walk joystick (#amp-joy) is created by amp-walk.js; its look lives in amp-chrome.css.\nimport { setMode } from './shared/signals.js';\n"],
    ["    else if (document.body.dataset.mode === 'amp') document.body.dataset.mode = 'show';\n", "    else if (document.body.dataset.mode === 'amp') setMode('show');\n"]]
};
function t640uOnlySignalsHunks(p, b, c) {
  let s = b.toString('utf8');
  for (const [from, to] of T640U_SIG_REPIN[p]) { const k = s.indexOf(from); if (k < 0 || s.indexOf(from, k + 1) >= 0) return false; s = s.slice(0, k) + to + s.slice(k + from.length); }
  return Buffer.compare(Buffer.from(s), c) === 0;
}
// t640u predicates step MEASUREMENT CHANGE (D1 tight extension, same pins as checks/t479u-vv-seo.mjs; Blake via the parent 2:05 AM ET
// Dec 2; WEBSITE, Claude review pending): harness.js may ALSO be exactly 5689f16 + the two step-10 signals hunks + EXACTLY the
// widthOnlyPhone import line (right after the apps-row.js import) + the three `vw < 600` -> `widthOnlyPhone(vw)` hunks (each anchor
// found exactly once). Any other byte still FAILS. t495u's first-paint row is the index.html tag list, which this step does not touch.
const T640U_PRED_REPIN = [
  ["import { GAP, rowLayout, activeDot, pagePositions, dotsPlacement } from './apps-row.js';   // t560u pass 3: pure row maths (no shrink, peek, dots)\n",
    "import { GAP, rowLayout, activeDot, pagePositions, dotsPlacement } from './apps-row.js';   // t560u pass 3: pure row maths (no shrink, peek, dots)\nimport { widthOnlyPhone } from './shared/device.js';   // t640u predicates step: the H9 width-only phone rule (vw < 600), one owner\n"],
  ['  const ph = vw < 600;\n', '  const ph = widthOnlyPhone(vw);\n'],
  ['  const margin = vw < 600 ? 16 : 24;\n  const phone = vw < 600;\n', '  const margin = widthOnlyPhone(vw) ? 16 : 24;\n  const phone = widthOnlyPhone(vw);\n']];
function t640uSignalsPlusPredHunks(b, c) {
  let s = b.toString('utf8');
  for (const [from, to] of [...T640U_SIG_REPIN['harness.js'], ...T640U_PRED_REPIN]) { const k = s.indexOf(from); if (k < 0 || s.indexOf(from, k + 1) >= 0) return false; s = s.slice(0, k) + to + s.slice(k + from.length); }
  return Buffer.compare(Buffer.from(s), c) === 0;
}
// t677u SF-7 re-pin (Blake t677u 7:57 PM ET Dec 1 2026): 5689f16 is the ZP baseline for harness.css / harness.js / widgets.js
// (sha256 pinned; official preview-zp-landing left at 4de7c3a). harness.css is unchanged vs 5689f16; harness.js is 5689f16 plus
// the two t640u step-10 signals hunks; widgets.js is 5689f16 minus the pinned photosWidget() block. amp-chrome.js stays on the
// 58d2532 / t640u step-10 pin. Any other byte still FAILS.
const T564U_REV = '5689f16';
const T564U_PINS = {
  'harness.css': '266cedf342819c7da48b8680729029c56cc6c7f5eab3431f4d7ee81ec5f704d0',
  'harness.js': '772d171d64d71f23db4ed555006b2df08441c473490f61c3cc85a9ddc9c387c5',
  'widgets.js': '574c76ac20b5ff689b329ce7e81baa39d230f7f2e1b0197f01691175be660993',
};
function baseZp(p) {
  if (!T564U_PINS[p]) return null;
  let buf;
  try { buf = execFileSync('git', ['-C', root, 'show', `${T564U_REV}:${p}`], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); } catch (_) { return null; }
  if (createHash('sha256').update(buf).digest('hex') !== T564U_PINS[p]) return null;
  return buf;
}
for (const p of ['apps/vinyl-vault/vinyl-vault.js', 'robots.txt',
  'harness.css', 'harness.js', 'widgets.js', 'chrome.css', 'chrome.js', 'amp-chrome.css', 'amp-chrome.js', 'amp-transit.css', 'layout.json', '404.html', 'CNAME']) {
  const c = rdB(p);
  if (p === 'harness.css') {
    const got = c ? createHash('sha256').update(c).digest('hex') : null, want = T564U_PINS[p];
    t(`D. ${p} byte-identical to the t564u baseline (sha256 of 5689f16:${p}; t677u SF-7: unchanged vs 5689f16)`, got === want, got === want ? '' : `sha256 ${got}`);
    continue;
  }
  if (p === 'harness.js') {
    const b = baseZp(p), same = !!b && !!c && Buffer.compare(b, c) === 0, hk = !same && !!b && !!c && t640uOnlySignalsHunks(p, b, c);
    const hp = !same && !hk && !!b && !!c && t640uSignalsPlusPredHunks(b, c);
    info(`${p}: ${same ? 'byte-identical to 5689f16' : hk ? '5689f16 + exactly the t640u step-10 signals.js import + fallback hunk' : hp ? '5689f16 + exactly the t640u step-10 signals hunks + the t640u predicates widthOnlyPhone import + 3 call hunks' : 'differs from 5689f16 beyond the t640u step-10 + predicates hunks'}`);
    t(`D. ${p} byte-identical to the t564u baseline (t677u SF-7: or exactly 5689f16 + the shared/signals.js import + the one fallback hunk; t640u predicates: + optionally exactly the widthOnlyPhone import + 3 call hunks)`, same || hk || hp);
    continue;
  }
  if (p === 'widgets.js') {
    const b = baseZp(p), c0 = c ? pt832uRevertZpButton(c) : null, same = !!b && !!c0 && Buffer.compare(b, c0) === 0, pw = !same && !!b && !!c0 && t640uOnlyPhotosWidgetDeleted(b, c0);
    info(`widgets.js: ${same ? 'byte-identical to 5689f16' : pw ? '5689f16 minus the exact t640u photosWidget() block' : 'differs from 5689f16 beyond the t640u photosWidget() deletion'}`);
    t('D. widgets.js byte-identical to the t564u baseline (t677u SF-7: or exactly 5689f16 minus the deleted photosWidget() block)', same || pw);
    continue;
  }
  const b = base(p);
  if (T640U_SIG_REPIN[p]) {   // t640u step 10 (see header): byte-identical, or exactly baseline + the import + the one fallback hunk
    const same = !!b && !!c && Buffer.compare(b, c) === 0, hk = !same && !!b && !!c && t640uOnlySignalsHunks(p, b, c);
    info(`${p}: ${same ? 'byte-identical' : hk ? 'baseline + exactly the t640u step-10 signals.js import + fallback hunk' : 'differs from baseline beyond the t640u step-10 hunks'}`);
    t(`D. ${p} byte-identical to baseline (t640u step 10: or exactly baseline + the shared/signals.js import + the one fallback hunk)`, same || hk);
    continue;
  }
  t(`D. ${p} byte-identical to baseline`, !!b && !!c && Buffer.compare(b, c) === 0);
}
// t545u MEASUREMENT CHANGE (Nov 28 2026): records.json, collection.jsonld and sitemap.xml may
// differ from 58d2532 only by the addition of Vinyl Vault record 114 (They Only Come Out at Night).
// JS/CSS/CNAME/layout and vinyl-vault.js stay byte-identical. Strength of those identity checks
// is unchanged. Gate for the new album: checks/t545u-vv-edgar-winter.mjs.
{
  const recB = JSON.parse((base('apps/vinyl-vault/records.json') || Buffer.from('null')).toString('utf8'));
  const recA = JSON.parse(rd('apps/vinyl-vault/records.json'));
  t('D. records 001–113 identical to baseline', Array.isArray(recB) && recB.length === 113 && JSON.stringify(recA.slice(0, 113)) === JSON.stringify(recB));
  t('D. records.json adds only id 114 The Edgar Winter Group — They Only Come Out at Night',
    Array.isArray(recA) && recA.length === 114 && recA[113] && recA[113].id === '114' && recA[113].artist === 'The Edgar Winter Group' && recA[113].album === 'They Only Come Out at Night' && recA[113].year === 1972);
  const collA = JSON.parse(rd('apps/vinyl-vault/collection.jsonld'));
  const parts = Array.isArray(collA.hasPart) ? collA.hasPart : [];
  t('D. collection.jsonld is 114 MusicAlbums including They Only Come Out at Night',
    collA.collectionSize === 114 && parts.length === 114 && parts.some((p) => p && p.name === 'They Only Come Out at Night' && p.byArtist && p.byArtist.name === 'The Edgar Winter Group'));
  const sm = rd('sitemap.xml');
  t('D. sitemap.xml lists the new 114 cover plus the OG image',
    sm.includes('https://blakezuniga.com/apps/vinyl-vault/covers/114-the-edgar-winter-group-they-only-come-out-at-night.jpg') &&
    (sm.match(/<image:loc>/g) || []).length === 115);
}
const gz = (s, level) => gzipSync(Buffer.from(s), { level }).length;
const rawB = Buffer.byteLength(baseHtml), rawA = Buffer.byteLength(html);
const g6B = gz(baseHtml, 6), g6A = gz(html, 6), g9B = gz(baseHtml, 9), g9A = gz(html, 9);
info(`index.html raw ${rawB} -> ${rawA} (delta ${rawA - rawB} B); gzip-6 ${g6B} -> ${g6A} (delta ${g6A - g6B} B); gzip-9 ${g9B} -> ${g9A} (delta ${g9A - g9B} B)`);
t('D. index.html gzip-6 and gzip-9 deltas each < 1024 B', g6A - g6B < 1024 && g9A - g9B < 1024);

console.log(fails ? `FAIL t495u-bz-seo-ai (${fails} failing)` : 'PASS t495u-bz-seo-ai');
process.exit(fails ? 1 : 0);
