/*
 * shared/zp-apply-validate.js (t715u, apply form shell, preview only). Pure field validation: no DOM, no network, no side effects.
 * Imported by the apply form (client, before any POST) AND by functions/api/zp-apply.js (server, before anything else), so the two
 * cannot disagree. ONE frozen object holds every limit (ZP_APPLY_LIMITS); the error copy is VALIDATION_MESSAGES.
 * Email rules are NOT here: they are checkEmail() in shared/zp-email-check.js (the typo / TLD tables live there only).
 */
import { checkEmail } from './zp-email-check.js';

export const ZP_APPLY_LIMITS = Object.freeze({
  bodyMaxBytes: 8192,        // request body cap (the function reads at most this; over it => 413)
  phoneMinDigits: 7,         // digits after stripping punctuation
  phoneMaxDigits: 15,        // E.164 maximum
  nameMax: 100,              // characters; the name is required (t733u)
  paragraphMin: 50,          // characters, the "why" paragraph (required; t733u 20 -> 50; the form's live counter reads this)
  paragraphMax: 2000,
  emailMax: 254,
});

// The honeypot field name (hidden in the form, sent as 'website'). Any non-empty value = a bot.
export const HONEYPOT_FIELD = 'website';

export const VALIDATION_MESSAGES = Object.freeze({
  required: 'This field is required.',
  type: 'Check this field and try again.',
  phone: 'Enter a phone number with at least 7 digits, so we can text you.',
  email: 'Check the email address, it does not look right.',
  emailTld: 'That email ending is not valid.',
  emailTypo: 'Fix the email address to continue.',
  name: 'Keep the name under 100 characters.',
  paragraphMin: 'Tell us a little more, at least 50 characters.',
  paragraphMax: 'Keep it under 2000 characters.',
});

// Strip control characters (and trim). keepNewlines: paragraphs keep line breaks (CRLF folded to LF); everything else goes.
export function stripControls(s, keepNewlines = false) {
  let t = String(s);
  if (keepNewlines) return t.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, '').trim();
  return t.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim();
}

// Phone: optional leading '+', then digits with spaces, dots, dashes or brackets. 7..15 digits. E.164 when it is unambiguous:
// a '+' number as typed, or a 10-digit US/CA number (assumed +1). The original (cleaned) is kept too. null = invalid.
export function normalizePhone(raw) {
  if (typeof raw !== 'string') return null;
  const s = stripControls(raw);
  if (!/^\+?[0-9 ().-]+$/.test(s)) return null;
  const digits = s.replace(/\D/g, '');
  if (digits.length < ZP_APPLY_LIMITS.phoneMinDigits || digits.length > ZP_APPLY_LIMITS.phoneMaxDigits) return null;
  let e164 = null;
  if (s.startsWith('+')) e164 = '+' + digits;
  else if (digits.length === 10) e164 = '+1' + digits;
  return { phone: s, digits, e164 };
}

// a field value: undefined / null = missing (''), string = as is, anything else = wrong type (null)
const str = (v) => (v === undefined || v === null ? '' : typeof v === 'string' ? v : null);

// validateSubmission(body) -> { ok, bot, errors, values, suggestion }
//   bot         true when the honeypot is filled (the caller answers generically and does nothing)
//   errors      { field: message } (empty when ok)
//   values      cleaned values when ok: { phone, phoneE164, email, name, paragraph }
//   suggestion  { field: 'email', value: 'alex@gmail.com' } when the email is a known typo, else null
export function validateSubmission(body) {
  const M = VALIDATION_MESSAGES, L = ZP_APPLY_LIMITS;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, bot: false, errors: { form: M.type }, values: null, suggestion: null };
  const hp = body[HONEYPOT_FIELD];
  if (hp !== undefined && hp !== null && String(hp).length > 0) return { ok: true, bot: true, errors: {}, values: null, suggestion: null };

  const errors = {};
  let suggestion = null;
  const values = {};

  const phoneRaw = str(body.phone);
  if (phoneRaw === null) errors.phone = M.type;
  else if (!stripControls(phoneRaw)) errors.phone = M.required;
  else {
    const p = normalizePhone(phoneRaw);
    if (!p) errors.phone = M.phone;
    else { values.phone = p.phone; values.phoneE164 = p.e164; }
  }

  const emailRaw = str(body.email);
  if (emailRaw === null) errors.email = M.type;
  else if (!stripControls(emailRaw)) errors.email = M.required;
  else {
    const c = checkEmail(stripControls(emailRaw));
    if (!c.ok) {
      errors.email = c.reason === 'typo' ? M.emailTypo : c.reason === 'tld' ? M.emailTld : M.email;
      if (c.suggestion) suggestion = { field: 'email', value: c.suggestion };
    } else if (c.email.length > L.emailMax) errors.email = M.email;
    else values.email = c.email;
  }

  const nameRaw = str(body.name);
  if (nameRaw === null) errors.name = M.type;
  else {
    const n = stripControls(nameRaw);
    if (!n) errors.name = M.required;
    else if (n.length > L.nameMax) errors.name = M.name;
    else values.name = n;
  }

  const paraRaw = str(body.paragraph);
  if (paraRaw === null) errors.paragraph = M.type;
  else {
    const t = stripControls(paraRaw, true);
    if (!t) errors.paragraph = M.required;
    else if (t.length < L.paragraphMin) errors.paragraph = M.paragraphMin;
    else if (t.length > L.paragraphMax) errors.paragraph = M.paragraphMax;
    else values.paragraph = t;
  }

  const ok = Object.keys(errors).length === 0;
  return { ok, bot: false, errors, values: ok ? values : null, suggestion: ok ? null : suggestion };
}
