#!/usr/bin/env node
// tools/build-zp-library.mjs <books.clean.json> <out.json> (t787u) — builds the PRIVATE library the members' notes page browses:
//   {v:1, books:[{id,title,author,count}], quotes:[{id,bookId,text}]}   (ids / text only: no source_line, blurb, images).
// Rules (no second copy of either):
//   - books on the ONE exclusion list (shared/zp-library-exclusions.js filterExcludedBooks) are dropped first;
//   - a quote is what the "2346 highlights" figure counted: isQuoteNote (tools/build-zp-notes-index.mjs, the chat index's own predicate);
//     clean() is that file's whitespace cleaner. A book with no quote is left out. Book order = the source order; each book's quote order = the source order.
// The output is private: <stage>/zp-chat-data/notes-library.json (tools/stage-zp-chat-preview.sh), never under site/, never in git.
// Prints counts only, never the text.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { filterExcludedBooks } = await import(pathToFileURL(path.join(HERE, '..', 'shared', 'zp-library-exclusions.js')).href);
const { isQuoteNote, clean } = await import(pathToFileURL(path.join(HERE, 'build-zp-notes-index.mjs')).href);

export const LIBRARY_VERSION = 1;

export function buildLibrary(source) {
  if (!source || !Array.isArray(source.books)) throw new Error('books file has no books array');
  const { kept, removed } = filterExcludedBooks(source.books);
  const books = [];
  const quotes = [];
  for (const b of kept) {
    const own = (b.notes || []).filter(isQuoteNote);
    if (own.length === 0) continue;   // a book with no highlight has nothing to browse (none in the real data today)
    books.push({ id: String(b.id), title: clean(b.title), author: clean(b.author), count: own.length });
    for (const n of own) quotes.push({ id: String(n.id), bookId: String(b.id), text: clean(n.text) });
  }
  return { library: { v: LIBRARY_VERSION, books, quotes }, removed };
}

async function main(argv) {
  const [src, out] = argv;
  if (!src || !out) { console.error('usage: build-zp-library.mjs <books.clean.json> <out.json>'); return 2; }
  const { library, removed } = buildLibrary(JSON.parse(fs.readFileSync(src, 'utf8')));
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(library));
  console.log(`zp library: books=${library.books.length} quotes=${library.quotes.length} excludedBooks=${removed.length}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e.message); process.exit(1); });
}
