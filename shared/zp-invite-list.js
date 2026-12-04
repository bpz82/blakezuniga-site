/*
 * shared/zp-invite-list.js (t716u, Blake t716u: admin "invite by email", SHELL). Pure: no DOM, no network, no env, no fs.
 * The ONE owner of: the invite list rules (parse, dedupe, per-address check), the invite link shape, and the frozen config below.
 * Readers: functions/api/zp-invite.js (the endpoint) and tools/zp-invite.mjs (the CLI). Both call the SAME functions here.
 *
 * ZP_INVITE_CONFIG is the one frozen config: list limits, the placeholder token, the link shape and the token rules (planned).
 * The admin token NAME lives only in functions/api/zp-invite.js. No token value exists anywhere in the repo.
 *
 * Exports:
 *   parseInviteList(input)  -> { ok, error?, tooMany, count, entries: [{ name, email }] }
 *   checkInviteList(input)  -> { ok, error?, tooMany, results: [{ email, name, status: 'would-invite' | 'rejected', reason?, suggestion? }] }
 *
 * LIST FORMAT (t717u, Blake t717u): one invitee per line, any of
 *   maya@example.com
 *   Maya Lopez <maya@example.com>
 *   Maya Lopez, maya@example.com
 *   a@example.com, b@example.com        (several addresses on one line, no names)
 * The name is only used for the greeting (firstName in shared/zp-email-personalize.js). No name = greets 'there'.
 *   inviteLink(token, base) -> base + '?t=' + token. The token must be base64url-shaped (or the placeholder), else it throws.
 *   makeInviteToken()       -> THROWS 'not wired'. The token store does not exist yet; this fails closed.
 */
import { checkEmail } from './zp-email-check.js';
import { ZP_MAIL } from './zp-mail.js';   // pure, server-safe; the client form never imports this file
import { PERSONALIZE } from './zp-email-personalize.js';
import { ZP_APPLY_LIMITS, stripControls } from './zp-apply-validate.js';

export const ZP_INVITE_CONFIG = Object.freeze({
  maxEmails: 50,                          // addresses per DRY-RUN call (duplicates count). A SEND call is capped lower: ZP_MAIL.maxSendsPerCall
  bodyMaxBytes: 32 * 1024,                // request body cap for the endpoint
  noteMaxChars: PERSONALIZE.noteMaxChars, // the invite note cap (value lives in the personalize module)
  memberHomeHref: '..' + ZP_MAIL.memberHomePath, // relative for the preview and the CLI output (derived from the ONE member landing path in zp-mail.js)
  inviteParam: ZP_MAIL.tokenParam,        // the query parameter on the member landing page: '?t=', the same as the real signed links
  tokenBytes: 16,                         // planned: 128 random bits, base64url, minted and stored by the token store (not built)
  redeemDays: 7,                          // planned (not built, needs a store): a redeem window. Signed links today last ZP_OFFER.trialHours.
  tokenPlaceholder: 'INVITE-TOKEN-PLACEHOLDER', // the only token this shell ever uses
});

export const INVITE_TOKEN_PLACEHOLDER = ZP_INVITE_CONFIG.tokenPlaceholder;

// The two list messages: the ONE copy (the endpoint and the CLI import it).
export const LIST_COPY = Object.freeze({ noEmails: 'send a list of emails', tooMany: 'too many emails in one call' });

const TOKEN_SHAPE_RE = /^[A-Za-z0-9_-]{1,128}$/;
const ANGLE_RE = /^(.*?)<\s*([^<>]*?)\s*>$/;   // Name <email>

// a name from the list: control characters out, surrounding quotes out, capped at the form's name limit
function cleanName(s) {
  return stripControls(String(s)).replace(/^["'“”]+|["'“”]+$/g, '').trim().slice(0, ZP_APPLY_LIMITS.nameMax);
}

// one line -> [{ name, email }]. Forms: 'Name <email>', 'Name, email', or one or more addresses separated by commas or semicolons.
// Anything that is not a name form is kept as typed and checked later (so 'garbage' is rejected as shape, never guessed).
function parseLine(line) {
  const s = line.trim();
  if (!s) return [];
  const m = ANGLE_RE.exec(s);
  if (m) return [{ name: cleanName(m[1]), email: m[2] }];
  const parts = s.split(/[,;]+/).map((x) => x.trim()).filter((x) => x !== '');
  if (parts.length === 2 && !parts[0].includes('@') && parts[1].includes('@')) return [{ name: cleanName(parts[0]), email: parts[1] }];
  return parts.map((email) => ({ name: '', email }));
}

// parseInviteList: a string is read line by line (see LIST FORMAT); an array keeps each item (a string item is read the same way).
// Non-string items are kept so the check can reject them. Empty pieces are dropped. Dedupe happens in checkInviteList.
export function parseInviteList(input) {
  let entries;
  if (typeof input === 'string') entries = input.split(/[\n\r]+/).flatMap(parseLine);
  else if (Array.isArray(input)) entries = input.flatMap((x) => (typeof x === 'string' ? parseLine(x) : [{ name: '', email: x }]));
  else return { ok: false, error: LIST_COPY.noEmails, tooMany: false, count: 0, entries: [] };
  if (!entries.length) return { ok: false, error: LIST_COPY.noEmails, tooMany: false, count: 0, entries: [] };
  const tooMany = entries.length > ZP_INVITE_CONFIG.maxEmails;
  return { ok: !tooMany, error: tooMany ? LIST_COPY.tooMany : undefined, tooMany, count: entries.length, entries };
}

// checkInviteList: parse, then dedupe case-insensitively (the first spelling stays in the results), then checkEmail each address.
// A known typo is REJECTED with its suggestion; nothing is corrected silently. Results keep the input order.
export function checkInviteList(input) {
  const p = parseInviteList(input);
  if (!p.ok) return { ok: false, error: p.error, tooMany: p.tooMany, results: [] };
  const seen = new Set();
  const results = [];
  for (const e of p.entries) {
    if (typeof e.email !== 'string') { results.push({ email: '', name: '', status: 'rejected', reason: 'shape' }); continue; }
    const c = checkEmail(e.email);
    const key = c.email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (c.ok) { results.push({ email: c.email, name: e.name, status: 'would-invite' }); continue; }
    const r = { email: c.email, name: e.name, status: 'rejected', reason: c.reason };
    if (c.suggestion) r.suggestion = c.suggestion;
    results.push(r);
  }
  return { ok: true, tooMany: false, results };
}

// inviteLink(token, base): the link for one invitee. The token is checked for shape; a bad token throws (fail closed).
export function inviteLink(token, base = ZP_INVITE_CONFIG.memberHomeHref) {
  if (typeof token !== 'string' || !TOKEN_SHAPE_RE.test(token)) throw new Error('invite: token has the wrong shape');
  return base + '?' + ZP_INVITE_CONFIG.inviteParam + '=' + token;
}

// makeInviteToken: NOT WIRED. The real one will mint 128 random bits, store only a hash with an expiry and the address, and be
// single use. Until that store exists it throws, so nothing can ever mint a token by accident.
export function makeInviteToken() {
  throw new Error('not wired: the invite token store is not built yet');
}
