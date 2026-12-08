/*
 * functions/_lib/zp-highlight-alt.js (pt880u): the Email 1 highlight QUOTE, read at send time from the PRIVATE library
 * (<stage>/zp-chat-data/notes-library.json, never under site/) by the ids in emails/zp-highlight.mjs. The quote text is in no site-served file.
 * Any failure (data missing, id not found) returns '' and the renderer uses its neutral alt: the email still goes out.
 */
import { HIGHLIGHT } from '../../emails/zp-highlight.mjs';

export async function highlightQuote() {
  try {
    const lib = (await import('../../zp-chat-data/notes-library.json', { with: { type: 'json' } })).default;
    const books = Array.isArray(lib) ? lib : lib.books;
    const book = books.find((b) => b.id === HIGHLIGHT.bookId);
    const note = book && (book.notes || []).find((n) => n.id === HIGHLIGHT.noteId);
    return note && typeof note.text === 'string' ? note.text : '';
  } catch (_) {
    return '';
  }
}
