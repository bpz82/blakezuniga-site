/**
 * Vinyl Vault community section (t921u, community phase 1 piece 2): the 1-10 rating, the comment box and the comment list inside the record popup.
 * A LAZY module: vinyl-vault.js import()s it only when a popup shows a record AND GET /api/vault/me answered ok, so the first load of Vinyl Vault is
 * unchanged until then. When /api/vault/record fails the section stays hidden and the popup is exactly as before.
 *
 * CONTRACT
 *   import { mountCommunity } from './vault-community.js';
 *   const h = mountCommunity(box, { account, signIn });          // -> { setRecord(key|null), signedIn(), destroy() }
 *     box       an empty element inside the popup card (this module fills it, and shows it only once the record's data has loaded)
 *     account() -> { signedIn, username }   the popup's current account state (vinyl-vault.js owns it)
 *     signIn()  opens the existing sign-in sheet (vinyl-vault.js openAcct); it calls h.signedIn() when the user has signed in
 *     setRecord(key)  show this record (an id from records.json); null clears it.   signedIn()  reload as the signed-in user, then do what the user was
 *     trying (the tapped score, or the drafted comment).   destroy()  stop everything.
 * Built from the EXISTING Vinyl Vault classes only (.vv-btns / .vv-btn / .vv-copy / .vv-search / .vv-y / .vv-only / .vv-spin from vinyl-vault.js's CSS);
 * this file adds no CSS, no colours and no window globals. All user text is set with textContent (never innerHTML). The server is
 * shared/vault-community.js behind functions/api/vault/{record,rate,comment,report,moderate,delete-comment}.js.
 * Updates are optimistic (the tap shows at once) and roll back, with the server's sentence, when the server says no.
 */
import { call, el, failText } from './vault-api.js';

const MIN = 60 * 1000;

// "just now" / "5m ago" / "3h ago" / "2d ago" / "4mo ago" / "1y ago"
export function relTime(at, now) {
  const d = Math.max(0, now - at);
  if (d < MIN) return 'just now';
  if (d < 60 * MIN) return Math.floor(d / MIN) + 'm ago';
  if (d < 24 * 60 * MIN) return Math.floor(d / (60 * MIN)) + 'h ago';
  if (d < 30 * 24 * 60 * MIN) return Math.floor(d / (24 * 60 * MIN)) + 'd ago';
  if (d < 365 * 24 * 60 * MIN) return Math.floor(d / (30 * 24 * 60 * MIN)) + 'mo ago';
  return Math.floor(d / (365 * 24 * 60 * MIN)) + 'y ago';
}
export function ratingLine(avg, count, scoreMax) {
  if (!count) return 'Be the first to rate';
  const noun = count === 1 ? ' rating' : ' ratings';
  return typeof avg === 'number' ? avg.toFixed(1) + ' / ' + scoreMax + ' · ' + count + noun : count + noun;
}

