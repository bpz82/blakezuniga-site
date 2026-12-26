// shared/zp-library-overlay.js — ONE owner of the master publisher's versioned overlay.
// The bundled library / index are read-only. ZP_MEMBERS['lib:edits'] holds {v:1,next,entries:[...]}; every publish
// (including Undo) appends an entry and never edits or removes an earlier one. With no effective entries the ORIGINAL
// library / index object is returned, so the bundled Ask vectors still match exactly.
import { ENV_NAMES } from './zp-pay-config.js';
import { BOOK_LINK_LIMITS, safeAmazon, safeCover } from './zp-book-links.js';

export const LIBRARY_EDIT_KEY = 'lib:edits';
export const LIBRARY_EDIT_LIMITS = Object.freeze({
  bodyBytes: 64 * 1024,
  titleChars: 240,
  authorChars: 240,
  textChars: 12000,
  fieldChars: 4000,
  urlChars: BOOK_LINK_LIMITS.urlMaxChars,
  idChars: 240,
  combineMax: 50,
});

const clone = (value) => JSON.parse(JSON.stringify(value));
const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const emptyLog = () => ({ v: 1, next: 1, entries: [] });
const kvOf = (env) => {
  const kv = env && env[ENV_NAMES.membersKv];
  return kv && typeof kv.get === 'function' && typeof kv.put === 'function' ? kv : null;
};
const problem = (status, message) => Object.assign(new Error(message), { status });

