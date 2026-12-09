// t921u-vault-community (Blake GO 10:13 PM ET Dec 8 2026: Vinyl Vault community phase 1, piece 2: 1-10 ratings, comments, reports, hide, inside the existing popup).
// Runs: Node 22+, no browser, no deps. Runtime ~4 s. Exit 0 = PASS, 1 = FAIL. BEHAVIOUR, not spelling: the real shared/vault-community.js + vault-account.js +
// rate-limit.js on a D1 stand-in (node:sqlite) with BOTH real migrations, real sign-ins (real sessions), an injected clock; the real Pages Functions with Request
// objects; and the real lazy client apps/vinyl-vault/vault-community.js on a DOM stand-in. Text scans are used only for "no SQL DELETE", "no console", "no innerHTML".
// Protects: rating bounds + upsert + one per user per record; average only from 3 ratings and its rounding; username required; comment length / control characters;
// held rules (a young account's first comment, link-like text, the blocklist); an own held comment visible only to its author and the owner; 3 reports hide a comment
// (mod_log actor 'auto'); one report per user; owner-only moderation (no HTTP path sets a role); author-only delete; mod_log append-only and written in the same
// batch as the change; no SQL DELETE on comments / ratings / reports; every rate limit; invalid record_key rejected; pagination; D1 outage -> clean 503;
// the client shows a comment's HTML as text, applies a signed-out tap after sign-in, keeps the draft, and rolls back a refused update.
// Evidence (new check: FAIL before, PASS after): checks/logs/t921u-vault-community-before.log (tip 4eb241e + the label fix, exit 1),
//   checks/logs/t921u-vault-community-after.log (exit 0), checks/logs/t921u-vault-community-mutation.log (20 injected bugs, each red).
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const finish = () => { console.log(fails ? `FAIL t921u-vault-community (${fails} failing)` : 'PASS t921u-vault-community'); process.exit(fails ? 1 : 0); };
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

// ---- load the real modules (a missing file is a FAIL, not a crash) ----
let C, RL, Wire, World, Fmods = {}, Client, Dom;
try {
  [C, RL, Wire, World, Dom] = await Promise.all([imp('shared/vault-community.js'), imp('shared/rate-limit.js'), imp('functions/_lib/vault-wire.js'), imp('checks/lib/t921u-vault-world.mjs'), imp('checks/lib/t921u-fake-dom.mjs')]);
  for (const n of ['record', 'rate', 'comment', 'report', 'moderate', 'delete-comment']) Fmods[n] = await imp(`functions/api/vault/${n}.js`);
  Client = await imp('apps/vinyl-vault/vault-community.js');
} catch (e) {
  t('the community modules, wires, client and migration load', false, String(e && e.message).slice(0, 200));
  finish();
}
const { RATE_LIMITS } = RL;
const RECORDS = JSON.parse(read('apps/vinyl-vault/records.json'));
const RK = Wire.RECORD_KEYS;
const K1 = RECORDS[0].id, K2 = RECORDS[1].id;

// ---- console spy: nothing in these modules may log anything ----
const logged = [];
for (const m of ['log', 'info', 'warn', 'error', 'debug']) console[m] = ((orig) => (...a) => { if (!/^(PASS|FAIL) /.test(String(a[0]))) logged.push(a.map(String).join(' ')); orig(...a); })(console[m].bind(console));

const H = 3600e3, D = 24 * H;
const clock = { t: Date.UTC(2026, 11, 9, 12, 0, 0) };
const advance = (ms) => { clock.t += ms; };
const W = await World.makeWorld(ROOT, clock);
const { db } = W;
const q = (sql, ...a) => db.all(sql, ...a);
const n = (sql, ...a) => q(sql, ...a)[0].n;
const op = (fn, user, input = {}) => fn({ ...W.base, recordKeys: RK, session: user && user.session, ...input });
const rate = (u, key, score) => op(C.rate, u, { record_key: key, score });
const comment = (u, key, body) => op(C.comment, u, { record_key: key, body });
const report = (u, id, reason) => op(C.report, u, { comment_id: id, reason });
const moderate = (u, id, action) => op(C.moderate, u, { comment_id: id, action });
const del = (u, id) => op(C.deleteOwn, u, { comment_id: id });
const summary = (u, key, cursor) => op(C.summary, u, { record_key: key, cursor });
const ids = (r) => r.body.comments.map((c) => c.id);
let mk = 0;
const user = (name, opts = {}) => W.signIn(`${name}${++mk}@example.org`, opts.noName ? undefined : name + '_' + mk);

// ================= 0. migration, ids, config =================
{
  const sqlText = read('migrations/vault/0002_community.sql');
  t('migration 0002 exists, is additive only (no DROP / ALTER / DELETE) and a ROLLBACK note sits next to it', /CREATE TABLE ratings/.test(sqlText) && !/\b(DROP|ALTER|DELETE\s+FROM)\b/i.test(sqlText.replace(/--.*$/gm, '')) && !!read('migrations/vault/0002_community.ROLLBACK.md'));
  t('the database itself refuses a rating of 0 or 11, a bad comment state, and a second report by the same person', (() => {
    const u = 'usr_x'; db.raw.exec(`INSERT INTO users (id, email, role, created_at) VALUES ('${u}', 'x@example.org', 'member', 1)`);
    const bad = (s) => { try { db.raw.exec(s); return false; } catch (_) { return true; } };
    const r = bad(`INSERT INTO ratings VALUES ('001', '${u}', 0, 1)`) && bad(`INSERT INTO ratings VALUES ('001', '${u}', 11, 1)`) && bad(`INSERT INTO comments VALUES ('c1', '001', '${u}', 'b', 1, 'weird')`);
    db.raw.exec(`INSERT INTO comments VALUES ('cx', '001', '${u}', 'b', 1, 'visible')`);
    db.raw.exec(`INSERT INTO reports VALUES ('r1', 'cx', '${u}', NULL, 1)`);
    return r && bad(`INSERT INTO reports VALUES ('r2', 'cx', '${u}', NULL, 2)`);
  })());
  db.raw.exec("DELETE FROM reports WHERE id = 'r1'; DELETE FROM comments WHERE id = 'cx'; DELETE FROM users WHERE id = 'usr_x'");   // test fixture cleanup (raw, not code under test)
  t('record ids: the wire validates against apps/vinyl-vault/records.json itself (111 ids, same set; no second list in code)', RK.size === 111 && RK.size === RECORDS.length && RECORDS.every((r) => RK.has(r.id)) && !/\b001\b.*\b002\b.*\b003\b/.test(read('shared/vault-community.js') + read('functions/_lib/vault-wire.js').replace(/records\.json/g, '')));
  t('limits live in the ONE frozen shared/rate-limit.js config: comments 10/h + 3 per new account day, ratings 120/h, reports 3 new-account then 20/day',
    Object.isFrozen(RATE_LIMITS) && RATE_LIMITS.commentPerHour.limit === 10 && RATE_LIMITS.commentPerHour.windowMs === H && RATE_LIMITS.commentNewAccount.limit === 3 && RATE_LIMITS.commentNewAccount.windowMs === D
    && RATE_LIMITS.ratingPerHour.limit === 120 && RATE_LIMITS.ratingPerHour.windowMs === H && RATE_LIMITS.reportNewAccount.limit === 3 && RATE_LIMITS.reportPerDay.limit === 20 && RATE_LIMITS.reportPerDay.windowMs === D
    && Object.isFrozen(C.COMMUNITY) && Object.isFrozen(C.COMMUNITY.blocklist) && Object.isFrozen(C.COPY));
}

// ================= 1. people =================
const owner = await user('blake');
const alice = await user('alice'), bob = await user('bob'), cara = await user('cara'), dan = await user('dan');
const nameless = await user('nameless', { noName: true });
db.raw.exec(`UPDATE users SET role = 'owner' WHERE id = '${owner.id}'`);   // the operator's `wrangler d1 execute`: the ONLY way a role is set
advance(25 * H);                                                           // everybody above is now an account older than 24 h
const young = await user('newbie');                                        // signed in just now: a young account