export function mountCommunity(box, opts) {
  const o = opts || {};
  let dead = false, gen = 0, key = null, tmp = 0, rateBusy = false, postBusy = false, pending = null;
  let S = { avg: null, count: 0, mine: null, comments: [], next: null, owner: false };
  const reported = new Set();

  const line = el('p', 'vv-y');
  const squares = el('div', 'vv-btns');
  squares.style.gridTemplateColumns = 'repeat(5, minmax(0, 1fr))';   // layout only: ten scores as two rows of five, each a full-size tap target
  let sq = [], lo = 0, hi = 0;   // the squares and their bounds come from the server's scoreMin/scoreMax (shared/vault-community.js owns them)
  function buildSquares(min, max) {
    if (min === lo && max === hi) return;
    lo = min; hi = max;
    sq = [];
    for (let n = min; n <= max; n++) {
      const b = el('button', 'vv-btn', String(n));
      b.type = 'button';
      b.setAttribute('aria-label', 'Rate ' + n + ' out of ' + max);
      b.addEventListener('click', () => rateTap(n));
      sq.push(b);
    }
    squares.replaceChildren(...sq);
  }
  const field = el('input', 'vv-search');
  field.type = 'text';
  // field.maxLength is set from the server's commentMax when a record loads (shared/vault-community.js owns the limit; the section stays hidden until then)
  field.placeholder = 'Add a comment';
  field.setAttribute('aria-label', 'Your comment');
  field.autocomplete = 'off';
  field.style.marginTop = '10px';
  field.style.width = '100%';   // .vv-search only fills a flex row (flex:1 1 220px); here it is a block child, so it needs the width itself (.vv * is border-box)
  const post = el('button', 'vv-btn vv-spin', 'Post');
  post.type = 'button';
  const note = el('p', 'vv-y');
  note.setAttribute('role', 'status');
  note.hidden = true;
  const list = el('div');
  const more = el('button', 'vv-btn vv-spin', 'More comments');
  more.type = 'button';
  more.hidden = true;
  box.append(line, squares, field, post, note, list, more);

  const say = (text) => { note.textContent = text || ''; note.hidden = !text; };
  const account = () => { try { return (o.account && o.account()) || {}; } catch (_) { return {}; } };
  const askSignIn = () => { try { if (o.signIn) o.signIn(); } catch (_) { /* ignore */ } };

  // ---- painting (state -> DOM; every user string goes through textContent) ----
  function paintTop() {
    line.textContent = ratingLine(S.avg, S.count, hi);
    sq.forEach((b, i) => {
      const on = S.mine === lo + i;
      b.classList.toggle('vv-copy', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function rowOf(c) {
    const row = el('div');
    row.style.marginTop = '12px';
    const meta = c.state === 'held' ? ' · Waiting for review' : c.state === 'hidden' ? ' · Hidden' : c.state === 'posting' ? ' · Posting…' : '';
    row.append(el('p', 'vv-y', c.username + ' · ' + relTime(c.at, Date.now()) + meta));
    const body = el('p', 'vv-only', c.body);
    body.style.textAlign = 'left';
    row.append(body);
    const acts = [];
    if (c.state !== 'posting') {
      if (!c.mine && c.state === 'visible') acts.push([reported.has(c.id) ? 'Reported' : 'Report', () => reportTap(c), reported.has(c.id)]);
      if (c.mine && c.state !== 'hidden') acts.push(['Delete', () => deleteTap(c), false]);
      if (S.owner) {
        if (c.state === 'held') acts.push(['Approve', () => modTap(c, 'approve'), false]);
        if (c.state !== 'hidden') acts.push(['Hide', () => modTap(c, 'hide'), false]);
        else acts.push(['Restore', () => modTap(c, 'restore'), false]);
      }
    }
    if (acts.length) {
      const bar = el('div', 'vv-btns');
      bar.style.gridTemplateColumns = 'repeat(' + acts.length + ', minmax(0, 1fr))';
      for (const [label, fn, off] of acts) {
        const b = el('button', 'vv-btn', label);
        b.type = 'button';
        b.style.minHeight = '36px';
        b.disabled = off;
        b.addEventListener('click', fn);
        bar.append(b);
      }
      row.append(bar);
    }
    return row;
  }
  function paintList() {
    list.replaceChildren(...S.comments.map(rowOf));
    more.hidden = !S.next;
  }
  const paint = () => { paintTop(); paintList(); };

  // ---- loading ----
  async function load(cursor) {
    const g = gen, k = key;
    if (!k) return false;
    const r = await call('record?r=' + encodeURIComponent(k) + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
    if (dead || g !== gen) return false;
    if (r.status !== 200 || !r.body || r.body.ok !== true) { if (cursor) say(failText(r)); return false; }
    const b = r.body;
    if (cursor) S = { ...S, comments: S.comments.concat(b.comments || []), next: b.next || null };
    else S = { avg: b.avg, count: b.count || 0, mine: b.mine, comments: b.comments || [], next: b.next || null, owner: !!b.owner };
    if (typeof b.commentMax === 'number') field.maxLength = b.commentMax;
    if (Number.isInteger(b.scoreMin) && Number.isInteger(b.scoreMax) && b.scoreMax >= b.scoreMin) buildSquares(b.scoreMin, b.scoreMax);
    paint();
    box.hidden = false;
    return true;
  }

  // ---- rating ----
  async function rateTap(n) {
    if (dead || !key) return;
    { const who = account(); if (!who.signedIn || !who.username) { pending = { type: 'rate', score: n }; say(''); askSignIn(); return; } }   // signed out, or signed in without a name: the sheet (at the name step) first
    if (rateBusy) return;
    rateBusy = true;
    const g = gen, k = key, before = S.mine;
    S.mine = n; paintTop(); say('');
    const r = await call('rate', { record_key: k, score: n });
    if (g === gen) rateBusy = false;   // a stale answer (record switched) must not clear a newer call's flag
    if (dead || g !== gen) return;
    if (r.status === 200 && r.body.ok) { S.mine = r.body.mine; S.avg = r.body.avg; S.count = r.body.count; paintTop(); return; }
    S.mine = before; paintTop(); say(failText(r));
  }

  // ---- posting ----
  async function postTap() {
    if (dead || !key) return;
    const text = field.value.trim();
    if (!text) return;
    { const who = account(); if (!who.signedIn || !who.username) { pending = { type: 'post' }; say(''); askSignIn(); return; } }   // the draft stays in the box
    if (postBusy) return;
    postBusy = true;
    const g = gen, k = key;
    const draft = { id: 'tmp-' + (++tmp), username: account().username || '', at: Date.now(), body: text, state: 'posting', mine: true };
    S.comments = [draft, ...S.comments];
    field.value = ''; say(''); paintList();
    const r = await call('comment', { record_key: k, body: text });
    if (g === gen) postBusy = false;
    if (dead || g !== gen) return;
    if (r.status === 200 && r.body.ok && r.body.comment) {
      S.comments = S.comments.map((c) => (c === draft ? r.body.comment : c));
      say(r.body.message || ''); paintList();
      return;
    }
    S.comments = S.comments.filter((c) => c !== draft);   // rolled back; the words go back into the box
    if (!field.value) field.value = text;
    paintList(); say(failText(r));
  }
  post.addEventListener('click', postTap);
  field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); postTap(); } });

  // ---- row actions (each: change the row now, ask the server, undo on a no) ----
  async function reportTap(c) {
    if (!account().signedIn) { pending = null; askSignIn(); return; }
    if (reported.has(c.id)) return;
    const g = gen;
    reported.add(c.id); paintList(); say('');
    const r = await call('report', { comment_id: c.id });
    if (dead || g !== gen) return;
    if (r.status === 200 && r.body.ok) {
      if (r.body.hidden) { if (S.owner) c.state = 'hidden'; else S.comments = S.comments.filter((x) => x !== c); }
      paintList();
      return;
    }
    reported.delete(c.id); paintList(); say(failText(r));
  }
  async function deleteTap(c) {
    const g = gen, at = S.comments.indexOf(c);
    if (at < 0) return;
    S.comments = S.comments.filter((x) => x !== c); paintList(); say('');
    const r = await call('delete-comment', { comment_id: c.id });
    if (dead || g !== gen) return;
    if (r.status === 200 && r.body.ok) return;
    S.comments.splice(Math.min(at, S.comments.length), 0, c); paintList(); say(failText(r));
  }
  async function modTap(c, action) {
    const g = gen, before = c.state;
    c.state = action === 'hide' ? 'hidden' : 'visible'; paintList(); say('');
    const r = await call('moderate', { comment_id: c.id, action });
    if (dead || g !== gen) return;
    if (r.status === 200 && r.body.ok) { c.state = r.body.state; paintList(); return; }
    c.state = before; paintList(); say(failText(r));
  }
  more.addEventListener('click', async () => {
    if (!S.next || more.disabled) return;
    more.disabled = true;
    await load(S.next);
    more.disabled = false;
  });

  paint();
  return {
    // show this record; the section stays hidden until its data has loaded (a failing API leaves the popup exactly as it was)
    setRecord(k) {
      gen++; key = typeof k === 'string' && k ? k : null; pending = null; rateBusy = false; postBusy = false;
      S = { avg: null, count: 0, mine: null, comments: [], next: null, owner: false };
      reported.clear(); say(''); paint();
      box.hidden = true;
      if (key) load();
    },
    // the user just signed in: reload as them (own rating, own held comments, owner tools), then do what they were trying
    async signedIn() {
      if (dead || !key) return;
      const p = pending; pending = null;
      await load();
      if (dead || !p) return;
      if (p.type === 'rate') rateTap(p.score);
      else if (p.type === 'post') postTap();
    },
    destroy() { dead = true; gen++; },
  };
}
