// checks/proof-zp-members-app.mjs (t803u; Blake t800u "what happened to the OG one ... scroll doesn't even work", t801u "Ask first, then Feed, then Books. Three tabs, that's it").
// The members notes page (/zp-member/notes/) is the 58fa965 notebook UI put back, with SMALL edits. Run: node checks/proof-zp-members-app.mjs [--root <dir>] [--no-browser]
// (--root points at another tree, e.g. an export of 0a543ab, the page before this job: the fail-before run; the git baseline is always this repo's.)
//  1. THE PORT: zp-member/notes/app/ holds the module (the 58fa965 UI plus the optional editor mount / refresh contract), the 32 jackets and
//     books-meta.json (byte-identical to 58fa965 blobs); NO sample.json anywhere; nothing else in app/ but the page css. The shared link policy is behavioral.
//  2. THREE TABS: VIEWS === ['feed','ask','books'] in that order (t807u: Feed the default, was Ask first); #zp/search and #zp/saved fall back to Feed; no Search / Saved / localStorage / star /
//     "Sample preview" in the module; the CSS block changed only by removals (search / saved / sample) and the Join button rule.
//  3. DATA: fullUrl is PATHS.library (one owner), the only fetch of the library; a failure shows the module's short line, a 403 the members-only line; no sample fallback.
//  4. ESCAPING: every data field of every view goes through esc(); a planted <img onerror> / <script> / <svg onload> in every field renders as inert text.
//  5. PAGE: the password step runs BEFORE the notebook (its code is byte-identical to 0a543ab); Join only for non-paid visitors, only as a header button, the price line only inside the pop-in.
//  6. GATE: a membership-only session loads every file the new page loads (app module, css, meta, a jacket); no token / a pay-kind cookie gets the by-invitation 403.
//  7. PORTED from 58fa965 (where they apply): t459u-zp-typography, t463u-zp-light-theme, t469u-zp-feed-thumb, t467u-zp-no-fragments.
//  8. BEHAVIOUR (headless Chrome, tools/zp-og-app-browser.mjs): scroll works at 390x844 on Ask, Feed, Books and a book page (wheel and touch), and the rest of the page rows.
//  9. t807u: Feed first, and the Ask bar: the curated suggestion owner (8-12, unique, none blocklisted, each returns >= 1 real quote), the UI reads it, the engine / gate / sign-in are untouched, the css rules.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..');
const ARGV = process.argv.slice(2);
const ri = ARGV.indexOf('--root');
const ROOT = path.resolve(ri >= 0 ? ARGV[ri + 1] : REPO);
const NO_BROWSER = ARGV.includes('--no-browser');
const rd = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (_) { return ''; } };
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const imp = async (p) => { try { return await import(pathToFileURL(path.join(ROOT, p)).href + '?t=' + Date.now()); } catch (e) { return { __err: e }; } };
const errMsg = (m) => (m && m.__err ? String(m.__err.message || m.__err).split('\n')[0] : '');
let fails = 0, count = 0;
process.on('uncaughtException', (e) => { console.log(`FAIL proof crashed: ${e && e.message ? e.message : e}`); console.log('\nFAIL proof-zp-members-app: crashed'); process.exit(1); });
const t = (name, ok, detail = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  [' + detail + ']' : ''}`); return !!ok; };
const skip = (name, why) => console.log(`SKIP ${name}  [${why}]`);
const section = (s) => console.log('\n--- ' + s);
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\`])\/\/[^\n]*/g, '$1');
const git = (args) => execFileSync('git', args, { cwd: REPO, maxBuffer: 1 << 28 });
const blobHash = (buf) => crypto.createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest('hex');

const APP = 'zp-member/notes/app';
const OG = '58fa965:apps/zuniga-philosophy/';
const OG_MODULE_BLOB = '0824495f6702749962a2823c218830a377528e94';   // git rev-parse 58fa965:apps/zuniga-philosophy/zuniga-philosophy.js

// ------------------------------------------------------------------------------------------------------------------------------------
section('1. the port: the 58fa965 files, byte for byte except the listed hunks');
const hasApp = exists(APP + '/zuniga-philosophy.js');
t('zp-member/notes/app/zuniga-philosophy.js exists (the ONE notebook UI module, ported, not rewritten)', hasApp);
let baseText = '';
try { const buf = git(['show', OG + 'zuniga-philosophy.js']); baseText = buf.toString('utf8'); t('the baseline is 58fa965:apps/zuniga-philosophy/zuniga-philosophy.js (blob ' + OG_MODULE_BLOB.slice(0, 10) + ', 842 lines)', blobHash(buf) === OG_MODULE_BLOB && baseText.split('\n').length === 843); } catch (e) { t('the 58fa965 baseline is readable from git', false, String(e.message).split('\n')[0]); }
const newText = rd(APP + '/zuniga-philosophy.js');
// a line diff (LCS) -> hunks with zero context
function diffHunks(a, b) {
  const A = a.split('\n'), B = b.split('\n');
  const n = A.length, m = B.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const hunks = [];
  let i = 0, j = 0, cur = null;
  const flush = () => { if (cur) { hunks.push(cur); cur = null; } };
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) { flush(); i++; j++; continue; }
    if (!cur) cur = { at: i + 1, del: [], add: [] };
    if (j < m && (i >= n || dp[i][j + 1] >= dp[i + 1][j])) cur.add.push(B[j++]); else cur.del.push(A[i++]);
  }
  flush();
  return hunks;
}
let H = [];
if (baseText && newText) {
  H = diffHunks(baseText, newText);
  const plus = H.reduce((s, h) => s + h.add.length, 0), minus = H.reduce((s, h) => s + h.del.length, 0);
  console.log(`DIFF vs 58fa965: ${H.length} hunks, +${plus} / -${minus} lines (module ${newText.split('\n').length} lines vs 842)`);
  // pt880u RE-PIN (Blake Dec 8 2026: oxblood tokens (--zp-accent -> var(--zp-oxblood), .zp-buy), the trial Join pill (trialLeftLabel / data-trial / tickTrial), the /api/zp-access trial-expiry option). Old pin 55 hunks, +68 / -183.
  const LINKS = await imp('shared/zp-book-links.js');
  // MEASUREMENT CHANGE (Blake's master-publisher request): the old hunk-count snapshot pinned a past tree. Test the
  // extracted link owner's behavior instead; the optional editor mount/refresh contract is exercised by the browser proof.
  t('the shared cover / Amazon policy keeps local jackets and Amazon links safe, rejects hostile URLs, and accepts an https jacket', !LINKS.__err && LINKS.safeCover('covers/meditations.jpg') === 'covers/meditations.jpg' && LINKS.safeCover('https://images.example/cover.jpg') === 'https://images.example/cover.jpg' && LINKS.safeCover('javascript:alert(1)') === '' && LINKS.safeAmazon('https://www.amazon.com/dp/B000000000') === 'https://www.amazon.com/dp/B000000000' && LINKS.safeAmazon('https://evil.example/dp/B000000000') === '', errMsg(LINKS));
  // the CSS block: only removals for search / saved / sample, plus the quiet Join button rule and the three .zp-bq lines that lost their .zp-q partner
  const cssA = baseText.slice(baseText.indexOf('export const CSS = `'), baseText.indexOf('/* ---------- pure helpers'));
  const cssB = newText.slice(newText.indexOf('export const CSS = `'), newText.indexOf('/* ---------- pure helpers'));
  const ch = diffHunks(cssA, cssB);
  const removed = ch.flatMap((h) => h.del), added = ch.flatMap((h) => h.add);
  const REMOVABLE = /zp-sample|\.zp-q[,:{ ]|\.zp-q::|\.zp-hint|\.zp-chip|\.zp-mark|\.zp-fav|\.zp-more-note/;
  const CONT = new Set(['  font-family:${UI_FONT};font-size:13px;letter-spacing:.06em;cursor:pointer}', '  font-family:${UI_FONT};font-size:18px;line-height:1;color:var(--zp-dim);cursor:pointer}']);   // the 2nd line of a removed .zp-chip / .zp-fav rule
  // pt880u RETARGET: five more exact lines are allowed IN, and exactly three baseline lines may go OUT because they were rewritten to the oxblood tokens: the .zp token line (--zp-accent:#b83a28 -> var(--zp-oxblood)),
  // the .zp-buy rule (color:#fffaf0 -> var(--zp-on-oxblood)) and the .zp-buy:hover rule; plus the two new .zp-joinbtn[data-trial] rules. An added line must be one of those exact strings or the exact rewrite of a removed one.
  // MEASUREMENT CHANGE (Blake's master UI v2 Format request): ONLY .zp-text also changes pre-line -> pre-wrap so saved manual spaces render; every other declaration stays exact.
  const RETIRED_RE = /^\.zp\{--zp-accent:#b83a28;|^\.zp-buy\{|^\.zp-buy:hover\{/;
  const FORMAT_RE = /^\.zp-text\{.*white-space:pre-line;/;
  const REWRITE = (l) => l.replace('.zp{--zp-accent:#b83a28;', '.zp{--zp-accent:var(--zp-oxblood);').replace(/^(\.zp-buy\{.*?)color:#fffaf0;/, '$1color:var(--zp-on-oxblood);').replace('white-space:pre-line', 'white-space:pre-wrap');
  const OXB_ADD = new Set([
    '.zp-joinbtn[data-trial]{min-height:44px;padding:8px 18px;white-space:nowrap;border-radius:999px;background:var(--zp-oxblood);border-color:var(--zp-oxblood);color:var(--zp-on-oxblood)}',
    '.zp-joinbtn[data-trial]:hover{background:var(--zp-oxblood-deep);border-color:var(--zp-oxblood-deep)}',
    '.zp-buy:hover{background:var(--zp-oxblood-deep);border-color:var(--zp-oxblood-deep)}',
  ]);
  const ALLOWED_ADD = new Set([
    '.zp-joinbtn{margin-left:auto;min-height:32px;padding:3px 12px;background:none;font-size:12px;letter-spacing:.1em;color:var(--zp-dim)}',
    '.zp-bq{display:block;width:100%;margin:0;padding:16px 22px;min-height:58px;color:var(--zp-ink-hi);background:var(--zp-paper);',
    '.zp-bq::placeholder{color:rgba(42,34,29,.5);font-family:${UI_FONT}}',
    '.zp-bq:focus{border-color:var(--zp-accent)}',
    '.zp-nav button:focus-visible,.zp-btn:focus-visible,.zp-card:focus-visible,.zp-credit:focus-visible{outline:2px solid var(--zp-accent);outline-offset:2px}',
  ]);
  // MEASUREMENT CHANGE (Blake's items 6-9 follow-up): allow only the mobile-centered header and desktop left-cover grid.
  // All old mobile float / 42px 2:3 / markup pins below remain active; real geometry is asserted by verify-master-browser.mjs.
  // Old-pin rejection: .scratch/logs/six-nine-members-app-first.txt; pass-after: six-nine-members-app-after.txt.
  const UI_6_9_ADD = new Set([
    '@media (max-width:520px){.zp-brand{flex:1 1 100%;display:grid;grid-template-columns:minmax(0,1fr);justify-items:center;gap:8px}.zp-title{justify-self:center;text-align:center}.zp-joinbtn{justify-self:center;margin-left:0}.zp-nav{flex:1 1 100%;justify-content:center}}',
    '@media (min-width:701px){',
    '  .zp-item--thumb{display:grid;grid-template-columns:42px minmax(0,1fr);column-gap:16px;align-content:start;padding-bottom:12px}',
    '  .zp-item--thumb .zp-feed-body,.zp-item--thumb .zp-feed-flow{display:contents}',
    '  .zp-item--thumb .zp-feed-push{display:none}',
    '  .zp-item--thumb .zp-feed-thumb{grid-column:1;grid-row:1 / span 5;align-self:start;justify-self:start;float:none;clear:none;margin:0}',
    '  .zp-item--thumb .zp-feed-flow>.zp-tag,.zp-item--thumb .zp-feed-flow>.zp-text,.zp-item--thumb>.zp-attr,.zp-item--thumb>.zp-aside,.zp-item--thumb>.zp-credit{grid-column:2}',
    '  .zp-item--thumb>.zp-credit{justify-self:start}',
    '  .zp-item--thumb>.zpe-inline-form{grid-column:1/-1}',
    // t1312u (Blake: NOTEBOOKS as a fourth tab): the phone header rules that keep four tabs on one centred row, only when that tab is mounted.
    '@media (max-width:520px){.zp-head--notebooks .zp-brand{min-height:46px;align-items:center}',
    '  .zp-head--notebooks .zp-nav{flex:0 0 calc(100% + 104px);margin:0 -52px;flex-wrap:nowrap;gap:5px}.zp-head--notebooks .zp-nav button{padding:6px 10px;letter-spacing:.05em}}',
    '@media (max-width:359px){.zp-head--notebooks .zp-nav{gap:3px}.zp-head--notebooks .zp-nav button{padding:6px 7px;font-size:12px;letter-spacing:.02em}}',
    '  .zp-item--thumb::after{display:none}',
    '}',
  ]);
  const allowedCssAdd = (l) => ALLOWED_ADD.has(l) || OXB_ADD.has(l) || UI_6_9_ADD.has(l);
  t(`the CSS block changed only by removals for search / saved / sample (${removed.length} lines out) and ${added.length} replaced / added lines, every one on the allow list (the Join button rule, the .zp-bq lines, the focus ring line, and the exact items 6-9 rules)`,
    ch.length > 0 && removed.every((l) => REMOVABLE.test(l) || CONT.has(l) || RETIRED_RE.test(l) || FORMAT_RE.test(l)) && added.every((l) => allowedCssAdd(l) || removed.map(REWRITE).includes(l)) && removed.filter((l) => RETIRED_RE.test(l)).length <= 3 && removed.filter((l) => FORMAT_RE.test(l)).length === 1,
    `removed not allowed: ${removed.filter((l) => !(REMOVABLE.test(l) || CONT.has(l) || RETIRED_RE.test(l) || FORMAT_RE.test(l))).slice(0, 2).join(' | ')}; added not allowed: ${added.filter((l) => !(allowedCssAdd(l) || removed.map(REWRITE).includes(l))).slice(0, 2).join(' | ')}`);
  t('colours, cards, cover thumbs, Books grid, book page, pager CSS lines are untouched (every CSS line that mentions them is identical; pt880u: except the two oxblood rewrites below; master UI v2: except .zp-text pre-line -> pre-wrap, each EXACTLY the old line with its one token swapped)', ['.zp-feed-thumb{', '.zp-item{', '.zp-cover{', '.zp-grid{', '.zp-blurb{', '.zp-pager{', '.zp-book-head', '.zp-text{', '.zp-attr{'].every((p) => baseText.split('\n').filter((l) => l.startsWith(p)).every((l) => newText.split('\n').includes(l) || (FORMAT_RE.test(l) && newText.split('\n').includes(REWRITE(l)))))
    && baseText.split('\n').filter((l) => l.startsWith('.zp{--zp-accent:#b83a28;--zp-bg:#f7f1e6') || l.startsWith('.zp-buy{')).length === 2 && baseText.split('\n').filter((l) => l.startsWith('.zp{--zp-accent:#b83a28;--zp-bg:#f7f1e6') || l.startsWith('.zp-buy{')).every((l) => newText.split('\n').includes(REWRITE(l)) && REWRITE(l) !== l));
}
{
  // jackets + books-meta: byte-identical to the 58fa965 blobs
  let names = [];
  try { names = git(['show', OG + 'covers']).toString('utf8').split('\n').slice(2).filter(Boolean); } catch (_) { /* below */ }
  const bad = [];
  for (const n of names) { try { const want = blobHash(git(['show', OG + 'covers/' + n])); const f = path.join(ROOT, APP, 'covers', n); if (!fs.existsSync(f) || blobHash(fs.readFileSync(f)) !== want) bad.push(n); } catch (_) { bad.push(n); } }
  t(`all ${names.length} jackets are byte-identical to the 58fa965 blobs`, names.length === 32 && bad.length === 0, bad.slice(0, 3).join(','));
  const onDisk = exists(APP + '/covers') ? fs.readdirSync(path.join(ROOT, APP, 'covers')) : [];
  t('no other file in covers/ (32 jpgs)', onDisk.length === 32 && onDisk.every((f) => names.includes(f)));
  let metaOk = false;
  try { metaOk = exists(APP + '/data/books-meta.json') && blobHash(fs.readFileSync(path.join(ROOT, APP, 'data/books-meta.json'))) === blobHash(git(['show', OG + 'data/books-meta.json'])); } catch (_) { metaOk = false; }
  t('data/books-meta.json is byte-identical to 58fa965 (covers + Amazon links)', metaOk);
  const meta = (() => { try { return JSON.parse(rd(APP + '/data/books-meta.json')); } catch (_) { return null; } })();
  t('books-meta.json carries no note text (no text / notes / blurb key anywhere)', !!meta && !/"(text|notes|blurb|aside|attribution)"/.test(rd(APP + '/data/books-meta.json')));
  const files = []; const walk = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const rel = d + '/' + e.name; if (e.isDirectory()) walk(rel); else files.push(rel); } };
  if (exists(APP)) walk(APP);
  const extra = files.filter((f) => !/^zp-member\/notes\/app\/(zuniga-philosophy\.js|zp-app\.css|data\/books-meta\.json|data\/notebook-anchors\.json|covers\/[\w.-]+\.jpg)$/.test(f));
  t('zp-member/notes/app/ holds only the module, the page css, books-meta.json and the jackets', hasApp && extra.length === 0, extra.join(','));
  // NO sample.json under the site: walk every file of the tree the stage would copy (not .git, node_modules, build outputs, the private notes folders)
  const hits = []; const walkAll = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const rel = path.posix.join(d, e.name); if (e.isDirectory()) { if (!['.git', '.scratch', 'node_modules', 'build-t640u'].includes(e.name)) walkAll(rel); } else if (/sample[^/]*\.json$/i.test(e.name)) hits.push(rel); } };
  walkAll('.');
  t('no sample.json (or sample*.json) anywhere in the site tree', hits.length === 0, hits.join(','));
  t('the module never names a sample file or a booksUrl', !/sample\.json|booksUrl|DEFAULT_BOOKS_URL|sample preview|Sample preview/.test(strip(newText)));
}