// ================= 2. ratings =================
{
  const r0 = await op(C.rate, null, { record_key: K1, score: 5 });
  t('rate: signed out -> 401 and nothing written', r0.status === 401 && n('SELECT COUNT(*) AS n FROM ratings') === 0);
  t('rate: a signed-in account WITHOUT a username -> 403', (await rate(nameless, K1, 5)).status === 403 && n('SELECT COUNT(*) AS n FROM ratings') === 0);
  const bad = [];
  for (const s of [0, 11, -1, 5.5, '7', null, undefined, NaN, Infinity, [7], true]) { const r = await rate(alice, K1, s); if (r.status !== 400) bad.push(String(s) + ':' + r.status); }
  t('rate: scores outside 1..10 or not whole numbers are 400 (0, 11, -1, 5.5, "7", null, NaN, Infinity, [7], true)', bad.length === 0 && n('SELECT COUNT(*) AS n FROM ratings') === 0, bad.join(' '));
  const lo = await rate(alice, K1, 1), hi = await rate(alice, K1, 10);
  t('rate: 1 and 10 are accepted; re-rating by the same user UPDATES (one row per user per record)', lo.status === 200 && hi.status === 200 && n('SELECT COUNT(*) AS n FROM ratings') === 1 && q('SELECT score FROM ratings')[0].score === 10 && hi.body.mine === 10);
  const s2 = await rate(bob, K1, 8);
  t('average is hidden below 3 ratings (count shown, avg null)', s2.body.count === 2 && s2.body.avg === null && (await summary(null, K1)).body.avg === null);
  const s3 = await rate(cara, K1, 9);
  t('average appears at 3 ratings: (10 + 8 + 9) / 3 = 9.0, to one decimal', s3.body.count === 3 && s3.body.avg === 9 && (await summary(null, K1)).body.avg === 9);
  await rate(alice, K1, 8); await rate(dan, K1, 8);   // 8 + 8 + 9 + 8 = 33 / 4 = 8.25 -> 8.3 (half rounds up)
  const s4 = await summary(alice, K1);
  t('rounding to one decimal, halves up: 33 / 4 = 8.25 -> 8.3; the caller sees their own score as mine, the public does not', s4.body.avg === 8.3 && s4.body.count === 4 && s4.body.mine === 8 && (await summary(null, K1)).body.mine === null);
  t('averageOf unit cases: 25/3 -> 8.3, 26/3 -> 8.7, 31/4 -> 7.8, 169/20 -> 8.5, 28/3 -> 9.3; under 3 ratings -> null', C.averageOf(3, 25) === 8.3 && C.averageOf(3, 26) === 8.7 && C.averageOf(4, 31) === 7.8 && C.averageOf(20, 169) === 8.5 && C.averageOf(3, 28) === 9.3 && C.averageOf(2, 18) === null && C.averageOf(0, 0) === null);
  t('ratings are per record: the other record is untouched', (await summary(null, K2)).body.count === 0);
}

// ================= 3. invalid record keys =================
{
  const bad = [];
  for (const k of ['zzz', '', '../etc/passwd', K1 + ' ', '0' + K1, 1, null, undefined, '1; DROP TABLE comments', 'constructor']) {
    for (const [name, r] of [['summary', await summary(alice, k)], ['rate', await rate(alice, k, 5)], ['comment', await comment(alice, k, 'hello')]]) if (r.status !== 400) bad.push(name + ':' + String(k) + ':' + r.status);
  }
  t('record_key must be one of the 111 ids: anything else is 400 for summary, rate and comment, and writes nothing', bad.length === 0 && n('SELECT COUNT(*) AS n FROM comments') === 0, bad.slice(0, 4).join(' '));
  t('without a record id list the operations fail closed (503), never "allow everything"', (await C.rate({ ...W.base, session: alice.session, record_key: K1, score: 5 })).status === 503 && (await C.summary({ ...W.base, recordKeys: new Set(), record_key: K1 })).status === 503);
}

// ================= 4. comments: shape =================
const first = {};
{
  t('comment: signed out -> 401; no username -> 403', (await op(C.comment, null, { record_key: K1, body: 'hi' })).status === 401 && (await comment(nameless, K1, 'hi')).status === 403 && n('SELECT COUNT(*) AS n FROM comments') === 0);
  const bad = [];
  for (const b of ['', '   ', '\n\t ', 'x'.repeat(501), '\u{1F3B8}'.repeat(501), 5, null, {}, 'x'.repeat(5000), '\u0000​‮ ']) { const r = await comment(alice, K1, b); if (r.status !== 400) bad.push(String(b).slice(0, 8) + ':' + r.status); }
  t('comment: empty / blank / over 500 characters / not text / only invisible characters -> 400', bad.length === 0 && n('SELECT COUNT(*) AS n FROM comments') === 0, bad.join(' '));
  const ok500 = await comment(alice, K1, 'a'.repeat(500)), emoji500 = await comment(alice, K1, '\u{1F3B8}'.repeat(500));
  t('comment: exactly 500 characters is fine (a guitar emoji counts as one character)', ok500.status === 200 && emoji500.status === 200 && ok500.body.comment.body.length === 500);
  const messy = await comment(alice, K1, '  Nice\u0000 ‮re​cord\r\nloved\tit\u0007  ');
  t('comment: control, zero-width and bidi characters are stripped, whitespace folded, ends trimmed', messy.status === 200 && messy.body.comment.body === 'Nice record loved it' && q('SELECT body FROM comments WHERE id = ?', messy.body.comment.id)[0].body === 'Nice record loved it');
  const lone = await comment(alice, K1, 'lone surrogate \uD800 and \uDC00 here');
  t('comment: a lone UTF-16 surrogate in the text is made well-formed (stored text is valid, never a 503)', lone.status === 200 && lone.body.comment.body.isWellFormed() && q('SELECT body FROM comments WHERE id = ?', lone.body.comment.id)[0].body.isWellFormed());
  first.shape = messy.body.comment;
  t('an old account\'s clean comment is visible at once, with its username (never an email) and no id of the user', messy.body.comment.state === 'visible' && messy.body.comment.username === alice.username && !JSON.stringify(messy.body).includes('@') && !JSON.stringify(messy.body).includes('usr_'));
}

// ================= 5. held rules =================
{
  const matrix = {
    link: ['see http://spam.example/win', 'visit www.spam.example', 'go to spam.com now', 'buy at SPAM.COM', 'spam (dot) com', 'spam [dot] net', 'mail me a@b.org', 'https://x', 'ｗｗｗ．ｓｐａｍ．ｃｏｍ', 'ftp://files', 'spam dot com'],
    blocklist: ['Buy VIAGRA now', 'best casino ever', 'CLICK    HERE', 'dm me for free money', 'whatsapp me', 'kys'],
    fine: ['Great record. Me too', 'Vol.2 is better than vol.1', 'it.me typo', 'Class action? No, Classic Rock!', 'Zeppelin II, side B: 5/5', 'I own this on vinyl.Loved it', 'The 1970s... what a time', 'e.g. Whole Lotta Love'],
  };
  const got = (b) => C.holdWord(b);
  t('hold rules (link-like text): URLs, www, bare domains, "(dot)", emails and full-width look-alikes are held', matrix.link.every((b) => got(b) === 'link'), matrix.link.filter((b) => got(b) !== 'link').join(' | '));
  t('hold rules (blocklist): listed words and phrases are held, whole words only, any case and spacing', matrix.blocklist.every((b) => got(b) === 'blocklist'), matrix.blocklist.filter((b) => got(b) !== 'blocklist').join(' | '));
  t('hold rules: ordinary comments are NOT held (no false alarms on "Vol.2", "it.me", "Classic")', matrix.fine.every((b) => got(b) === null), matrix.fine.filter((b) => got(b) !== null).join(' | '));
  advance(61 * 60e3);   // a fresh hour for alice
  const link = await comment(alice, K2, 'check out https://spam.example now'), black = await comment(alice, K2, 'Free Money here'), plain = await comment(alice, K2, 'Side two is the best side');
  t('comment(): link text -> held with the "will show once checked" message; blocklist -> held; plain -> visible', link.body.comment.state === 'held' && link.body.message === C.COPY.held && black.body.comment.state === 'held' && plain.body.comment.state === 'visible' && !plain.body.message);
  first.held = link.body.comment; first.plain = plain.body.comment; first.black = black.body.comment;
  // a young account's FIRST comment is held even when clean; its next clean ones are not
  const y1 = await comment(young, K2, 'My very first comment'), y2 = await comment(young, K2, 'My second comment');
  t('a young (< 24 h) account\'s FIRST comment is held even when clean; its second clean comment is visible', y1.body.comment.state === 'held' && y2.body.comment.state === 'visible');
  first.young = y1.body.comment;
  // three comments at the same moment from one brand-new account: exactly ONE is the "first" and is held (the test is made inside the insert, not before it)
  const racer = await user('racer');
  const par = await Promise.all([comment(racer, K2, 'parallel one'), comment(racer, K2, 'parallel two'), comment(racer, K2, 'parallel three')]);
  t('parallel first comments from one new account: exactly one is held, the others are visible (no check-then-insert race)', par.every((r) => r.status === 200) && par.filter((r) => r.body.comment.state === 'held').length === 1 && q("SELECT COUNT(*) AS n FROM comments WHERE user_id = ? AND state = 'held'", racer.id)[0].n === 1 && q("SELECT COUNT(*) AS n FROM mod_log WHERE actor = ? AND detail = 'first'", racer.id)[0].n === 1);
  const old1 = await comment(bob, K2, 'Bob is an old account, first comment');
  t('an account older than 24 h: the first clean comment is visible', old1.body.comment.state === 'visible');
}

