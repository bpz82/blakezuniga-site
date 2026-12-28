#!/usr/bin/env node
// tools/zp-ask-suggest-verify.mjs — every curated Ask suggestion must retrieve >= 1 quotable note.
// Runs the chat's own OFFLINE retrieval path: guardReason -> hybridSearch (BM25 only here) -> isQuotable -> groupByBook.
// Coverage does not reject a question here, matching the request path; the offered-note count is the gate.
// Private index: ZP_CHAT_DATA_DIR/notes-index.json. Prints counts + book titles only, NEVER note text. Exit 1 on any 0.
// usage: node tools/zp-ask-suggest-verify.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const imp = (rel) => import(pathToFileURL(path.join(HERE, '..', rel)).href);
const { ZP_ASK } = await imp('shared/zp-ask-suggestions.js');
const { hasBlockedWord } = await imp('shared/zp-chat-suggest.js');
const { hybridSearch } = await imp('shared/zp-chat-retrieval.js');
const { guardReason } = await imp('shared/zp-chat-guard.js');
const { groupByBook } = await imp('shared/zp-chat-persona.js');
const { isQuotable } = await imp('shared/zp-chat-sources.js');

export const DEFAULT_DATA = '/workspace/website/preview-zp-light-chat-t727u/build-t640u/zp-chat-data-t780u';

export function loadIndex(dir = process.env.ZP_CHAT_DATA_DIR || DEFAULT_DATA) {
  const f = path.join(dir, 'notes-index.json');
  if (!fs.existsSync(f)) throw new Error(`no notes-index.json in ${dir} (set ZP_CHAT_DATA_DIR)`);
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

// -> { q, blocked, guard, covered, offered, books:[titles] }
export function verifyQuestion(index, q) {
  const row = { q, blocked: hasBlockedWord(q), guard: guardReason(q), covered: false, offered: 0, books: [] };
  if (row.guard) return row;
  const found = hybridSearch(index, q, {});
  row.covered = found.covered;
  const ordered = groupByBook(found.hits.filter(isQuotable));
  row.offered = ordered.length;
  row.books = [...new Set(ordered.map((hit) => hit.title))];
  return row;
}

export function verifyAll(index, questions = ZP_ASK.questions) {
  return questions.map((q) => verifyQuestion(index, q));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const index = loadIndex();
  const rows = verifyAll(index);
  let bad = 0;
  console.log(`retrieval: BM25 (hybridSearch without vectors; embeddings need Cloudflare) + isQuotable; index ${index.books.length} books / ${index.passages.length} notes`);
  for (const r of rows) {
    const ok = !r.blocked && !r.guard && r.offered >= 1;
    if (!ok) bad++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} quotable=${r.offered} books=${r.books.length} blocked=${r.blocked} guard=${r.guard || '-'} :: ${r.q} :: [${r.books.join(' | ')}]`);
  }
  console.log(`${rows.length - bad}/${rows.length} questions retrieve >= 1 quotable note`);
  process.exit(bad ? 1 : 0);
}
