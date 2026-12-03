#!/usr/bin/env node
// tools/build-zp-notes-index.mjs <books.clean.json> <out.json> (t721u)
// Builds the compact notes index the chat function imports: {v, books:[{id,title,author}], passages:[{id,bookId,text}]}.
// Included: quotes, and each book's blurb (role 'blurb', Blake's commentary on the book).
// Excluded by default: journal asides (kind 'note' with a session date). The flag is INDEX.includeJournal in
// shared/zp-chat-retrieval.js (one value, one file).
// The output is private. Default location: zp-chat-data/ (gitignored). Never commit it, never put it in site/.
// Prints counts only, never the text.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { INDEX } = await import(pathToFileURL(path.join(HERE, '..', 'shared', 'zp-chat-retrieval.js')).href);

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

export function buildIndex(source, cfg = INDEX) {
  if (!source || !Array.isArray(source.books)) throw new Error('books file has no books array');
  const books = [];
  const passages = [];
  const counts = { quotes: 0, blurbs: 0, notes: 0, journalExcluded: 0, passages: 0 };
  for (const b of source.books) {
    books.push({ id: String(b.id), title: clean(b.title), author: clean(b.author) });
    for (const n of b.notes || []) {
      const text = clean(n.text);
      if (!text) continue;
      const blurb = n.role === 'blurb';
      const journal = n.kind === 'note' && Boolean(n.session) && !blurb;
      if (journal && !cfg.includeJournal) { counts.journalExcluded++; continue; }
      if (!blurb && n.kind !== 'quote' && n.kind !== 'note') continue;
      if (blurb) counts.blurbs++; else if (n.kind === 'quote') counts.quotes++; else counts.notes++;
      passages.push({ id: String(n.id), bookId: String(b.id), text });
    }
  }
  counts.passages = passages.length;
  return { index: { v: 1, books, passages }, counts };
}

async function main(argv) {
  const [src, out] = argv;
  if (!src || !out) { console.error('usage: build-zp-notes-index.mjs <books.clean.json> <out.json>'); return 2; }
  const { index, counts } = buildIndex(JSON.parse(fs.readFileSync(src, 'utf8')));
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(index));
  console.log(`zp-chat index: books=${index.books.length} passages=${counts.passages} quotes=${counts.quotes} blurbs=${counts.blurbs} notes=${counts.notes} journalExcluded=${counts.journalExcluded}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e.message); process.exit(1); });
}
