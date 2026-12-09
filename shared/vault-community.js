/*
 * shared/vault-community.js (t921u, Vinyl Vault community phase 1, piece 2: 1-10 ratings, comments, reports, moderation). THE ONE owner of those rows
 * (migrations/vault/0002_community.sql). Pure ESM (Workers + Node 22): env only through arguments, never throws to the caller, never logs a value
 * (this file has no console). Every operation takes ONE object and returns { status, body, retryAfterS? } like shared/vault-account.js:
 *   { env, session, recordKeys, ...input, db?, now?, store? }
 *   session      the cookie's session id (functions/_lib/vault-wire.js reads it). Looked up ONLY through shared/vault-account.js sessionUser (no cookie or
 *                session logic here); a missing / unknown session is "signed out".
 *   recordKeys   a Set of the valid record ids (the wire builds it from apps/vinyl-vault/records.json, the one source). Missing or empty = 503 (fail closed).
 * Uses: shared/vault-account.js (sessionUser, isUnique, COPY), shared/rate-limit.js (RATE_LIMITS, the limiter inside the context), shared/zp-crypto.js (randomHex ids).
 *
 *   summary({ record_key, cursor? })        public read: { avg (1 decimal, only when >= 3 ratings, else null), count, mine, comments[], next, owner }
 *   rate({ record_key, score })             one row per user per record (upsert); needs a signed-in user WITH a username
 *   comment({ record_key, body })           plain text 1..500, state 'held' (new account's first comment / link-like text / blocklist) or 'visible'
 *   report({ comment_id, reason? })         one per reporter; the 3rd distinct reporter hides it (mod_log actor 'auto')
 *   moderate({ comment_id, action })        owner only (users.role = 'owner', set only by the operator with wrangler): approve | hide | restore
 *   deleteOwn({ comment_id })               the author hides their own comment (soft; mod_log actor = the author)
 * RULES THIS FILE KEEPS: no SQL DELETE against comments / ratings / reports (a comment is hidden by a state change); every state change is ONE D1 batch that
 * also appends the mod_log row, and both statements carry the SAME state guard, so a lost race changes nothing and logs nothing; usernames are shown, emails never.
 */
import { randomHex } from './zp-crypto.js';
import { COPY as ACCOUNT_COPY, isUnique, sessionUser } from './vault-account.js';
import { RATE_LIMITS } from './rate-limit.js';

// ONE frozen config: every number and word list of the community rules.
export const COMMUNITY = Object.freeze({
  pageSize: 20,
  commentMax: 500,
  reasonMax: 200,
  rawMax: 4000,                 // anything longer than this is refused before it is even cleaned
  scoreMin: 1,
  scoreMax: 10,
  minRatingsForAvg: 3,
  reportsToHide: 3,
  ownerRole: 'owner',
  // held when the text matches ANY of these words/phrases (whole words, case-insensitive). Held = shown only to its author and the owner until approved.
  blocklist: Object.freeze(['viagra', 'cialis', 'casino', 'porn', 'onlyfans', 'cashapp', 'bitcoin', 'crypto giveaway', 'free money', 'click here', 'dm me', 'telegram', 'whatsapp', 'kill yourself', 'kys']),
  // a bare "name.tld" counts as link-like when the tld is one of these (ambiguous ones such as .me/.co/.us/.tv are left out: "it.me" is a typo, not a link)
  linkTlds: Object.freeze(['com', 'net', 'org', 'info', 'biz', 'xyz', 'top', 'site', 'online', 'shop', 'link', 'click', 'live', 'app', 'dev', 'gg', 'ly', 'io', 'ru', 'cn', 'tk', 'icu', 'buzz', 'store', 'club']),
});

// the ONE copy of every sentence this module sends (account sentences are reused from shared/vault-account.js)
export const COPY = Object.freeze({
  badRecord: "We couldn't find that record.",
  badScore: `Pick a score from ${COMMUNITY.scoreMin} to ${COMMUNITY.scoreMax}.`,
  badComment: `Comments are 1 to ${COMMUNITY.commentMax} characters.`,
  badRequest: ACCOUNT_COPY.badRequest,
  needName: 'Pick a username first.',
  notFound: 'That comment is gone.',
  forbidden: "You can't do that.",
  ownReport: "You can't report your own comment.",
  conflict: 'That comment just changed. Reload and try again.',
  held: 'Thanks! Your comment will show once it has been checked.',
  notSignedIn: ACCOUNT_COPY.notSignedIn,
  tooMany: ACCOUNT_COPY.tooMany,
  unavailable: ACCOUNT_COPY.unavailable,
});