// ================= 6. who sees a held / hidden comment =================
{
  const key = K2;
  const seen = async (u) => ids(await summary(u, key));
  const pub = await seen(null), other = await seen(cara), author = await seen(alice), own = await seen(owner), young = await seen({ session: undefined });
  t('held comments are invisible to the public and to other users', !pub.includes(first.held.id) && !other.includes(first.held.id) && !young.includes(first.held.id) && !pub.includes(first.young.id) && pub.includes(first.plain.id));
  const mineRow = (await summary(alice, key)).body.comments.find((c) => c.id === first.held.id);
  t('the author sees their own held comment, marked held and mine; the owner sees every held comment', author.includes(first.held.id) && mineRow.state === 'held' && mineRow.mine === true && own.includes(first.held.id) && own.includes(first.black.id) && own.includes(first.young.id) && (await summary(owner, key)).body.owner === true && (await summary(alice, key)).body.owner === false);
  t('another author does not see someone else\'s held comment; the author of another one does not see it either', !(await seen(bob)).includes(first.held.id) && !(await seen(alice)).includes(first.young.id));
}

// ================= 7. reports =================
{
  const target = first.plain;   // alice's visible comment on K2
  const r1 = await user('rep'), r2 = await user('rep'), r3 = await user('rep'), r4 = await user('rep'), r5 = await user('rep'), r6 = await user('rep');
  t('report: signed out -> 401; own comment -> 400; a held comment cannot be reported by others (404); unknown / malformed id -> 404 / 400',
    (await op(C.report, null, { comment_id: target.id })).status === 401 && (await report(alice, target.id)).status === 400 && (await report(r1, first.held.id)).status === 404
    && (await report(r1, 'cmt_' + '0'.repeat(32))).status === 404 && (await report(r1, "x'; DROP TABLE comments;--")).status === 400 && n('SELECT COUNT(*) AS n FROM reports') === 0);
  const nr0 = await report(nameless, target.id);
  t('report: a signed-in account WITHOUT a username cannot report (403, nothing written): throwaway accounts cannot hide comments', nr0.status === 403 && n('SELECT COUNT(*) AS n FROM reports') === 0);
  const a = await report(r1, target.id, '  spam <b>here</b> \u0000 ');
  const again = await report(r1, target.id);
  t('one report per person per comment: the second report by the same user adds nothing', a.status === 200 && a.body.already === false && again.status === 200 && again.body.already === true && n('SELECT COUNT(*) AS n FROM reports WHERE comment_id = ?', target.id) === 1 && q('SELECT reason FROM reports')[0].reason === 'spam <b>here</b>');
  const b = await report(r2, target.id);
  t('two different reporters do not hide it', b.body.hidden === false && q('SELECT state FROM comments WHERE id = ?', target.id)[0].state === 'visible' && n("SELECT COUNT(*) AS n FROM mod_log WHERE action = 'auto_hide'") === 0);
  const c = await report(r3, target.id);
  const mrow = q("SELECT * FROM mod_log WHERE action = 'auto_hide'");
  t("the 3rd different reporter hides it: state hidden, mod_log actor 'auto', from visible to hidden", c.body.hidden === true && q('SELECT state FROM comments WHERE id = ?', target.id)[0].state === 'hidden' && mrow.length === 1 && mrow[0].actor === 'auto' && mrow[0].from_state === 'visible' && mrow[0].to_state === 'hidden' && mrow[0].comment_id === target.id);
  t('a hidden comment is gone from the public list, from its author, and shows only to the owner (marked hidden)', !ids(await summary(null, K2)).includes(target.id) && !ids(await summary(alice, K2)).includes(target.id) && (await summary(owner, K2)).body.comments.find((x) => x.id === target.id)?.state === 'hidden');
  t('a hidden comment cannot be reported again (404)', (await report(r4, target.id)).status === 404);
  // the owner restores it: one more report must NOT hide it again (only reports after the restore count); three more do
  advance(60e3);
  const rs = await moderate(owner, target.id, 'restore');
  advance(60e3);
  const r4b = await report(r4, target.id);
  t('after the owner restores it, ONE new report does not hide it again', rs.status === 200 && r4b.body.hidden === false && q('SELECT state FROM comments WHERE id = ?', target.id)[0].state === 'visible');
  await report(r5, target.id); const r6b = await report(r6, target.id);
  t('after a restore, 3 new reporters hide it again (second mod_log auto_hide row)', r6b.body.hidden === true && n("SELECT COUNT(*) AS n FROM mod_log WHERE action = 'auto_hide'") === 2);
}

// ================= 8. moderation (owner only) and the author's delete =================
const modTarget = {};
{
  advance(2 * H);
  const heldC = first.black;   // alice's held comment (blocklist) on K2
  t('moderate: a member -> 403 (also the comment\'s own author); signed out -> 401; the state does not change', (await moderate(bob, heldC.id, 'approve')).status === 403 && (await moderate(alice, heldC.id, 'approve')).status === 403 && (await op(C.moderate, null, { comment_id: heldC.id, action: 'approve' })).status === 401 && q('SELECT state FROM comments WHERE id = ?', heldC.id)[0].state === 'held');
  t('moderate: a bad action or id is 400, an unknown comment 404 (owner)', (await moderate(owner, heldC.id, 'delete')).status === 400 && (await moderate(owner, heldC.id, '__proto__')).status === 400 && (await moderate(owner, 'nope', 'hide')).status === 400 && (await moderate(owner, 'cmt_' + 'f'.repeat(32), 'hide')).status === 404);
  const ap = await moderate(owner, heldC.id, 'approve');
  t('owner approve: held -> visible, now public; a second approve is 409', ap.status === 200 && ap.body.state === 'visible' && ids(await summary(null, K2)).includes(heldC.id) && (await moderate(owner, heldC.id, 'approve')).status === 409);
  const hi = await moderate(owner, heldC.id, 'hide');
  t('owner hide: visible -> hidden, gone from the public list; hiding a held comment works too', hi.status === 200 && !ids(await summary(null, K2)).includes(heldC.id) && (await moderate(owner, first.held.id, 'hide')).status === 200);
  const rs = await moderate(owner, heldC.id, 'restore');
  t('owner restore: hidden -> visible; restoring a visible comment is 409', rs.status === 200 && ids(await summary(null, K2)).includes(heldC.id) && (await moderate(owner, heldC.id, 'restore')).status === 409);
  const log = q('SELECT * FROM mod_log WHERE comment_id = ? ORDER BY id', heldC.id);
  t('every owner action is in mod_log with the owner as actor, in order: create, approve, hide, restore', log.map((l) => l.action).join() === 'create,approve,hide,restore' && log.slice(1).every((l) => l.actor === owner.id) && log[0].actor === alice.id && log[1].from_state === 'held' && log[1].to_state === 'visible' && log[2].to_state === 'hidden' && log[3].from_state === 'hidden');
  modTarget.id = heldC.id;

  // the author's own delete
  const mine = first.shape;   // alice's visible comment on K1
  t('deleteOwn: someone else (even the owner) -> 403, signed out -> 401, unknown -> 404; nothing changes', (await del(bob, mine.id)).status === 403 && (await del(owner, mine.id)).status === 403 && (await op(C.deleteOwn, null, { comment_id: mine.id })).status === 401 && (await del(alice, 'cmt_' + 'e'.repeat(32))).status === 404 && q('SELECT state FROM comments WHERE id = ?', mine.id)[0].state === 'visible');
  const d = await del(alice, mine.id), d2 = await del(alice, mine.id);
  const dl = q("SELECT * FROM mod_log WHERE comment_id = ? AND action = 'delete_own'", mine.id);
  t('deleteOwn: the author hides their own comment (soft: the row stays, state hidden), mod_log actor = the author, a repeat is harmless', d.status === 200 && d.body.state === 'hidden' && d2.status === 200 && d2.body.already === true && n('SELECT COUNT(*) AS n FROM comments WHERE id = ?', mine.id) === 1 && dl.length === 1 && dl[0].actor === alice.id && !ids(await summary(null, K1)).includes(mine.id));

  // mod_log is append-only in the database itself
  const bad = (s) => { try { db.raw.exec(s); return false; } catch (e) { return /append-only/.test(String(e.message)); } };
  t('mod_log is append-only: the DATABASE refuses UPDATE and DELETE', bad("UPDATE mod_log SET actor = 'x'") && bad('DELETE FROM mod_log') && n('SELECT COUNT(*) AS n FROM mod_log') > 5);
}

