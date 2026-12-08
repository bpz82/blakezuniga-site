#!/usr/bin/env node
// proof-zp-book-headings-t884u (Blake pt884u, Dec 8 2026, option b; preview only). BEHAVIOUR proof, headless Chrome, phone 390x844, NO outside network
// (the worktree is served on 127.0.0.1; /api/zp-library is answered with the PRIVATE library data, read only; any other origin is aborted and FAILS).
// Blake: "Hide the 95 places/dates headings and show my 46 lines as normal note lines." The list is HEADINGS-LIST.md (t881u / t880u job folder):
//   Group A (95 places, dates, trips, repeated book names): not printed as headings any more
//   Group B (46 of his own note lines the import mistook for headings): printed as ordinary note lines (.zp-item), in their original position,
//   i.e. right before the first note that carries that label
// Every one of the 34 books is opened in the book view and its rendered list is compared, row by row, with the list built from the data + HEADINGS-LIST.md.
// Usage: node checks/proof-zp-book-headings-t884u.mjs [root [shotsDir]]   (env T884U_SHOTS also writes the before/after book view screenshots)
// Env: ZP_NOTES_LIBRARY (private data), ZP_HEADINGS_LIST (HEADINGS-LIST.md).   Exit 0 = PASS, 1 = FAIL, 2 = no browser.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadPlaywright, launchBrowser } from '../tools/zp-pw-launch.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || path.join(HERE, '..'));
const SHOTS = process.argv[3] || process.env.T884U_SHOTS || '';
const LIB_PATH = process.env.ZP_NOTES_LIBRARY || '/workspace/zp-chat-private/zp-test-site-stage-c/zp-chat-data/notes-library.json';
const LIST_PATH = process.env.ZP_HEADINGS_LIST || '/workspace/website/zp-prelaunch-fixes-t880u/HEADINGS-LIST.md';
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { PATHS } = await imp('shared/zp-pay-config.js');
const { SIGNIN_PATHS } = await imp('shared/zp-signin-paths.js');
const PAGE = '/zp-member/notes/';

let pass = 0;
const fails = [];
const row = (name, ok, detail = '') => { if (ok) { pass++; console.log(`PASS ${name}${detail ? '  [' + detail + ']' : ''}`); } else { fails.push(name); console.log(`FAIL ${name}${detail ? '  [' + detail + ']' : ''}`); } return !!ok; };
const guard = async (name, fn) => { try { return await fn(); } catch (e) { row(name, false, 'threw: ' + String((e && e.message) || e).split('\n')[0].slice(0, 200)); return null; } };
const info = (s) => console.log(`INFO ${s}`);

const PW = loadPlaywright();
if (!PW) { console.log('FAIL no playwright found'); process.exit(2); }

// ---------------------------------------------------------------- the data and the list (both read only)
const LIB = JSON.parse(fs.readFileSync(LIB_PATH, 'utf8'));
const books = Array.isArray(LIB) ? LIB : LIB.books;
const noteById = new Map();
for (const b of books) for (const n of b.notes) noteById.set(n.id, { book: b.id, note: n });
const md = fs.readFileSync(LIST_PATH, 'utf8');
const [mdA, mdB] = md.split('## Group B');
const parse = (t) => [...t.matchAll(/^- "(.*)" \(converted\/blake-notes\.txt:[^;]*; first note ([\w-]+)\)$/gm)].map((m) => ({ label: m[1], first: m[2] }));
const A = parse(mdA.split('## Group A')[1]);
const B = parse(mdB);
const aFirst = new Map(A.map((x) => [x.first, x.label]));
const bFirst = new Map(B.map((x) => [x.first, x.label]));

// the expected rendered list of one book: [{ kind: 'line' | 'note', text, id }]  (what the page must show, in order; blurb notes are not list rows)
function expectedRows(b) {
  const out = [];
  let last = null;
  for (const n of b.notes) {
    if (n.role === 'blurb') continue;
    const s = n.session && n.session.label;
    if (s && s !== last && bFirst.has(n.id)) out.push({ kind: 'line', text: bFirst.get(n.id), first: n.id });
    if (s) last = s;
    out.push({ kind: 'note', text: n.text, id: n.id });
  }
  return out;
}
// the headings the OLD page printed, for the numbers below (from the data, the same rule as the old renderer)
function oldHeadings(b) {
  const out = [];
  let last = null;
  for (const n of b.notes) {
    if (n.role === 'blurb') continue;
    const s = n.session && n.session.label;
    if (s && s !== last) out.push({ label: s, first: n.id });
    if (s) last = s;
  }
  return out;
}

