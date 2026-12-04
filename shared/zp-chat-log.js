// shared/zp-chat-log.js (t779u) — the ONE owner of the append-only chat question log.
// Owns: the KV binding name (BINDING), the key format (questionKey), the record shape (buildRecord), the scrub (scrubQuestion + its
// two tokens) and appendQuestion. functions/api/zp-chat.js only CALLS appendQuestion; it never builds a record or scrubs.
// The KV namespace ID is NOT here: the deploy stage (tools/stage-zp-chat-preview.sh) is its one owner and writes it into wrangler.jsonc
// under env.preview only. This module owns the binding NAME only.
//
// APPEND-ONLY: the only KV call this module makes is put(), on a key that is new every time. No get, list, delete or update of an existing
// key; there is no admin or read endpoint in the app. Records are read in the Cloudflare dashboard by Blake.
// KEY FORMAT: "q/<ISO-8601 UTC with ms>/<16 lowercase hex random>" e.g. q/2026-12-04T12:34:56.789Z/9f86d081884c7d65 (43 bytes, sorts by time).
// RECORD (frozen, exactly these six fields): { question, at, kind, path, picksBefore, picksAfter }
//   question     scrubbed text (emails -> TOKENS.email, phone numbers -> TOKENS.phone), at most LIMITS.maxMessageChars
//   at           ISO timestamp (same value as the key's time)
//   kind         one of KINDS (the response kind)
//   path         'model' | 'fallback' | 'none' | null (null = no answer path applied)
//   picksBefore / picksAfter   non-negative integers (0 when there are no picks)
// Never stored: names, emails, phone numbers, IPs, user agents, cookies, cf data, headers, reply text, note ids, book titles, raw question.
// This module writes nothing to the console. A missing binding or a failing put() is swallowed (returns false): a reply never fails for the log.
import { LIMITS } from './zp-chat-limits.js';

export const BINDING = 'ZP_CHAT_LOG';
export const TOKENS = Object.freeze({ email: '[email]', phone: '[phone]' });
export const KINDS = Object.freeze(['notes', 'none', 'unavailable', 'set']);
export const PATHS = Object.freeze(['model', 'fallback', 'none']);
export const RECORD_FIELDS = Object.freeze(['question', 'at', 'kind', 'path', 'picksBefore', 'picksAfter']);
const KEY_PREFIX = 'q/';

const EMAIL = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
// +<country> international runs; or optional country code + (555) 555-5555 / 555-555-5555 / 555 555 5555 / 555.555.5555 / 5555555555.
// Needs 10+ digits in that grouping, so years, "38 Letters", prices and short numbers stay.
const PHONE_INTL = /\+\d[\d\s().-]{7,}\d/g;
const PHONE_NANP = /(?<![\w$.,])(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}(?![\w]|[.,]\d)/g;

export function scrubQuestion(text) {
  let s = typeof text === 'string' ? text : '';
  s = s.replace(/[\u0000-\u001f\u007f]+/g, ' ');
  s = s.replace(EMAIL, TOKENS.email).replace(PHONE_INTL, TOKENS.phone).replace(PHONE_NANP, TOKENS.phone);
  s = s.replace(/\s+/g, ' ').trim();
  return s.length > LIMITS.maxMessageChars ? s.slice(0, LIMITS.maxMessageChars) : s;
}

const count = (n) => (Number.isInteger(n) && n > 0 ? n : 0);

// Builds the frozen record from a loose input. Unknown fields (ip, ua, headers, email, ...) are dropped by construction.
export function buildRecord(input, at) {
  const i = input && typeof input === 'object' ? input : {};
  return Object.freeze({
    question: scrubQuestion(i.question),
    at,
    kind: KINDS.includes(i.kind) ? i.kind : 'none',
    path: PATHS.includes(i.path) ? i.path : null,
    picksBefore: count(i.picksBefore),
    picksAfter: count(i.picksAfter),
  });
}

function randomHex(random) {
  if (typeof random === 'function') return String(random()).replace(/[^0-9a-f]/g, '').padEnd(16, '0').slice(0, 16);
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function questionKey(iso, random) {
  return `${KEY_PREFIX}${iso}/${randomHex(random)}`;
}

// Returns a promise that resolves true (stored) or false (not stored); it never rejects and never throws. put() is called synchronously
// (before the first await) so a caller that does not await still has the write started. opts: { now: () => ms, random: () => hex } (tests).
export function appendQuestion(env, input, opts = {}) {
  try {
    const kv = env && env[BINDING];
    if (!kv || typeof kv.put !== 'function') return Promise.resolve(false);
    const iso = new Date(typeof opts.now === 'function' ? opts.now() : Date.now()).toISOString();
    const record = buildRecord(input, iso);
    return Promise.resolve(kv.put(questionKey(iso, opts.random), JSON.stringify(record))).then(() => true, () => false);
  } catch (_) {
    return Promise.resolve(false);
  }
}
