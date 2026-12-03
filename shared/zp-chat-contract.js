// shared/zp-chat-contract.js (t721u) — SINGLE OWNER of the wire format and the path of the ZP notes chat.
// Imported by functions/api/zp-chat.js AND by the chat UI job. Change the wire here only.
// Request JSON:  { message: string, history?: [{role:'user'|'assistant', content: string}] }
// Response JSON (always): { ok, kind, reply, sources: [{id, book, author}], cards: [{id, book, author, text, cited}], contact: null | email }
// t770u: reply is the SAFE MARKDOWN SUBSET (shared/zp-chat-md.js) whose only links are validated citations [words](#n:<note id>).
//   cards = the notes the model was given for this answer (the highlights the UI shows under "Referenced highlights"), cited ones
//   first; text is the clipped note text (<= RETRIEVAL.maxPassageChars). [] for every kind but 'notes'. The index has no separate
//   note by Blake beside the highlight, so a card carries the highlight only.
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
    cards: cards.map((c) => ({ id: String(c.id), book: String(c.book), author: String(c.author || ''), text: String(c.text || ''), cited: c.cited === true })),
    contact: contact ? String(contact) : null,
  };
}