const res = (status, body, extra = {}) => ({ status, body, ...extra });
const fail = (status, message, extra) => res(status, { ok: false, message }, extra);
const unavailable = () => fail(503, COPY.unavailable);

const ACTIONS = Object.freeze({
  approve: Object.freeze({ from: Object.freeze(['held']), to: 'visible' }),
  hide: Object.freeze({ from: Object.freeze(['visible', 'held']), to: 'hidden' }),
  restore: Object.freeze({ from: Object.freeze(['hidden']), to: 'visible' }),
});
const COMMENT_ID = /^cmt_[0-9a-f]{32}$/;
const CURSOR = /^(\d{1,16})\.(cmt_[0-9a-f]{32})$/;

// ---------------- pure helpers (exported for the checks) ----------------
// plain text only: tabs/newlines become a space, control, zero-width and bidi characters are removed, runs of spaces collapse, then trim
export function cleanText(raw) {
  if (typeof raw !== 'string' || raw.length > COMMUNITY.rawMax) return null;
  return raw.toWellFormed().replace(/[\t\r\n\u2028\u2029]+/g, ' ')
    .replace(/[\u0000-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\uFFF9-\uFFFB]/g, '')
    .normalize('NFC').replace(/ {2,}/g, ' ').trim();
}
const codePoints = (s) => Array.from(s).length;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BLOCK_RE = new RegExp('(?<![a-z0-9])(?:' + COMMUNITY.blocklist.map((w) => escapeRe(w).replace(/ /g, '\\s+')).join('|') + ')(?![a-z0-9])');
const LINK_RES = [
  /(?:https?|ftp|file|mailto|tel|data|javascript):|\/\/|(?<![a-z0-9])www\s?[.。]/,
  new RegExp('[a-z0-9-]+(?:\\.|\\s*\\(dot\\)\\s*|\\s*\\[dot\\]\\s*|\\s+dot\\s+)(?:' + COMMUNITY.linkTlds.join('|') + ')(?![a-z0-9])'),
  /[a-z0-9._-]+@[a-z0-9-]+\./,
];
// 'link' | 'blocklist' | null  (matched on NFKC-folded lower case, so full-width and styled letters do not slip by)
export function holdWord(body) {
  const s = String(body).normalize('NFKC').toLowerCase();
  if (LINK_RES.some((re) => re.test(s))) return 'link';
  if (BLOCK_RE.test(s)) return 'blocklist';
  return null;
}
// the average to one decimal, only from 3 ratings; integer arithmetic so x.x5 always rounds up and never wobbles
export const averageOf = (n, sum) => (n >= COMMUNITY.minRatingsForAvg ? Math.floor((sum * 20 + n) / (2 * n)) / 10 : null);

// ---------------- context ----------------
const recordKeysOf = (a) => (a && a.recordKeys && typeof a.recordKeys.has === 'function' && a.recordKeys.size > 0 ? a.recordKeys : null);
const validKey = (keys, k) => typeof k === 'string' && keys.has(k);
const isOwner = (user) => !!user && user.role === COMMUNITY.ownerRole;

// -> { c, user, keys } | { response }. need: 'none' (public read) | 'user' (signed in) | 'named' (signed in with a username)
async function open(a, need) {
  const keys = recordKeysOf(a);
  const s = await sessionUser(a);
  if (!s.c || !keys) return { response: unavailable() };
  if (need !== 'none' && !s.user) return { response: fail(401, COPY.notSignedIn) };
  if (need === 'named' && !s.user.username) return { response: fail(403, COPY.needName) };
  return { c: s.c, user: s.user, keys };
}

// rules = RATE_LIMITS entries. Peek them all first so a refusal by one rule does not burn a slot of another, then record. -> null | a 429 result
async function gate(c, rules, key) {
  for (const r of rules) {
    const d = await c.limiter.peek(r, key);
    if (!d.allowed) return fail(429, COPY.tooMany, { retryAfterS: d.retryAfterSec });
  }
  for (const r of rules) {
    const d = await c.limiter.check(r, key);
    if (!d.allowed) return fail(429, COPY.tooMany, { retryAfterS: d.retryAfterSec });
  }
  return null;
}
const isNewAccount = (c, user) => c.now() - Number(user.createdAt) < RATE_LIMITS.communityNewAccountMs;