// ---------------------------------------------------------------- the server
const state = { session: 200 };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const json = (r, status, body) => { r.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); r.end(JSON.stringify(body)); };
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  const p = decodeURIComponent(u.pathname);
  if (p === PATHS.library) return json(r, 200, LIB);
  if (p === SIGNIN_PATHS.password) return json(r, 200, { state: 'none' });
  if (p === '/api/zp-session') return state.session === 200 ? json(r, 200, { member: true, kind: 'member' }) : json(r, 401, { error: 'unauthorized' });
  if (p === '/api/zp-access') return json(r, 200, { ok: true, expiresAt: Date.now() + 86400000 });
  if (p.startsWith('/api/')) return json(r, 404, { error: 'not found' });
  const f = path.join(ROOT, p.endsWith('/') ? p + 'index.html' : p);
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((res) => srv.listen(0, '127.0.0.1', res));
const origin = `http://127.0.0.1:${srv.address().port}`;

const browser = await launchBrowser(PW);
const external = [];
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name) }); } };

try {
  // ---------- the list itself ----------
  row('HEADINGS-LIST.md: 95 Group A entries and 46 Group B entries, every "first note" id exists in the data', A.length === 95 && B.length === 46 && [...A, ...B].every((x) => noteById.has(x.first)), `A ${A.length}, B ${B.length}`);
  row('HEADINGS-LIST.md matches the data: each entry\'s text is exactly the session.label of its first note', [...A, ...B].every((x) => noteById.get(x.first) && noteById.get(x.first).note.session && noteById.get(x.first).note.session.label === x.label));
  const all = books.flatMap((b) => oldHeadings(b));
  row('the old page printed 141 headings in the data = the 95 + 46 of the list, nothing else', all.length === 141 && all.every((h) => aFirst.get(h.first) === h.label || bFirst.get(h.first) === h.label), `${all.length}`);

  await guard('book views', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.origin === origin) return r.continue(); external.push(u.origin); return r.abort(); });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String((e && e.message) || e)));
    await page.goto(origin + PAGE, { waitUntil: 'load' });
    await page.waitForSelector('.zp-nav button[data-view="books"]', { timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);

    // Feed first: it never printed headings and must not now
    const feedSession = await page.$$eval('.zp-session', (e) => e.length);
    row('Feed: no .zp-session heading (consistent with the books)', feedSession === 0, String(feedSession));

    await page.click('.zp-nav button[data-view="books"]');
    await page.waitForSelector('.zp-card[data-book]', { timeout: 15000 });

    let totalItems = 0, totalNotes = 0, totalInserted = 0, sessionHeadings = 0;
    const aProblems = [], bProblems = [], seqProblems = [], clsProblems = [];
    const bSeen = new Set(), aShown = [];
    for (const b of books) {
      await page.evaluate((id) => document.querySelector(`.zp-card[data-book="${id}"]`).click(), b.id);
      await page.waitForSelector('.zp-notes', { timeout: 15000 });
      const got = await page.$$eval('.zp-notes > li', (lis) => lis.map((li) => ({ cls: li.className, id: li.getAttribute('data-note-id') || '', text: (li.querySelector('.zp-text') || li).textContent, session: li.classList.contains('zp-session') })));
      const exp = expectedRows(b);
      const nNotes = b.notes.filter((n) => n.role !== 'blurb').length;
      const nIns = exp.length - nNotes;
      totalItems += got.filter((g) => !g.session).length; totalNotes += nNotes; totalInserted += nIns; sessionHeadings += got.filter((g) => g.session).length;
      // A: none of the 95 labels is a .zp-session heading (and none is shown as a line of its own either)
      for (const h of oldHeadings(b).filter((h) => aFirst.has(h.first))) {
        if (got.some((g) => g.session && g.text === h.label)) aProblems.push(`${b.id}: "${h.label}" still a heading`);
        const i = got.findIndex((g) => g.id === h.first);
        if (i > 0 && !got[i - 1].session && got[i - 1].id === h.first + '-line') aProblems.push(`${b.id}: "${h.label}" shown as a line`);
        aShown.push(h.first);
      }
      // B: every one of the 46 appears as a note line, not a heading, right before its first note, verbatim
      for (const h of oldHeadings(b).filter((h) => bFirst.has(h.first))) {
        const i = got.findIndex((g) => g.id === h.first);
        const prev = got[i - 1];
        if (i < 1 || !prev || prev.session || !/\bzp-item\b/.test(prev.cls) || prev.text !== h.label) bProblems.push(`${b.id}: "${h.label}" not right before ${h.first} (prev: ${prev ? prev.cls + ' ' + JSON.stringify(prev.text).slice(0, 40) : 'none'})`);
        else { bSeen.add(h.first); if (/zp-item--thumb/.test(prev.cls) || prev.cls !== got[i].cls) clsProblems.push(`${b.id}: line class "${prev.cls}" vs note "${got[i].cls}"`); }
      }
      // the whole rendered list = the expected list: same rows, same order, same words (no other text change)
      const gotSeq = got.filter((g) => !g.session).map((g) => g.text);
      const expSeq = exp.map((e) => e.text);
      if (gotSeq.length !== expSeq.length || gotSeq.some((t, i) => t !== expSeq[i])) {
        const i = gotSeq.findIndex((t, k) => t !== expSeq[k]);
        seqProblems.push(`${b.id}: ${gotSeq.length} rows vs ${expSeq.length} expected; first difference at ${i}: ${JSON.stringify(gotSeq[i]).slice(0, 50)} vs ${JSON.stringify(expSeq[i]).slice(0, 50)}`);
      }
      // the note rows keep their ids in order
      const gotIds = got.filter((g) => !g.session && !g.id.endsWith('-line')).map((g) => g.id);
      const expIds = exp.filter((e) => e.kind === 'note').map((e) => e.id);
      if (gotIds.join() !== expIds.join()) seqProblems.push(`${b.id}: note ids differ`);

      if (b.id === 'think-and-grow-rich') {
        await page.evaluate(() => document.querySelector('[data-note-id="think-and-grow-rich-n0106"]').scrollIntoView({ block: 'start' }));
        await page.waitForTimeout(150);
        await shot(page, SHOT_NAME('think-and-grow-rich-n0107'));
        await page.evaluate(() => document.querySelector('[data-note-id="think-and-grow-rich-n0129"]').scrollIntoView({ block: 'start' }));
        await page.waitForTimeout(150);
        await shot(page, SHOT_NAME('think-and-grow-rich-n0130'));
      }
      if (b.id === 'greenlights') {
        await page.evaluate(() => document.querySelector('[data-note-id="greenlights-n0006"]').scrollIntoView({ block: 'start' }));
        await page.waitForTimeout(150);
        await shot(page, SHOT_NAME('greenlights-top'));
        await page.evaluate(() => document.querySelector('[data-note-id="greenlights-n0055"]').scrollIntoView({ block: 'start' }));
        await page.waitForTimeout(150);
        await shot(page, SHOT_NAME('greenlights-n0056'));
      }
      await page.click('.zp-back');
      await page.waitForSelector('.zp-card[data-book]', { timeout: 15000 });
    }
    row('Group A: none of the 95 places/dates labels is a .zp-session heading, and none is shown as a note line (all 34 books opened)', aProblems.length === 0 && aShown.length === 95, aProblems.slice(0, 4).join(' | ') || `${aShown.length} checked`);
    row('no .zp-session element is printed in any of the 34 books (0 headings left)', sessionHeadings === 0, String(sessionHeadings));
    row('Group B: every one of the 46 lines appears as a note line (.zp-item, not .zp-session), verbatim, right before the first note that carries it', bProblems.length === 0 && bSeen.size === 46, bProblems.slice(0, 4).join(' | ') || `${bSeen.size} of 46`);
    row('Group B lines use the app\'s normal note card (same classes as the neighbouring note, no thumb)', clsProblems.length === 0 && bSeen.size === 46, clsProblems.slice(0, 3).join(' | '));
    row('rendered note lines = notes in the data + the B lines inserted', totalItems === totalNotes + totalInserted && totalNotes === 2346 && totalInserted === 46, `${totalItems} lines = ${totalNotes} notes + ${totalInserted} inserted`);
    row('no other text changes: in every book the rendered rows equal the data notes in order with the B lines in their places (same words, same order, same note ids)', seqProblems.length === 0, seqProblems.slice(0, 3).join(' | '));
    row('no page error while opening the 34 books', errors.length === 0, errors.slice(0, 2).join(' | '));
    info(`numbers: notes in the data ${totalNotes}; B lines inserted ${totalInserted}; rendered note lines ${totalItems}; headings printed ${sessionHeadings} (before: 141)`);
    await ctx.close();
  });
  row('no request left the machine (only 127.0.0.1 was contacted)', external.length === 0, [...new Set(external)].join(','));
} finally {
  await browser.close();
  srv.close();
}

function SHOT_NAME(s) { return `book-headings-${s}.png`; }
console.log(`\n${fails.length ? 'FAIL' : 'PASS'} proof-zp-book-headings-t884u: ${pass} passed, ${fails.length} failed`);
if (fails.length) { for (const f of fails) console.log('  - ' + f); process.exit(1); }
