// shared/zp-library-overlay.js — ONE owner of the master publisher's versioned overlay.
// The bundled library / index are read-only. ZP_MEMBERS['lib:edits'] holds {v:1,next,entries:[...]}; every publish
// (including Undo) appends an entry and never edits or removes an earlier one. With no effective entries the ORIGINAL
// library / index object and bundled vectors are returned, so Ask keeps its exact original inputs.
import { ENV_NAMES } from './zp-pay-config.js';
import { BOOK_LINK_LIMITS, safeAmazon, safeCover } from './zp-book-links.js';
import { EMBED, embedTexts, packVectors, base64FromBytes, bytesFromBase64, unpackVectors, idsHash } from './zp-chat-embed.js';
import { SESSION_LABEL_SEPARATOR, sessionLabel, sessionLineCarrierId, sessionLineId, sessionLineText } from './zp-session-lines.js';
import { joinQuoteLines } from './zp-quote-lines.js';

export { joinQuoteLines };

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
  batchMax: EMBED.batch,
});

const clone = (value) => JSON.parse(JSON.stringify(value));
const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const cleanAside = (value) => String(value ?? '').replace(/\r\n?/g, '\n').trim();
const emptyLog = () => ({ v: 1, next: 1, entries: [] });
const kvOf = (env) => {
  const kv = env && env[ENV_NAMES.membersKv];
  return kv && typeof kv.get === 'function' && typeof kv.put === 'function' ? kv : null;
};
const problem = (status, message) => Object.assign(new Error(message), { status });

