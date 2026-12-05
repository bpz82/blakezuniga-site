/*
 * shared/zp-email-personalize.js (t716u, Blake t716u: "each applicant's access email must be personally tailored").
 * Pure: no DOM, no network, no side effects, no env. The ONE owner of the personal wording of the access emails and of firstName() (also read by the apply form's thank-you heading, which ships on the cover: keep offer wording out of this file's comments).
 *
 * Readers (none of them re-types a limit or a sentence frame):
 *   - emails/zp-24h-access.render.mjs  (variantValues -> first_name, full_name, personal_line, the invite note)
 *   - emails/zp-24h-access-preview.html and tools/zp-invite.mjs go through the renderer only
 *
 * Exports:
 *   PERSONALIZE            frozen numbers: fallback name, limits for the quote and the note
 *   PERSONAL_COPY          frozen sentence frames (the ONLY copy of the personal sentence)
 *   firstName(name, email) -> the first word of the name, or 'there'. The email is NEVER used to guess a name.
 *   personalLine({ why, email }) -> one short sentence that quotes a snippet of the applicant's own words, or the generic line.
 *                          The frame is picked by a hash of the email, so one applicant always gets the same frame.
 *   sanitizeNote(raw)      -> the admin's invite note, cleaned the same way and capped at PERSONALIZE.noteMaxChars.
 *   personalFields(applicant) -> { first_name, full_name, personal_line }: THE ONLY mapping from form fields to template values.
 *
 * The applicant object uses the form's field names (shared/zp-apply-validate.js): name, email, paragraph.
 * Every function returns PLAIN TEXT. The renderer HTML-escapes it. The renderer is the only place HTML is built.
 */
import { ZP_APPLY_LIMITS } from './zp-apply-validate.js';

export const PERSONALIZE = Object.freeze({
  firstNameFallback: 'there',   // no usable name: the greeting reads 'Hi there,'
  firstNameMax: 40,             // characters in the first word
  quoteMaxChars: 110,           // the most characters ever quoted back (the ellipsis counts)
  quoteMinLetters: 12,          // fewer letters than this in the snippet = junk, use the generic line
  quoteMinWords: 3,             // words of two or more letters needed for a real sentence
  minLetterRatio: 0.6,          // letters / non-space characters in the snippet
  noteMaxChars: 200,            // the admin's invite note (one line)
});

export const PERSONAL_COPY = Object.freeze({
  frames: Object.freeze([
    'You said you want: “{q}”',
    'In your words: “{q}”',
    'You wrote: “{q}”',
  ]),
  generic: 'Thanks for telling us what you are after. We read every note.',
});