// ------------------------------------------------------------------------------------------------------------------------------------
section('2. three tabs: Ask (default), Feed, Books');
const M = await imp(APP + '/zuniga-philosophy.js');
t('the module imports in Node', !M.__err, errMsg(M));
if (!M.__err) {
  t("VIEWS === ['feed','ask','books'] in that order (t807u re-target of ['ask','feed','books']: Feed first)", JSON.stringify(M.VIEWS) === '["feed","ask","books"]', JSON.stringify(M.VIEWS));
  const R = M.parseRoute;
  t('routes (t807u re-target: Feed is the default when empty): #zp and #zp/feed -> Feed; #zp/ask -> Ask; #zp/books is a view; a hash that is not #zp is null; and the default state of a fresh mount is Feed', R('#zp').view === 'feed' && R('#zp/').view === 'feed' && R('#zp/feed').view === 'feed' && R('#zp/ask').view === 'ask' && R('#zp/books').view === 'books' && R('#nothing') === null && R('') === null && /const state = \{ view: 'feed',/.test(newText));
  t('routes (t807u re-target: fall back to Feed, was Ask): #zp/search and #zp/saved (retired tabs) open Feed, never a book called "search"', R('#zp/search').view === 'feed' && R('#zp/saved').view === 'feed' && !R('#zp/search').bookId && !R('#zp/saved').bookId);
  t('routes: #zp/{bookId} and #zp/{bookId}/{noteId} are a book (and its note); round trip through routeHash', JSON.stringify(R('#zp/meditations')) === '{"view":"book","bookId":"meditations","noteId":null}' && JSON.stringify(R('#zp/meditations/m-n0001')) === '{"view":"book","bookId":"meditations","noteId":"m-n0001"}' && M.routeHash(R('#zp/meditations/m-n0001')) === '#zp/meditations/m-n0001' && M.routeHash({ view: 'ask' }) === '#zp/ask');
  const nav = (h) => [...h.matchAll(/data-view="(\w+)"[^>]*>([^<]+)</g)].map((x) => x[1] + ':' + x[2]).join();
  t('the header has exactly three tab buttons, in order Feed, Ask, Books (t807u re-target of Ask, Feed, Books); the current one has aria-current (Feed, Ask, Books and a book page -> Books)', nav(M.renderHeader({ view: 'feed' }, false, false)) === 'feed:Feed,ask:Ask,books:Books' && /data-view="feed" aria-current="page"/.test(M.renderHeader({ view: 'feed' }, false, false)) && /data-view="ask" aria-current="page"/.test(M.renderHeader({ view: 'ask' }, false, false)) && /data-view="books" aria-current="page"/.test(M.renderHeader({ view: 'book' }, false, false)) && (M.renderHeader({ view: 'feed' }, false, false).match(/aria-current/g) || []).length === 1);
  t('the header has no Sample label; Join is ONE small header button, only when the page asks for it (hasJoin); Close only with onBack', !/Sample/i.test(M.renderHeader({ view: 'ask' }, true, true)) && (M.renderHeader({ view: 'ask' }, false, true).match(/data-act="join"/g) || []).length === 1 && !/data-act="join"/.test(M.renderHeader({ view: 'ask' }, false, false)) && !/data-act="close"/.test(M.renderHeader({ view: 'ask' }, false, true)));
  const code = strip(newText);
  t('no Search / Saved view, no localStorage / sessionStorage, no star button, no ☆, no highlight / search function left', !/localStorage|sessionStorage|☆|zp-fav|data-fav|data-view="(?:search|saved)"|renderSearch|renderSaved|searchLibrary|highlight\(|SAVED_KEY|SEARCH_MAX/.test(code) && !('searchLibrary' in M) && !('renderSaved' in M) && !('highlight' in M) && !('SAVED_KEY' in M));
  t("the only places 'search' / 'saved' are named in code: the retired-route list that sends old links to Ask", (code.match(/'(?:search|saved)'/g) || []).length === 2 && /RETIRED_VIEWS = \['search', 'saved'\]/.test(code));
  t('no new window.* / globalThis.* global, no console.log, no third-party URL, no analytics', !/window\.\w+\s*=(?!=)|globalThis\.\w+\s*=(?!=)|console\.log|https?:\/\/(?!www\.amazon\.com)/.test(code.replace(/\/\*[\s\S]*?\*\//g, '')));
}

// ------------------------------------------------------------------------------------------------------------------------------------
section('3. data: ONE gated source, no sample');
const CFG = await imp('shared/zp-pay-config.js');
t("PATHS.library === '/api/zp-library' (the one owner is shared/zp-pay-config.js)", !CFG.__err && CFG.PATHS.library === '/api/zp-library', errMsg(CFG));
{
  const lit = []; const w = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const rel = d + '/' + e.name; if (e.isDirectory()) { if (!['node_modules', '.git', 'checks', 'build-t640u', 'retired', 'photos', 'assets', 'models'].includes(e.name)) w(rel); } else if (/\.(m?js|html)$/.test(e.name) && /['"`]\/api\/zp-library['"`]/.test(strip(rd(rel)))) lit.push(rel); } };
  for (const d of ['shared', 'zp-member', 'functions', 'tools', 'zuniga-philosophy']) if (exists(d)) w(d);
  t("the path '/api/zp-library' is typed in ONE code file (shared/zp-pay-config.js); the page and the tools derive it", lit.length === 1 && lit[0] === 'shared/zp-pay-config.js', lit.join(','));
}
const PAGE_JS = rd('zp-member/notes/zp-notes-page.js');
const PAGE_CODE = strip(PAGE_JS);
t('the page passes fullUrl: PATHS.library to the notebook (imported from shared/zp-pay-config.js) and no booksUrl', /import \{ PATHS \} from '\.\.\/\.\.\/shared\/zp-pay-config\.js'/.test(PAGE_CODE) && /fullUrl: PATHS\.library/.test(PAGE_CODE) && !/booksUrl/.test(PAGE_CODE));
if (!M.__err && M.loadLibrary) {
  const FIXLIB = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'zp-library.fixture.json'), 'utf8'));
  const calls = [];
  const mk = (status, body) => async (url) => { calls.push(String(url)); return { ok: status >= 200 && status < 300, status, json: async () => body }; };
  const quiet = console.warn; console.warn = () => { };
  try {
    const ok = await M.loadLibrary({ fullUrl: '/lib', fetch: mk(200, FIXLIB), metaUrl: false });
    t('loadLibrary(fullUrl) reads the v2 payload as is (no adapter): 3 books in notebook (toc_page) order, the counts are the payload\'s (2 / 3 / 1 notes), blurb + aside + attribution + starred + session kept', ok.books.length === 3 && ok.books.map((b) => b.fullCount).join() === '2,3,1' && !!ok.books.find((b) => b.id === 'fx-bridge').blurb && ok.books.find((b) => b.id === 'fx-bridge').notes[0].starred === true && !!ok.books.find((b) => b.id === 'fx-bridge').notes[0].aside && !!ok.books.find((b) => b.id === 'fx-bridge').notes[0].attribution && !!ok.books.find((b) => b.id === 'fx-bridge').notes[0].session && ok.noteCount === 6, JSON.stringify(ok.books.map((b) => b.fullCount)));
    t('exactly one request, to fullUrl (no sample fallback)', calls.length === 1 && calls[0] === '/lib', calls.join());
    calls.length = 0;
    const f403 = await M.loadLibrary({ fullUrl: '/lib', fetch: mk(403, { error: 'forbidden' }) });
    t('403 -> { forbidden: true }, still one request (the page shows the members-only line)', f403.forbidden === true && f403.books.length === 0 && calls.length === 1);
    calls.length = 0;
    const f500 = await M.loadLibrary({ fullUrl: '/lib', fetch: mk(500, {}) });
    t('500 -> { error }, one request, no sample', !!f500.error && !f500.forbidden && f500.books.length === 0 && !('sample' in f500) && calls.length === 1);
    const bad = await M.loadLibrary({ fullUrl: '/lib', fetch: mk(200, { v: 2, books: [] }) });
    t('an empty library -> { error }', !!bad.error && bad.books.length === 0);
  } finally { console.warn = quiet; }
  const src = strip(newText);
  t("the module's own messages: members-only line for 403, the existing short error line for every other failure", /Members only\. Apply for access\./.test(src) && /The notebook could not be opened right now\. Please try again later\./.test(src) && /lib\.forbidden/.test(src));
}

// ------------------------------------------------------------------------------------------------------------------------------------
section('4. escaping: every data field is escaped; hostile text renders inert');
if (!M.__err) {
  const X = '<img src=x onerror="document.title=1"> & <b>bold</b> \'q\' "d"';
  const hostile = (tag) => `<${tag} onload="document.title=2">${X}`;
  const lib = M.normalizeLibrary({ v: 2, books: [
    { id: 'h"><script>1</script>', title: hostile('svg'), author: hostile('i'), toc_page: 1, blurb: hostile('script'), notes: [
      { id: 'n"><b>', text: hostile('img'), starred: true, aside: hostile('b'), attribution: hostile('u'), session: { label: hostile('s') } },
      { id: 'n2', text: X }] },
    { id: 'b2', title: 'Second', author: 'A', toc_page: 2, notes: [{ id: 'n3', text: 'fine' }] },
  ] });
  M.mergeMeta(lib, { books: [{ id: 'h"><script>1</script>', cover: 'javascript:alert(1)', amazon: 'javascript:alert(2)' }, { id: 'b2', cover: 'covers/../../x.jpg', amazon: 'https://evil.example/dp/1' }] });
  t('mergeMeta drops a hostile cover path and a non-amazon / javascript: link (no cover, no Buy button)', lib.books.every((b) => !b.cover && !b.amazon));
  const b0 = lib.books[0];
  const views = { feed: M.renderFeed(M.renderFeedCards(M.allItems(lib))), books: M.renderBooks(lib, { sort: 'title', layout: 'grid', bq: X }), booksList: M.renderBooks(lib, { sort: 'author', layout: 'list', bq: '' }), book: M.renderBook(lib, b0), missing: M.renderBook(lib, undefined), header: M.renderHeader({ view: 'ask' }, true, true) };
  const TAGS = new Set(['div', 'span', 'button', 'p', 'h1', 'h2', 'h3', 'ol', 'li', 'section', 'article', 'header', 'nav', 'main', 'a', 'img', 'label', 'input']);
  for (const [name, html] of Object.entries(views)) {
    // every '<' in the output starts a well-formed tag of the module's own set, and no tag carries an on* attribute (attribute values are parsed, so escaped text inside a value is not mistaken for a handler)
    const tagRe = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*\/?>/g;
    let wellFormed = 0, badAttr = 0; const tags = [];
    for (const m of html.matchAll(tagRe)) { wellFormed++; tags.push(m[2].toLowerCase()); for (const at of m[3].matchAll(/\s([\w-]+)(?:="[^"]*")?/g)) if (/^on/i.test(at[1])) badAttr++; }
    const lt = (html.match(/</g) || []).length;
    t(`${name}: only the module's own tags are made (no script / svg / b / i / u / s from data), every '<' starts one of them (${lt}), no tag has an on*= attribute, nothing breaks out of an attribute`, lt === wellFormed && badAttr === 0 && tags.every((x) => TAGS.has(x)) && !html.includes('<img src=x') && !html.includes('<script') && !html.includes('<svg'), `${lt} lt vs ${wellFormed} tags, ${badAttr} on*, odd: ${tags.filter((x) => !TAGS.has(x)).join(',')}`);
  }
  t('the hostile text is present, escaped, as text (&lt;img src=x onerror=&quot;...)', views.book.includes('&lt;img src=x onerror=&quot;document.title=1&quot;&gt; &amp; &lt;b&gt;bold&lt;/b&gt;') && views.book.includes('&lt;svg onload=') && views.feed.includes('&lt;img src=x'));
  // static scan: every ${...} that carries data in a render function is esc(...), a number helper or a fixed fragment
  const body = newText.slice(newText.indexOf('/* ---------- render'), newText.indexOf('/** \'#zp/feed\''));
  const exprs = [...body.matchAll(/\$\{((?:[^{}]|\{[^{}]*\})*)\}/g)].map((m) => m[1].trim());
  // pt880u RETARGET (Blake Dec 8: the Join pill counts down): `h` joins the fixed fragments, and ONLY as the whole-hours number of the trial pill (const h = Math.floor(msLeft / 3600000)), a number made by the page, never a data field
  const BARE = new Set(['img', 'cls', 'flow', 'id', 'label', 'nav', 'm', 'cardsHtml', 'inner', 'h']);   // fixed fragments built from constants (tab ids / labels, sort modes, class flags, finished html), never a data field
  const hLines = newText.split('\n').filter((l) => /\$\{h\}/.test(l));
  const hOk = exprs.filter((e) => e === 'h').length === 1 && hLines.length === 1 && /const h = Math\.floor\(msLeft \/ 3600000\)/.test(hLines[0]);
  const unsafe = exprs.filter((e) => /^[\w.]+$/.test(e) && !BARE.has(e));
  t(`no \${...} in the render functions (${exprs.length} of them) is a bare data field: every bare one is a fixed fragment (${[...BARE].join(', ')}; h only as the trial pill's Math.floor hour count, pt880u)`, exprs.length > 40 && unsafe.length === 0 && hOk, unsafe.slice(0, 4).join(' || ') + (hOk ? '' : ' h-not-the-hour-count'));
  // MEASUREMENT CHANGE (t1528u): exempt only renderComment(note.aside), and only with its exact shared import and esc(value) wrapper.
  const sharedRenderComment = /import\s*\{(?:[^}]*,\s*)?renderComment(?:\s*,[^}]*)?\s*\}\s*from\s*'\.\.\/\.\.\/\.\.\/shared\/zp-comment-text\.js'/.test(newText) && /export function renderComment\(value\)\s*\{\s*return esc\(value\);\s*\}/.test(strip(rd('shared/zp-comment-text.js')));
  const risky = exprs.filter((e) => /\b(?:note|book|b|n)\.(?:text|title|author|blurb|aside|attribution|id|cover|amazon)\b/.test(e) && !/esc\(/.test(e) && !(e === 'renderComment(note.aside)' && sharedRenderComment) && !/^(book\.cover|book\.author|book\.title)\s*\?/.test(e) && !/^hue\(/.test(e) && !/^b\.author|^n\.id/.test(e));
  t('no data field (text / title / author / blurb / aside / attribution / id / cover / amazon) is interpolated without esc() in the render functions', risky.length === 0, risky.slice(0, 3).join(' || '));
}

// ------------------------------------------------------------------------------------------------------------------------------------
section('5. the page: the password step first, Join for 24 h visitors only');
const HTML = rd('zp-member/notes/index.html');
{
  t('index.html: noindex shell, viewport, light token node, chat css THEN the page css (so html / body are put back to normal flow), one module script (zp-member.js), the app mount point, no note text', /name="robots" content="noindex/.test(HTML) && /name="viewport"/.test(HTML) && /<style id="zp-theme-tokens">/.test(HTML) && HTML.indexOf('href="../../shared/zp-chat-ui.css"') > 0 && HTML.indexOf('href="app/zp-app.css"') > HTML.indexOf('href="../../shared/zp-chat-ui.css"') && (HTML.match(/<script type="module"/g) || []).length === 1 && /<script type="module" src="\.\.\/zp-member\.js">/.test(HTML) && /id="zp-app"/.test(HTML) && HTML.length < 8 * 1024);
  t('index.html: no gold hero (no poster, no canvas, no importmap), no Notes | Ask switcher, no search box, no price line', !/zpn-poster|zpn-gold|importmap|zpn-tabs|id="zpn-search"|id="zpn-count"|zpn-offer/.test(HTML) && !/\$\s?\d/.test(HTML));
  const css = rd(APP + '/zp-app.css');
  const cssCode = css.replace(/\/\*[\s\S]*?\*\//g, '');
  t('zp-app.css puts html / body back to normal flow (height auto, overflow visible) and has no hidden / fixed-height trap on any page container', /html \{[^}]*height: auto[^}]*overflow: visible/.test(cssCode) && /body \{[^}]*overflow: visible/.test(cssCode) && !/overflow(-y)?:\s*(hidden|clip)/.test(cssCode) && !/\b(?:100vh|100svh|100dvh)\b[^;]*;/.test(cssCode.replace(/\.zpa\s*\{[^}]*\}|\.zpa-app\s*\{[^}]*\}/g, '')));
  t('the Ask chat flows with the page: .zp-ask .zpc has height auto, its panel and list are not flex-sized or scrollable (the chat css and js are not copied or edited)', /\.zp-ask \.zpc \{[^}]*height: auto/.test(cssCode) && /\.zp-ask \.zpc-list \{[^}]*overflow: visible[^}]*overscroll-behavior: auto/.test(cssCode) && /\.zp-ask \.zpc-panel \{[^}]*flex: none/.test(cssCode));
  // the password code: byte-identical to the page before this job (no behaviour change)
  let oldPw = '', newPw = '';
  try { const o = git(['show', '0a543ab:zp-member/notes/zp-notes-page.js']).toString('utf8'); oldPw = o.slice(o.indexOf('// ---- t793u: the password step'), o.indexOf('export async function run()')); } catch (_) { /* below */ }
  newPw = PAGE_JS.slice(PAGE_JS.indexOf('// ---- t793u: the password step'), PAGE_JS.indexOf('// ---- t803u: the notebook'));
  t('the password step code (copy, steps, titles, POST, errors) is byte-identical to 0a543ab (moved nowhere, nothing changed)', oldPw.length > 3000 && newPw.trimEnd() === oldPw.trimEnd(), `${oldPw.length} vs ${newPw.length} chars`);
  const iPw = PAGE_CODE.indexOf('const st = await passwordState()'), iNb = PAGE_CODE.indexOf('startNotebook();', iPw);
  t('run(): the password state is asked FIRST; only state none starts the notebook (no tabs, no library, no chat before the password exists)', iPw > 0 && iNb > iPw && /if \(st\.state !== 'none'\) \{ passwordStep\(st\); return; \}/.test(PAGE_CODE) && /id="zp-app" class="zpa-app" hidden/.test(HTML) && /app\.hidden = false/.test(PAGE_CODE) && PAGE_CODE.indexOf('app.hidden = false') > PAGE_CODE.indexOf('async function startNotebook'));
  t('the password step copy is intact: Enter your email, Create your password, Confirm password, Set / Reset your password; the form markup keeps its ids and new-password autocomplete', /Enter your email/.test(PAGE_CODE) && /Create your password/.test(PAGE_CODE) && /Confirm password/.test(PAGE_CODE) && /Set your password/.test(PAGE_CODE) && /Reset your password/.test(PAGE_CODE) && /id="zpn-pw-confirm"/.test(HTML) && /autocomplete="new-password"/.test(HTML));
  t('the notebook is the ONLY thing the page mounts after the password: mountZunigaPhilosophy from ./app/zuniga-philosophy.js with hash:true; the chat is shared/zp-chat-ui.js mount(host, { header: false, layout: \'bar\' }) through mountAsk (t807u re-target: the layout option added; no chat copy)', /import\('\.\/app\/zuniga-philosophy\.js'\)/.test(PAGE_CODE) && /hash: true/.test(PAGE_CODE) && /import\('\.\.\/\.\.\/shared\/zp-chat-ui\.js'\)\.then\(\(\{ mount \}\) => mount\(host, \{ header: false, layout: 'bar' \}\)\)/.test(PAGE_CODE) && !/zpc-|zp-chat-md|zp-chat-contract/.test(PAGE_CODE));
  t('Join: set as onJoin only `if (!paid)` (GET /api/zp-session {member:true, kind:member} = paid): the pop-in (shared/zp-join.js) is reachable only from the header button, never a tab (pt880u: plus opts.trialEndsAt only when the server gave an expiry)', /\/api\/zp-session/.test(PAGE_CODE) && /j\.kind === 'member'/.test(PAGE_CODE) && /if \(!paid\) \{ opts\.onJoin = openJoin; if \(trialEndsAt !== null\) opts\.trialEndsAt = trialEndsAt; \}/.test(PAGE_CODE) && PAGE_CODE.indexOf('if (!paid)') < PAGE_CODE.indexOf('mountJoin(') && /\{\s*mount:\s*mountJoin\s*\}/.test(PAGE_CODE) && /mountJoin\(card, \{ after: offer \}\)/.test(PAGE_CODE) && PAGE_CODE.indexOf('textContent = priceOfferLine()') < PAGE_CODE.indexOf('mountJoin('));
  t('the price line (priceOfferLine) is inside the pop-in only: not in index.html, not in the module; the page types no price and no Join label', /priceOfferLine/.test(PAGE_CODE) && !/priceOfferLine|\$\s?\d|Join (Monthly|Lifetime)/.test(HTML + strip(newText)) && !/Join (Monthly|Lifetime)|\$\s?\d/.test(PAGE_CODE));
  // MEASUREMENT CHANGE (WB-116, Blake approved See handwritten): plus the one GET of app/data/notebook-anchors.json
  t('the page fetches exactly: GET /api/zp-session, SIGNIN_PATHS.password (GET + POST), and (through the notebook) PATHS.library; pt880u: and ONE read GET /api/zp-access (the trial expiry, only when /api/zp-session gave none: no body, no write), no localStorage, no location use', [...PAGE_CODE.matchAll(/fetch\(\s*([^,)]+)/g)].map((m) => m[1].trim()).join() === "url,SIGNIN_PATHS.password,'/api/zp-session','/api/zp-access',new URL('./app/data/notebook-anchors.json'" && /postJson\(SIGNIN_PATHS\.password, body\)/.test(PAGE_CODE) && !/localStorage|sessionStorage|location\.(search|hash|href)/.test(PAGE_CODE) && (PAGE_CODE.match(/\/api\/zp-access/g) || []).length === 1 && /fetch\('\/api\/zp-access', \{ cache: 'no-store', credentials: 'same-origin' \}\)/.test(PAGE_CODE) && !/zp-access'[^)]*(method|body)/.test(PAGE_CODE));
  t('no window.__* / globalThis.__* global in the page glue', !/window\.__|globalThis\.__/.test(PAGE_CODE + HTML));
}

// ------------------------------------------------------------------------------------------------------------------------------------
section('6. gate: a membership-only session loads every file the new page loads');
{
  const TOK = await imp('shared/zp-access-token.js'), GATE = await imp('shared/zp-accept-gate.js'), MEM = await imp('shared/zp-membership.js'), MW = await imp('functions/zp-member/_middleware.js');
  const SECRET = 'proof-throwaway-secret-0123456789abcdef-NOT-REAL';
  const ORIGIN = 'https://bz-zp-preview.pages.dev';
  const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const nowS = Math.floor(Date.now() / 1000);
  const payKind = (() => { const part = b64u(JSON.stringify({ v: 1, k: 'pay', h: '0123456789abcdef', n: '', pl: 'monthly', iat: nowS, exp: nowS + 3600 })); return part + '.' + b64u(crypto.createHmac('sha256', SECRET).update(part).digest()); })();
  let member = null;
  try { member = await MEM.issueAccessToken({ ZP_TOKEN_SECRET: SECRET }, { kind: 'member', plan: 'monthly', sub: 'cus_proof', host: 'bz-zp-preview.pages.dev' }); } catch (_) { }
  const run = async (p, cookie) => { let next = 0; const ctx = { request: new Request(ORIGIN + p, { headers: cookie ? { cookie } : {} }), env: { ZP_TOKEN_SECRET: SECRET }, params: {}, data: {}, waitUntil() { }, next: async () => { next++; return new Response('FILE', { status: 200 }); } }; try { const r = await MW.onRequest(ctx); return { status: r.status, next }; } catch (e) { return { status: -2, next }; } };
  const files = ['/zp-member/notes/zp-notes-page.js', '/zp-member/notes/app/zuniga-philosophy.js', '/zp-member/notes/app/zp-app.css', '/zp-member/notes/app/data/books-meta.json', '/zp-member/notes/app/covers/meditations.jpg'];
  let allOk = !MW.__err && !!member;
  const badRows = [];
  for (const f of files) {
    const asM = await run(f, `zp_access=${member}`), none = await run(f), pay = await run(f, `zp_accepted=${payKind}`);
    if (!(asM.status === 200 && asM.next === 1 && none.status === 403 && none.next === 0 && pay.status === 403 && pay.next === 0)) { allOk = false; badRows.push(`${f}: member ${asM.status} none ${none.status} pay ${pay.status}`); }
  }
  t(`${files.length} files of the new page (page glue, notebook module, page css, books-meta.json, a jacket): 200 for a membership-only session, by-invitation 403 for no token and for a pay-kind cookie (covers are GATED, under /zp-member/)`, allOk, badRows.join(' | ') || errMsg(MW));
  t('every file the page imports statically or dynamically (from index.html on) is reachable: the app module is inside the gated /zp-member/ prefix, shared/ modules are open', !GATE.__err && files.every((f) => GATE.isGatedPath(f)) && GATE.isGatedPath('/zp-member/notes/app/data/books-meta.json') && !GATE.isGatedPath('/shared/zp-chat-ui.js'), errMsg(GATE));
}

// ------------------------------------------------------------------------------------------------------------------------------------
section('7. ported from 58fa965: typography, light theme, feed thumb, no fragments');
if (!M.__err) {
  const meta = JSON.parse(rd(APP + '/data/books-meta.json'));
  const WORDS = ['lantern', 'river', 'anvil', 'orchard', 'compass', 'harbor', 'ledger', 'thistle'];
  const ids = meta.books.map((b) => b.id);   // real jacket ids; every title / text below is INVENTED
  const mkBook = (id, i) => ({ id, title: `The ${WORDS[i % 8]} ledger ${i}`, author: i % 5 === 4 ? '' : `Invented Author${i}`, toc_page: i + 1, blurb: i % 2 ? `Invented blurb ${i}, a short body line.` : undefined,
    notes: [{ id: `${id}-1`, text: `Invented quote one of book ${i}: the ${WORDS[i % 8]} keeps its counsel.`, session: { label: `Invented session ${i}` } },
      { id: `${id}-2`, text: `Invented starred quote of book ${i}.`, starred: true, attribution: 'An Invented Speaker', aside: 'Invented aside, in the second voice.' },
      { id: `${id}-3`, text: `Invented quote three of book ${i}.` }] });
  const lib = M.mergeMeta(M.normalizeLibrary({ v: 2, books: ids.map(mkBook) }), meta);
  const items = M.allItems(lib);
  const css = M.CSS, src = newText, page = HTML, appCss = rd(APP + '/zp-app.css');
  const TIMES = "'Times New Roman', Times, serif";
  const isTimes = (f) => /^'Times New Roman',\s*Times,\s*serif$/.test(f || '');
  const isZM = (f) => /^'Zuniga Mission'/.test(f || '');
  // --- t459u-zp-typography (source rows)
  t('t459u: BODY_FONT is exactly ' + TIMES + '; UI_FONT starts with Zuniga Mission with no serif / Times fallback', M.BODY_FONT === TIMES && isZM(M.UI_FONT) && !/Times/.test(M.UI_FONT) && !/serif\b(?![-\w])/.test(M.UI_FONT.replace(/sans-serif/g, '')));
  t('t459u: no Mulish / Charter / Iowan / Georgia / Founders fonts or Founders Notes / Readwise / Sage names in the module, the page, the page css', !/Mulish|Charter|Iowan|Georgia|Founders|Readwise|\bSage\b/i.test(css + src + page + appCss));
  t('t459u: the module @font-face points at assets/fonts/ZunigaMission-Regular-v3.woff2 (resolves to an existing file from the module\'s new place)', /ZunigaMission-Regular-v3\.woff2/.test(css) && /new URL\('\.\.\/\.\.\/\.\.\/assets\/fonts\/ZunigaMission-Regular-v3\.woff2', import\.meta\.url\)/.test(src) && exists('assets/fonts/ZunigaMission-Regular-v3.woff2'));
  for (const cls of ['zp-text', 'zp-blurb-text', 'zp-aside-text', 'zp-attr']) t(`t459u: .${cls} sets the Times New Roman stack`, (css.match(new RegExp('\\.' + cls + '\\{[^}]*\\}')) || [''])[0].includes('font-family:' + TIMES));
  for (const cls of ['zp-title', 'zp-cap-title', 'zp-cap-author', 'zp-book-title', 'zp-book-author', 'zp-credit-title', 'zp-session', 'zp-empty', 'zp-tag']) t(`t459u: .${cls} sets Zuniga Mission`, ((css.match(new RegExp('\\.' + cls + '(?:,[^{]*)?\\{[^}]*\\}')) || [''])[0]).includes("font-family:'Zuniga Mission'"));
  t('t459u: the book search placeholder uses Zuniga Mission', /\.zp-bq::placeholder\{[^}]*font-family:\$\{UI_FONT\}/.test(src) || /::placeholder[^{]*\{[^}]*font-family:'Zuniga Mission'/.test(css));
  // --- t459u computed-style pass (the cascade engine, as in 58fa965)
  function parseCSS(text) {
    text = text.replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = []; let order = 0;
    const walk = (s) => {
      let j = 0;
      while (j < s.length) {
        const open = s.indexOf('{', j); if (open < 0) break;
        const sel = s.slice(j, open).trim();
        let depth = 1, k = open + 1;
        while (k < s.length && depth) { if (s[k] === '{') depth++; else if (s[k] === '}') depth--; k++; }
        const body = s.slice(open + 1, k - 1);
        if (sel.startsWith('@media')) walk(body);
        else if (!sel.startsWith('@')) {
          const decl = {};
          for (const d of body.split(';')) { const c = d.indexOf(':'); if (c > 0) decl[d.slice(0, c).trim()] = d.slice(c + 1).trim(); }
          let fam = decl['font-family'];
          if (!fam && decl.font) { const mm = /(?:^|\s)[\d.]+(?:px|em|rem|%)(?:\/\S+)?\s+(.+)$/.exec(decl.font); if (mm) fam = mm[1].trim(); }
          if (fam) for (const one of sel.split(',')) rules.push({ sel: one.trim(), fam, order: order++ });
        }
        j = k;
      }
    };
    walk(text);
    return rules;
  }
  const compound = (c) => { const out = { tag: null, classes: [], attrs: [], pseudo: /:/.test(c) }; const tag = /^[a-z][a-z0-9]*/i.exec(c); if (tag) out.tag = tag[0].toLowerCase(); for (const mm of c.matchAll(/\.([\w-]+)/g)) out.classes.push(mm[1]); for (const mm of c.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)) out.attrs.push([mm[1], mm[2]]); return out; };
  const matchC = (n, c) => (!c.tag || n.tag === c.tag) && c.classes.every((x) => n.classes.includes(x)) && c.attrs.every(([a, v]) => a in n.attrs && (v === undefined || n.attrs[a] === v));
  const matches = (n, sel) => { const parts = sel.replace(/\s*>\s*/g, ' ').split(/\s+/).map(compound); if (parts.some((p) => p.pseudo)) return false; if (!matchC(n, parts[parts.length - 1])) return false; let a = n.parent; for (let i = parts.length - 2; i >= 0; i--) { while (a && !matchC(a, parts[i])) a = a.parent; if (!a) return false; a = a.parent; } return true; };
  const spec = (sel) => sel.split(/\s+/).map(compound).reduce((s, p) => s + (p.classes.length + p.attrs.length) * 100 + (p.tag ? 1 : 0), 0);
  const VOID = new Set(['input', 'br', 'img', 'meta', 'link', 'hr']);
  function parseHTML(html) {
    const top = { tag: '#root', classes: [], attrs: {}, children: [], parent: null }; let cur = top;
    const re = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g; let mm;
    while ((mm = re.exec(html))) {
      if (mm[5] !== undefined) { cur.children.push({ text: mm[5].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"), parent: cur }); continue; }
      const tag = mm[2].toLowerCase();
      if (mm[1]) { if (cur.tag !== tag) throw new Error(`bad nesting </${tag}> in <${cur.tag}>`); cur = cur.parent; continue; }
      const attrs = {}; for (const a of mm[3].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) attrs[a[1]] = a[2] === undefined ? '' : a[2];
      const n = { tag, attrs, classes: (attrs.class || '').split(/\s+/).filter(Boolean), children: [], parent: cur };
      cur.children.push(n); if (!VOID.has(tag) && !mm[4]) cur = n;
    }
    if (cur !== top) throw new Error('unclosed <' + cur.tag + '>');
    return top;
  }
  const CONTROLS = new Set(['button', 'input', 'select', 'textarea']);
  const computeFonts = (tree, rules) => { const visit = (n, inh) => { if (n.text !== undefined) { n.font = inh; return; } let best = null; for (const r of rules) if (matches(n, r.sel)) { const s = spec(r.sel); if (!best || s > best.s || (s === best.s && r.order > best.order)) best = { s, order: r.order, fam: r.fam }; } let f = best ? best.fam : (CONTROLS.has(n.tag) ? 'UA-control-font' : inh); if (f === 'inherit') f = inh; n.font = f; n.children.forEach((c) => visit(c, f)); }; visit(tree, "'Times New Roman'(UA default)"); };
  const textOf = (n) => (n.text !== undefined ? n.text : n.children.map(textOf).join(''));
  const rules = parseCSS(css);
  t('t459u: cascade: the module CSS parsed into font rules', rules.length > 20);
  const bodyStrings = new Set();
  for (const b of lib.books) { if (b.blurb) bodyStrings.add(b.blurb.trim()); for (const n of b.notes) { bodyStrings.add(n.text.trim()); if (n.session && n.session.label) bodyStrings.add(n.session.label.trim()); /* t884u RETARGET: a session label that is not a place/date (not in HIDDEN_SESSION_LABELS) is now one of his own note lines, a normal Times quote card, not a .zp-session heading */ if (n.aside) bodyStrings.add(n.aside.trim()); if (n.attribution) bodyStrings.add('— ' + n.attribution.trim()); } }
  const tb = lib.books[1];
  const VIEWS_HTML = { 'feed': M.renderFeed(M.renderFeedCards(items.slice(0, 40))), 'books grid A-Z': M.renderBooks(lib, { sort: 'title', layout: 'grid', bq: '' }), 'books list by author, no match': M.renderBooks(lib, { sort: 'author', layout: 'list', bq: 'zzz' }), 'book page (blurb, aside, attribution, starred, session)': M.renderBook(lib, tb), 'book page, first book': M.renderBook(lib, lib.books[0]), 'book missing': M.renderBook(lib, undefined) };
  for (const [name, inner] of Object.entries(VIEWS_HTML)) {
    const html = `<div class="zp">${M.renderHeader({ view: 'ask' }, true, true)}<main class="zp-main">${inner}</main></div>`;
    let tree; try { tree = parseHTML(html); } catch (e) { t(`t459u: ${name}: HTML well-formed (${e.message})`, false); continue; }
    computeFonts(tree, rules);
    let bodyTimes = 0; const bodyBad = []; let uiZM = 0; const uiBad = [];
    const walk = (n, inBody) => { if (n.text !== undefined) { if (!n.text.trim()) return; if (inBody) { if (isTimes(n.font)) bodyTimes++; else bodyBad.push(`"${n.text.slice(0, 40)}" -> ${n.font}`); } else if (isZM(n.font)) uiZM++; else uiBad.push(`"${n.text.slice(0, 40)}" -> ${n.font}`); return; } const body = inBody || (n.tag !== '#root' && n.tag !== 'li' && n.tag !== 'section' && bodyStrings.has(textOf(n).trim())); n.children.forEach((c) => walk(c, body)); };
    walk(tree, false);
    const controls = []; const wc = (n) => { if (n.tag && CONTROLS.has(n.tag) && !isZM(n.font)) controls.push(`<${n.tag}> -> ${n.font}`); (n.children || []).forEach(wc); }; wc(tree);
    t(`t459u: ${name}: ${bodyTimes} quote / note body text nodes all Times New Roman; ${uiZM} chrome text nodes all Zuniga Mission; buttons / inputs Zuniga Mission`, !bodyBad.length && !uiBad.length && !controls.length && uiZM > 0, [...bodyBad, ...uiBad, ...controls].slice(0, 3).join('; '));
    if (/book page \(/.test(name)) t(`t459u: ${name}: aside, attribution, starred, blurb bodies all found as Times (>= 6)`, bodyTimes >= 6, String(bodyTimes));
  }
  // --- t463u-zp-light-theme
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const rgbOf = (v) => { v = String(v || '').trim(); let mm = /^#([0-9a-f]{6})$/i.exec(v); if (mm) return [0, 2, 4].map((i) => parseInt(mm[1].slice(i, i + 2), 16)); mm = /^#([0-9a-f]{3})$/i.exec(v); if (mm) return [...mm[1]].map((c) => parseInt(c + c, 16)); mm = /^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i.exec(v); return mm ? [+mm[1], +mm[2], +mm[3]] : null; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const zpRule = (css.match(/\.zp\{[^}]*\}/) || [''])[0];
  const decl = (rule, prop) => { const mm = new RegExp('(?:^|[;{])\\s*' + prop.replace(/[-]/g, '\\-') + ':([^;}]*)').exec(rule); return mm ? mm[1].trim() : ''; };
  const resolve = (v) => { const mm = /^var\((--[\w-]+)\)$/.exec(v); return mm ? decl(zpRule, mm[1]) : v; };
  const bg = rgbOf(resolve(decl(zpRule, 'background'))), ink = rgbOf(resolve(decl(zpRule, 'color'))), accentRaw = decl(zpRule, '--zp-accent');
  // pt880u RETARGET (Blake Dec 8: oxblood on cream): --zp-accent is var(--zp-oxblood); the oxblood is read from its one owner (shared/zp-theme.js themeFor('pay').color.oxblood) and must be the value the page's static token node installs
  const TH0 = await imp('shared/zp-theme.js');
  const oxHex = !TH0.__err ? TH0.themeFor('pay').color.oxblood : '';
  const accentVia = accentRaw === 'var(--zp-oxblood)' && /^#[0-9a-f]{6}$/i.test(oxHex) && HTML.includes('--zp-oxblood:' + oxHex + ';');
  const accent = accentVia ? rgbOf(oxHex) : rgbOf(accentRaw);
  t('t463u: the notebook background is a light warm cream (#f7f1e6), the ink is dark (>= 10:1), the accent reads on cream (>= 4.5:1)', !!bg && lum(bg) > 0.8 && bg[0] >= bg[1] && bg[1] >= bg[2] && bg[2] < 255 && !!ink && lum(ink) < 0.06 && ratio(bg, ink) >= 10 && !!accent && ratio(bg, accent) >= 4.5 && /--zp-bg:#f7f1e6/.test(zpRule));
  t('t463u: no old dark colours (#120c0e, #f1e9e6, their rgba forms) in the module, the page css, index.html', !/#120c0e|#f1e9e6|#f4ecea|rgba\(\s*18\s*,\s*12\s*,\s*14|rgba\(\s*241\s*,\s*233\s*,\s*230/i.test(css + src + appCss + page));
  const pbg = rgbOf((/html \{[^}]*background:\s*([^;}]+)/.exec(appCss) || [])[1]), bbg = rgbOf((/body \{[^}]*background:\s*([^;}]+)/.exec(appCss) || [])[1]), pink = rgbOf((/body \{[^}]*[;{ ]color:\s*([^;}]+)/.exec(appCss) || [])[1]);
  t('t463u: the page (html / body in zp-app.css) is cream with dark ink, and the static theme-color is the light pay paper (#f8f5ee, the one proof-zp-light-pay pins)', !!pbg && lum(pbg) > 0.8 && !!bbg && lum(bbg) > 0.8 && !!pink && lum(pink) < 0.06 && /<meta name="theme-color" content="#f8f5ee">/.test(page));
  const head = (css.match(/\.zp-head\{[^}]*\}/) || [''])[0];
  t('t463u: the sticky header is light; the book search field is light; the typographic cover fallback is light (every HSL lightness >= 60%) with a soft shadow', lum(rgbOf(decl(head, 'background'))) > 0.8 && lum(rgbOf(resolve(decl((css.match(/\.zp-bq\{[^}]*\}/) || [''])[0], 'background')))) > 0.8 && (() => { const cov = (css.match(/\.zp-cover\{[^}]*\}/) || [''])[0]; const l = [...cov.matchAll(/hsl\(var\([^)]*\)\s+\d+%\s+(\d+)%\)/g)].map((x) => +x[1]); return l.length >= 2 && l.every((x) => x >= 60) && !/rgba\(0,0,0,\.[3-9]/.test(cov); })());
  // --- t469u-zp-feed-thumb
  const cardsHtml = M.renderFeedCards(items);
  const listHtml = (/<ol class="zp-list zp-feed-list">([\s\S]*)<\/ol>/.exec(M.renderFeed(cardsHtml)) || [])[1] || '';
  const cards = listHtml.split(/(?=<li class="zp-item )/).filter((s) => s.startsWith('<li '));
  t(`t469u: the feed has one card per item (${cards.length}/${items.length}); blurbs are never cards`, cards.length === items.length && cards.length >= 60);
  const FALLBACK = new Set(meta.books.filter((r) => r.coverFallback === true).map((r) => r.id));
  const noThumb = [], badWrap = [], noTypo = [], badImg = [], fbImg = []; let withImg = 0;
  cards.forEach((c, i) => {
    const { book, note } = items[i];
    const ti = c.search(/class="zp-feed-thumb[\s"]/), xi = c.indexOf('class="zp-text"');
    if (ti < 0) { noThumb.push(note.id); return; }
    const bi = c.indexOf('class="zp-feed-body"'), fi = c.indexOf('class="zp-feed-flow"'), pi = c.indexOf('class="zp-feed-push"'), flowEnd = c.indexOf('</p></div></div>');
    const after = (s) => { const k = c.indexOf(s); return k < 0 || k > flowEnd; };
    if (!(bi >= 0 && fi > bi && pi > fi && pi < ti && xi > ti && xi < flowEnd && after('class="zp-attr"') && after('class="zp-aside"') && after('class="zp-credit"'))) badWrap.push(note.id);
    const thumb = c.slice(ti, xi > ti ? xi : undefined);
    if (!/zp-thumb-title/.test(thumb) || !/zp-thumb-rule/.test(thumb) || !/zp-thumb-author/.test(thumb)) noTypo.push(book.id);
    if (FALLBACK.has(book.id) || !book.cover) { if (/<img /.test(thumb)) fbImg.push(book.id); return; }
    withImg++;
    const sm = /<img [^>]*src="([^"]+)"/.exec(thumb);
    let ok = false; try { const u = new URL(sm[1]); const p = u.protocol === 'file:' ? fileURLToPath(u) : ''; ok = !!p && p === path.join(REPO, APP, book.cover) && fs.existsSync(p) && fs.statSync(p).size > 500; } catch (_) { /* bad */ }
    if (!ok) badImg.push(book.id);
  });
  // the module resolves covers against its own place (import.meta.url): from the repo that is zp-member/notes/app/covers/
  t('t469u: every Feed card has a thumb, bottom-right wrap markup (body > flow > [spacer, thumb, quote]; attribution / aside / credit after the flow), typographic cover under it' + (noThumb.length ? ` (missing: ${noThumb[0]})` : ''), cards.length > 0 && !noThumb.length && !badWrap.length && !noTypo.length, badWrap[0] || noTypo[0] || '');
  t('t469u: cards with a jacket: <img> src maps to an existing non-empty file under zp-member/notes/app/covers/; JJ Cale and Extras get the typographic thumb and NO <img>', withImg > 20 && !badImg.length && !fbImg.length && cards.some((c, i) => items[i].book.id === 'extras' && /class="zp-feed-thumb/.test(c)) && FALLBACK.size === 2, badImg.slice(0, 2).join(',') || fbImg.join(','));
  t('t469u: the star .zp-fav is GONE from every card (re-targeted: was "still on every card"), the quote text is still .zp-text, no Buy button in the feed', !/zp-fav/.test(cardsHtml) && cards.every((c) => /class="zp-text">/.test(c)) && !/zp-buy/.test(cardsHtml));
  const THUMB = /zp-feed-thumb/;
  const it = items.find((x) => x.book.cover) || items[0];
  t('t469u: thumbs are Feed-only: renderItem (with / without credit) and the book page notes have none; the Books grid and the book page keep the big jacket', !THUMB.test(M.renderItem(it.book, it.note)) && !THUMB.test(M.renderItem(it.book, it.note, { credit: true })) && !THUMB.test(M.renderBook(lib, lib.books.find((b) => b.cover))) && /<img class="zp-cover-img"/.test(M.renderBook(lib, lib.books.find((b) => b.cover))) && !THUMB.test(M.renderBooksGrid(lib, 'toc', 'grid', '')) && /<img class="zp-cover-img"/.test(M.renderBooksGrid(lib, 'toc', 'grid', '')));
  const rule = (sel) => { const r = new RegExp('(?:^|\\n|\\})\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}').exec(css); return r ? r[1] : ''; };
  const thumbCss = rule('.zp-feed-thumb'), w = /(?:^|;)\s*width:\s*(\d+)px/.exec(thumbCss), pushCss = rule('.zp-feed-push'), itemCss = rule('.zp-item'), pr = /padding:\s*\d+px\s+(\d+)px\s+\d+px\s+\d+px/.exec(itemCss);
  t('t469u: .zp-feed-thumb 42px, 2:3, floats right and clears right, rounded, overflow hidden, not absolute; the spacer is a zero-width right float of height calc(100% - 63px); body is a grid, flow its stretched item', !!w && +w[1] >= 36 && +w[1] <= 48 && /aspect-ratio:\s*2\s*\/\s*3/.test(thumbCss) && /float:\s*right/.test(thumbCss) && /clear:\s*right/.test(thumbCss) && !/float:\s*left/.test(thumbCss) && /overflow:\s*hidden/.test(thumbCss) && !/position:\s*absolute/.test(thumbCss) && /float:\s*right/.test(pushCss) && /(?:^|;)\s*width:\s*0(?:px)?\s*(?:;|$)/.test(pushCss) && new RegExp('height:\\s*calc\\(100%\\s*-\\s*' + (w ? +w[1] * 1.5 : NaN) + 'px\\)').test(pushCss) && /display:\s*grid/.test(rule('.zp-feed-body')) && /min-width:\s*0/.test(rule('.zp-feed-flow')));
  t('t469u: the card keeps its right padding >= 46px (the thumb stays clear of the old star gutter: look unchanged); jacket img object-fit cover; thumb text is Zuniga Mission, never Times; .zp-text stays BODY_FONT', !!pr && +pr[1] >= 46 && /\.zp-feed-thumb-img\s*\{[^}]*object-fit:\s*cover/.test(css) && /\.zp-thumb-title[^{]*\{[^}]*font-family:\s*'Zuniga Mission'/.test(css) && !/\.zp-thumb-[a-z]*\{[^}]*Times/.test(css) && /\.zp-text\{[^}]*font-family:'Times New Roman', Times, serif/.test(css));
  t('t469u: no third-party URLs / affiliate tags in the thumb markup', !/https?:\/\/(?!www\.amazon\.com)/.test(cardsHtml.replace(/src="file:[^"]*"/g, '')) && !/tag=|ref=/.test(cardsHtml));
  // --- t467u-zp-no-fragments: the Feed cards must be whole entries. Sample file is gone; the rules run on the REAL library the builder makes (when the private books file is here) and on the invented fixture
  const FR = [['a bare parenthetical', (s) => /^(?:\([\s\S]*\)|\[[\s\S]*\])$/.test(s)], ['a location / page / loc / time-only marker', (s) => /^Ride to\b/i.test(s) || /Right outside of/i.test(s) || /^(?:loc(?:ation)?\.?|page|pg\.?|p\.)\s*\d+\s*[-–—]?$/i.test(s) || /^\d{1,2}\s*(?::\s*|\s+)\d{2}\b(?:\s*(?:am|pm))?(?:\s+[A-Za-z][\w' ]{0,30})?\s*[-–—]?$/i.test(s) || /^\d{1,2}\s*:\s*\d{2}\s*[-–—]\s*[A-Za-z][\w' ]{0,30}\s*[-–—]?$/.test(s)], ['a leading bullet', (s) => /^[•‣◦▪●·⁃]/.test(s) || /^[-–—*]\s/.test(s)], ['a dangling dash', (s) => /[-–—]$/.test(s)]];
  const REAL = process.env.ZP_LIBRARY_BOOKS || '/workspace/website/zuniga-philosophy-notes/data/books.clean.json';
  const BUILD = await imp('tools/build-zp-library.mjs');
  if (!fs.existsSync(REAL) || BUILD.__err) skip('t467u on the real library', `private books file not found at ${REAL} or the builder did not load`);
  else {
    const real = BUILD.buildLibrary(JSON.parse(fs.readFileSync(REAL, 'utf8'))).library;
    const feedNotes = real.books.flatMap((b) => b.notes);
    for (const [label, f] of FR) t(`t467u: no Feed card of the REAL library (${feedNotes.length} notes) is ${label}`, feedNotes.filter((n) => f(n.text.trim())).length === 0, String(feedNotes.filter((n) => f(n.text.trim())).length));
    t('t467u: the real library has the 34 books and 2346 highlights (the landing count) and blurbs are never feed cards (every blurb is on the book, not in notes)', real.books.length === 34 && feedNotes.length === 2346 && real.books.every((b) => b.notes.every((n) => !('role' in n))));
  }
  t('t467u: short legitimate quotes are still allowed by the rule set ("Stay Mindful", "Take Them!")', FR.every(([, f]) => !f('Stay Mindful') && !f('Take Them!')));
}

// ------------------------------------------------------------------------------------------------------------------------------------
section('8. behaviour: headless Chrome at 390x844 (tools/zp-og-app-browser.mjs; an invented 30 books x 20 notes library, canned chat answer)');
if (NO_BROWSER) skip('browser behaviour', '--no-browser');
else {
  const old = !exists(APP);
  const r = spawnSync(process.execPath, [path.join(REPO, 'tools/zp-og-app-browser.mjs'), '--root', ROOT, ...(old ? ['--old'] : []), '--out', path.join(os.tmpdir(), 'zp-og-app-proof-shots'), '--shots', path.join(os.tmpdir(), 'zp-og-app-proof-shots')], { encoding: 'utf8', timeout: 280000 });
  const out = (r.stdout || '') + (r.stderr || '');
  const lines = out.split('\n').filter((l) => /^(PASS|FAIL) /.test(l));
  for (const l of lines) console.log('  ' + l);
  const verdict = lines.filter((l) => /^(PASS|FAIL) zp-og-app-browser/.test(l)).pop() || '(no verdict line)';
  t(`the browser behaviour pass exits 0 (every scroll / tab / route / escaping / Join / password row PASS): ${verdict}`, r.status === 0, `exit ${r.status}`);
  t('scroll rows present for Ask, Feed, Books and a book page, wheel AND touch', ['Ask tab', 'Feed tab', 'Books tab', 'book page'].every((tab) => ['mouse wheel moves window.scrollY', 'touch swipe moves window.scrollY'].every((w) => lines.some((l) => l.startsWith('PASS') && l.includes(tab) && l.includes(w)))) || old, old ? 'old page (rows are the old page\'s own)' : '');
}

// ------------------------------------------------------------------------------------------------------------------------------------
section('9. t807u: Feed first, and the Ask bar (one central bar, a swipe row of curated questions)');
{
  const OWN = 'shared/zp-ask-suggestions.js';
  const AS = await imp(OWN);
  const SUG = await imp('shared/zp-chat-suggest.js');
  const LIM = await imp('shared/zp-chat-limits.js');
  const CONTRACT = await imp('shared/zp-chat-contract.js');
  const qs = AS.__err ? [] : (AS.ZP_ASK && Array.isArray(AS.ZP_ASK.questions) ? AS.ZP_ASK.questions : []);
  t('the suggestion owner shared/zp-ask-suggestions.js exists and exports ZP_ASK { min, max, questions } (data only: no function, no import, no fetch)', !AS.__err && !!AS.ZP_ASK && AS.ZP_ASK.min === 8 && AS.ZP_ASK.max === 12 && !/^\s*import\b|\bfetch\(|=>|function\s/m.test(strip(rd(OWN))), errMsg(AS) || String(qs.length));
  t(`the owner holds 8 to 12 questions (${qs.length}), every one a non-empty string within LIMITS.maxMessageChars, all unique (case-insensitive)`, qs.length >= 8 && qs.length <= 12 && qs.every((q) => typeof q === 'string' && q.trim() === q && q.length > 5 && q.length <= (LIM.LIMITS ? LIM.LIMITS.maxMessageChars : 0)) && new Set(qs.map((q) => q.toLowerCase())).size === qs.length, String(qs.length));
  t('no suggestion holds a SUGGEST.blocklist word (hasBlockedWord of shared/zp-chat-suggest.js, whole word + s / es / ing / ed forms; blocklist size ' + (SUG.SUGGEST ? SUG.SUGGEST.blocklist.length : '?') + ')', !SUG.__err && qs.length > 0 && qs.every((q) => !SUG.hasBlockedWord(q)), qs.filter((q) => SUG.hasBlockedWord && SUG.hasBlockedWord(q)).join(' | '));
  t('the themes come from the real library: discipline, money / wealth, leadership, virtue (Stoicism; t821u replaced the Marcus Aurelius death question), creativity, work, fear, habits, success, patience are each covered by one question', ['discipline', 'money', 'leader', 'virtue', 'creative', 'work', 'fear', 'habits', 'succeed', 'patience'].every((w) => qs.some((q) => q.toLowerCase().includes(w.toLowerCase()))));
  // t821u: only #4 changed; the other nine are byte-identical to 021070a, same order
  const KEEP = ['How do I build self discipline?', 'What do the notes say about money and wealth?', 'What makes a good leader?', null, 'How do I be creative?', 'How should I think about work?', 'What can I do about fear?', 'How do I build good habits?', 'What does it take to succeed?', 'What is patience?'];
  t('t821u: ZP_ASK.questions has 10 entries; #4 (index 3) is "What is virtue?" (no longer the Marcus Aurelius death question); the other nine are identical to 021070a in the same order', qs.length === 10 && qs[3] === 'What is virtue?' && !/death/i.test(qs.join(' ')) && KEEP.every((q, i) => q === null || qs[i] === q), qs.join(' | '));
  t('t821u: the standalone chat still owns betaLine "Help make it better." (ZP_CHAT_UI.betaLine unchanged) and the bar layout skips the span only (layout !== \'bar\' guard at the append)', /^Help make it better\.$/.test(((await imp('shared/zp-chat-ui.js')).ZP_CHAT_UI || {}).betaLine || '') && /if \(ctx\.layout !== 'bar'\) beta\.appendChild\(make\(doc, 'span', 'zpc-beta-line'/.test(rd('shared/zp-chat-ui.js')));
  t('t821u: no other copy of "help make it better" in zp-member/ (the members app)', !fs.readdirSync(path.join(ROOT, 'zp-member'), { recursive: true }).some((f) => /\.(m?js|css|html|json)$/.test(f) && /help make it better/i.test(rd('zp-member/' + f))));
  // the UI reads the owner; no question string is typed in any UI / page / css / tool file
  const UI = rd('shared/zp-chat-ui.js');
  t("shared/zp-chat-ui.js imports ZP_ASK from './zp-ask-suggestions.js' and builds the chips from ZP_ASK.questions", /import \{ ZP_ASK \} from '\.\/zp-ask-suggestions\.js';/.test(UI) && /ZP_ASK\.questions\.filter\(/.test(strip(UI)));
  const typed = [];
  const scan = (d) => { if (!exists(d)) return; for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const rel = d + '/' + e.name; if (e.isDirectory()) { if (!['node_modules', '.git', 'build-t640u', 'retired', 'photos', 'assets', 'models', 'covers'].includes(e.name)) scan(rel); } else if (/\.(m?js|css|html|json)$/.test(e.name) && rel !== OWN) { const txt = rd(rel); for (const q of qs) if (txt.includes(q)) typed.push(rel + ': ' + q.slice(0, 30)); } } };
  for (const d of ['shared', 'zp-member', 'zp-chat', 'functions', 'tools', 'zuniga-philosophy']) scan(d);
  t('no suggested question is typed in any other file of shared/, zp-member/, zp-chat/, functions/, tools/ (one value, one file: only the owner holds the strings)', qs.length > 0 && typed.length === 0, typed.slice(0, 3).join(' || '));
  // ---- the real retrieval: every question returns >= 1 real quote (counts + book titles only)
  const VER = await imp('tools/zp-ask-suggest-verify.mjs');
  let idx = null;
  try { idx = VER.loadIndex ? VER.loadIndex() : null; } catch (e) { idx = null; }
  if (!idx) skip('every suggestion returns >= 1 real quote through the real retrieval', 'private notes index not found (ZP_CHAT_DATA_DIR): run tools/zp-ask-suggest-verify.mjs where it exists' + (VER.__err ? ' / ' + errMsg(VER) : ''));
  else {
    const rows = VER.verifyAll(idx, qs);
    for (const r of rows) t(`retrieval: "${r.q}" -> ${r.quotes} quote(s) from ${r.books.length} book(s) [${r.books.join(' | ')}] (BM25 + the engine's extractive pick path, guard passed, covered)`, !r.guard && r.covered && r.quotes >= 1, `quotes ${r.quotes}, offered ${r.offered}, guard ${r.guard || '-'}`);
    t(`all ${qs.length} suggestions return >= 1 quote (none has 0 hits)`, rows.length === qs.length && rows.every((r) => r.quotes >= 1), rows.filter((r) => r.quotes < 1).map((r) => r.q).join(' | '));
    t('the verify tool fails (exit 1) for a question with 0 hits: a nonsense question is not covered, and an unguarded fragment is refused', (() => { const bad = VER.verifyQuestion(idx, 'zxqv plmk wrtn'); const frag = VER.verifyQuestion(idx, 'ok'); return bad.quotes === 0 && frag.quotes === 0; })());
  }
  // ---- the engine / contract / gate are untouched (git diff vs the previous tip is empty)
  const untouched = ['functions', 'shared/zp-chat-contract.js', 'shared/zp-chat-retrieval.js', 'shared/zp-chat-engines.js', 'shared/zp-chat-persona.js', 'shared/zp-chat-sources.js', 'shared/zp-chat-guard.js', 'shared/zp-chat-limits.js', 'shared/zp-chat-embed.js', 'shared/zp-chat-setanswers.js', 'shared/zp-chat-log.js', 'shared/zp-chat-suggest.js', 'shared/zp-chat-md.js', 'shared/zp-chat-tokens.js', 'shared/zp-chat-gate.js', 'shared/zp-accept-gate.js', 'shared/zp-membership.js', 'shared/zp-member-store.js', 'shared/zp-password.js', 'shared/zp-signin.js', 'shared/zp-signin-form.js', 'shared/zp-signin-paths.js', 'shared/zp-pay-config.js', 'shared/zp-join.js', 'zp-member/zp-member.js', 'tools/zp-chat-deploy-data.mjs', 'tools/build-zp-library.mjs'];
  let dirty = [];
  try { dirty = execFileSync('git', ['diff', '--name-only', '183f020', '--', ...untouched.filter((f) => fs.existsSync(path.join(REPO, f)))], { cwd: REPO }).toString('utf8').split('\n').filter(Boolean); } catch (e) { dirty = ['git diff failed: ' + String(e.message).split('\n')[0]]; }
  // go-live rebaseline (operator-asked production fix): four files changed legitimately since 183f020, plus functions/_middleware.js as the 5th pin (Blake OK 10:27 AM ET Dec 5 2026), plus shared/zp-chat-gate.js (6th) and shared/zp-signin-form.js (7th), and the zp-apply.js re-pin (Blake OK 11:14 AM ET Dec 5 2026); each is pinned by sha256 so any further edit fails until re-pinned deliberately.
  const REBASED = {
    // Blake OK 11:14 AM ET Dec 5 2026 (pt836u funnel fixes, Email 1 on apply): re-pinned, was 07e282b31c6cfc9594710ef19a1e9c7aa98e227ccdb1641eb97b919eede3f4c1.
    // t895u RE-PIN (production port, Blake funnel Dec 6-8 2026: store-first apply, owner notice, Email 1 highlight): was f8a97bbfacf727097e4ae8e9881c59b106026d71bd6412a9ff8539882b2d17e2. Four more files changed legitimately since 183f020 and are pinned below: functions/_lib/zp-highlight-alt.js, functions/api/zp-approve.js, functions/api/zp-webhook.js, shared/zp-join.js.
    'functions/api/zp-apply.js': 'e7fde5b1ba839cc53dfd18a8fe406f6cc4518aae8d9b12ccd216fbe0a7bca441', // 8620341 mail-on; pt836u: Email 1 on apply; t895u re-pin
    'functions/_lib/zp-highlight-alt.js': '5ca39ac55dd6774faf480a2948ed907ae14aab2a0343180573a6031190973ac1', // pt880u: Email 1 highlight quote
    'functions/api/zp-approve.js': 'aebe0aaf05a65ce6b08cf29f84d7116f6e07d268d01c00422d44080461510bb0', // Dec 6 funnel: owner Approve -> Email 2
    'functions/api/zp-webhook.js': '6b4333113e2115facd40b39c8f59c9e92df1bd49952f5a7984b06e795d45f6be', // funnel/trial-reminder on the production tip; t925u RE-PIN (payfix, H1/H2/H3/M1): was 40f50934dfa8b0a16aeaf52f329056100a19d16c8773eeb921cd1cc342226f0d
    'shared/zp-join.js': '56c34a977b82c8d45796143f7d3d0820b2f0ea76785a01a84694fd8d26487428', // funnel: Join on the production tip
    'functions/api/zp-signin-link.js': 'b70b7f1357624eab9c044225378196a5e0ef22c729c6191d47dc2bbee30f5904', // 8620341 mail-on
    'shared/zp-signin.js': 'c32438ff19790853a7e4fd9c29ac56f680841ca81e8c462d1cd2b4ad60702444', // 8620341 mail-on
    'shared/zp-pay-config.js': '2bbff9d4f56b4ede8e2632af2614021d70dec93ef0da2ffa62299f4c05a6996a', // t911u re-pin (live switch, Blake 8:57 PM ET Dec 8 2026: PAY.allowLive true + comments; was 473fce2f0f75bf8123282703264e9d2395fe193efbbd84eaeae0f86db538a6f5); earlier: go-live (b) link origin (reuses the one live origin); re-pinned Blake OK 12:36 PM ET Dec 5 2026 (card t842s3967): test-site origin removed at go-live (was 71f5737c69e7ead2d298591777d0cdf34e683e6d6e61cd819f41969135e1143f)
    // Blake OK 10:27 AM ET Dec 5 2026: zp host routing middleware (pt832u/t833u/t834u). Any further edit to it fails until re-pinned.
    'functions/_middleware.js': '719e157dfce4df3c7f81e6bdf1ce08f62418119f2fd8591a8ea6cb2dde8101f3',
    // Blake OK 11:14 AM ET Dec 5 2026 (t839u): chat gate hook wired to shared/zp-chat-member.js (one import + MEMBERSHIP_CHECK = memberAllowed). Any further edit fails until re-pinned.
    'shared/zp-chat-gate.js': 'c693424f0071b4cb353dc062f3eb1a4746a0d4216b02aee3bf299fbdd8f270c3',
    // Blake OK 11:14 AM ET Dec 5 2026 (t837u option B1): the sign-in form imports + calls the one password eye (shared/zp-password-toggle.js). Any further edit fails until re-pinned.
    // pt880u RE-PIN (Blake Dec 8 2026: the sign-in form's primary button text reads --zp-on-button, the oxblood button tokens): was ce002b54ec3d3aebb53e1130159c5a7003dc7ad8f00e3459422364f4d5611da5.
    'shared/zp-signin-form.js': 'e4b088fe48fee74d6cff4902b2c99af8f359e1b7069d2edeefd6e0820bd11c1b',
    // t952u (Blake OK 9:38 PM ET Dec 9 2026 (t952u back button, by name)): the signed-out by-invitation gate page mounts the shared back button (one inline caught import + viewport-fit=cover). Any further edit fails until re-pinned.
    'shared/zp-accept-gate.js': '5342292169b492e4c0dd24327cac9621663e1715f3f2a2e39c7086751e4497ba',
  };
  // t925u (ZP payfix H1/H2/H3/M1): six more files under the untouched list changed on purpose (the seventh payfix file, shared/zp-access-token.js, is not in that list). They extend the dirty set and are pinned by sha256 so any further edit fails until re-pinned.
  const PAYFIX = {
    'functions/_lib/zp-pay-wire.js': '81000dbb8cff4b4252d0a4fc35bf7be87125289510739a85f449b0f1ebf72676',
    'functions/api/zp-checkout.js': 'e3d82220c17c31afb87a33b451e2491ffaee4e340f971bc38faeb7cd0b4f875f',
    'functions/api/zp-claim.js': '1d68ff761100d2fb826e467a7340848ac96bc0be89f55858f09412f3ca93ccc1',
    'functions/api/zp-pay.js': 'ce9e76073a49aa36c5ad149cd637da1348bee929bae052498de9e8982b16c394',
    'shared/zp-member-store.js': '00999557d1ef8d2fe007deffbd78bcd00dc144a3200737efc71b8b542284b94c',
    // t952u RE-PIN (Blake OK 9:38 PM ET Dec 9 2026 (t952u back button, by name)): zp-member/zp-member.js gains exactly the one back-button mount line (+2 lines); was d141199b29bc6bdc1d1a77ee124735d4482c744577d1dcbb5b5d34f157886ca2
    'zp-member/zp-member.js': '786a63258bc201bc6b3466337568a14aa8725c154e40dc3b5e7a93161770b383',
  };
  const payfixNames = Object.keys(PAYFIX);
  // MEASUREMENT CHANGE (Blake's master-publisher request): these named files intentionally carry the session flag,
  // overlay reads / writes, and their one API path. Do not replace this with a new hash pin; every other old path stays pinned.
  const MASTER_EDITOR = new Set(['functions/api/zp-chat.js', 'functions/api/zp-library.js', 'functions/api/zp-library-edit.js', 'functions/api/zp-library-private.js', 'functions/api/zp-notebooks.js', 'functions/api/zp-session.js', 'shared/zp-pay-config.js']);
  dirty = dirty.filter((f) => !MASTER_EDITOR.has(f));
  const rebasedNames = Object.keys(REBASED).filter((f) => !MASTER_EDITOR.has(f));
  const shaOf = (f) => { try { return crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex'); } catch (_) { return 'missing'; } };
  t(`unchanged vs 183f020: all ${untouched.length - rebasedNames.length - payfixNames.length} other paths (chat engine + contract + functions, sign-in form / paths / password / ZP_MEMBERS store / gate / Join / library builder) have an empty git diff; the dirty set is EXACTLY the ${rebasedNames.length + payfixNames.length} files: the ${rebasedNames.length} rebased files plus the ${payfixNames.length} t925u payfix files (functions/_lib/zp-pay-wire.js, functions/api/zp-checkout.js, zp-claim.js, zp-pay.js, shared/zp-member-store.js, zp-member/zp-member.js) (the rebased: the 7 earlier pins: the 4 original files incl. the re-pinned zp-apply.js, functions/_middleware.js, shared/zp-chat-gate.js, shared/zp-signin-form.js; plus the t952u pin shared/zp-accept-gate.js (back button on the gate page); plus the 4 t895u pins: functions/_lib/zp-highlight-alt.js, functions/api/zp-approve.js, functions/api/zp-webhook.js, shared/zp-join.js; Blake OK 11:14 AM ET Dec 5 2026 and Dec 8 2026)`, JSON.stringify([...dirty].sort()) === JSON.stringify([...rebasedNames, ...payfixNames].sort()), 'dirty: ' + dirty.join(','));
  t(`the ${rebasedNames.length} rebased files (8620341 mail-on x3, go-live b zp-pay-config, zp host routing middleware, chat member gate, sign-in eye) are pinned by sha256; any further edit fails until re-pinned`, rebasedNames.every((f) => shaOf(f) === REBASED[f]), rebasedNames.filter((f) => shaOf(f) !== REBASED[f]).join(','));
  t(`the ${payfixNames.length} t925u payfix files are pinned by sha256; any further edit fails until re-pinned`, payfixNames.every((f) => shaOf(f) === PAYFIX[f]), payfixNames.filter((f) => shaOf(f) !== PAYFIX[f]).join(','));
  t('the generated suggestions endpoint is untouched (SUGGEST_API still in the contract; fetchSuggestions still in shared/zp-chat-ui.js for the default layout) and the bar layout never calls it', !CONTRACT.__err && !!CONTRACT.SUGGEST_API && /export async function fetchSuggestions/.test(UI) && /if \(barMode\) \{[\s\S]*?ctx\.api\.suggestionsReady = Promise\.resolve\(\);\s*\} else \{/.test(UI));
  // ---- the layout option: only 'bar' changes anything; the default chat keeps its structure
  const code = strip(UI);
  t("opts.layout === 'bar' is the ONLY switch: ctx.layout is 'bar' or 'default'; the bar branches (greeting + fetch skipped, chips, panel order, beta position, scrollIntoView) all sit behind barMode / ctx.layout", /layout: opts\.layout === 'bar' \? 'bar' : 'default'/.test(code) && /const barMode = ctx\.layout === 'bar'/.test(code) && /if \(ctx\.layout !== 'bar'\) root\.appendChild\(beta\)/.test(code) && /else \{ panel\.appendChild\(list\); panel\.appendChild\(form\); \}/.test(code) && !/layout/.test(rd('zp-chat/index.html')));
  t('zp-chat/index.html (the default chat page) still mounts the chat with no layout option', /zp-chat-ui\.js/.test(rd('zp-chat/index.html')) && !/layout\s*:/.test(rd('zp-chat/index.html')));
  // ---- css: structure + motion in the chat css, colours / fonts only as tokens there; the page css skins it
  const CCSS = rd('shared/zp-chat-ui.css');
  const bar = CCSS.slice(CCSS.indexOf("/* t807u: layout 'bar'"));
  const barCode = bar.replace(/\/\*[\s\S]*?\*\//g, '');
  t('chat css, bar block: NO colour literal and NO font-stack literal (hex / rgb / hsl / named font): only var(--zpc-*) tokens (the file rule)', bar.length > 500 && !/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|font-family\s*:\s*['"]|Times|Zuniga/i.test(barCode), '');
  const chipsRule = (barCode.match(/\.zpc-chips\s*\{[^}]*\}/) || [''])[0];
  t('chat css: the chip row is ONE nowrap flex row with overflow-x:auto, scroll-snap, contained (width 100%, min-width 0, max-width 100%), scrollbar hidden (scrollbar-width:none + ::-webkit-scrollbar{display:none})', /display:\s*flex/.test(chipsRule) && /flex-wrap:\s*nowrap/.test(chipsRule) && /overflow-x:\s*auto/.test(chipsRule) && /scroll-snap-type:\s*x/.test(chipsRule) && /max-width:\s*100%/.test(chipsRule) && /min-width:\s*0/.test(chipsRule) && /scrollbar-width:\s*none/.test(chipsRule) && /\.zpc-chips::-webkit-scrollbar\s*\{\s*display:\s*none/.test(barCode));
  const kf = (barCode.match(/@keyframes zpc-chip-pop\s*\{[\s\S]*?\}\s*\}/) || [''])[0];
  t('chat css: the pop animations are transform / opacity only (keyframes zpc-chip-pop; the bar pop is a transform transition), 200-300 ms, staggered by --i', /opacity/.test(kf) && /transform/.test(kf) && !/(?:width|height|top|left|margin|padding)\s*:/.test(kf) && /\.zpc--bar \.zpc-form\s*\{[^}]*transition:\s*transform 260ms/.test(barCode) && /animation:\s*zpc-chip-pop 280ms/.test(barCode) && /animation-delay:\s*calc\(var\(--i, 0\) \* 35ms\)/.test(barCode));
  t('chat css: prefers-reduced-motion turns the bar pop transition and the chip animation off', /@media \(prefers-reduced-motion: reduce\)\s*\{[^@]*\.zpc--bar \.zpc-form\s*\{\s*transition:\s*none[^@]*\.zpc-chips \.zpc-chip\s*\{\s*animation:\s*none/.test(barCode));
  t('chat css: no overflow hidden / clip, no fixed height and no 100vh lock in the bar block (min-height only, in svh with a vh fallback, so the page scrolls with the document)', !/overflow(?:-y)?:\s*(?:hidden|clip)/.test(barCode.replace(/\.zpc-chips\s*\{[^}]*\}/, '')) && !/(?:^|[;{\s])height:\s*\d/.test(barCode) && !/100(?:vh|svh|dvh)/.test(barCode) && /min-height:\s*74svh/.test(barCode));
  // ---- t808u marquee (the behaviour is proved in tools/zp-og-app-browser.mjs; these rows pin where the numbers and rules live)
  const { ZP_CHAT_UI: CFG } = await import('../shared/zp-chat-ui.js');
  const marqueeNames = /marqueePxPerS|marqueeResumeMs/;
  const strays = ['shared/zp-chat-ui.css', 'shared/zp-ask-suggestions.js', 'zp-member/notes/zp-notes-page.js', APP + '/zuniga-philosophy.js', APP + '/zp-app.css', 'tools/zp-og-app-browser.mjs'].filter((f) => marqueeNames.test(rd(f)));
  t('t808u marquee: the speed (px per second) and the resume delay (ms) are two numbers in ONE place, ZP_CHAT_UI (shared/zp-chat-ui.js); no other file names or retypes them', CFG.marqueePxPerS > 0 && CFG.marqueePxPerS <= 60 && CFG.marqueeResumeMs >= 1000 && CFG.marqueeResumeMs <= 3000 && strays.length === 0 && /cfg\.marqueePxPerS/.test(code) && /cfg\.marqueeResumeMs/.test(code), strays.join(','));
  t('t808u marquee: one frame loop at a time (requestAnimationFrame only inside createMarquee), cancelled by stop(), destroyed on unmount, reads prefers-reduced-motion, observes visibility, and holds on pointer / touch / hover / focus', (code.match(/requestAnimationFrame/g) || []).length === 2 && /cancelAnimationFrame/.test(code) && /prefers-reduced-motion: reduce/.test(code) && /IntersectionObserver/.test(code) && /state\.marquee\.destroy\(\)/.test(code) && /state\.marquee\.setWanted\(false\)/.test(code) && ['pointerdown', 'pointerup', 'pointerenter', 'pointerleave', 'touchstart', 'touchend', 'focusin', 'focusout'].every((e) => code.includes(`'${e}'`)));
  t('t808u marquee: the duplicate chips are aria-hidden and tabindex -1, hidden by css under prefers-reduced-motion, and scroll-snap is off while the loop runs', /aria-hidden', 'true'/.test(code) && /'tabindex', '-1'/.test(code) && /\.zpc-chips \.zpc-chip--dup\s*\{\s*display:\s*none/.test(barCode) && /\.zpc-chips\[data-marquee='on'\]\s*\{\s*scroll-snap-type:\s*none/.test(barCode));
  t('t820u grain: shared/zp-chat-ui.css does not hide the paper grain on the bar layout (no display none / opacity 0 / content none on .zpc--bar::after; it only pins position: fixed so the bleed cannot widen the page) and .zpc::after still draws it (multiply, --zp-grain-opacity, pointer-events none, zpc-grain)', !/\.zpc--bar::after\s*\{[^}]*(?:display:\s*none|opacity:\s*0\b|content:\s*none)/.test(rd('shared/zp-chat-ui.css')) && /\.zpc::after\s*\{[^}]*pointer-events:\s*none[^}]*mix-blend-mode:\s*multiply[^}]*var\(--zp-grain-opacity\)[^}]*zpc-grain/.test(rd('shared/zp-chat-ui.css')));
  const APPCSS = rd(APP + '/zp-app.css');
  // pt880u RETARGET (Blake Dec 8: oxblood on cream): the Ask look's accent was the typed hex #b83a28; it is now var(--zp-oxblood) (and the ink var(--zp-oxblood-deep)),
  // whose values are read from the one owner shared/zp-theme.js themeFor('pay').color (still exactly #b83a28 / #9c2f20, so the look is the same colour).
  const OX_ASK = await imp('shared/zp-theme.js').then((m) => (m.__err ? {} : m.themeFor('pay').color));
  // t895u retarget (Blake Dec 7 2026, pt868u): chips are Times New Roman through the page token var(--zp-font-body) (no Zuniga Mission on chips), the Ask button stays Zuniga Mission, the password boxes use the same Times token. Everything else as before.
  t('page css (zp-app.css): the Ask look is the notebook cream (the chat tokens remapped: no gold, no dark), Times New Roman chips through var(--zp-font-body) (pt868u), Zuniga Mission Ask button, Times for the typed text, Times password boxes through the same token', /\.zp-ask \.zpc \{[^}]*--zpc-card: #fffaf0[^}]*--zpc-gold: var\(--zp-oxblood\);[^}]*--zpc-gold-ink: var\(--zp-oxblood-deep\)/.test(APPCSS) && OX_ASK.oxblood === '#b83a28' && OX_ASK.oxbloodDeep === '#9c2f20' && /\.zpc--bar \.zpc-chip \{[^}]*border-radius: 999px[^}]*font: 13px var\(--zp-font-body\)/.test(APPCSS) && !/\.zpc--bar \.zpc-chip \{[^}]*'Zuniga Mission'/.test(APPCSS) && /\.zpc--bar \.zpc-send \{[^}]*'Zuniga Mission'/.test(APPCSS) && /\.zpn-search\[type="password"\], \.zpn-search\[data-zppt\] \{ font-family: var\(--zp-font-body\); \}/.test(APPCSS) && /\.zpc--bar \.zpc-input \{[^}]*'Times New Roman'/.test(APPCSS) && !/#ffc04d|#7a5810|#1d1a16|gold-fill/i.test(APPCSS.replace(/\/\*[\s\S]*?\*\//g, '')));
}

console.log(`\n${fails === 0 ? 'PASS' : 'FAIL'} proof-zp-members-app: ${count - fails}/${count} rows${fails ? ', ' + fails + ' failing' : ''}`);
process.exit(fails === 0 ? 0 : 1);
