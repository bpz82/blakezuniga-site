// shared/zp-chat-contract.js (t721u) — SINGLE OWNER of the wire format and the path of the ZP notes chat.
// Imported by functions/api/zp-chat.js AND by the chat UI job. Change the wire here only.
// Request JSON:  { message: string, history?: [{role:'user'|'assistant', content: string}] }
// Response JSON (always): { ok, kind, reply, sources: [{id, book, author}], contact: null | email }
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

export function shapeResponse({ ok, kind, reply, sources = [], contact = null }) {
  if (!RESPONSE_KINDS.includes(kind)) throw new Error('unknown response kind');
  return {
    ok: ok === true,
    kind,
    reply: String(reply ?? ''),
    sources: sources.map((s) => ({ id: String(s.id), book: String(s.book), author: String(s.author || '') })),
    contact: contact ? String(contact) : null,
  };
}
