// shared/zp-chat-contract.js (t721u) — SINGLE OWNER of the wire format and the path of the ZP notes chat.
// Imported by functions/api/zp-chat.js AND by the chat UI job. Change the wire here only.
// Request JSON:  { message: string, history?: [{role:'user'|'assistant', content: string}] }
// Response JSON (always): { ok, kind, reply, sources: [{id, book, author}], cards: [{id, book, author, cited, highlights: [{id, text}]}], contact: null | email }
// t780u EXTRACTIVE ANSWERS: reply is the SAFE MARKDOWN SUBSET (shared/zp-chat-md.js) written ENTIRELY by the server: an opening template, then per
//   picked note "From “Book”, by Author: [one verbatim quote](#n:<note id>)". No model text reaches it. The only links are those citations.
//   cards = ONE PER PICKED BOOK (the "Referenced highlights" the UI shows): id is the book id, highlights are the picked notes of that book,
//   verbatim (<= RETRIEVAL.maxPassageChars each). The text of a note that was not picked never leaves the server. [] for every kind but 'notes'.
//   A citation's note id is the id of one highlight of one card. The index cannot tell Blake's own words from a highlighted passage, so a
//   card carries the highlight only and the reply never says "Blake notes that".
// contact is non-null when the notes do not cover the question ('none'), when the service is unavailable
// ('unavailable') and when access is denied ('denied'). The UI shows a contact link whenever contact is non-null.
// No email literal here: the email comes from shared/zp-chat-persona.js through the function.

export const CHAT_API = Object.freeze({ path: '/api/zp-chat', method: 'POST' });

export const RESPONSE_KINDS = Object.freeze(['set', 'notes', 'none', 'denied', 'rate', 'invalid', 'unavailable']);

// HTTP status per kind. Fail-closed errors are 503 (never a stack trace, never an env value).
export const HTTP_STATUS = Object.freeze({
  set: 200,
  notes: 200,
  none: 200,
  denied: 403,
  rate: 429,
  invalid: 400,
  unavailable: 503,
});

// t737u SUGGESTED QUESTIONS (functions/api/zp-chat-suggest.js; read by shared/zp-chat-ui.js).
// Request:  GET SUGGEST_API.path?n=<count>   (n is clamped by the function to SUGGEST.minN..maxN in shared/zp-chat-suggest.js)
// Response JSON (always, even on denial / rate / any error): { ok: true, suggestions: [{ q: string }] }
// An empty list means "show no suggestions". There is NO generic fallback question anywhere.
export const SUGGEST_API = Object.freeze({ path: '/api/zp-chat-suggest', method: 'GET', countParam: 'n' });

export function shapeSuggestions(list) {
  const out = [];
  for (const s of Array.isArray(list) ? list : []) {
    const q = typeof s === 'string' ? s : s && typeof s.q === 'string' ? s.q : '';
    if (q.trim()) out.push({ q: q.trim() });
  }
  return { ok: true, suggestions: out };
}

export function shapeResponse({ ok, kind, reply, sources = [], cards = [], contact = null }) {
  if (!RESPONSE_KINDS.includes(kind)) throw new Error('unknown response kind');
  return {
    ok: ok === true,
    kind,
    reply: String(reply ?? ''),
    sources: sources.map((s) => ({ id: String(s.id), book: String(s.book), author: String(s.author || '') })),
    cards: cards.map((c) => ({
      id: String(c.id),
      book: String(c.book),
      author: String(c.author || ''),
      cited: c.cited === true,
      highlights: (Array.isArray(c.highlights) ? c.highlights : []).map((h) => ({ id: String(h.id), text: String(h.text || '') })),
    })),
    contact: contact ? String(contact) : null,
  };
}