export async function readEditLog(env) {
  const kv = kvOf(env);
  if (!kv) return emptyLog();
  const raw = await kv.get(LIBRARY_EDIT_KEY);
  if (raw == null || raw === '') return emptyLog();
  let value;
  try { value = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { throw problem(503, 'invalid edit log'); }
  if (!value || value.v !== 1 || !Number.isInteger(value.next) || value.next < 1 || !Array.isArray(value.entries)
    || value.entries.some((entry, i) => !entry || entry.seq !== i + 1 || typeof entry.action !== 'string')) throw problem(503, 'invalid edit log');
  if (value.next !== value.entries.length + 1) throw problem(503, 'invalid edit log');
  return value;
}

function activeEntries(log) {
  const undone = new Set(log.entries.filter((entry) => entry.action === 'undo').map((entry) => entry.target));
  return log.entries.filter((entry) => entry.action !== 'undo' && !undone.has(entry.seq));
}

export function joinQuoteTexts(texts) {
  return texts.map(clean).filter(Boolean).reduce((out, text) => {
    if (!out) return text;
    const tight = /[-\u2010\u2011([{]$/.test(out) || /^[,.;:!?…)\]}]/.test(text);
    return out + (tight ? '' : ' ') + text;
  }, '');
}

const uniqueText = (values, separator) => [...new Set(values.map(clean).filter(Boolean))].join(separator);

function combinedNote(notes, id) {
  const note = { id, text: joinQuoteTexts(notes.map((note) => note.text)) };
  if (notes.some((note) => note.starred === true)) note.starred = true;
  const aside = uniqueText(notes.map((note) => note.aside), ' ');
  const attribution = uniqueText(notes.map((note) => note.attribution), '; ');
  if (aside) note.aside = aside;
  if (attribution) note.attribution = attribution;
  const sessions = notes.map((note) => note.session).filter((session) => session && typeof session === 'object');
  if (sessions.length) {
    const labels = [...new Set(sessions.map((session) => clean(session.label)).filter(Boolean))];
    note.session = { ...sessions[0], ...(labels.length ? { label: labels.join(' · ') } : {}) };
  }
  return note;
}

function applyLibraryEntry(library, entry) {
  if (entry.action === 'add-book') {
    library.books.push(clone(entry.book));
  } else if (entry.action === 'add-quote') {
    const book = library.books.find((book) => book.id === entry.bookId);
    if (book) book.notes.push(clone(entry.note));
  } else if (entry.action === 'combine') {
    const book = library.books.find((book) => book.id === entry.bookId);
    if (!book) return;
    const selected = new Set(entry.noteIds);
    const at = book.notes.findIndex((note) => selected.has(note.id));
    book.notes = book.notes.filter((note) => !selected.has(note.id));
    book.notes.splice(Math.max(0, at), 0, clone(entry.note));
  }
}

function applyIndexEntry(index, entry) {
  if (entry.action === 'add-book') {
    const { id, title, author } = entry.book;
    index.books.push({ id, title, author });
  } else if (entry.action === 'add-quote') {
    index.passages.push({ id: entry.note.id, bookId: entry.bookId, text: entry.note.text });
  } else if (entry.action === 'combine') {
    const selected = new Set(entry.noteIds);
    const at = index.passages.findIndex((passage) => passage.bookId === entry.bookId && selected.has(passage.id));
    index.passages = index.passages.filter((passage) => !(passage.bookId === entry.bookId && selected.has(passage.id)));
    index.passages.splice(Math.max(0, at), 0, { id: entry.note.id, bookId: entry.bookId, text: entry.note.text });
  }
}

export function applyLibraryOverlay(library, log) {
  const entries = activeEntries(log || emptyLog());
  if (!entries.length) return library;
  const out = clone(library);
  for (const entry of entries) applyLibraryEntry(out, entry);
  return out;
}

export function applyIndexOverlay(index, log) {
  const entries = activeEntries(log || emptyLog());
  if (!entries.length) return index;
  const out = clone(index);
  for (const entry of entries) applyIndexEntry(out, entry);
  return out;
}

export async function publishedLibrary(library, env) {
  return applyLibraryOverlay(library, await readEditLog(env));
}

export async function publishedIndex(index, env) {
  return applyIndexOverlay(index, await readEditLog(env));
}

function limited(input, key, max, required = false) {
  const value = clean(input && input[key]);
  if (required && !value) throw problem(400, `${key} required`);
  if (value.length > max) throw problem(400, `${key} too long`);
  return value;
}

function slug(title) {
  return title.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'book';
}

function uniqueId(base, used) {
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  return id;
}

function optionalUrl(input, key, sanitize) {
  const raw = limited(input, key, LIBRARY_EDIT_LIMITS.urlChars);
  if (!raw) return '';
  const value = sanitize(raw);
  if (!value) throw problem(400, `invalid ${key}`);
  return value;
}

function bookFor(library, id) {
  const book = library.books.find((book) => book.id === id);
  if (!book) throw problem(404, 'book not found');
  return book;
}

/** Validate and append one publish record. Throws {status:400|404|409|503}; no partial record is returned on failure. */
export async function publishEdit(env, baseLibrary, input) {
  const kv = kvOf(env);
  if (!kv) throw problem(503, 'durable KV required');
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw problem(400, 'invalid edit');
  const log = await readEditLog(env);
  const library = applyLibraryOverlay(baseLibrary, log);
  const seq = log.next;
  let entry;

  if (input.action === 'add-book') {
    const title = limited(input, 'title', LIBRARY_EDIT_LIMITS.titleChars, true);
    const author = limited(input, 'author', LIBRARY_EDIT_LIMITS.authorChars, true);
    const bookId = uniqueId(`${slug(title)}-master-${seq}`, new Set(library.books.map((book) => book.id)));
    const tocPage = library.books.reduce((max, book) => Number.isFinite(book.toc_page) ? Math.max(max, book.toc_page) : max, 0) + 1;
    const book = { id: bookId, title, author, toc_page: tocPage, notes: [] };
    const blurb = limited(input, 'blurb', LIBRARY_EDIT_LIMITS.fieldChars);
    const cover = optionalUrl(input, 'cover', safeCover);
    const amazon = optionalUrl(input, 'amazon', safeAmazon);
    if (blurb) book.blurb = blurb;
    if (cover) book.cover = cover;
    if (amazon) book.amazon = amazon;
    entry = { seq, action: input.action, bookId, book };
  } else if (input.action === 'add-quote') {
    const bookId = limited(input, 'bookId', LIBRARY_EDIT_LIMITS.idChars, true);
    const book = bookFor(library, bookId);
    const note = {
      id: uniqueId(`${bookId}-master-${seq}`, new Set(library.books.flatMap((item) => item.notes.map((note) => note.id)))),
      text: limited(input, 'text', LIBRARY_EDIT_LIMITS.textChars, true),
    };
    const attribution = limited(input, 'attribution', LIBRARY_EDIT_LIMITS.fieldChars);
    const aside = limited(input, 'aside', LIBRARY_EDIT_LIMITS.fieldChars);
    if (attribution) note.attribution = attribution;
    if (aside) note.aside = aside;
    if (input.starred === true) note.starred = true;
    if (!book.notes) book.notes = [];
    entry = { seq, action: input.action, bookId, note };
  } else if (input.action === 'combine') {
    const bookId = limited(input, 'bookId', LIBRARY_EDIT_LIMITS.idChars, true);
    const book = bookFor(library, bookId);
    if (!Array.isArray(input.noteIds) || input.noteIds.length < 2 || input.noteIds.length > LIBRARY_EDIT_LIMITS.combineMax
      || input.noteIds.some((id) => typeof id !== 'string' || !id) || new Set(input.noteIds).size !== input.noteIds.length) throw problem(400, 'select 2 or more quotes');
    const selected = new Set(input.noteIds);
    const notes = book.notes.filter((note) => selected.has(note.id));
    if (notes.length !== selected.size) throw problem(404, 'quote not found');
    const id = uniqueId(`${bookId}-combined-${seq}`, new Set(library.books.flatMap((item) => item.notes.map((note) => note.id))));
    entry = { seq, action: input.action, bookId, noteIds: notes.map((note) => note.id), note: combinedNote(notes, id) };
  } else if (input.action === 'undo') {
    const last = log.entries[log.entries.length - 1];
    if (!last || last.action === 'undo') throw problem(409, 'nothing to undo');
    entry = { seq, action: input.action, target: last.seq };
  } else {
    throw problem(400, 'unknown action');
  }

  entry.at = Date.now();
  const next = { v: 1, next: seq + 1, entries: [...log.entries, entry] };
  await kv.put(LIBRARY_EDIT_KEY, JSON.stringify(next));
  return { entry, log: next };
}
