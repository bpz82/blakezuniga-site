Reading additional input from stdin...
OpenAI Codex v0.166.0
--------
workdir: /workspace/website/checks-main-a-t963u-wt
model: gpt-6.2-sol
provider: openai
approval: never
sandbox: read-only
reasoning effort: none
reasoning summaries: none
session id: 01a25e1b-78c5-77c2-9936-38c5f3f469aa
--------
user
[BOT: WEBSITE] You are the independent reviewer of a converted site check (t963u). Judge the NEW check ONLY against the claims the OLD check made.

RUBRIC
1. List every assertion (claim) the OLD check made: each row / expect / PASS-FAIL condition, as a short numbered list O1, O2, ...
2. For each, answer: is that behavior still caught by the NEW check? yes/no, and name the NEW row (or the plant in the plants log that proves it is caught). A claim is "caught" if breaking the behavior would make the NEW check exit nonzero; the plants log is evidence of that.
3. Decorative values are NOT required: exact hex/px literals retyped from the owning module, comments, log wording, ordering. Do not fail the review for them.
4. New nice-to-have suggestions go under a heading OPTIONAL and never make the review FAIL.
5. Be strict about real behavior: a claim only "caught" by a weaker proxy (a string present, a file exists) when the old one measured the behavior is NOT caught.
6. Round: 1. Your output MUST end with exactly ONE final line, either:
   REVIEW PASS
   or
   REVIEW FAIL: <numbered list of old claims no longer caught, e.g. 1) O3 ... 2) O7 ...>
   Nothing after that line.

=== OLD CHECK (012b430:checks/t495u-bz-seo-ai.mjs) ===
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
// MEASUREMENT CHANGE (Blake, Dec 4 2026, t802u; approved by name 10:49 AM ET Dec 4 2026): Vinyl Vault removed records 081 Kansas — Two
//   for the Show, 102 Bad Company — Bad Company and 111 Bruce Springsteen & the E Street Band — Live/1975–85 (catalog 114 -> 111).
//   Changed: only the count / id assertions that depend on those three records. Every 114 count becomes 111 (records, collection.jsonld MusicAlbums and collectionSize, sitemap = 111 covers + OG = 112 image:loc); "records
//   001–113 unchanged / adds only id 114" becomes: records equal the 58d2532 list MINUS ids 081/102/111 (same order, deep-equal)
//   PLUS exactly id 114 They Only Come Out at Night appended last; new assertion that the three removed ids and their artist+album
//   are absent. Not changed: every other assertion, threshold, regex, byte-identity check, gzip budget, first-paint check, exclusion
//   and ban. Gate for the removal itself: checks/t802u-vv-remove-three.mjs.
//   Evidence (.t802u-notes/retarget/ and checks/logs/): <id>-t802u-oldfile.log (old file on the 111 tree: FAIL, only the retargeted
//   assertions), <id>-t802u-after.log (new file, 111 tree: PASS exit 0), <id>-t802u-before.log (new file, 92ef57b 114-record tree: FAIL).
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import path from 'node:path';

import { withoutRemoved as t802uMinus, isRemoved as t802uIsRemoved } from './t802u-removed-records.mjs'; // t802u: the one owner of the removed-records set
import { equalsBasePlusT845u, applyT845uIndex, T845U, T857U_TAGS, sameAfterT857u } from './t845u-allowed-diff.mjs';   // t845u MEASUREMENT CHANGE (Blake OK by name, card t852s4010)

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
const tags = (h) => [...h.matchAll(/<script\b[^>]*\bsrc=[^>]*>|<link\b[^>]*>/g)].map((m) => m[0]);
const tagsA = tags(html), tagsB = tags(baseHtml);
const added = tagsA.filter((x) => !tagsB.includes(x)), removed = tagsB.filter((x) => !tagsA.includes(x));
info(`script-src + link tags: before ${tagsB.length} -> after ${tagsA.length}; added ${JSON.stringify(added)}; removed ${JSON.stringify(removed)}`);
t('D. first-paint script/link tags unchanged except the one alternate jsonld link and the exact t857u self-hosting delta (T857U_TAGS: removed + added, multiset)',   // t857u PIN CHANGE: was same set + same order
  sameAfterT857u(tagsB, tagsA.filter((x) => x !== ALT_LINK), T857U_TAGS) && tagsA.includes(ALT_LINK));
