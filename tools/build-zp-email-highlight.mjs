#!/usr/bin/env node
/*
 * tools/build-zp-email-highlight.mjs (pt880u, Blake Dec 8 2026). Dev tool, not deployed. Builds emails/img/zp-highlight-rockefeller@2x.png: a picture
 * of ONE real highlight for Email 1, rendered by headless Chrome from the members notes app's OWN highlight card (renderItem() and the CSS of
 * zp-member/notes/app/zuniga-philosophy.js: the .zp-item card at CSS line ~71, .zp-text ~78, .zp-credit-title / .zp-credit-author ~86). Real fonts
 * (Zuniga Mission woff2 from assets/fonts, Times New Roman), 2x device scale, never generated pixels. The words come from emails/zp-highlight.mjs and are
 * RE-VERIFIED against the library data on every run; a mismatch stops the build.
 *
 * Usage:  node tools/build-zp-email-highlight.mjs            verify the data, render, write the PNG
 *         node tools/build-zp-email-highlight.mjs --check    verify the data only (no browser)
 *         node tools/build-zp-email-highlight.mjs --out file.png   write somewhere else (shots)
 * Data:   env ZP_NOTES_LIBRARY, else /workspace/zp-chat-private/zp-test-site-stage-c/zp-chat-data/notes-library.json (private, never committed).
 * Exports cardHtml(h, { fontUrl }) so checks/proof-zp-prelaunch-t880u.mjs can open the very same card in a browser.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { HIGHLIGHT } from '../emails/zp-highlight.mjs';
import { CSS, renderItem, mergeMeta } from '../zp-member/notes/app/zuniga-philosophy.js';
import { themeFor, ZP_FONT } from '../shared/zp-theme.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const DEFAULT_DATA = '/workspace/zp-chat-private/zp-test-site-stage-c/zp-chat-data/notes-library.json';

// The card page. fontUrl replaces the app's own file:// font url (a served page passes '/assets/fonts/...'). The wrapper background is the EMAIL paper
// (shared/zp-theme.js) so the picture melts into the email; everything inside is the app's card untouched.
// pt883u (Blake Dec 8: "Add the book cover to the highlight"): the card is the app's FEED highlight card, renderItem(.., { credit: true, thumb: true }), which
// carries the small 2:3 book jacket bottom-right (renderFeedThumb + the .zp-feed-thumb CSS, nothing copied). The jacket path comes from the app's own
// books-meta.json (mergeMeta). coverUrl replaces the app's file:// jacket url for a served page (the proof); the build uses the file:// one.
export function cardHtml(h = HIGHLIGHT, { fontUrl, text, coverUrl } = {}) {
  const css = CSS.replace(/url\("[^"]*ZunigaMission[^"]*"\)/, `url("${fontUrl}")`);
  const paper = themeFor('email').color.paper;
  const book = { id: h.bookId, title: h.title, author: h.author };
  mergeMeta({ books: [book] }, JSON.parse(fs.readFileSync(path.join(ROOT, 'zp-member/notes/app/data/books-meta.json'), 'utf8')));
  const note = { id: h.noteId, text, kind: 'quote', starred: false };
  let card = renderItem(book, note, { credit: true, thumb: true });
  if (coverUrl) card = card.replace(/(<img class="zp-feed-thumb-img" src=")[^"]*(")/, `$1${coverUrl}$2`);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>highlight</title><style>${css}
html,body{margin:0;padding:0;background:${paper}}
.zp{background:transparent;min-height:0;width:${h.width}px}
.zp-list{list-style:none;margin:0;padding:0}
.zp-text{text-wrap:pretty}
</style></head><body><div class="zp" id="zp-card"><ul class="zp-list">${card}</ul></div></body></html>`;
}

export function verifyAgainstData(dataPath) {
  const lib = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  const books = Array.isArray(lib) ? lib : lib.books;
  const book = books.find((b) => b.id === HIGHLIGHT.bookId);
  const note = book && (book.notes || []).find((n) => n.id === HIGHLIGHT.noteId);
  const problems = [];
  if (!book) problems.push('book id not found');
  if (book && book.title !== HIGHLIGHT.title) problems.push('title differs');
  if (book && book.author !== HIGHLIGHT.author) problems.push('author differs');
  if (!note) problems.push('note id not found');
  return { ok: problems.length === 0, problems, text: note ? note.text : '', total: books.reduce((n, b) => n + (b.notes || []).length, 0), books: books.length };
}

async function main() {
  const argv = process.argv.slice(2);
  const data = process.env.ZP_NOTES_LIBRARY || DEFAULT_DATA;
  const v = verifyAgainstData(data);
  console.log(`data: ${v.books} books, ${v.total} notes; highlight ${v.ok ? 'found in the data (text read from it)' : 'MISMATCH: ' + v.problems.join(', ')}`);
  if (!v.ok) process.exit(1);
  if (argv.includes('--check')) return;
  const outArg = argv.indexOf('--out');
  const out = outArg >= 0 ? path.resolve(argv[outArg + 1]) : path.join(ROOT, HIGHLIGHT.path);
  const { loadPlaywright, launchBrowser } = await import('./zp-pw-launch.mjs');
  const PW = loadPlaywright();
  if (!PW) { console.error('no playwright found'); process.exit(2); }
  const fontFile = pathToFileURL(path.join(ROOT, ZP_FONT.titleFile)).href;
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zp-hl-')), 'card.html');
  fs.writeFileSync(tmp, cardHtml(HIGHLIGHT, { fontUrl: fontFile, text: v.text }));
  const browser = await launchBrowser(PW);
  try {
    const ctx = await browser.newContext({ viewport: { width: HIGHLIGHT.width, height: 400 }, deviceScaleFactor: HIGHLIGHT.scale });
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
    const box = await page.$eval('#zp-card', (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await page.screenshot({ path: out, clip: { x: 0, y: 0, width: HIGHLIGHT.width, height: Math.ceil(box.height) }, omitBackground: false });
    await ctx.close();
  } finally {
    await browser.close();
  }
  const b = fs.readFileSync(out);
  console.log(`wrote ${path.relative(ROOT, out)}: ${b.readUInt32BE(16)}x${b.readUInt32BE(20)} px, ${Math.round(b.length / 1024)} KB`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
