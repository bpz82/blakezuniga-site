#!/usr/bin/env node
// tools/build-zp-notes-index.mjs <books.clean.json> <out.json> (t721u)
// Builds the compact notes index the chat function imports: {v, books:[{id,title,author}], passages:[{id,bookId,text}]}.
// Included: quotes, and each book's blurb (role 'blurb', Blake's commentary on the book).
// Excluded by default: journal asides (kind 'note' with a session date). The flag is INDEX.includeJournal in
// shared/zp-chat-retrieval.js (one value, one file).
// The output is private. Default location: zp-chat-data/ (gitignored). Never commit it, never put it in site/.
// t756u: books on the shared exclusion list (shared/zp-library-exclusions.js) are dropped before passages are built.
// Prints counts only, never the text.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { INDEX } = await import(pathToFileURL(path.join(HERE, '..', 'shared', 'zp-chat-retrieval.js')).href);
const { excludedRuleFor } = await import(pathToFileURL(path.join(HERE, '..', 'shared', 'zp-library-exclusions.js')).href);

export const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// t787u: THE quote predicate (the "2346 highlights" figure): a note of kind 'quote', not the book's blurb, with text left after cleaning.
// tools/build-zp-library.mjs imports it (the notes page's library), so the chat index and the library count the same notes.
export const isQuoteNote = (n) => Boolean(n) && n.kind === 'quote' && n.role !== 'blurb' && clean(n.text) !== '';

// The passages of ONE book (journal rule and kinds as before) + what they add to the counts.
function bookPassages(b, cfg) {
  const passages = [];
  const c = { quotes: 0, blurbs: 0, notes: 0, journalExcluded: 0 };
  for (const n of b.notes || []) {
    const text = clean(n.text);
    if (!text) continue;
    const blurb = n.role === 'blurb';
    const journal = n.kind === 'note' && Boolean(n.session) && !blurb;
    if (journal && !cfg.includeJournal) { c.journalExcluded++; continue; }
    if (!blurb && n.kind !== 'quote' && n.kind !== 'note') continue;
    if (blurb) c.blurbs++; else if (isQuoteNote(n)) c.quotes++; else c.notes++;
    passages.push({ id: String(n.id), bookId: String(b.id), text });
  }
  return { passages, c };
}

// t756u: books on the ONE exclusion list (shared/zp-library-exclusions.js) are dropped BEFORE any passage is built.
// counts.exclusion = {booksRemoved, notesRemoved, passagesRemoved, books:[{id,title,author,rule,notesRemoved,passagesRemoved}],
// kept:{books, notes, quotes}}; the other counts are those of the KEPT books only. Ids / titles / numbers only.
export function buildIndex(source, cfg = INDEX) {
  if (!source || !Array.isArray(source.books)) throw new Error('books file has no books array');
  const books = [];
  const passages = [];
  const counts = { quotes: 0, blurbs: 0, notes: 0, journalExcluded: 0, passages: 0 };
  const exclusion = { booksRemoved: 0, notesRemoved: 0, passagesRemoved: 0, books: [], kept: { books: 0, notes: 0, quotes: 0 } };
  for (const b of source.books) {
    const { passages: ps, c } = bookPassages(b, cfg);
    const rule = excludedRuleFor({ id: String(b.id), title: clean(b.title) });
    const notes = (b.notes || []).length;
    if (rule) {
      exclusion.booksRemoved++;
      exclusion.notesRemoved += notes;
      exclusion.passagesRemoved += ps.length;
      exclusion.books.push({ id: String(b.id), title: clean(b.title), author: clean(b.author), rule, notesRemoved: notes, passagesRemoved: ps.length });
      continue;
    }
    exclusion.kept.books++;
    exclusion.kept.notes += notes;
    exclusion.kept.quotes += (b.notes || []).filter((n) => n.kind === 'quote').length;
    books.push({ id: String(b.id), title: clean(b.title), author: clean(b.author) });
    counts.quotes += c.quotes; counts.blurbs += c.blurbs; counts.notes += c.notes; counts.journalExcluded += c.journalExcluded;
    passages.push(...ps);
  }
  counts.passages = passages.length;
  counts.exclusion = exclusion;
  return { index: { v: 1, books, passages }, counts };
}

export function exclusionReport(ex) {
  const lines = [`exclusions: booksRemoved=${ex.booksRemoved} notesRemoved=${ex.notesRemoved} passagesRemoved=${ex.passagesRemoved} kept books=${ex.kept.books} notes=${ex.kept.notes} quotes=${ex.kept.quotes}`];
  for (const x of ex.books) lines.push(`  excluded ${x.id} "${x.title}" rule=${x.rule} notes=${x.notesRemoved} passages=${x.passagesRemoved}`);
  return lines;
}

async function main(argv) {
  const [src, out] = argv;
  if (!src || !out) { console.error('usage: build-zp-notes-index.mjs <books.clean.json> <out.json>'); return 2; }
  const { index, counts } = buildIndex(JSON.parse(fs.readFileSync(src, 'utf8')));
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(index));
  console.log(`zp-chat index: books=${index.books.length} passages=${counts.passages} quotes=${counts.quotes} blurbs=${counts.blurbs} notes=${counts.notes} journalExcluded=${counts.journalExcluded}`);
  for (const l of exclusionReport(counts.exclusion)) console.log(l);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e.message); process.exit(1); });
}