t('D. inline <script> / <style> block counts unchanged', count(html, /<script\b/) === count(baseHtml, /<script\b/) && count(html, /<style\b/) === count(baseHtml, /<style\b/));
// undo the approved t495u edits, drop JSON-LD, and the page must be the baseline byte for byte
const SEO_CSS = '  .seo-copy{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);clip-path:inset(50%);white-space:nowrap;border:0}\n';
const SEO_DIV = /<div class="seo-copy">[\s\S]*?<\/div>\n/;
const noLd = (h) => h.replace(LD_RE, '');
const normA = noLd(html).replace(ALT_LINK + '\n', '');
const normB = applyT845uIndex(noLd(baseHtml).replace(SEO_CSS, '').replace(SEO_DIV, ''));   // t845u v3 + t857u: + the allowed index.html hunks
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
for (const p of ['apps/vinyl-vault/vinyl-vault.js', 'robots.txt',
  'harness.css', 'harness.js', 'widgets.js', 'widget-ids.js', 'chrome.css', 'chrome.js', 'amp-chrome.css', 'amp-chrome.js', 'amp-transit.css', 'layout.json', '404.html', 'CNAME']) {
  const b = base(p), c = rdB(p);
  // t845u MEASUREMENT CHANGE (Blake OK by name 4:05 PM ET Dec 5 2026): harness.js and chrome.css must equal the baseline plus exactly the t845u hunks (checks/t845u-allowed-diff.mjs); every other file stays byte-identical.
  // t926u MEASUREMENT CHANGE (Dec 8 2026, Blake OK by name pt926u + t925u): widgets.js and widget-ids.js join harness.js / chrome.css: baseline + exactly the T845U hunks.
  if (Object.hasOwn(T845U, p)) t(`D. ${p} equals baseline + t845u hunks only`, equalsBasePlusT845u(p, b, c));
  else t(`D. ${p} byte-identical to baseline`, !!b && !!c && Buffer.compare(b, c) === 0);
}
// t545u MEASUREMENT CHANGE (Nov 28 2026): records.json, collection.jsonld and sitemap.xml may
// differ from 58d2532 only by the addition of Vinyl Vault record 114 (They Only Come Out at Night).
// JS/CSS/CNAME/layout and vinyl-vault.js stay byte-identical. Strength of those identity checks
// is unchanged. Gate for the new album: checks/t545u-vv-edgar-winter.mjs.
{
  const recB = JSON.parse((base('apps/vinyl-vault/records.json') || Buffer.from('null')).toString('utf8'));
  const recA = JSON.parse(rd('apps/vinyl-vault/records.json'));
  const recExpected = Array.isArray(recB) ? t802uMinus(recB) : [];
  t('D. records equal baseline minus 081/102/111 (same order, deep-equal)', Array.isArray(recB) && recB.length === 113 && recExpected.length === 110 && recA.length >= 110 && JSON.stringify(recA.slice(0, 110)) === JSON.stringify(recExpected));
  t('D. records.json adds only id 114 The Edgar Winter Group — They Only Come Out at Night',
    Array.isArray(recA) && recA.length === 111 && recA[110] && recA[110].id === '114' && recA[110].artist === 'The Edgar Winter Group' && recA[110].album === 'They Only Come Out at Night' && recA[110].year === 1972);
  t('t802u: removed ids 081, 102, 111 and their artist+album are absent from records.json',
    recA.every((x) => !t802uIsRemoved(x)));
  const collA = JSON.parse(rd('apps/vinyl-vault/collection.jsonld'));
  const parts = Array.isArray(collA.hasPart) ? collA.hasPart : [];
  t('D. collection.jsonld is 111 MusicAlbums including They Only Come Out at Night',
    collA.collectionSize === 111 && parts.length === 111 && parts.some((p) => p && p.name === 'They Only Come Out at Night' && p.byArtist && p.byArtist.name === 'The Edgar Winter Group'));
  const sm = rd('sitemap.xml');
  t('D. sitemap.xml lists the new 114 cover plus the OG image',
    sm.includes('https://blakezuniga.com/apps/vinyl-vault/covers/114-the-edgar-winter-group-they-only-come-out-at-night.jpg') &&
    (sm.match(/<image:loc>/g) || []).length === 112);
}
const gz = (s, level) => gzipSync(Buffer.from(s), { level }).length;
const rawB = Buffer.byteLength(baseHtml), rawA = Buffer.byteLength(html);
const g6B = gz(baseHtml, 6), g6A = gz(html, 6), g9B = gz(baseHtml, 9), g9A = gz(html, 9);
info(`index.html raw ${rawB} -> ${rawA} (delta ${rawA - rawB} B); gzip-6 ${g6B} -> ${g6A} (delta ${g6A - g6B} B); gzip-9 ${g9B} -> ${g9A} (delta ${g9A - g9B} B)`);
t('D. index.html gzip-6 and gzip-9 deltas each < 2304 B', g6A - g6B < 2304 && g9A - g9B < 2304);   // t857u PIN CHANGE: was 1024

