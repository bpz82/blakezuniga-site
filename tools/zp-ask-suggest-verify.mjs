#!/usr/bin/env node
// tools/zp-ask-suggest-verify.mjs (t807u) — every curated Ask suggestion (shared/zp-ask-suggestions.js) must return >= 1 REAL quote.
// Runs the chat function's own OFFLINE path with the real code: guardReason -> hybridSearch (BM25 only here: embeddings need Cloudflare) -> covered ->
// isQuotable -> groupByBook -> fallbackPicks -> resolvePicks -> completePicks (the deterministic fill that answers when no model is called).
// This is the same pick path the function uses when the model's output is unusable; with a model the picks differ but the offered notes are the same.
// Private index: ZP_CHAT_DATA_DIR/notes-index.json (default: the t780u data dir). Prints counts + book titles only, NEVER quote text. Exit 1 on any 0.
// usage: node tools/zp-ask-suggest-verify.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const imp = (rel) => import(pathToFileURL(path.join(HERE, '..', rel)).href);
const { ZP_ASK } = await imp('shared/zp-ask-suggestions.js');
const { hasBlockedWord } = await imp('shared/zp-chat-suggest.js');
const { hybridSearch, topicStems } = await imp('shared/zp-chat-retrieval.js');
const { guardReason } = await imp('shared/zp-chat-guard.js');
const { groupByBook } = await imp('shared/zp-chat-persona.js');
const { isQuotable, fallbackPicks, resolvePicks, completePicks } = await imp('shared/zp-chat-sources.js');

export const DEFAULT_DATA = '/workspace/website/preview-zp-light-chat-t727u/build-t640u/zp-chat-data-t780u';

export function loadIndex(dir = process.env.ZP_CHAT_DATA_DIR || DEFAULT_DATA) {
  const f = path.join(dir, 'notes-index.json');
  if (!fs.existsSync(f)) throw new Error(`no notes-index.json in ${dir} (set ZP_CHAT_DATA_DIR)`);
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

// -> { q, blocked, guard, covered, offered, quotes, books:[titles] }
export function verifyQuestion(index, q) {
  const row = { q, blocked: hasBlockedWord(q), guard: guardReason(q), covered: false, offered: 0, quotes: 0, books: [] };
  if (row.guard) return row;
  const found = hybridSearch(index, q, {});
  row.covered = found.covered;
  if (!found.covered) return row;
  const ranked = found.hits.filter(isQuotable);
  const ordered = groupByBook(ranked);
  row.offered = ordered.length;
  const topic = topicStems(index, q);
  const first = resolvePicks(fallbackPicks(ranked, ordered, q, topic), ordered, { topic });
  const done = completePicks(first.picks, ordered, { topic });
  row.quotes = done.picks.length;
  row.books = [...new Set(done.picks.map((p) => p.hit.title))];
  return row;
}

export function verifyAll(index, questions = ZP_ASK.questions) {
  return questions.map((q) => verifyQuestion(index, q));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const index = loadIndex();
  const rows = verifyAll(index);
  let bad = 0;
  console.log(`retrieval: BM25 (hybridSearch without vectors; embeddings need Cloudflare) + extractive pick path; index ${index.books.length} books / ${index.passages.length} notes`);
  for (const r of rows) {
    const ok = !r.blocked && !r.guard && r.quotes >= 1;
    if (!ok) bad++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} quotes=${r.quotes} offered=${r.offered} books=${r.books.length} blocked=${r.blocked} guard=${r.guard || '-'} :: ${r.q} :: [${r.books.join(' | ')}]`);
  }
  console.log(`${rows.length - bad}/${rows.length} questions return >= 1 quote`);
  process.exit(bad ? 1 : 0);
}