async function ratingNumbers(c, key) {
  const r = await c.db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(score), 0) AS s FROM ratings WHERE record_key = ?1').bind(key).first();
  const n = r ? Number(r.n) : 0;
  return { avg: averageOf(n, r ? Number(r.s) : 0), count: n };
}
const commentView = (row, me) => ({ id: row.id, username: row.username, at: Number(row.created_at), body: row.body, state: row.state, mine: !!me && row.user_id === me });

// ---------------- summary ----------------
export async function summary(a = {}) {
  try {
    const o = await open(a, 'none');
    if (o.response) return o.response;
    const { c, user, keys } = o;
    if (!validKey(keys, a.record_key)) return fail(400, COPY.badRecord);
    let cur = null;
    if (a.cursor !== undefined && a.cursor !== null && a.cursor !== '') {
      const m = typeof a.cursor === 'string' ? CURSOR.exec(a.cursor) : null;
      if (!m) return fail(400, COPY.badRequest);
      cur = { at: Number(m[1]), id: m[2] };
    }
    const owner = isOwner(user);
    const { avg, count } = await ratingNumbers(c, a.record_key);
    let mine = null;
    if (user) {
      const m = await c.db.prepare('SELECT score FROM ratings WHERE record_key = ?1 AND user_id = ?2').bind(a.record_key, user.id).first();
      mine = m ? Number(m.score) : null;
    }
    // visible to all; held also to its author and the owner; hidden only to the owner (so Restore has something to act on)
    const rows = (await c.db.prepare(
      "SELECT c.id AS id, c.body AS body, c.created_at AS created_at, c.state AS state, c.user_id AS user_id, u.username AS username FROM comments c JOIN users u ON u.id = c.user_id "
      + "WHERE c.record_key = ?1 AND (c.state = 'visible' OR (c.state = 'held' AND (c.user_id = ?2 OR ?3 = 1)) OR (c.state = 'hidden' AND ?3 = 1)) "
      + 'AND (?4 IS NULL OR c.created_at < ?4 OR (c.created_at = ?4 AND c.id < ?5)) ORDER BY c.created_at DESC, c.id DESC LIMIT ?6',
    ).bind(a.record_key, user ? user.id : '', owner ? 1 : 0, cur ? cur.at : null, cur ? cur.id : '', COMMUNITY.pageSize + 1).all()).results || [];
    const page = rows.slice(0, COMMUNITY.pageSize);
    const last = page[page.length - 1];
    return res(200, {
      ok: true, record_key: a.record_key, avg, count, mine, owner, commentMax: COMMUNITY.commentMax, scoreMin: COMMUNITY.scoreMin, scoreMax: COMMUNITY.scoreMax,
      comments: page.map((r) => commentView(r, user && user.id)),
      next: rows.length > COMMUNITY.pageSize && last ? Number(last.created_at) + '.' + last.id : null,
    });
  } catch (_) {
    return unavailable();
  }
}

// ---------------- rate ----------------
export async function rate(a = {}) {
  try {
    const o = await open(a, 'named');
    if (o.response) return o.response;
    const { c, user, keys } = o;
    if (!validKey(keys, a.record_key)) return fail(400, COPY.badRecord);
    if (!Number.isInteger(a.score) || a.score < COMMUNITY.scoreMin || a.score > COMMUNITY.scoreMax) return fail(400, COPY.badScore);
    const blocked = await gate(c, [RATE_LIMITS.ratingPerHour], 'rate:' + user.id);
    if (blocked) return blocked;
    await c.db.prepare('INSERT INTO ratings (record_key, user_id, score, updated_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (record_key, user_id) DO UPDATE SET score = excluded.score, updated_at = excluded.updated_at')
      .bind(a.record_key, user.id, a.score, c.now()).run();
    return res(200, { ok: true, record_key: a.record_key, mine: a.score, ...(await ratingNumbers(c, a.record_key)) });
  } catch (_) {
    return unavailable();
  }
}