console.log(fails ? `FAIL t495u-bz-seo-ai (${fails} failing)` : 'PASS t495u-bz-seo-ai');
process.exit(fails ? 1 : 0);

=== NEW CHECK (/workspace/website/checks-main-a-t963u-wt/checks/proposed-t963u/t495u-bz-seo-ai.mjs) ===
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
const cssFiles = listed.filter((p) => /\.css$/.test(p) && !p.startsWith('checks/') && has(p));
const cssHid = cssFiles.filter((p) => hideCount(rd(p)) > 0);
t('D. no tracked CSS file holds hidden-text rules', cssHid.length === 0, cssHid.join(', ') || `${cssFiles.length} css files`);
// the formerly byte-pinned files, by what they do:
t('D. CNAME names the site host (blakezuniga.com)', (rd('CNAME') || '').trim() === 'blakezuniga.com');
const robots = rd('robots.txt') || '';
t('D. robots.txt allows crawling and names the sitemap (no "Disallow: /")', /^User-agent: \*/m.test(robots) && /^Allow: \/\s*$/m.test(robots) && !/^Disallow:\s*\/\s*$/m.test(robots) && /^Sitemap: https:\/\/blakezuniga\.com\/sitemap\.xml\s*$/m.test(robots));
let lay = null; try { lay = JSON.parse(rd('layout.json')); } catch (_) {}
t('D. layout.json parses with a version, a desktop and a phone layout', !!lay && lay.version != null && !!lay.desktop && typeof lay.desktop === 'object' && !!lay.phone && typeof lay.phone === 'object');
const nf = rd('404.html') || '';
t('D. 404.html is noindex, canonical to the site, and has a title', /<meta name="robots" content="noindex,follow">/.test(nf) && /<link rel="canonical" href="https:\/\/blakezuniga\.com\/">/.test(nf) && /<title>[^<]+<\/title>/.test(nf));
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

console.log(fails ? `FAIL t495u-bz-seo-ai (${fails} failing)` : 'PASS t495u-bz-seo-ai');
process.exit(fails ? 1 : 0);