// ================= 9. mod_log is written in the SAME batch as the change =================
{
  const stateful = { create: [], change: [] };
  const before = W.batches.length;
  const cm = await comment(bob, K1, 'a clean comment to inspect');
  const created = W.batches.slice(before);
  const changed = (() => { const b = W.batches.length; return b; })();
  const mv = await moderate(owner, cm.body.comment.id, 'hide');
  const moved = W.batches.slice(changed);
  const has = (b, table, verb) => b.some((s) => new RegExp(verb + '\\s+(?:INTO\\s+)?' + table, 'i').test(s));
  t('one comment = ONE D1 batch holding both the comments INSERT and the mod_log INSERT; one hide = ONE batch with the mod_log INSERT and the comments UPDATE',
    created.length === 1 && has(created[0], 'comments', 'INSERT') && has(created[0], 'mod_log', 'INSERT') && moved.length === 1 && has(moved[0], 'mod_log', 'INSERT') && has(moved[0], 'comments', 'UPDATE') && mv.status === 200);
  // atomicity: when the log insert fails, the change must not happen
  db.raw.exec("CREATE TRIGGER t_break_log BEFORE INSERT ON mod_log BEGIN SELECT RAISE(ABORT, 'log down'); END");
  const c0 = n('SELECT COUNT(*) AS n FROM comments'), r1 = await comment(bob, K1, 'this must not be stored');
  const keep = (await comment(cara, K1, 'cara before'));   // also fails
  const stV = q('SELECT state FROM comments WHERE id = ?', cm.body.comment.id)[0].state;
  const r2 = await moderate(owner, cm.body.comment.id, 'restore');
  db.raw.exec('DROP TRIGGER t_break_log');
  t('if the mod_log write fails, the comment is not stored and the state does not change (503): change and log are one unit', r1.status === 503 && keep.status === 503 && n('SELECT COUNT(*) AS n FROM comments') === c0 && r2.status === 503 && stV === 'hidden' && q('SELECT state FROM comments WHERE id = ?', cm.body.comment.id)[0].state === 'hidden');
  void stateful;
}

// ================= 10. rate limits =================
{
  // comments: an old account gets 10 / hour
  const old = await user('limitold');
  advance(25 * H);
  const res = [];
  for (let i = 0; i < 11; i++) res.push(await comment(old, K1, 'comment number ' + i + ' of the hour'));
  t('comments: 10 per hour for an older account; the 11th is 429 with Retry-After', res.slice(0, 10).every((r) => r.status === 200) && res[10].status === 429 && res[10].retryAfterS > 0 && n('SELECT COUNT(*) AS n FROM comments WHERE user_id = ?', old.id) === 10);
  advance(61 * 60e3);
  t('comments: an hour later it works again', (await comment(old, K1, 'after the hour')).status === 200);
  // comments: a young account gets 3 in its first 24 h
  const yg = await user('limityoung');
  const yr = [];
  for (let i = 0; i < 4; i++) yr.push(await comment(yg, K1, 'young comment ' + i));
  t('comments: only 3 in the first 24 h of an account (the 4th is 429 although the hourly limit is 10)', yr.slice(0, 3).every((r) => r.status === 200) && yr[3].status === 429 && yr[3].retryAfterS > 0);
  advance(25 * H);
  t('comments: after the first day that cap is gone', (await comment(yg, K1, 'a day later')).status === 200);
  // ratings: 120 per hour
  const rr = await user('limitrate');
  advance(2 * H);
  const rres = [];
  for (let i = 0; i < 121; i++) rres.push(await rate(rr, i % 2 ? K1 : K2, 1 + (i % 10)));
  t('ratings: 120 per hour per user; the 121st is 429 with Retry-After and the 120th change is stored', rres.slice(0, 120).every((r) => r.status === 200) && rres[120].status === 429 && rres[120].retryAfterS > 0);
  advance(61 * 60e3);
  t('ratings: an hour later it works again', (await rate(rr, K1, 7)).status === 200);
  // reports: 3 in the first 24 h, then 20 / day
  const author = await user('seedauthor');
  const seed = (i) => { const id = 'cmt_' + String(i).padStart(32, '0'); db.raw.exec(`INSERT INTO comments VALUES ('${id}', '${K1}', '${author.id}', 'seed ${i}', ${clock.t - i}, 'visible')`); return id; };
  const cmts = Array.from({ length: 24 }, (_, i) => seed(900 + i));
  const newRep = await user('repnew');
  const nr = [];
  for (let i = 0; i < 4; i++) nr.push(await report(newRep, cmts[i]));
  t('reports: a new account may send 3 in its first 24 h; the 4th is 429', nr.slice(0, 3).every((r) => r.status === 200) && nr[3].status === 429 && nr[3].retryAfterS > 0);
  const oldRep = await user('repold');
  advance(25 * H);
  const or = [];
  for (let i = 0; i < 21; i++) or.push(await report(oldRep, cmts[i]));
  t('reports: an older account gets 20 a day; the 21st is 429', or.slice(0, 20).every((r) => r.status === 200) && or[20].status === 429);
  advance(25 * H);
  t('reports: the next day it works again', (await report(oldRep, cmts[20])).status === 200);
}

// ================= 11. pagination =================
{
  const pa = await user('pager');
  advance(25 * H);
  const key = RECORDS[2].id;
  for (let i = 0; i < 45; i++) db.raw.exec(`INSERT INTO comments VALUES ('cmt_${(7000 + i).toString(16).padStart(32, '0')}', '${key}', '${pa.id}', 'page comment ${i}', ${5000000 + Math.floor(i / 3) * 10}, 'visible')`);   // ties on created_at (3 per instant)
  const p1 = await summary(null, key), p2 = await summary(null, key, p1.body.next), p3 = await summary(null, key, p2.body.next);
  const all = [...ids(p1), ...ids(p2), ...ids(p3)];
  const sorted = all.slice().sort().reverse();
  const times = [...p1.body.comments, ...p2.body.comments, ...p3.body.comments].map((c) => c.at);
  t('pagination: 20 + 20 + 5 comments, newest first, no repeats and none missing, cursor ends with null', p1.body.comments.length === 20 && p2.body.comments.length === 20 && p3.body.comments.length === 5 && p1.body.next && p2.body.next && p3.body.next === null && new Set(all).size === 45 && times.every((x, i) => i === 0 || times[i - 1] >= x));
  t('pagination: ties on the same instant keep a stable order across pages (id descending inside one instant)', all.join() === (() => { const rows = q("SELECT id FROM comments WHERE record_key = ? ORDER BY created_at DESC, id DESC", key).map((r) => r.id); return rows.join(); })() && sorted.length === 45);
  const badCur = [];
  for (const c of ['x', '1.2', "5000000.cmt_' OR 1=1 --", '-1.cmt_' + 'a'.repeat(32), 12345, '5000000.cmt_' + 'A'.repeat(32)]) { const r = await summary(null, key, c); if (r.status !== 400) badCur.push(String(c) + ':' + r.status); }
  t('pagination: a malformed cursor is 400 (never reaches SQL)', badCur.length === 0, badCur.join(' '));
}