// ---------------- comment ----------------
export async function comment(a = {}) {
  try {
    const o = await open(a, 'named');
    if (o.response) return o.response;
    const { c, user, keys } = o;
    if (!validKey(keys, a.record_key)) return fail(400, COPY.badRecord);
    const body = cleanText(a.body);
    if (body === null || body.length === 0 || codePoints(body) > COMMUNITY.commentMax) return fail(400, COPY.badComment);

    const young = isNewAccount(c, user);
    const blocked = await gate(c, young ? [RATE_LIMITS.commentPerHour, RATE_LIMITS.commentNewAccount] : [RATE_LIMITS.commentPerHour], 'comment:' + user.id);
    if (blocked) return blocked;

    // held when the text is link-like / on the blocklist (decided here), or when it is a young account's FIRST comment. That last test is made INSIDE the insert
    // (NOT EXISTS on the same table), so three parallel first comments cannot all pass it. The state that was stored is read back below.
    const why = holdWord(body);
    const id = 'cmt_' + randomHex(16);
    const at = c.now();
    await c.db.batch([
      c.db.prepare("INSERT INTO comments (id, record_key, user_id, body, created_at, state) SELECT ?1, ?2, ?3, ?4, ?5, CASE WHEN ?6 IS NOT NULL OR (?7 = 1 AND NOT EXISTS (SELECT 1 FROM comments WHERE user_id = ?3)) THEN 'held' ELSE 'visible' END")
        .bind(id, a.record_key, user.id, body, at, why, young ? 1 : 0),
      c.db.prepare("INSERT INTO mod_log (at, comment_id, actor, action, from_state, to_state, detail) SELECT ?2, id, ?3, 'create', NULL, state, CASE WHEN ?4 IS NOT NULL THEN ?4 WHEN state = 'held' THEN 'first' END FROM comments WHERE id = ?1")
        .bind(id, at, user.id, why),
    ]);
    const stored = await c.db.prepare('SELECT state FROM comments WHERE id = ?1').bind(id).first();
    const state = stored ? stored.state : 'held';
    return res(200, { ok: true, comment: { id, username: user.username, at, body, state, mine: true }, ...(state === 'held' ? { message: COPY.held } : {}) });
  } catch (_) {
    return unavailable();
  }
}

// ---------------- report ----------------
export async function report(a = {}) {
  try {
    const o = await open(a, 'named');   // a name is required: throwaway nameless accounts must not be able to hide other people's comments
    if (o.response) return o.response;
    const { c, user } = o;
    if (typeof a.comment_id !== 'string' || !COMMENT_ID.test(a.comment_id)) return fail(400, COPY.badRequest);
    let reason = null;
    if (a.reason !== undefined && a.reason !== null && a.reason !== '') {
      const t = cleanText(a.reason);
      if (t === null) return fail(400, COPY.badRequest);
      reason = Array.from(t).slice(0, COMMUNITY.reasonMax).join('') || null;
    }
    const row = await c.db.prepare('SELECT id, user_id, state FROM comments WHERE id = ?1').bind(a.comment_id).first();
    if (!row || row.state !== 'visible') return fail(404, COPY.notFound);   // what you cannot see you cannot report
    if (row.user_id === user.id) return fail(400, COPY.ownReport);
    const dup = await c.db.prepare('SELECT 1 AS x FROM reports WHERE comment_id = ?1 AND reporter_id = ?2').bind(a.comment_id, user.id).first();
    if (dup) return res(200, { ok: true, reported: true, already: true, hidden: false });
    const blocked = await gate(c, [isNewAccount(c, user) ? RATE_LIMITS.reportNewAccount : RATE_LIMITS.reportPerDay], 'report:' + user.id);
    if (blocked) return blocked;

    const at = c.now();
    // the 3rd distinct reporter hides it. Only reports AFTER the owner's last approve/restore count, so a restored comment is not hidden again by one more report
    // (and it is one report per person, so after a restore it takes 3 NEW reporters).
    const due = "state = 'visible' AND (SELECT COUNT(*) FROM reports r WHERE r.comment_id = ?1 AND r.at > COALESCE((SELECT MAX(m.at) FROM mod_log m WHERE m.comment_id = ?1 AND m.action IN ('approve', 'restore')), 0)) >= ?2";
    let out;
    try {
      out = await c.db.batch([
        c.db.prepare('INSERT INTO reports (id, comment_id, reporter_id, reason, at) VALUES (?1, ?2, ?3, ?4, ?5)').bind('rpt_' + randomHex(16), a.comment_id, user.id, reason, at),
        c.db.prepare("INSERT INTO mod_log (at, comment_id, actor, action, from_state, to_state, detail) SELECT ?3, id, 'auto', 'auto_hide', 'visible', 'hidden', 'reports' FROM comments WHERE id = ?1 AND " + due).bind(a.comment_id, COMMUNITY.reportsToHide, at),
        c.db.prepare("UPDATE comments SET state = 'hidden' WHERE id = ?1 AND " + due).bind(a.comment_id, COMMUNITY.reportsToHide),
      ]);
    } catch (e) {
      if (isUnique(e)) return res(200, { ok: true, reported: true, already: true, hidden: false });   // two taps at once: one report stands
      throw e;
    }
    return res(200, { ok: true, reported: true, already: false, hidden: Number(out[2].meta.changes) === 1 });
  } catch (_) {
    return unavailable();
  }
}