export async function readEditLog(env, key = LIBRARY_EDIT_KEY) {
  const kv = kvOf(env);
  if (!kv) return emptyLog();
  const raw = await kv.get(key);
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

function combinedNote(notes, id, text) {
  const note = { id, text };
  if (notes.some((note) => note.starred === true)) note.starred = true;
  const aside = [...new Set(notes.map((note) => cleanAside(note.aside)).filter(Boolean))].join('\n');
  const attribution = uniqueText(notes.map((note) => note.attribution), '; ');
  if (aside) note.aside = aside;
  if (attribution) note.attribution = attribution;
  const sessions = notes.map((note) => note.session).filter((session) => session && typeof session === 'object');
  if (sessions.length) {
    const labels = [...new Set(sessions.map((session) => clean(session.label)).filter(Boolean))];
    note.session = { ...sessions[0], ...(labels.length ? { label: labels.join(SESSION_LABEL_SEPARATOR) } : {}) };
  }
  return note;
}

function applyLibraryEntry(library, entry) {
  if (entry.action === 'add-book') {
    library.books.push(clone(entry.book));
  } else if (entry.action === 'edit_book') {
    const book = library.books.find((book) => book.id === entry.bookId);
    if (!book) return;
    book.title = entry.title;
    book.author = entry.author;
    for (const key of ['blurb', 'cover', 'amazon']) {
      if (entry[key]) book[key] = entry[key];
      else delete book[key];
      if (key !== 'blurb') book[`${key}Edited`] = true;
    }
  } else if (entry.action === 'delete_book') {
    library.books = library.books.filter((book) => book.id !== entry.bookId);
  } else if (entry.action === 'add-quote') {
    const book = library.books.find((book) => book.id === entry.bookId);
    if (book) book.notes.push(clone(entry.note));
  } else if (entry.action === 'add_quotes') {
    const book = library.books.find((book) => book.id === entry.bookId);
    if (book) book.notes.push(...entry.notes.map(clone));
  } else if (entry.action === 'edit_quote') {
    const book = library.books.find((book) => book.id === entry.bookId);
    if (!book) return;
    const at = book.notes.findIndex((note) => note.id === entry.noteId);
    if (at >= 0) book.notes.splice(at, 1, clone(entry.note));
  } else if (entry.action === 'edit_quote_aside') {
    const note = library.books.find((book) => book.id === entry.bookId)?.notes.find((note) => note.id === entry.noteId);
    if (note) {
      if (entry.aside) note.aside = entry.aside;
      else delete note.aside;
    }
  } else if (entry.action === 'edit_quote_starred') {
    const note = library.books.find((book) => book.id === entry.bookId)?.notes.find((note) => note.id === entry.noteId);
    if (note) {
      if (entry.starred) note.starred = true;
      else delete note.starred;
    }
  } else if (entry.action === 'edit_session_line') {
    const book = library.books.find((book) => book.id === entry.bookId);
    const note = book && book.notes.find((note) => note.id === entry.noteId);
    if (note) note.sessionLine = entry.text;
  } else if (entry.action === 'delete_quote') {
    const book = library.books.find((book) => book.id === entry.bookId);
    if (!book) return;
    if (entry.sessionLine === true) {
      const note = book.notes.find((note) => note.id === entry.noteId);
      if (note) note.sessionLine = '';
    } else {
      book.notes = book.notes.filter((note) => note.id !== entry.noteId);
    }
  } else if (entry.action === 'combine' || entry.action === 'combine_quotes') {
    const book = library.books.find((book) => book.id === entry.bookId);
    if (!book) return;
    const selected = new Set(entry.noteIds);
    const carriers = new Set((entry.sessionLineIds || []).map(sessionLineCarrierId));
    const at = book.notes.findIndex((note) => selected.has(note.id) || carriers.has(note.id));
    book.notes = book.notes.filter((note) => !selected.has(note.id));
    book.notes.splice(Math.max(0, at), 0, clone(entry.note));
    for (const note of book.notes) if (carriers.has(note.id)) note.sessionLine = '';
  }
}

function applyIndexEntry(index, entry) {
  if (entry.action === 'add-book') {
    const { id, title, author } = entry.book;
    index.books.push({ id, title, author });
  } else if (entry.action === 'edit_book') {
    const book = index.books.find((book) => book.id === entry.bookId);
    if (book) { book.title = entry.title; book.author = entry.author; }
  } else if (entry.action === 'delete_book') {
    index.books = index.books.filter((book) => book.id !== entry.bookId);
    index.passages = index.passages.filter((passage) => passage.bookId !== entry.bookId);
  } else if (entry.action === 'add-quote') {
    index.passages.push({ id: entry.note.id, bookId: entry.bookId, text: entry.note.text });
  } else if (entry.action === 'add_quotes') {
    for (const note of entry.notes) index.passages.push({ id: note.id, bookId: entry.bookId, text: note.text });
  } else if (entry.action === 'edit_quote') {
    const at = index.passages.findIndex((passage) => passage.bookId === entry.bookId && passage.id === entry.noteId);
    if (at >= 0) index.passages.splice(at, 1, { ...index.passages[at], text: entry.note.text });
  } else if (entry.action === 'delete_quote') {
    if (entry.sessionLine !== true) index.passages = index.passages.filter((passage) => !(passage.bookId === entry.bookId && passage.id === entry.noteId));
  } else if (entry.action === 'combine' || entry.action === 'combine_quotes') {
    const selected = new Set(entry.noteIds);
    const anchors = new Set([...selected, ...(entry.sessionLineIds || []).map(sessionLineCarrierId)]);
    const at = index.passages.findIndex((passage) => passage.bookId === entry.bookId && anchors.has(passage.id));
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

// Align Ask's packed vectors with the same overlaid passage order. Bundled rows are copied verbatim; each publish entry
// carries packed vector data for its added / edited note(s). A missing/failed embedding becomes a zero row: invisible to cosine, still in BM25.
export function applyRetrievalOverlay(index, vectors, log) {
  const entries = activeEntries(log || emptyLog());
  if (!entries.length) return { index, vectors };
  const outIndex = applyIndexOverlay(index, log);
  const before = index.passages || [];
  const after = outIndex.passages || [];
  const beforeIds = new Set(before.map((p) => p.id));
  const replacesVector = entries.some((entry) => (entry.note ? [entry.note] : entry.notes || []).some((note) => beforeIds.has(note.id)));
  if (!vectors || (!replacesVector && before.length === after.length && before.every((p, i) => p.id === after[i].id))) return { index: outIndex, vectors };
  const canMerge = Number.isInteger(vectors.dims) && vectors.dims > 0 && vectors.count === before.length
    && vectors.idsHash === idsHash(before.map((p) => p.id)) && vectors.data?.length === before.length * vectors.dims
    && vectors.scales?.length === before.length && vectors.invNorms?.length === before.length;
  if (!canMerge) return { index: outIndex, vectors };

  // Only ACTIVE entries supply overlay vectors. A null row intentionally zeroes an edited passage when embedding failed;
  // an undone edit therefore reveals the prior entry's vector (or the original bundled row), never a stale future value.
  const added = new Map();
  const remember = (id, encoded) => {
    const packed = typeof encoded === 'string' ? unpackVectors(bytesFromBase64(encoded)) : null;
    added.set(id, packed && packed.count === 1 && packed.dims === vectors.dims && packed.idsHash === idsHash([id]) ? packed : null);
  };
  for (const entry of entries) {
    if (entry.note) remember(entry.note.id, entry.noteVector);
    if (Array.isArray(entry.notes)) entry.notes.forEach((note, i) => remember(note.id, entry.noteVectors && entry.noteVectors[i]));
  }
  const merged = {
    version: vectors.version,
    dims: vectors.dims,
    count: after.length,
    idsHash: idsHash(after.map((p) => p.id)),
    data: new Int8Array(after.length * vectors.dims),
    scales: new Float32Array(after.length),
    invNorms: new Float32Array(after.length),
  };
  const bundledRows = new Map(before.map((p, i) => [p.id, i]));
  const copyRow = (source, from, to) => {
    merged.data.set(source.data.subarray(from * merged.dims, (from + 1) * merged.dims), to * merged.dims);
    merged.scales[to] = source.scales[from];
    merged.invNorms[to] = source.invNorms[from];
  };
  after.forEach((passage, i) => {
    if (added.has(passage.id)) {
      const overlay = added.get(passage.id);
      if (overlay) copyRow(overlay, 0, i);
    } else if (bundledRows.has(passage.id)) copyRow(vectors, bundledRows.get(passage.id), i);
  });
  return { index: outIndex, vectors: merged };
}

export async function publishedLibrary(library, env) {
  return applyLibraryOverlay(library, await readEditLog(env));
}

export async function publishedIndex(index, env) {
  return applyIndexOverlay(index, await readEditLog(env));
}

export async function publishedRetrieval(index, vectors, env) {
  return applyRetrievalOverlay(index, vectors, await readEditLog(env));
}

function limited(input, key, max, required = false) {
  const value = clean(input && input[key]);
  if (required && !value) throw problem(400, `${key} required`);
  if (value.length > max) throw problem(400, `${key} too long`);
  return value;
}

function limitedAside(input) {
  const value = cleanAside(input && input.aside);
  if (value.length > LIBRARY_EDIT_LIMITS.fieldChars) throw problem(400, 'aside too long');
  return value;
}

// v2 editing/formatting is deliberately lossless. Validation uses trim() only to reject an empty quote;
// session lines may intentionally be blank to suppress the generated card. Stored strings keep every space, tab and line break exactly.
function exactText(input, key = 'text', allowBlank = false) {
  const value = input && input[key];
  if (typeof value !== 'string' || (!allowBlank && !value.trim())) throw problem(400, `${key} required`);
  if (value.length > LIBRARY_EDIT_LIMITS.textChars) throw problem(400, `${key} too long`);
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

// Publish must survive a missing, failing, or malformed AI response. The next request supplies a zero row for each note.
async function embedEntry(env, entry) {
  const notes = entry.note ? [entry.note] : Array.isArray(entry.notes) ? entry.notes : [];
  if (!notes.length || !EMBED.enabled) return;
  try {
    const vectors = await embedTexts(env, notes.map((note) => note.text.slice(0, EMBED.maxTextChars)));
    const packed = notes.map((note, i) => base64FromBytes(packVectors([vectors[i]], { ids: [note.id] })));
    if (entry.note) entry.noteVector = packed[0];
    else entry.noteVectors = packed;
  } catch (_) { /* BM25 remains available; all bundled vectors stay usable. */ }
}

// The public and private endpoints share one receipt shape; raw log entries and vectors never leave the server.
export function editReceipt(entry) {
  return {
    ok: true,
    seq: entry.seq,
    action: entry.action,
    ...(entry.bookId ? { bookId: entry.bookId } : {}),
    ...(entry.note ? { noteId: entry.note.id } : {}),
    ...(entry.notes ? { noteIds: entry.notes.map((note) => note.id) } : {}),
    ...(entry.target ? { target: entry.target } : {}),
  };
}

/** Validate and append one publish record. Throws {status:400|404|409|503}; no partial record is returned on failure. */
export async function publishEdit(env, baseLibrary, input, options = {}) {
  const kv = kvOf(env);
  if (!kv) throw problem(503, 'durable KV required');
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw problem(400, 'invalid edit');
  const key = typeof options.key === 'string' && options.key ? options.key : LIBRARY_EDIT_KEY;
  const privateScope = options.private === true;
  const log = await readEditLog(env, key);
  const library = applyLibraryOverlay(baseLibrary, log);
  const seq = log.next;
  const scopedBook = (id) => {
    const book = bookFor(library, id);
    if (privateScope ? book.private !== true : book.private === true) throw problem(404, 'book not found');
    return book;
  };
  let entry;

  if (input.action === 'add-book') {
    const title = limited(input, 'title', LIBRARY_EDIT_LIMITS.titleChars, true);
    const author = limited(input, 'author', LIBRARY_EDIT_LIMITS.authorChars, true);
    const bookId = privateScope
      ? uniqueId(`${slug(title).slice(0, 40)}-p-${seq}`, new Set(library.books.map((book) => book.id)))
      : uniqueId(`${slug(title)}-master-${seq}`, new Set(library.books.map((book) => book.id)));
    const tocPage = library.books.reduce((max, book) => Number.isFinite(book.toc_page) ? Math.max(max, book.toc_page) : max, 0) + 1;
    const book = { id: bookId, title, author, toc_page: tocPage, notes: [], ...(privateScope ? { private: true } : {}) };
    const blurb = limited(input, 'blurb', LIBRARY_EDIT_LIMITS.fieldChars);
    const cover = optionalUrl(input, 'cover', safeCover);
    const amazon = optionalUrl(input, 'amazon', safeAmazon);
    if (blurb) book.blurb = blurb;
    if (cover) book.cover = cover;
    if (amazon) book.amazon = amazon;
    entry = { seq, action: input.action, bookId, book };
  } else if (input.action === 'edit_book') {
    const bookId = limited(input, 'bookId', LIBRARY_EDIT_LIMITS.idChars, true);
    scopedBook(bookId);
    entry = {
      seq, action: input.action, bookId,
      title: limited(input, 'title', LIBRARY_EDIT_LIMITS.titleChars, true),
      author: limited(input, 'author', LIBRARY_EDIT_LIMITS.authorChars, true),
      blurb: limited(input, 'blurb', LIBRARY_EDIT_LIMITS.fieldChars),
      cover: optionalUrl(input, 'cover', safeCover),
      amazon: optionalUrl(input, 'amazon', safeAmazon),
    };
  } else if (privateScope && input.action === 'delete_book') {
    const bookId = limited(input, 'bookId', LIBRARY_EDIT_LIMITS.idChars, true);
    scopedBook(bookId);
    entry = { seq, action: input.action, bookId };
  } else if (input.action === 'add-quote') {
    const bookId = limited(input, 'bookId', LIBRARY_EDIT_LIMITS.idChars, true);
    const book = scopedBook(bookId);
    const note = {
      id: uniqueId(privateScope ? `${bookId}-q-${seq}` : `${bookId}-master-${seq}`, new Set(library.books.flatMap((item) => item.notes.map((note) => note.id)))),
      text: limited(input, 'text', LIBRARY_EDIT_LIMITS.textChars, true),
    };
    const attribution = limited(input, 'attribution', LIBRARY_EDIT_LIMITS.fieldChars);
    const aside = limitedAside(input);
    if (attribution) note.attribution = attribution;
    if (aside) note.aside = aside;
    if (input.starred === true) note.starred = true;
    if (!book.notes) book.notes = [];
    entry = { seq, action: input.action, bookId, note };
  } else if (input.action === 'add_quotes') {
    const bookId = limited(input, 'bookId', LIBRARY_EDIT_LIMITS.idChars, true);
    const book = scopedBook(bookId);
    if (!Array.isArray(input.texts) || input.texts.length < 1 || input.texts.length > LIBRARY_EDIT_LIMITS.batchMax) throw problem(400, 'select 1 or more quotes');
    const used = new Set(library.books.flatMap((item) => item.notes.map((note) => note.id)));
    const notes = input.texts.map((text) => {
      const id = uniqueId(privateScope ? `${bookId}-q-${seq}` : `${bookId}-master-${seq}`, used);
      used.add(id);
      const note = { id, text: exactText({ text }) };
      if (input.starred === true) note.starred = true;
      return note;
    });
    if (!book.notes) book.notes = [];
    entry = { seq, action: input.action, bookId, notes };
  } else if (input.action === 'edit_quote') {
    const bookId = limited(input, 'bookId', LIBRARY_EDIT_LIMITS.idChars, true);
    const noteId = limited(input, 'noteId', LIBRARY_EDIT_LIMITS.idChars, true);
    const book = scopedBook(bookId);
    const original = book.notes.find((note) => note.id === noteId);
    if (!original) throw problem(404, 'quote not found');
    const note = { ...clone(original), text: exactText(input) };
    entry = { seq, action: input.action, bookId, noteId, note };
  } else if (input.action === 'edit_quote_aside') {
    const bookId = limited(input, 'bookId', LIBRARY_EDIT_LIMITS.idChars, true);
    const noteId = limited(input, 'noteId', LIBRARY_EDIT_LIMITS.idChars, true);
    const book = scopedBook(bookId);
    const original = book.notes.find((note) => note.id === noteId);
    if (!original) throw problem(404, 'quote not found');
    entry = { seq, action: input.action, bookId, noteId, aside: limitedAside(input) };
  } else if (input.action === 'edit_quote_starred') {
    const bookId = limited(input, 'bookId', LIBRARY_EDIT_LIMITS.idChars, true);
    const noteId = limited(input, 'noteId', LIBRARY_EDIT_LIMITS.idChars, true);
    if (typeof input.starred !== 'boolean') throw problem(400, 'starred must be boolean');
    const book = scopedBook(bookId);
    const original = book.notes.find((note) => note.id === noteId);
    if (!original) throw problem(404, 'quote not found');
    entry = { seq, action: input.action, bookId, noteId, starred: input.starred };
  } else if (input.action === 'edit_session_line') {
    const bookId = limited(input, 'bookId', LIBRARY_EDIT_LIMITS.idChars, true);
    const noteId = limited(input, 'noteId', LIBRARY_EDIT_LIMITS.idChars, true);
    const book = scopedBook(bookId);
    const original = book.notes.find((note) => note.id === noteId);
    if (!original || !sessionLabel(original.session)) throw problem(404, 'session line not found');
    entry = { seq, action: input.action, bookId, noteId, text: exactText(input, 'text', true) };
  } else if (input.action === 'delete_quote') {
    const bookId = limited(input, 'bookId', LIBRARY_EDIT_LIMITS.idChars, true);
    const noteId = limited(input, 'noteId', LIBRARY_EDIT_LIMITS.idChars, true);
    if (input.sessionLine !== undefined && typeof input.sessionLine !== 'boolean') throw problem(400, 'invalid sessionLine');
    const book = scopedBook(bookId);
    const original = book.notes.find((note) => note.id === noteId);
    if (!original) throw problem(404, 'quote not found');
    if (input.sessionLine === true && (!sessionLabel(original.session) || !sessionLineText(original).trim())) throw problem(404, 'session line not found');
    entry = { seq, action: input.action, bookId, noteId, ...(input.sessionLine === true ? { sessionLine: true } : {}) };
  } else if (input.action === 'combine' || input.action === 'combine_quotes') {
    const bookId = limited(input, 'bookId', LIBRARY_EDIT_LIMITS.idChars, true);
    const book = scopedBook(bookId);
    const minimum = input.action === 'combine_quotes' ? 1 : 2;
    const noteIds = input.noteIds;
    const lineIds = input.sessionLineIds === undefined ? [] : input.sessionLineIds;
    if (!Array.isArray(noteIds) || !Array.isArray(lineIds) || noteIds.length + lineIds.length < minimum || noteIds.length + lineIds.length > LIBRARY_EDIT_LIMITS.combineMax
      || noteIds.some((id) => typeof id !== 'string' || !id) || lineIds.some((id) => typeof id !== 'string' || !id)
      || new Set(noteIds).size !== noteIds.length || new Set(lineIds).size !== lineIds.length) throw problem(400, `select ${minimum} or more quotes`);
    const selected = new Set(noteIds);
    const selectedLines = new Set(lineIds);
    const items = [];
    for (const note of book.notes) {
      const lineId = sessionLineId(note.id);
      if (selectedLines.has(lineId)) {
        const text = sessionLineText(note);
        if (!sessionLabel(note.session) || !text.trim()) throw problem(404, 'session line not found');
        items.push({ id: lineId, note, text, sessionLine: true });
      }
      if (selected.has(note.id)) items.push({ id: note.id, note, text: note.text, sessionLine: false });
    }
    if (items.filter((item) => !item.sessionLine).length !== noteIds.length || items.filter((item) => item.sessionLine).length !== lineIds.length) throw problem(404, 'quote not found');
    const id = uniqueId(privateScope ? `${bookId}-c-${seq}` : `${bookId}-combined-${seq}`, new Set(library.books.flatMap((item) => item.notes.map((note) => note.id))));
    const formattedText = input.action === 'combine_quotes' && Object.prototype.hasOwnProperty.call(input, 'text') ? exactText(input) : undefined;
    const sourceNotes = [...new Map(items.map((item) => [item.note.id, item.note])).values()];
    const joinedText = input.action === 'combine_quotes' ? joinQuoteLines(items.map((item) => item.text)) : joinQuoteTexts(items.map((item) => item.text));
    const note = combinedNote(sourceNotes, id, formattedText === undefined ? joinedText : formattedText);
    if (lineIds.length) note.sessionLine = '';
    entry = { seq, action: input.action, bookId,
      noteIds: items.filter((item) => !item.sessionLine).map((item) => item.id),
      ...(lineIds.length ? { sessionLineIds: items.filter((item) => item.sessionLine).map((item) => item.id) } : {}), note };
  } else if (input.action === 'undo') {
    const last = log.entries[log.entries.length - 1];
    if (!last || last.action === 'undo') throw problem(409, 'nothing to undo');
    entry = { seq, action: input.action, target: last.seq };
  } else {
    throw problem(400, 'unknown action');
  }

  entry.at = Date.now();
  await embedEntry(env, entry);
  const next = { v: 1, next: seq + 1, entries: [...log.entries, entry] };
  await kv.put(key, JSON.stringify(next));
  return { entry, log: next };
}