=== PLANTS LOG (/workspace/website/checks-main-a-t963u-wt/checks/logs/t495u-bz-seo-ai-t963u-plants.log) ===
# t495u-bz-seo-ai plants (new = checks/proposed-t963u/t495u-bz-seo-ai.mjs, old = checks/t495u-bz-seo-ai.mjs); 2026-12-10T03:46:52.140Z
REAL CODE: OLD exit 0  NEW exit 0
plant 1 [BEHAVIOR] add modulepreload for vinyl-vault.js to index.html
   change: replace in index.html: <link rel="alternate" type="application/ld+json" h -> <link rel="alternate" type="application/ld+json" h
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-1
   OLD exit 1 FAIL D. first-paint script/link tags unchanged except the one alternate jsonld link and the exact t857u self-hosting delta (T857U_TAGS: removed + added, multise // FAIL D. index.html identical to baseline outside JSON-LD except: -.seo-copy CSS line, -.seo-copy div, +alternate link // FAIL t495u-bz-seo-ai (2 failing)
   NEW exit 1 FAIL D. no first-paint tag fetches anything from apps/vinyl-vault/ (no script, preload, modulepreload, prefetch, stylesheet); the one rel=alternate is the only  // FAIL t495u-bz-seo-ai (1 failing)  => as required
plant 2 [BEHAVIOR] alternate link points at a missing file
   change: replace in index.html: href="apps/vinyl-vault/collection.jsonld"> -> href="apps/vinyl-vault/collection-gone.jsonld">
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-2
   OLD exit 1 FAIL B. index.html has exactly one rel=alternate application/ld+json link to collection.jsonld — <link rel="alternate" type="application/ld+json" href="apps/vin // FAIL B. collection.jsonld is referenced by index.html only through that link (no preload, script, fetch) // FAIL D. first-paint script/link tags unchanged except the one alternate jsonld link and the exact t857u self-hosting delta (T857U_TAGS: removed + added, multise
   NEW exit 1 FAIL B. index.html has exactly one rel=alternate application/ld+json link to collection.jsonld — <link rel="alternate" type="application/ld+json" href="apps/vin // FAIL B. collection.jsonld is referenced by index.html only through that link (no preload, script, fetch) // FAIL D. every local <script src> / <link href> target exists in the tree — <link rel="alternate" type="application/ld+json" href="apps/vinyl-vault/collection-go  => as required
plant 3 [BEHAVIOR] hidden 1px text rule added to harness.css
   change: append to harness.css
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-3
   OLD exit 1 FAIL D. no CSS file gains hidden-text rules — harness.css // FAIL D. harness.css equals baseline + t845u hunks only // FAIL t495u-bz-seo-ai (2 failing)
   NEW exit 1 FAIL D. no tracked CSS file holds hidden-text rules — harness.css // FAIL t495u-bz-seo-ai (1 failing)  => as required
plant 4 [BEHAVIOR] hidden text CSS added in index.html <style>
   change: replace in index.html: <style>/* site1: canvas appears -> <style>.x{clip-path:inset(50%)}/* site1: canvas ap
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-4
   OLD exit 1 FAIL D. index.html identical to baseline outside JSON-LD except: -.seo-copy CSS line, -.seo-copy div, +alternate link // FAIL D. no hidden-text CSS in index.html (1px box, clip, sr-only, text-indent) — before 5 -> after 1 // FAIL t495u-bz-seo-ai (2 failing)
   NEW exit 1 FAIL D. no hidden-text CSS in index.html (1px box, clip, sr-only, text-indent) — 1 // FAIL t495u-bz-seo-ai (1 failing)  => as required
plant 5 [BEHAVIOR] noscript h1 removed
   change: replace in index.html:   <h1>Blake Z (Blake Zuniga) — Music</h1>\n -> 
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-5
   OLD exit 1 FAIL A. <noscript> is byte-identical to the baseline fallback (same facts) // FAIL A. <noscript> holds one h1 and the existing bio // FAIL D. index.html identical to baseline outside JSON-LD except: -.seo-copy CSS line, -.seo-copy div, +alternate link
   NEW exit 1 FAIL A. <noscript> holds one h1 and the existing bio // FAIL t495u-bz-seo-ai (1 failing)  => as required
plant 6 [BEHAVIOR] Person sameAs gains an instagram URL
   change: replace in index.html: "https://link.me/bpz82", -> "https://link.me/bpz82","https://www.instagram.com
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-6
   OLD exit 1 FAIL B. Person sameAs holds only verified URLs (no duplicates) — https://www.instagram.com/x // FAIL B. JSON-LD has no www.thecurltapes.com, instagram, bandcamp or music.apple.com/profile // FAIL t495u-bz-seo-ai (2 failing)
   NEW exit 1 FAIL B. Person sameAs holds only verified URLs (no duplicates) — https://www.instagram.com/x // FAIL B. JSON-LD has no www.thecurltapes.com, instagram, bandcamp or music.apple.com/profile // FAIL t495u-bz-seo-ai (2 failing)  => as required
plant 7 [BEHAVIOR] record 050 album text edited (untouched record)
   change: replace in apps/vinyl-vault/records.json: "album": "In Through the Out Door" -> "album": "In Through The Out Door"
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-7
   OLD exit 1 FAIL D. records equal baseline minus 081/102/111 (same order, deep-equal) // FAIL t495u-bz-seo-ai (1 failing)
   NEW exit 1 FAIL D. data fingerprint: the 110 records other than 114 unchanged (sha256 of canonical JSON) — 110: 9c4c3f0a8187 // FAIL t495u-bz-seo-ai (1 failing)  => as required
plant 8 [BEHAVIOR] third-party script tag added to index.html head
   change: replace in index.html: <link rel="alternate" type="application/ld+json" h -> <link rel="alternate" type="application/ld+json" h
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-8
   OLD exit 1 FAIL D. first-paint script/link tags unchanged except the one alternate jsonld link and the exact t857u self-hosting delta (T857U_TAGS: removed + added, multise // FAIL D. inline <script> / <style> block counts unchanged // FAIL D. index.html identical to baseline outside JSON-LD except: -.seo-copy CSS line, -.seo-copy div, +alternate link
   NEW exit 1 FAIL D. every first-paint <script src> / <link> is same-origin (no CDN or third-party host) — <script src="https://cdn.example.com/track.js"> // FAIL t495u-bz-seo-ai (1 failing)  => as required
plant 9 [BEHAVIOR] CNAME changed
   change: write CNAME
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-9
   OLD exit 1 FAIL D. CNAME byte-identical to baseline // FAIL t495u-bz-seo-ai (1 failing)
   NEW exit 1 FAIL D. CNAME names the site host (blakezuniga.com) // FAIL t495u-bz-seo-ai (1 failing)  => as required
plant 10 [BEHAVIOR] robots.txt blocks everything
   change: replace in robots.txt: Allow: / -> Disallow: /
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-10
   OLD exit 1 FAIL D. robots.txt byte-identical to baseline // FAIL t495u-bz-seo-ai (1 failing)
   NEW exit 1 FAIL D. robots.txt allows crawling and names the sitemap (no "Disallow: /") // FAIL t495u-bz-seo-ai (1 failing)  => as required
plant 11 [BEHAVIOR] layout.json no longer parses
   change: append to layout.json
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-11
   OLD exit 1 FAIL D. layout.json byte-identical to baseline // FAIL t495u-bz-seo-ai (1 failing)
   NEW exit 1 FAIL D. layout.json parses with a version, a desktop and a phone layout // FAIL t495u-bz-seo-ai (1 failing)  => as required
plant 12 [BEHAVIOR] widgets.js no longer registers the vault tile
   change: replace in widgets.js:   vinylVaultWidget(),   // Vinyl Vault (Blake, 23  -> 
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-12
   OLD exit 1 FAIL D. widgets.js equals baseline + t845u hunks only // FAIL t495u-bz-seo-ai (1 failing)
   NEW exit 1 FAIL D. widgets.js registers the vinyl-vault tile; ids unique and all in widget-ids ACTIVE; no retired id — contact,collaborative-projects,zuniga-philosophy // FAIL t495u-bz-seo-ai (1 failing)  => as required
plant 13 [BEHAVIOR] vinyl-vault.js stops exporting coverAlt
   change: replace in apps/vinyl-vault/vinyl-vault.js: export function coverAlt(r) -> function coverAlt(r)
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-13
   OLD exit 1 FAIL D. apps/vinyl-vault/vinyl-vault.js byte-identical to baseline // FAIL t495u-bz-seo-ai (1 failing)
   NEW exit 1 FAIL D. vinyl-vault.js loads in Node with no DOM (pure at import) and exports coverAlt + mountVinylVault // FAIL t495u-bz-seo-ai (1 failing)  => as required
plant 14 [BEHAVIOR] collection.jsonld collectionSize 111 -> 110
   change: replace in apps/vinyl-vault/collection.jsonld: "collectionSize": 111 -> "collectionSize": 110
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-14
   OLD exit 1 FAIL D. collection.jsonld is 111 MusicAlbums including They Only Come Out at Night // FAIL t495u-bz-seo-ai (1 failing)
   NEW exit 1 FAIL D. collection.jsonld has one MusicAlbum per record (collectionSize = records.length) including They Only Come Out at Night // FAIL t495u-bz-seo-ai (1 failing)  => as required
plant 15 [BEHAVIOR] 404.html loses its noindex
   change: replace in 404.html: <meta name="robots" content="noindex,follow"> -> 
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-15
   OLD exit 1 FAIL D. 404.html byte-identical to baseline // FAIL t495u-bz-seo-ai (1 failing)
   NEW exit 1 FAIL D. 404.html is noindex, canonical to the site, and has a title // FAIL t495u-bz-seo-ai (1 failing)  => as required
plant 16 [HARMLESS] HARMLESS: comment line added to harness.js and amp-transit.css
   change: append to harness.js | append to amp-transit.css
   dir: /tmp/t963u-m1-t495u-bz-seo-ai-plant-16
   OLD exit 1 FAIL D. harness.js equals baseline + t845u hunks only // FAIL D. amp-transit.css byte-identical to baseline // FAIL t495u-bz-seo-ai (2 failing)
   NEW exit 0   => as required
SUMMARY: behavior plants all FAIL in NEW: true; harmless (OLD 1 / NEW 0); real-code NEW exit 0
codex
The new check misses several regressions the old check rejected. For example, a second record `114` can pass if the collection and sitemap counts increase with it. Plant 14 changes only the collection count, so it does not exercise that case.

### Old assertions and new coverage

| Old assertion | Caught by the new check? |
|---|---|
| O1. No `.seo-copy` element or rule in `index.html`. | **Yes.** The same A row rejects any `.seo-copy` occurrence. |
| O2. Exactly one `<noscript>` block. | **Yes.** A, “exactly one `<noscript>` block.” |
| O3. `<noscript>` has no attributes. | **Yes.** A, “`<noscript>` has no attributes.” |
| O4. The entire no-JS fallback matches the baseline. | **No.** A, “holds one h1 and the existing bio,” permits extra visitor-visible content inside the fallback. Plant 5 proves the heading is required. |
| O5. The fallback contains one h1, the expected heading, and the existing bio. | **Yes.** A, “holds one h1 and the existing bio,” and plant 5. |
| O6. No second bio or h1 in the body outside the fallback, scripts, and styles. | **Yes.** A, “bio / h1 appear nowhere outside `<noscript>`.” |
| O7. Exactly one recognized inline JSON-LD block parses to an `@graph` array. | **Yes.** B, “index.html has one JSON-LD block and it parses.” |
| O8. The five expected entity IDs remain stable. | **Yes.** B, “@ids stable.” |
| O9. The five entities retain their expected types. | **Yes.** B, “node types unchanged.” |
| O10. The Person description contains the two names, musician role, official-site and Zuniga Music wording, former-band membership, and Zuniga Volume One. | **Yes.** B, “Person #blake description carries … facts.” |
| O11. The Person description avoids the tested current-membership wording. | **Yes.** B, “description never calls him a current member.” |
| O12. The band relation uses a former-member role or `alumniOf` with former-member wording. | **Yes.** B, “band relation is former-member.” |
| O13. The Person has no unqualified `member` or `memberOf` relation to the band. | **Yes.** B, “no unqualified current member / memberOf.” |
| O14. No node lists Blake as a current member through `member`. | **Yes.** B, “no node lists #blake as a current member.” |
| O15. The Person graph contains no `startDate` or `endDate`. | **Yes.** B, “no endDate / startDate invented.” |
| O16. Person `sameAs` retains YouTube, link.me, Carrd, and the apex Curl Tapes about URL with its trailing slash. | **Yes.** B, “Person sameAs keeps youtube, link.me, carrd and the apex slash Curl Tapes about URL.” |
| O17. Person `sameAs` contains only verified URLs and no duplicates. | **Yes.** B, “Person sameAs holds only verified URLs,” and plant 6. |
| O18. Inline JSON-LD excludes the four banned host and profile patterns. | **Yes.** B, “JSON-LD has no www.thecurltapes.com, instagram, bandcamp or music.apple.com/profile,” and plant 6. |
| O19. The Person and WebSite graph retains the target phrases. | **Yes.** B, “target phrases still in the Person / WebSite graph.” |
| O20. The inline Collection has creator `#blake`, the site URL, no `hasPart`, and serialized length under 600. | **Yes.** B, “tiny Collection #vinyl-vault.” |
| O21. Exactly one JSON-LD alternate link points to `collection.jsonld`. | **Yes.** B, “exactly one rel=alternate application/ld+json link,” and plant 2. |
| O22. The alternate link is the only literal `collection.jsonld` reference, with no JSON-LD preload. | **Yes.** B, “referenced by index.html only through that link.” |
| O23. The linked collection exists, parses, and has ID `#vinyl-vault`. | **Yes.** B, “linked collection.jsonld exists, parses and is #vinyl-vault.” |
| O24. Root `/llms.txt` exists. | **Yes.** C, “/llms.txt exists at the site root.” |
| O25. `llms.txt` is nonempty plain text and excludes the tested HTML tags. | **Yes.** C, “llms.txt is plain text.” |
| O26. `llms.txt` states former Curl Tapes membership. | **Yes.** C, “states he is a former member.” |
| O27. `llms.txt` avoids the tested current-membership wording. | **Yes.** C, “never calls him a current member.” |
| O28. `llms.txt` names the HTTPS site URL. | **Yes.** C, “names blakezuniga.com.” |
| O29. `llms.txt` includes the required page URLs and entity IDs. | **Yes.** C, “lists the key pages and entity @ids.” |
| O30. `llms.txt` uses all six required phrases. | **Yes.** C, “uses all six phrases.” |
| O31. `llms.txt` stays under 4 KB, repeats each multiword phrase at most six times, and avoids bare keyword-list lines. | **Yes.** C, “llms.txt reads naturally.” |
| O32. `llms.txt` excludes the tested secret and credential patterns. | **Yes.** C, “llms.txt has no secrets.” |
| O33. First-paint script and link tags match the approved multiset, including the alternate link and self-hosting changes. | **No.** The D same-origin, target-existence, and Vault-tag rows catch plants 1 and 8 but allow removal of a required stylesheet or addition of a duplicate local script tag. |
| O34. Script and style block counts match the baseline. | **No.** Adding an empty inline `<style>` block passes the new tag and hidden-text rows. |
| O35. `index.html` outside JSON-LD changes only by the approved edits. | **No.** The D rows allow unrelated changes such as adding visible body copy or altering inline bootstrap code. |
| O36. `index.html` excludes the tested hidden-text patterns. | **Yes.** D, “no hidden-text CSS in index.html,” and plant 4. |
| O37. No CSS file gains hidden-text rules. | **No.** D, “no tracked CSS file holds hidden-text rules,” catches plant 3 but skips CSS under `checks/` and Git-ignored untracked CSS elsewhere. The old walk inspected both. |
| O38. `vinyl-vault.js` retains its approved implementation. | **No.** The Node import and export row catches plant 13 but accepts a `mountVinylVault` function that does nothing. |
| O39. `robots.txt` retains its approved crawl directives. | **No.** The crawl row catches plant 10 but allows an added `Disallow: /apps/` alongside the expected lines. |
| O40. `harness.css` retains its approved styles. | **No.** The hidden-text row accepts removal of functional layout rules. |
| O41. `harness.js` matches the baseline with only approved hunks. | **No.** No new row exercises harness startup or interaction behavior. |
| O42. `widgets.js` matches the baseline with only approved hunks. | **No.** The registry row catches plant 12 but allows registered widgets with broken render functions. |
| O43. `widget-ids.js` matches the baseline with only approved hunks. | **No.** The registry row checks IDs used by current widgets but permits changes to registry entries those widgets do not use. |
| O44. `chrome.css` matches the baseline with only approved hunks. | **No.** The hidden-text row accepts removal of functional chrome styles. |
| O45. `chrome.js` retains its approved implementation. | **No.** No new row exercises chrome behavior. |
| O46. `amp-chrome.css` retains its approved styles. | **No.** The hidden-text row accepts removal of functional AMP chrome styles. |
| O47. `amp-chrome.js` retains its approved implementation. | **No.** No new row exercises AMP chrome behavior. |
| O48. `amp-transit.css` retains its approved styles. | **No.** The hidden-text row accepts removal of functional transit styles. |
| O49. `layout.json` retains its approved desktop and phone layouts. | **No.** The parse and shape row catches plant 11 but accepts empty desktop and phone objects. |
| O50. `404.html` retains its approved error-page behavior and content. | **No.** The metadata row catches plant 15 but allows removal of the page’s visible error content and navigation. |
| O51. `CNAME` retains the configured site host. | **Yes.** D, “CNAME names the site host,” and plant 9. Trimming whitespace does not weaken the hostname check. |
| O52. The first 110 records match the retained baseline records in order and content. | **No.** The fingerprint catches plant 7 and preserves relative order and data for non-114 records. Filtering out every `114` before hashing lets an extra `114` interrupt the required prefix. |
| O53. Exactly 111 records exist, with the specified 1972 Edgar Winter Group record appended as the sole `114`. | **No.** The fingerprint and final-record rows allow another `114` earlier in the array if the dependent counts are adjusted. |
| O54. Removed IDs and their artist/album pairs are absent. | **Yes.** The same `t802u` row calls the removed-record helper on every record. |
| O55. The external collection has `collectionSize` 111, exactly 111 parts, and the expected Edgar Winter Group album. | **No.** The collection row catches plant 14 but accepts 112 parts and `collectionSize` 112 when an extra `114` raises the catalog length. |
| O56. The sitemap includes the `114` cover URL and exactly 112 image entries. | **No.** The sitemap row retains the cover URL requirement but accepts 113 image entries when an extra `114` raises the catalog length. |
| O57. Full-page gzip growth versus baseline is under 2,304 bytes at both levels 6 and 9. | **No.** The SEO-data gzip row measures only JSON-LD and the alternate link. Added non-SEO markup can exceed the old full-page budget while the new row passes. |

The final exit rule still returns 1 when a row fails and 0 when all rows pass. The old exit-2 condition for an unreadable Git baseline was replaced by an exit-2 condition for failed Git file listing.

REVIEW FAIL: 1) O4 fallback content 2) O33 first-paint tag multiset 3) O34 script/style counts 4) O35 approved HTML changes 5) O37 all-CSS hidden-rule coverage 6) O38 Vinyl Vault implementation 7) O39 crawl directives 8) O40 harness CSS 9) O41 harness JS 10) O42 widget behavior 11) O43 widget ID registry 12) O44 chrome CSS 13) O45 chrome JS 14) O46 AMP chrome CSS 15) O47 AMP chrome JS 16) O48 AMP transit CSS 17) O49 layout contents 18) O50 error-page content and navigation 19) O52 retained record prefix 20) O53 exact record count and sole 114 21) O55 fixed collection counts 22) O56 fixed sitemap image count 23) O57 full-page gzip growth