// ---------------- moderate (owner) and deleteOwn (author): one guarded, logged state change (stateChange, below) ----------------
export async function moderate(a = {}) {
  try {
    const o = await open(a, 'user');
    if (o.response) return o.response;
    const { c, user } = o;
    if (!isOwner(user)) return fail(403, COPY.forbidden);
    const act = typeof a.action === 'string' && Object.prototype.hasOwnProperty.call(ACTIONS, a.action) ? ACTIONS[a.action] : null;
    if (!act || typeof a.comment_id !== 'string' || !COMMENT_ID.test(a.comment_id)) return fail(400, COPY.badRequest);
    const row = await c.db.prepare('SELECT state FROM comments WHERE id = ?1').bind(a.comment_id).first();
    if (!row) return fail(404, COPY.notFound);
    if (!act.from.includes(row.state)) return fail(409, COPY.conflict);
    const changed = await stateChange(c, a.comment_id, act.from, act.to, user.id, a.action, null);
    return changed ? res(200, { ok: true, id: a.comment_id, state: act.to }) : fail(409, COPY.conflict);
  } catch (_) {
    return unavailable();
  }
}

export async function deleteOwn(a = {}) {
  try {
    const o = await open(a, 'user');
    if (o.response) return o.response;
    const { c, user } = o;
    if (typeof a.comment_id !== 'string' || !COMMENT_ID.test(a.comment_id)) return fail(400, COPY.badRequest);
    const row = await c.db.prepare('SELECT user_id, state FROM comments WHERE id = ?1').bind(a.comment_id).first();
    if (!row) return fail(404, COPY.notFound);
    if (row.user_id !== user.id) return fail(403, COPY.forbidden);
    if (row.state === 'hidden') return res(200, { ok: true, id: a.comment_id, state: 'hidden', already: true });
    const changed = await stateChange(c, a.comment_id, ['visible', 'held'], 'hidden', user.id, 'delete_own', user.id);
    return changed ? res(200, { ok: true, id: a.comment_id, state: 'hidden' }) : fail(409, COPY.conflict);
  } catch (_) {
    return unavailable();
  }
}

// log + update in ONE batch with the SAME guard (id, the author when given, state in `from`), so a lost race changes nothing and logs nothing. -> true when it changed
// Every ?N below is used (no gaps): the log binds [id, at, actor, action, to, author, ...from]; the update binds [id, to, author, ...from].
async function stateChange(c, id, from, to, actor, action, authorId) {
  const marks = (first) => from.map((_, i) => '?' + (i + first)).join(', ');
  const at = c.now();
  const out = await c.db.batch([
    c.db.prepare('INSERT INTO mod_log (at, comment_id, actor, action, from_state, to_state, detail) SELECT ?2, id, ?3, ?4, state, ?5, NULL FROM comments WHERE id = ?1 AND (?6 IS NULL OR user_id = ?6) AND state IN (' + marks(7) + ')')
      .bind(id, at, actor, action, to, authorId, ...from),
    c.db.prepare('UPDATE comments SET state = ?2 WHERE id = ?1 AND (?3 IS NULL OR user_id = ?3) AND state IN (' + marks(4) + ')').bind(id, to, authorId, ...from),
  ]);
  return Number(out[1].meta.changes) === 1;
}