const LETTER_RE = /\p{L}/gu;
const TAG_RE = /<[^>]*>/g;
const URL_RE = /(?:https?:\/\/|www\.)\S*/gi;
const EMAIL_RE = /[^\s@]+@[^\s@]+/g;
const DOMAIN_RE = /\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|io|co|edu|gov|me|app|dev|ai|info|biz|us|uk|ly|gg|tv|xyz|site|link|shop)\b(?:\/\S*)?/gi;
const PHONE_RE = /\+?\d[\d\s().-]{5,}\d/g;
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/g;
const QUOTE_OR_BRACE_RE = /["“”„‟<>{}[\]\\`]/g;

// Strip everything that must never reach an email: tags, URLs, addresses, phone numbers, control characters, quote and brace
// characters (a brace could read as a template token). Returns plain text with single spaces.
function scrub(raw) {
  const s = typeof raw === 'string' ? raw : '';
  return s
    .replace(TAG_RE, ' ')
    .replace(URL_RE, ' ')
    .replace(EMAIL_RE, ' ')
    .replace(DOMAIN_RE, ' ')
    .replace(PHONE_RE, (m) => (m.replace(/\D/g, '').length >= 7 ? ' ' : m))
    .replace(CONTROL_RE, ' ')
    .replace(QUOTE_OR_BRACE_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Cut at a word boundary to at most max characters, adding one ellipsis character when cut.
function clip(text, max) {
  if (text.length <= max) return text;
  let cut = text.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  if (sp >= Math.floor(max / 2)) cut = cut.slice(0, sp);
  return cut.replace(/[\s,;:\-–—]+$/, '') + '…';
}

const letterCount = (s) => (s.match(LETTER_RE) || []).length;

// A snippet is usable when it has enough letters, real words, and mostly letters (not symbols or numbers).
function usable(s) {
  const letters = letterCount(s);
  const words = s.split(' ').filter((w) => letterCount(w) >= 2).length;
  const nonSpace = s.replace(/\s/g, '').length;
  return letters >= PERSONALIZE.quoteMinLetters && words >= PERSONALIZE.quoteMinWords && nonSpace > 0 && letters / nonSpace >= PERSONALIZE.minLetterRatio;
}

// The quoted snippet: the first sentence of the cleaned 'why' (or the whole cleaned text when that sentence is too short),
// clipped to quoteMaxChars. Returns '' when nothing usable is left (the caller then uses the generic line).
function snippetOf(why) {
  const s = scrub(why);
  if (!s) return '';
  const first = (s.match(/^.*?[.!?](?=\s|$)/) || [s])[0].trim();
  for (const candidate of [first, s]) {
    if (usable(candidate)) return clip(candidate, PERSONALIZE.quoteMaxChars);
  }
  return '';
}

// FNV-1a, 32 bit: a fixed, cheap hash so the frame choice is the same on every run and every machine.
function hash32(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h = (h ^ s.charCodeAt(i)) >>> 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

// ALL CAPS or all lower case input gets each word title-cased. Mixed case (McDonald) is kept as typed.
function tidyCase(s) {
  const letters = s.replace(/[^\p{L}]/gu, '');
  if (!letters) return s;
  const upper = letters === letters.toUpperCase();
  const lower = letters === letters.toLowerCase();
  if (upper === lower) return s;
  return s.split(' ').map((w) => w.charAt(0).toLocaleUpperCase() + w.slice(1).toLocaleLowerCase()).join(' ');
}

// The cleaned full name (scrubbed, capped at the form's name limit). '' when there is nothing to show.
function cleanName(name) {
  if (typeof name !== 'string') return '';
  return clip(scrub(name), ZP_APPLY_LIMITS.nameMax);
}

// firstName(name, email): the first word of the name. 'there' when there is no usable name.
// The email argument is accepted for the signature and is deliberately NOT used: a name is never guessed from an address.
export function firstName(name, email) {
  void email;
  const full = tidyCase(cleanName(name));
  const word = full.split(' ')[0].replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
  if (!word || word.length > PERSONALIZE.firstNameMax || !/^\p{L}[\p{L}'’-]*$/u.test(word)) return PERSONALIZE.firstNameFallback;
  return word;
}

// personalLine({ why, email }): one sentence that quotes a short snippet of the applicant's own words, in one of the frames.
// Junk or empty 'why' gives the generic line with no quote. The name is not needed for the line (the greeting uses it).
export function personalLine({ why, email } = {}) {
  const snip = snippetOf(why);
  if (!snip) return PERSONAL_COPY.generic;
  const key = String(email || why || '').trim().toLowerCase();
  const frame = PERSONAL_COPY.frames[hash32(key) % PERSONAL_COPY.frames.length];
  return frame.split('{q}').join(snip);
}

// sanitizeNote(raw): the admin's one-line note for an invite. Same cleaning as the personal line, capped at noteMaxChars.
// '' when nothing is left (the renderer then omits the note block).
export function sanitizeNote(raw) {
  return clip(scrub(raw), PERSONALIZE.noteMaxChars);
}

// personalFields(applicant) -> { first_name, full_name, personal_line }. The only mapping from form fields to template values.
export function personalFields(applicant) {
  const a = applicant && typeof applicant === 'object' ? applicant : {};
  const fullName = tidyCase(cleanName(a.name));
  return Object.freeze({
    first_name: firstName(a.name, a.email),
    full_name: /\p{L}/u.test(fullName) ? fullName : '',
    personal_line: personalLine({ why: a.paragraph, email: a.email }),
  });
}

// personalLineAi (NOT BUILT, interface only; no AI call lives in this file).
// The later "take it further with AI" step writes its own line. It takes { why, email } (the same input as personalLine) and
// returns plain text that REPLACES personal_line. That text must pass the same scrub() and clip() rules, the same
// quoteMaxChars, and the same escaping in the renderer. A failed or empty AI answer falls back to personalLine().
