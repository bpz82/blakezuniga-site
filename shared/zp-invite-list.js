/*
 * shared/zp-invite-list.js (t716u, Blake t716u: admin "invite by email", SHELL). Pure: no DOM, no network, no env, no fs.
 * The ONE owner of: the invite list rules (parse, dedupe, per-address check), the invite link shape, and the frozen config below.
 * Readers: functions/api/zp-invite.js (the endpoint) and tools/zp-invite.mjs (the CLI). Both call the SAME functions here.
 *
 * ZP_INVITE_CONFIG is the one frozen config: list limits, the placeholder token, the link shape and the token rules (planned).
 * The admin token NAME lives only in functions/api/zp-invite.js. No token value exists anywhere in the repo.
 *
 * Exports:
 *   parseInviteList(input)  -> { ok, error?, tooMany, count, entries }   string (newline / comma / semicolon) or array of strings
 *   checkInviteList(input)  -> { ok, error?, tooMany, results: [{ email, status: 'would-invite' | 'rejected', reason?, suggestion? }] }
 *   inviteLink(token, base) -> base + '?invite=' + token. The token must be base64url-shaped (or the placeholder), else it throws.
 *   makeInviteToken()       -> THROWS 'not wired'. The token store does not exist yet; this fails closed.
 */
import { checkEmail } from './zp-email-check.js';
import { PERSONALIZE } from './zp-email-personalize.js';

export const ZP_INVITE_CONFIG = Object.freeze({
  maxEmails: 50,                          // addresses per call (duplicates count: they are still sent in the list)
  bodyMaxBytes: 32 * 1024,                // request body cap for the endpoint
  noteMaxChars: PERSONALIZE.noteMaxChars, // the invite note cap (value lives in the personalize module)
  welcomeHref: '../zuniga-philosophy/welcome/', // relative for the preview and the CLI output; a real send passes the site origin
  inviteParam: 'invite',                  // the query parameter on the welcome page
  tokenBytes: 16,                         // planned: 128 random bits, base64url, minted and stored by the token store (not built)
  redeemDays: 7,                          // planned: a link is good for 7 days, single use, tied to one address (not built)
  tokenPlaceholder: 'INVITE-TOKEN-PLACEHOLDER', // the only token this shell ever uses
});

export const INVITE_TOKEN_PLACEHOLDER = ZP_INVITE_CONFIG.tokenPlaceholder;

// The two list messages: the ONE copy (the endpoint and the CLI import it).
export const LIST_COPY = Object.freeze({ noEmails: 'send a list of emails', tooMany: 'too many emails in one call' });

const SPLIT_RE = /[\n\r,;]+/;
const TOKEN_SHAPE_RE = /^[A-Za-z0-9_-]{1,128}$/;

// parseInviteList: a string is split on newlines, commas and semicolons; an array keeps each item (a string item is split the same
// way). Empty pieces are dropped. Non-string items are kept so the check can reject them. Dedupe happens in checkInviteList.
export function parseInviteList(input) {
  let raw;
  if (typeof input === 'string') raw = input.split(SPLIT_RE);
  else if (Array.isArray(input)) raw = input.flatMap((x) => (typeof x === 'string' ? x.split(SPLIT_RE) : [x]));
  else return { ok: false, error: LIST_COPY.noEmails, tooMany: false, count: 0, entries: [] };
  const entries = raw.map((x) => (typeof x === 'string' ? x.trim() : x)).filter((x) => x !== '');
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
  for (const raw of p.entries) {
    if (typeof raw !== 'string') { results.push({ email: '', status: 'rejected', reason: 'shape' }); continue; }
    const key = raw.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const c = checkEmail(raw);
    if (c.ok) { results.push({ email: c.email, status: 'would-invite' }); continue; }
    const r = { email: c.email, status: 'rejected', reason: c.reason };
    if (c.suggestion) r.suggestion = c.suggestion;
    results.push(r);
  }
  return { ok: true, tooMany: false, results };
}

// inviteLink(token, base): the link for one invitee. The token is checked for shape; a bad token throws (fail closed).
export function inviteLink(token, base = ZP_INVITE_CONFIG.welcomeHref) {
  if (typeof token !== 'string' || !TOKEN_SHAPE_RE.test(token)) throw new Error('invite: token has the wrong shape');
  return base + '?' + ZP_INVITE_CONFIG.inviteParam + '=' + token;
}

// makeInviteToken: NOT WIRED. The real one will mint 128 random bits, store only a hash with an expiry and the address, and be
// single use. Until that store exists it throws, so nothing can ever mint a token by accident.
export function makeInviteToken() {
  throw new Error('not wired: the invite token store is not built yet');
}
