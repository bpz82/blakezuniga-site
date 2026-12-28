// shared/zp-chat-sources.js — retrieval eligibility and [N#] citation resolution.
// Pure: no network, no DOM. Cards always contain the exact note text from the active index.
import { countWords } from './zp-chat-md.js';
import { RETRIEVAL } from './zp-chat-retrieval.js';
import { isExcludedBook } from './zp-library-exclusions.js';

export function isQuotable(hit) {
  return Boolean(hit && typeof hit.text === 'string' && hit.text.trim()
    && !isExcludedBook({ id: hit.bookId, title: hit.title })
    && countWords(hit.text) >= RETRIEVAL.minNoteWords);
}

// Resolves single and grouped citations such as [N1] and [N1, N2] to real note ids.
// Invalid numbers disappear; valid notes retain first-cited order in sources and book-grouped cards.
export function resolveNoteCitations(replyText, passages, activeIndex) {
  const ordered = Array.isArray(passages) ? passages : [];
  const indexPassages = new Map((Array.isArray(activeIndex?.passages) ? activeIndex.passages : []).map((p) => [String(p.id), p]));
  const indexBooks = new Map((Array.isArray(activeIndex?.books) ? activeIndex.books : []).map((b) => [String(b.id), b]));
  const cited = [];
  const seenNotes = new Set();
  const cardsByBook = new Map();

  const cite = (number) => {
    const hit = Number.isSafeInteger(number) && number >= 1 && number <= ordered.length ? ordered[number - 1] : null;
    if (!hit || hit.id === undefined || hit.id === null) return '';
    const id = String(hit.id);
    const book = indexBooks.get(String(hit.bookId)) || {};
    const title = String(book.title ?? hit.title ?? '');
    const author = String(book.author ?? hit.author ?? '');
    const linkText = title || author || 'Note';
    if (seenNotes.has(id)) return { id, linkText };
    seenNotes.add(id);

    const indexed = indexPassages.get(id);
    const text = String(indexed ? indexed.text ?? '' : hit.text ?? '');
    const bookId = String(hit.bookId ?? '');
    cited.push({ id, book: title, author, text, bookId });

    if (!cardsByBook.has(bookId)) cardsByBook.set(bookId, { id: bookId, book: title, author, cited: true, highlights: [] });
    cardsByBook.get(bookId).highlights.push({ id, text });
    return { id, linkText };
  };

  const reply = String(replyText ?? '').replace(/(?:\[\s*N[^\]\n]*\]\s*)+/gi, (whole, offset, input) => {
    const trailing = /\s*$/.exec(whole)[0];
    const cluster = whole.slice(0, whole.length - trailing.length);
    const citations = [];
    for (const match of cluster.matchAll(/\[\s*(N[^\]\n]*)\]/gi)) {
      for (const token of match[1].split(/[\s,]+/)) {
        const note = /^N(\d+)$/i.exec(token);
        if (!note) continue;
        const citation = cite(Number(note[1]));
        if (citation) citations.push(citation);
      }
    }

    const seenTitles = new Set();
    const links = [];
    for (const { id, linkText } of citations) {
      if (seenTitles.has(linkText)) continue;
      seenTitles.add(linkText);
      links.push(`[${linkText}](#n:${id})`);
    }
    if (!links.length) return trailing;

    const leading = /[\w.,;:!?]/.test(input[offset - 1] || '') ? ' ' : '';
    return `${leading}(${links.join(', ')})${trailing}`;
  })
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([.,;:!?])/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    reply,
    citedCount: cited.length,
    sources: cited.map(({ id, book, author }) => ({ id, book, author })),
    cards: [...cardsByBook.values()],
  };
}