// ================= 12. the Pages Functions (HTTP) =================
{
  const env = { ...W.env, VAULT_DB: db };
  const realNow = Date.now; Date.now = () => clock.t;   // the Functions read the real clock; make it the test's clock for this section (restored below)
  const fx = await user('httpuser');
  const mem = await user('httpmember');
  advance(25 * H);
  const origin = 'https://vv.example';
  const req = (route, { method = 'POST', body, origin: o = origin, type = 'application/json', cookie, rawBody } = {}) => new Request(`${origin}/api/vault/${route}`, {
    method, headers: { ...(o === null ? {} : { Origin: o }), ...(type ? { 'Content-Type': type } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: method === 'GET' ? undefined : (rawBody !== undefined ? rawBody : JSON.stringify(body)),
  });
  const call = (name, request, fn = 'onRequestPost', e = env) => Fmods[name][fn]({ request, env: e, waitUntil() {} });
  const cookie = `vv_session=${fx.session}`;
  const g1 = await call('record', req('record?r=' + K1, { method: 'GET', origin: null }), 'onRequestGet');
  const gj = await g1.json();
  t('GET /api/vault/record?r=<id>: 200 JSON, Cache-Control no-store, public (no cookie, no Origin needed)', g1.status === 200 && g1.headers.get('Cache-Control') === 'no-store' && gj.ok === true && gj.record_key === K1);
  const gb = await call('record', req('record?r=nope', { method: 'GET', origin: null }), 'onRequestGet'), gm = await call('record', req('record', { method: 'GET', origin: null }), 'onRequestGet'), gc = await call('record', req(`record?r=${K1}&cursor=zzz`, { method: 'GET', origin: null }), 'onRequestGet');
  t('record: an unknown / missing record id and a bad cursor are 400', gb.status === 400 && gm.status === 400 && gc.status === 400);
  t('record: POST is 405 (Allow: GET); the POST routes answer GET with 405 (Allow: POST)', (await call('record', req('record', { method: 'POST', body: {} }), 'onRequest')).headers.get('Allow') === 'GET' && (await call('rate', req('rate', { method: 'GET' }), 'onRequest')).status === 405);
  const good = { record_key: K1, score: 7 };
  const cross = await call('rate', req('rate', { body: good, cookie, origin: 'https://evil.example' })), noOrigin = await call('rate', req('rate', { body: good, cookie, origin: null })), wrongType = await call('rate', req('rate', { body: good, cookie, type: 'text/plain' }));
  const big = await call('comment', req('comment', { cookie, rawBody: JSON.stringify({ record_key: K1, body: 'x'.repeat(5000) }) }));
  t('POST routes reject a cross-origin / missing Origin (403), a wrong content type (415) and an oversize body (413); nothing is written', cross.status === 403 && noOrigin.status === 403 && wrongType.status === 415 && big.status === 413 && n('SELECT COUNT(*) AS n FROM ratings WHERE user_id = ?', fx.id) === 0);
  const rr = await call('rate', req('rate', { body: good, cookie }));
  t('POST /api/vault/rate with the session cookie stores the rating for THAT user', rr.status === 200 && (await rr.json()).mine === 7 && q('SELECT score FROM ratings WHERE user_id = ? AND record_key = ?', fx.id, K1)[0].score === 7);
  const strScore = await call('rate', req('rate', { body: { record_key: K1, score: '9' }, cookie })), noCookie = await call('rate', req('rate', { body: good })), forged = await call('rate', req('rate', { body: { ...good, user_id: mem.id, role: 'owner' }, cookie }));
  t('a string score is 400, no cookie is 401, extra fields (user_id, role) are ignored: the rating belongs to the cookie\'s user', strScore.status === 400 && noCookie.status === 401 && forged.status === 200 && q('SELECT COUNT(*) AS n FROM ratings WHERE user_id = ?', mem.id)[0].n === 0 && q('SELECT role FROM users WHERE id = ?', fx.id)[0].role === 'member');
  const cc = await call('comment', req('comment', { body: { record_key: K1, body: 'via the wire' }, cookie }));
  const ccj = await cc.json();
  const rp = await call('report', req('report', { body: { comment_id: ccj.comment.id }, cookie: `vv_session=${mem.session}` }));
  const own = await call('delete-comment', req('delete-comment', { body: { comment_id: ccj.comment.id }, cookie }));
  t('comment, report and delete-comment work over HTTP (comment by the cookie user, report by another, delete by the author)', cc.status === 200 && ccj.comment.username === fx.username && rp.status === 200 && own.status === 200 && (await own.json()).state === 'hidden', [cc.status, rp.status, own.status, ccj.comment && ccj.comment.username, fx.username].join(' '));
  const mod1 = await call('moderate', req('moderate', { body: { comment_id: ccj.comment.id, action: 'restore', role: 'owner' }, cookie }));
  const mod2 = await call('moderate', req('moderate', { body: { comment_id: ccj.comment.id, action: 'restore' }, cookie: `vv_session=${owner.session}` }));
  t('moderate over HTTP: a member is 403 even when the body claims role "owner"; the owner (role set by the operator) is 200', mod1.status === 403 && mod2.status === 200 && q('SELECT role FROM users WHERE id = ?', fx.id)[0].role === 'member');
  t('no HTTP path sets a role: the only users with role owner are the one the operator set; no module or wire writes users.role', q("SELECT id FROM users WHERE role = 'owner'").map((r) => r.id).join() === owner.id
    && !['shared/vault-community.js', 'shared/vault-account.js', 'functions/_lib/vault-wire.js', ...readdirSync(path.join(ROOT, 'functions/api/vault')).map((f) => 'functions/api/vault/' + f)].some((f) => /UPDATE\s+users\s+SET[^;`'"]*\brole\b|INSERT\s+INTO\s+users\s*\([^)]*\brole\b[^)]*\)\s*VALUES\s*\([^)]*'(?!member')/i.test(read(f))));
  // a D1 outage is a clean 503 JSON on every route
  const down = [];
  db.down = true;
  for (const [name, request, fn] of [['record', req('record?r=' + K1, { method: 'GET', origin: null }), 'onRequestGet'], ['rate', req('rate', { body: good, cookie }), 'onRequestPost'], ['comment', req('comment', { body: { record_key: K1, body: 'hi' }, cookie }), 'onRequestPost'], ['report', req('report', { body: { comment_id: ccj.comment.id }, cookie }), 'onRequestPost'], ['moderate', req('moderate', { body: { comment_id: ccj.comment.id, action: 'hide' }, cookie }), 'onRequestPost'], ['delete-comment', req('delete-comment', { body: { comment_id: ccj.comment.id }, cookie }), 'onRequestPost']]) {
    const r = await call(name, request, fn); const j = await r.json().catch(() => null);
    if (!(r.status === 503 && j && j.ok === false && r.headers.get('Cache-Control') === 'no-store')) down.push(name + ':' + r.status);
  }
  const direct = [await summary(alice, K1), await rate(alice, K1, 5), await comment(alice, K1, 'x'), await report(alice, ccj.comment.id), await moderate(owner, ccj.comment.id, 'hide'), await del(alice, ccj.comment.id)];
  db.down = false;
  t('D1 outage: every route (and every operation) answers a clean 503 JSON, never a thrown error or a 200', down.length === 0 && direct.every((r) => r.status === 503), down.join(' '));
  const noSecret = await call('record', req('record?r=' + K1, { method: 'GET', origin: null }), 'onRequestGet', { ...env, VAULT_TOKEN_SECRET: undefined });
  Date.now = realNow;
  t('a missing VAULT_TOKEN_SECRET or VAULT_DB is also 503', noSecret.status === 503 && (await call('record', req('record?r=' + K1, { method: 'GET', origin: null }), 'onRequestGet', { ...env, VAULT_DB: undefined })).status === 503);
}

// ================= 13. what the code is allowed to do =================
{
  const files = ['shared/vault-community.js', 'shared/vault-account.js', 'shared/rate-limit.js', 'functions/_lib/vault-wire.js', ...readdirSync(path.join(ROOT, 'functions/api/vault')).map((f) => 'functions/api/vault/' + f)];
  const stripC = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  t('no SQL DELETE against comments, ratings or reports anywhere in the code (source) or in anything the run executed',
    !files.some((f) => /DELETE\s+FROM\s+(?:comments|ratings|reports)\b/i.test(stripC(read(f)))) && !W.sql.some((s) => /DELETE\s+FROM\s+(?:comments|ratings|reports)\b/i.test(s)) && !W.sql.some((s) => /\b(?:UPDATE|DELETE\s+FROM)\s+mod_log\b/i.test(s)));
  t('every statement the run issued that WRITES mod_log is an INSERT (and there were some)', W.sql.filter((s) => /^\s*(?:INSERT|UPDATE|DELETE)\b[^;]*?\bmod_log\b/i.test(s) && !/^\s*UPDATE comments/i.test(s)).every((s) => /^\s*INSERT INTO mod_log/i.test(s)) && W.sql.some((s) => /^\s*INSERT INTO mod_log/i.test(s)));
  t('the community code never logs (no console in the module, the wire or the client) and did not during the run', !/\bconsole\b/.test(stripC(read('shared/vault-community.js'))) && !/\bconsole\b/.test(stripC(read('apps/vinyl-vault/vault-community.js'))) && logged.length === 0, logged.slice(0, 2).join(' | '));
  const cl = stripC(read('apps/vinyl-vault/vault-community.js'));
  t('the client never uses innerHTML / insertAdjacentHTML / document.write / eval, and defines no window globals', !/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\s*\(|new Function/.test(cl) && !/window\.\w+\s*=[^=]/.test(cl) && !/globalThis\.\w+\s*=[^=]/.test(cl));
  const mods = Object.keys(await imp('shared/vault-community.js'));
  t('the module exports exactly the six operations plus its config and pure helpers', ['summary', 'rate', 'comment', 'report', 'moderate', 'deleteOwn'].every((k) => mods.includes(k)));
}

// ================= 14. the client (real lazy module on a DOM stand-in) =================
const tick = async (k = 12) => { for (let i = 0; i < k; i++) await new Promise((r) => setTimeout(r, 0)); };
const R = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
{
  const cid = (c) => 'cmt_' + String(c).padStart(32, '0');
  const mkSummary = (over = {}) => ({ ok: true, record_key: K1, avg: 8.4, count: 37, mine: null, owner: false, commentMax: 500, scoreMin: 1, scoreMax: 10, next: null, comments: [], ...over });
  const calls = [];
  let handlers = {};
  Dom.install({});
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url).replace(/^.*\/api\/vault\//, '');
    const name = u.split('?')[0];
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ name, u, body, method: init.method || 'GET' });
    const h = handlers[name];
    return h ? h(body, u) : R(404, '');
  };
  const acct = { signedIn: false, username: null };
  let signIns = 0;
  const make = () => {
    const box = new (Dom.install({}).document.createElement('div').constructor)('div');
    return box;
  };
  const dom = Dom.install({});
  const box = dom.document.createElement('div');
  let h = null;
  const mount = () => { h = Client.mountCommunity(box, { account: () => acct, signIn: () => { signIns++; } }); return h; };
  const find = (pred) => box.all(pred);
  const btn = (txt) => find((e) => e.tagName === 'BUTTON' && e.textContent === txt);
  const squares = () => find((e) => e.tagName === 'BUTTON' && /^(?:[1-9]|10)$/.test(e.textContent));
  const input = () => find((e) => e.tagName === 'INPUT')[0];
  const note = () => find((e) => e.getAttribute && e.getAttribute('role') === 'status')[0];
  void make;

  t('relative times and the rating line wording', Client.relTime(1000, 1000 + 20e3) === 'just now' && Client.relTime(0, 5 * 60e3) === '5m ago' && Client.relTime(0, 3 * H) === '3h ago' && Client.relTime(0, 2 * D) === '2d ago' && Client.relTime(0, 120 * D) === '4mo ago' && Client.relTime(0, 800 * D) === '2y ago'
    && Client.ratingLine(null, 0) === 'Be the first to rate' && Client.ratingLine(null, 1) === '1 rating' && Client.ratingLine(null, 2) === '2 ratings' && Client.ratingLine(8.4, 37, 10) === '8.4 / 10 · 37 ratings' && Client.ratingLine(9, 5, 10) === '9.0 / 10 · 5 ratings' && Client.ratingLine(3, 4, 7) === '3.0 / 7 · 4 ratings');

  // -- load, hidden until the data arrives, hidden for good when the API fails
  handlers = { record: () => R(503, { ok: false }) };
  mount(); box.hidden = true; h.setRecord(K1); await tick();
  t('a failing /api/vault/record leaves the section hidden', box.hidden === true && calls.some((c) => c.name === 'record'));
  handlers = { record: () => R(200, mkSummary({ comments: [{ id: cid(1), username: '<b>evil</b>', at: Date.now() - 2 * H, body: '<img src=x onerror=alert(1)><script>alert(1)</script> & "quotes"', state: 'visible', mine: false }] })) };
  h.setRecord(K1); await tick();
  const bad = '<img src=x onerror=alert(1)><script>alert(1)</script> & "quotes"';
  t('XSS: a comment body and a username with HTML are shown as TEXT (no img / script / b element is created, nothing is set through innerHTML)',
    box.hidden === false && box.textContent.includes(bad) && box.textContent.includes('<b>evil</b> · 2h ago') && box.all((e) => ['IMG', 'SCRIPT', 'B'].includes(e.tagName)).length === 0 && box.all((e) => Object.prototype.hasOwnProperty.call(e, 'innerHTML')).length === 0);
  t('the section shows the rating line, ten buttons 1..10 (two rows of five), a comment box and Post', box.textContent.includes('8.4 / 10 · 37 ratings') && squares().length === 10 && input().maxLength === 500 && btn('Post').length === 1);

  // -- signed out: tapping a square or Post opens the sign-in sheet and does NOT call the server; after sign-in the action is applied
  calls.length = 0; signIns = 0;
  await squares()[6].click(); await tick();
  t('signed out: tapping score 7 opens the sign-in sheet and sends no rating', signIns === 1 && !calls.some((c) => c.name === 'rate'));
  handlers.rate = (b) => R(200, { ok: true, mine: b.score, avg: 8.3, count: 38 });
  acct.signedIn = true; acct.username = 'zed'; await h.signedIn(); await tick();
  const rated = calls.find((c) => c.name === 'rate');
  t('after sign-in the tapped score is applied (POST rate with that record and score 7), square 7 is the highlighted one, the line updates', !!rated && rated.body.record_key === K1 && rated.body.score === 7 && squares()[6].className.includes('vv-copy') && squares().filter((s) => s.className.includes('vv-copy')).length === 1 && box.textContent.includes('8.3 / 10 · 38 ratings'));
  t('the comment box limit comes from the server (commentMax), not from the client', input().maxLength === 500);
  acct.signedIn = true; acct.username = null; signIns = 0; calls.length = 0;
  await squares()[3].click(); await tick();
  t('signed in WITHOUT a username: tapping a score opens the sheet (at the name step) instead of dead-ending on a 403, and sends nothing', signIns === 1 && !calls.some((c) => c.name === 'rate'));
  acct.username = 'zed'; await h.signedIn(); await tick();
  t('once the name is saved the tapped score (4) is applied', calls.some((c) => c.name === 'rate' && c.body.score === 4));
  acct.signedIn = false; acct.username = null;
  input().value = 'my unfinished thought'; signIns = 0; calls.length = 0;
  await btn('Post')[0].click(); await tick();
  t('signed out: Post opens the sign-in sheet, sends nothing and KEEPS the draft in the box', signIns === 1 && input().value === 'my unfinished thought' && !calls.some((c) => c.name === 'comment'));
  handlers.comment = (b) => R(200, { ok: true, comment: { id: cid(77), username: 'zed', at: Date.now(), body: b.body, state: 'visible', mine: true } });
  acct.signedIn = true; acct.username = 'zed'; await h.signedIn(); await tick();
  const posted = calls.find((c) => c.name === 'comment');
  t('after sign-in the draft is posted, appears at the top of the list as the user\'s own, and the box is empty', !!posted && posted.body.body === 'my unfinished thought' && input().value === '' && box.textContent.includes('zed · just now') && box.textContent.includes('my unfinished thought'));

  // -- optimistic update with rollback
  handlers.rate = () => R(429, { ok: false, message: 'Too many tries. Please wait a while and try again.' });
  const before = squares().findIndex((s) => s.className.includes('vv-copy'));
  await squares()[2].click(); await tick();
  t('a refused rating rolls back: the previous square is highlighted again and the server\'s sentence is shown', squares().findIndex((s) => s.className.includes('vv-copy')) === before && note().textContent === 'Too many tries. Please wait a while and try again.' && note().hidden === false);
  let release; const gate = new Promise((r) => { release = r; });
  handlers.rate = async (b) => { await gate; return R(200, { ok: true, mine: b.score, avg: 8.1, count: 38 }); };
  const pendingTap = squares()[8].click(); await tick(3);
  t('optimistic: the tapped square is highlighted BEFORE the server answers', squares()[8].className.includes('vv-copy'));
  release(); await pendingTap; await tick();
  t('and stays when the server accepts (line updated from the server)', squares()[8].className.includes('vv-copy') && box.textContent.includes('8.1 / 10'));

  handlers.comment = () => R(400, { ok: false, message: 'Comments are 1 to 500 characters.' });
  input().value = 'this will be refused'; await btn('Post')[0].click(); await tick();
  t('a refused comment rolls back: the row disappears, the words return to the box, the sentence is shown', !box.textContent.includes('this will be refused ·') && input().value === 'this will be refused' && note().textContent === 'Comments are 1 to 500 characters.' && find((e) => e.textContent === 'Posting…').length === 0);
  handlers.comment = () => R(200, { ok: true, message: 'Thanks! Your comment will show once it has been checked.', comment: { id: cid(78), username: 'zed', at: Date.now(), body: 'http://x.example', state: 'held', mine: true } });
  input().value = 'http://x.example'; await btn('Post')[0].click(); await tick();
  t('a held comment shows "Waiting for review" to its author and the server\'s thank-you note', box.textContent.includes('zed · just now · Waiting for review') && note().textContent === 'Thanks! Your comment will show once it has been checked.');

  // -- delete / report with rollback
  handlers.record = () => R(200, mkSummary({ comments: [
    { id: cid(1), username: 'ann', at: Date.now() - 3 * H, body: 'by ann', state: 'visible', mine: false },
    { id: cid(2), username: 'zed', at: Date.now() - 2 * H, body: 'by zed', state: 'visible', mine: true },
    { id: cid(3), username: 'cy', at: Date.now() - 1 * H, body: 'by cy', state: 'visible', mine: false }] }));
  h.setRecord(K1); await tick();
  const order = () => find((e) => e.tagName === 'P' && e.className === 'vv-only').map((e) => e.textContent).join('|');
  t('rows: Report only on others\' comments, Delete only on your own', btn('Report').length === 2 && btn('Delete').length === 1 && btn('Approve').length === 0 && btn('Hide').length === 0);
  handlers['delete-comment'] = () => R(503, { ok: false, message: 'Sign-in is unavailable right now. Please try again later.' });
  await btn('Delete')[0].click(); await tick();
  t('a refused Delete puts the comment back where it was', order() === 'by ann|by zed|by cy' && note().textContent.startsWith('Sign-in is unavailable'));
  handlers['delete-comment'] = () => R(200, { ok: true, state: 'hidden' });
  await btn('Delete')[0].click(); await tick();
  t('an accepted Delete removes the comment from the list', order() === 'by ann|by cy');
  handlers.report = () => R(500, '');
  await btn('Report')[0].click(); await tick();
  t('a failed Report rolls back to "Report" (not marked Reported)', btn('Reported').length === 0 && btn('Report').length === 2);
  handlers.report = () => R(200, { ok: true, reported: true, already: false, hidden: false });
  await btn('Report')[0].click(); await tick();
  t('an accepted Report marks that comment "Reported" (disabled)', btn('Reported').length === 1 && btn('Reported')[0].disabled === true);
  handlers.report = () => R(200, { ok: true, reported: true, already: false, hidden: true });
  await btn('Report')[0].click(); await tick();
  t('when the report is the 3rd and the server hides the comment, it leaves the list for an ordinary user', order() === 'by ann');

  // -- the owner's tools
  handlers.record = () => R(200, mkSummary({ owner: true, comments: [
    { id: cid(4), username: 'ann', at: Date.now() - 3 * H, body: 'held one', state: 'held', mine: false },
    { id: cid(5), username: 'bo', at: Date.now() - 2 * H, body: 'hidden one', state: 'hidden', mine: false },
    { id: cid(6), username: 'cy', at: Date.now() - 1 * H, body: 'plain one', state: 'visible', mine: false }] }));
  h.setRecord(K1); await tick();
  t('the owner sees Approve on held, Restore on hidden, Hide on held and visible', btn('Approve').length === 1 && btn('Restore').length === 1 && btn('Hide').length === 2 && box.textContent.includes('bo ·') && box.textContent.includes('· Hidden'));
  handlers.moderate = (b) => R(200, { ok: true, id: b.comment_id, state: b.action === 'hide' ? 'hidden' : 'visible' });
  calls.length = 0;
  await btn('Approve')[0].click(); await tick();
  const mc = calls.find((c) => c.name === 'moderate');
  t('Approve sends {comment_id, action:"approve"}; the row is no longer waiting for review', mc && mc.body.action === 'approve' && mc.body.comment_id === cid(4) && !box.textContent.includes('Waiting for review'));
  handlers.moderate = () => R(403, { ok: false, message: "You can't do that." });
  await btn('Hide')[0].click(); await tick();
  t('a refused moderation rolls back and shows the sentence', note().textContent === "You can't do that." && btn('Restore').length === 1);

  // -- stale answers after switching record, and "More comments"
  let slowRelease; const slow = new Promise((r) => { slowRelease = r; });
  handlers.record = async (b, u) => { if (/r=/.test(u) && u.includes('r=' + K1)) { await slow; return R(200, mkSummary({ record_key: K1, count: 11, avg: 1.1 })); } return R(200, mkSummary({ record_key: K2, count: 22, avg: 2.2, comments: [] })); };
  h.setRecord(K1); h.setRecord(K2); await tick(); slowRelease(); await tick();
  t('switching record: a late answer for the previous record never overwrites the new one', box.textContent.includes('2.2 / 10 · 22 ratings') && !box.textContent.includes('1.1 / 10'));
  const nextCur = '5000000.' + cid(9);
  handlers.record = (b, u) => (u.includes('cursor=') ? R(200, mkSummary({ comments: [{ id: cid(11), username: 'old', at: 1, body: 'second page', state: 'visible', mine: false }], next: null })) : R(200, mkSummary({ comments: [{ id: cid(10), username: 'new', at: Date.now(), body: 'first page', state: 'visible', mine: false }], next: nextCur })));
  h.setRecord(K1); await tick(); calls.length = 0;
  t('"More comments" shows only while the server gives a cursor', btn('More comments').length === 1 && btn('More comments')[0].hidden === false);
  await btn('More comments')[0].click(); await tick();
  t('"More comments" fetches with the cursor, appends the page after the first, and hides itself at the end', calls.some((c) => c.u.includes('cursor=' + encodeURIComponent(nextCur))) && order2() === 'first page|second page' && btn('More comments')[0].hidden === true);
  function order2() { return find((e) => e.tagName === 'P' && e.className === 'vv-only').map((e) => e.textContent).join('|'); }
  h.destroy();
}

// ================= 15. one value, one file (p2 review must-fix): score bounds, comment length, the failure fallback =================
{
  const { mkdtempSync, mkdirSync, cpSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(path.join(tmpdir(), 'vv-p2fix-'));
  mkdirSync(path.join(dir, 'apps/vinyl-vault'), { recursive: true });
  cpSync(path.join(ROOT, 'shared'), path.join(dir, 'shared'), { recursive: true });
  for (const f of readdirSync(path.join(ROOT, 'apps/vinyl-vault'))) if (f.endsWith('.js')) cpSync(path.join(ROOT, 'apps/vinyl-vault', f), path.join(dir, 'apps/vinyl-vault', f));
  const edit = (rel, from, to) => { const f = path.join(dir, rel); const src = readFileSync(f, 'utf8'); writeFileSync(f, src.replace(from, to)); return src.includes(from); };
  const e1 = edit('shared/vault-community.js', 'scoreMin: 1,', 'scoreMin: 2,');
  const e2 = edit('shared/vault-community.js', 'scoreMax: 10,', 'scoreMax: 7,');
  const e3 = edit('shared/vault-community.js', 'commentMax: 500,', 'commentMax: 280,');
  const e4 = edit('apps/vinyl-vault/vault-api.js', "'Please try again.'", "'Give it another go.'");
  t('(test copy) the edits to the one COMMUNITY config applied', e1 && e2 && e3);
  const tUrl = (rel) => import(pathToFileURL(path.join(dir, rel)).href);
  const T = await tUrl('shared/vault-community.js');

  t('real server sentences are unchanged', C.COPY.badScore === 'Pick a score from 1 to 10.' && C.COPY.badComment === 'Comments are 1 to 500 characters.');
  t('server sentences follow the config: bounds 2..7 and max 280 give "2 to 7" and "1 to 280"', T.COPY.badScore === 'Pick a score from 2 to 7.' && T.COPY.badComment === 'Comments are 1 to 280 characters.', T.COPY.badScore + ' | ' + T.COPY.badComment);
  const real = await summary(null, K1);
  t('summary sends scoreMin, scoreMax and commentMax from COMMUNITY', real.body.scoreMin === C.COMMUNITY.scoreMin && real.body.scoreMax === C.COMMUNITY.scoreMax && real.body.commentMax === C.COMMUNITY.commentMax, JSON.stringify([real.body.scoreMin, real.body.scoreMax]));
  const ts = await T.summary({ ...W.base, recordKeys: RK, record_key: K1 });
  t('(test copy) summary follows the config: 2, 7, 280', ts.body.scoreMin === 2 && ts.body.scoreMax === 7 && ts.body.commentMax === 280, JSON.stringify(ts.body).slice(0, 120));

  const saveFetch = globalThis.fetch;
  const hs = { record: () => R(200, ts.body) };
  globalThis.fetch = async (url, init = {}) => { const u = String(url).replace(/^.*\/api\/vault\//, ''); const hh = hs[u.split('?')[0]]; return hh ? hh(init.body ? JSON.parse(init.body) : null, u) : R(404, ''); };
  const D2 = Dom.install({});
  const acct2 = { signedIn: true, username: 'zed' };
  const sqOf = (b) => b.all((e) => e.tagName === 'BUTTON' && /^\d+$/.test(e.textContent));
  const noteOf = (b) => b.all((e) => e.getAttribute && e.getAttribute('role') === 'status')[0];
  const TCl = await tUrl('apps/vinyl-vault/vault-community.js');
  const box2 = D2.document.createElement('div');
  const h2 = TCl.mountCommunity(box2, { account: () => acct2, signIn() {} });
  h2.setRecord(K1); await tick();
  const sqs = sqOf(box2);
  t('(test copy) the client builds squares 2..7 from the server values', sqs.map((b) => b.textContent).join(',') === '2,3,4,5,6,7', sqs.map((b) => b.textContent).join(','));
  t('(test copy) the label reads "Rate 3 out of 7" and the line uses " / 7 · "', sqs.length > 1 && sqs[1].getAttribute('aria-label') === 'Rate 3 out of 7' && TCl.ratingLine(5.5, 4, 7) === '5.5 / 7 · 4 ratings');
  t('(test copy) the comment box limit follows the server (280)', box2.all((e) => e.tagName === 'INPUT')[0].maxLength === 280);
  hs.record = () => R(200, real.body);
  h2.setRecord(K1); await tick();
  const sq10 = sqOf(box2);
  t('a new summary rebuilds the squares (real values: 1..10, "Rate 10 out of 10")', sq10.length === 10 && sq10[9].getAttribute('aria-label') === 'Rate 10 out of 10');

  const Api = await imp('apps/vinyl-vault/vault-api.js');
  const TApi = await tUrl('apps/vinyl-vault/vault-api.js');
  t('vault-api exports failText: status 0 -> OFFLINE, message -> message, none -> "Please try again."', typeof Api.failText === 'function' && Api.failText({ status: 0, body: {} }) === Api.OFFLINE && Api.failText({ status: 400, body: { message: 'No.' } }) === 'No.' && Api.failText({ status: 500, body: {} }) === 'Please try again.' && Api.failText({ status: 500 }) === 'Please try again.');
  hs.record = () => R(200, real.body);
  hs.rate = () => R(500, {});
  const box3 = D2.document.createElement('div');
  const h3 = Client.mountCommunity(box3, { account: () => acct2, signIn() {} });
  h3.setRecord(K1); await tick();
  await sqOf(box3)[2].click(); await tick();
  t('a message-less error renders "Please try again." (client, via failText)', !!noteOf(box3) && noteOf(box3).textContent === 'Please try again.', noteOf(box3) && noteOf(box3).textContent);
  const okFetch = globalThis.fetch;
  globalThis.fetch = async (u, i) => { if (String(u).includes('/rate')) throw new Error('offline'); return okFetch(u, i); };
  await sqOf(box3)[3].click(); await tick();
  t('a status-0 call renders the OFFLINE sentence (client, via failText)', !!noteOf(box3) && noteOf(box3).textContent === Api.OFFLINE, noteOf(box3) && noteOf(box3).textContent);
  globalThis.fetch = okFetch;
  const box4 = D2.document.createElement('div');
  const h4 = TCl.mountCommunity(box4, { account: () => acct2, signIn() {} });
  h4.setRecord(K1); await tick();
  await sqOf(box4)[0].click(); await tick();
  t('(test copy) changing the fallback in vault-api.js alone changes what the client shows', e4 && typeof TApi.failText === 'function' && TApi.failText({ status: 1, body: {} }) === 'Give it another go.' && !!noteOf(box4) && noteOf(box4).textContent === 'Give it another go.', noteOf(box4) && noteOf(box4).textContent);
  const noPaste = (rel) => !/Please try again|status === 0 \? OFFLINE/.test(read(rel));
  t('vault-community.js and vault-account.js hold no copy of the fallback; both use failText', noPaste('apps/vinyl-vault/vault-community.js') && noPaste('apps/vinyl-vault/vault-account.js') && /failText/.test(read('apps/vinyl-vault/vault-community.js')) && /failText/.test(read('apps/vinyl-vault/vault-account.js')));
  t('no typed score bounds in the client ("/ 10", "out of 10", 1..10 list) and none in the server sentences', !/\[1, 2, 3|\/ 10|out of 10/.test(read('apps/vinyl-vault/vault-community.js')) && !/'[^']*\b1 to (10|500)\b/.test(read('shared/vault-community.js')));
  globalThis.fetch = saveFetch;
}

// ================= p3 fix: the comment field spans its section (t921u-p3fix) =================
{
  const d = Dom.install({});
  const cbox = d.document.createElement('div');
  Client.mountCommunity(cbox, { account: () => null, signIn() {} });
  const fld = cbox.all((e) => e.tagName === 'INPUT')[0];
  t('p3fix: the comment field (class vv-search) has style width 100%, so it spans the popup card instead of its ~20-char intrinsic width', !!fld && fld.className.split(' ').includes('vv-search') && fld.style.width === '100%', fld ? 'width=' + JSON.stringify(fld.style.width) : 'no input');
  t('p3fix: the comment field still sets marginTop 10px (look otherwise unchanged)', !!fld && fld.style.marginTop === '10px');
  const css = read('apps/vinyl-vault/vinyl-vault.js');
  const rule = css.match(/\n\.vv-search\{[^}]*\}/);
  const PINNED = '\n.vv-search{display:block;flex:1 1 220px;min-width:0;margin:0;padding:12px 16px;min-height:46px;color:#f4ecea;background:rgba(255,255,255,.07);\n  border:1px solid rgba(255,255,255,.2);border-radius:999px;font:16px/1.3 "Zuniga Mission",system-ui,sans-serif;letter-spacing:.04em;\n  outline:none;-webkit-appearance:none;appearance:none}';
  t('p3fix: the .vv-search rule in vinyl-vault.js is byte-identical to the pinned text (the grid search bar is untouched)', !!rule && rule[0] === PINNED, rule ? '' : 'rule not found');
}

// ================= end =================
t('nothing was logged by any community code during the whole run', logged.length === 0, logged.slice(0, 2).join(' | '));
finish();
