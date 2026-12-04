#!/usr/bin/env node
// tools/build-zp-library.mjs <books.clean.json> <out.json> (t787u; t803u reshape) — builds the PRIVATE library the members' notes page browses.
// t803u (Blake t800u/t801u: the 58fa965 notebook UI is back as the members page): the payload is the shape that UI's own loader already accepts
// (zp-member/notes/app/zuniga-philosophy.js normalizeLibrary), so the page needs NO adapter:
//   {v:2, books:[{id, title, author, toc_page, blurb?, notes:[{id, text, starred?, aside?, attribution?, session?:{label}}]}]}
// Rules (no second copy of any):
//   - books on the ONE exclusion list (shared/zp-library-exclusions.js filterExcludedBooks) are dropped first;
//   - a note is what the "2346 highlights" figure counted: isQuoteNote (tools/build-zp-notes-index.mjs, the chat index's own predicate), so
//     the highlight count is unchanged. clean() is that file's whitespace cleaner. A book with no quote is left out. Book order = the source
//     order; each book's note order = the source order.
//   - WHICH of Blake's own text goes in (decision t803u, gated members only; Blake can flip any line): the per-book blurb ("Blake · on this book"),
//     and, on a quote, Blake's aside, the attribution, the starred flag and the notebook session label (the session header the UI shows).
//     NOT included: his journal notes (kind note with a session) - the chat's journal rule (tools/build-zp-notes-index.mjs) keeps them out
//     of the notes chat too - and source_line, images, heading_as_written. Every text field below is scanned by tools/stage-zp-chat-verify.mjs.
// The output is private: <stage>/zp-chat-data/notes-library.json (tools/stage-zp-chat-preview.sh), never under site/, never in git.
// Prints counts only, never the text.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { filterExcludedBooks } = await import(pathToFileURL(path.join(HERE, '..', 'shared', 'zp-library-exclusions.js')).href);
const { isQuoteNote, clean } = await import(pathToFileURL(path.join(HERE, 'build-zp-notes-index.mjs')).href);

export const LIBRARY_VERSION = 2;

// the fields a note / a book may carry; tools/stage-zp-chat-verify.mjs asserts the same lists (imported from here, one owner)
export const LIBRARY_NOTE_KEYS = Object.freeze(['id', 'text', 'starred', 'aside', 'attribution', 'session']);
export const LIBRARY_BOOK_KEYS = Object.freeze(['id', 'title', 'author', 'toc_page', 'blurb', 'notes']);

function buildNote(n) {
  const out = { id: String(n.id), text: clean(n.text) };
  if (n.starred === true) out.starred = true;
  if (typeof n.aside === 'string' && clean(n.aside)) out.aside = clean(n.aside);
  if (typeof n.attribution === 'string' && clean(n.attribution)) out.attribution = clean(n.attribution);
  const label = n.session && typeof n.session === 'object' && typeof n.session.label === 'string' ? clean(n.session.label) : '';
  if (label) out.session = { label };
  return out;
}

export function buildLibrary(source) {
  if (!source || !Array.isArray(source.books)) throw new Error('books file has no books array');
  const { kept, removed } = filterExcludedBooks(source.books);
  const books = [];
  kept.forEach((b, i) => {
    const own = (b.notes || []).filter(isQuoteNote);
    if (own.length === 0) return;   // a book with no highlight has nothing to browse (none in the real data today)
    const book = { id: String(b.id), title: clean(b.title), author: clean(b.author), toc_page: Number.isFinite(b.toc_page) ? b.toc_page : i + 1 };
    const blurb = typeof b.blurb === 'string' ? clean(b.blurb) : '';
    if (blurb) book.blurb = blurb;
    book.notes = own.map(buildNote);
    books.push(book);
  });
  return { library: { v: LIBRARY_VERSION, books }, removed };
}

async function main(argv) {
  const [src, out] = argv;
  if (!src || !out) { console.error('usage: build-zp-library.mjs <books.clean.json> <out.json>'); return 2; }
  const { library, removed } = buildLibrary(JSON.parse(fs.readFileSync(src, 'utf8')));
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(library));
  const quotes = library.books.reduce((n, b) => n + b.notes.length, 0);
  console.log(`zp library: books=${library.books.length} quotes=${quotes} blurbs=${library.books.filter((b) => b.blurb).length} excludedBooks=${removed.length}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e.message); process.exit(1); });
}
