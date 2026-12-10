/**
 * Vinyl Vault community section (t921u community phase 1 piece 2; t936u H10 "Reel to Reel" look): the comment box, the comment list and the 1-10 rating
 * inside the record popup.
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
 * Order inside box: comment composer (field + Post) -> status line -> comment list -> "More comments" -> the rating block LAST (big average, meter, rail of
 * numbered score buttons). The sign-in control sits just above box (vinyl-vault.js owns it). This module owns its CSS: ONE <style id="vv-cm-style"> in the
 * popup's shadow root (vault-api.js injectStyle), the colours named once on the .vv-cm root class. No window globals. All user text is set with
 * textContent (never innerHTML). The server is shared/vault-community.js behind functions/api/vault/{record,rate,comment,moderate}.js.
 * Updates are optimistic (the tap shows at once) and roll back, with the server's sentence, when the server says no.
 */
import { call, el, failText, injectStyle } from './vault-api.js';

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

// H10 "Reel to Reel" look. Every colour is named once, on .vv-cm; the rest of the rules use the names.
const CSS = `
.vv-cm{--cm-coral:#ff6b5a;--cm-ink:#241516;--cm-text:#f4ecea;--cm-cream:#fff5ef;--cm-soft:#e0cdca;--cm-name:#ffad9f;--cm-time:#dec0b7;--cm-edge:#c27769;--cm-edge-mine:#ff917f;
  --cm-line:#cc8c80;--cm-field:#2a1d21;--cm-field-edge:#82625e;--cm-track:#50393c;--cm-rule:#80544d;--cm-rail:#886662;--cm-chip:#62403b;margin-top:14px;min-width:0}
.vv-cm *{box-sizing:border-box}
.vv-cm-comp{display:flex;gap:7px}
.vv-cm-field{flex:1 1 0;min-width:0;min-height:46px;padding:9px 12px;border:1px solid var(--cm-field-edge);border-radius:18px 5px;background:var(--cm-field);color:var(--cm-text);font:16px/1.3 system-ui,sans-serif}
.vv-cm-field::placeholder{color:#c7b3af;opacity:1}
.vv-cm-btn{min-width:0;min-height:44px;padding:5px 14px;border:1px solid transparent;color:var(--cm-text);background:transparent;font:14px/1.15 "Zuniga Mission",system-ui,sans-serif;
  letter-spacing:.06em;text-transform:uppercase;overflow-wrap:anywhere;cursor:pointer;touch-action:manipulation}
.vv-cm-btn:hover{box-shadow:inset 0 0 0 1px var(--cm-coral)}
.vv-cm-post{flex:0 0 auto;border-radius:10px;background:var(--cm-coral);color:var(--cm-ink)}
.vv-cm-more{display:flex;align-items:center;justify-content:center;margin:9px auto 0;border-radius:999px;background:var(--cm-chip);color:var(--cm-cream)}
.vv-cm-more[hidden]{display:none}
.vv-cm-field:focus-visible,.vv-cm-btn:focus-visible,.vv-cm-s:focus-visible{outline:2px solid var(--cm-coral);outline-offset:2px}
.vv-cm-list{display:grid;gap:10px;list-style:none;margin:10px 0 0;padding:0}
.vv-cm-c{position:relative;display:grid;grid-template-columns:34px minmax(0,1fr) auto;align-items:center;gap:0 6px;min-width:0;padding:6px 7px 10px 9px;
  background:repeating-linear-gradient(0deg,#372426 0 9px,#402a2a 9px 10px);border-block:1px solid var(--cm-edge);border-radius:5px}
.vv-cm-mine{background:repeating-linear-gradient(0deg,#4c2a28 0 9px,#59322e 9px 10px);border-color:var(--cm-edge-mine)}
.vv-cm-avatar{grid-column:1;grid-row:1/3;align-self:start;margin-top:7px;width:31px;height:31px;border:1px solid #ba7b6e;border-radius:50%;
  background:radial-gradient(circle,#fff1e9 0 1px,var(--cm-coral) 2px 5px,transparent 6px),repeating-radial-gradient(circle,#26191b 0 2px,#98695d 3px 4px)}
.vv-cm-meta{grid-column:2;margin:0;color:var(--cm-time);font:11px/1.35 system-ui,sans-serif}
.vv-cm-u{display:block;color:var(--cm-name);font:15px/1.2 "Zuniga Mission",system-ui,sans-serif;letter-spacing:.095em;text-transform:uppercase}
.vv-cm-body{grid-column:2/-1;grid-row:2;margin:3px 0 0;color:var(--cm-cream);font:650 17px/1.34 system-ui,sans-serif;overflow-wrap:anywhere}
.vv-cm-acts{grid-column:3;grid-row:1;display:flex;gap:6px}
.vv-cm-chip{min-height:36px;padding:4px 10px;border-radius:999px;border-color:var(--cm-line);font-size:12px}
.vv-cm-rating{margin-top:17px;padding:12px 2px 0;border-top:1px solid var(--cm-rule)}
.vv-cm-line{margin:0;text-align:center;color:var(--cm-soft);font:14px/1.3 system-ui,sans-serif}
.vv-cm-big{display:block;color:var(--cm-text);font:400 68px/.98 "Zuniga Mission",system-ui,sans-serif;letter-spacing:.02em}
.vv-cm-big[hidden]{display:none}
.vv-cm-meter{display:grid;grid-template-columns:repeat(var(--cm-n),minmax(0,1fr));gap:4px;margin-top:10px}
.vv-cm-seg{display:block;height:14px;border-radius:4px;background:var(--cm-track);box-shadow:inset 0 5px #26141640}
.vv-cm-full{background:var(--cm-coral)}
.vv-cm-part{background:linear-gradient(90deg,var(--cm-coral) var(--fill),var(--cm-track) var(--fill))}
.vv-cm-rail{position:relative;display:grid;grid-template-columns:repeat(var(--cm-n),minmax(0,1fr));margin-top:6px}
.vv-cm-rail::before{content:"";position:absolute;top:13px;left:calc(50% / var(--cm-n));right:calc(50% / var(--cm-n));height:1px;background:var(--cm-rail)}
.vv-cm-s{position:relative;display:flex;align-items:center;flex-direction:column;justify-content:flex-end;min-height:42px;margin:0;padding:0 0 5px;background:transparent;color:var(--cm-soft);
  border:0;font:13px/1 "Zuniga Mission",system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
.vv-cm-s::before{content:"";position:absolute;top:13px;left:50%;translate:-50% -50%;width:2px;height:8px;border:1px solid #c0a6a1;border-radius:1px;background:var(--cm-field)}
.vv-cm-s:hover{color:#fff4f0}
.vv-cm-on,.vv-cm-on:hover{color:#ff9d91}
.vv-cm-on::before{width:19px;height:13px;border:1px solid var(--cm-text);border-radius:3px;background:linear-gradient(90deg,var(--cm-coral) 44%,#482623 44% 56%,var(--cm-coral) 56%)}
/* t938u (added rules only): the same laptop / desktop condition as the popup card in vinyl-vault.js, where the card is two columns and these sit in the wider details column. */
@media (min-width:900px) and (min-height:520px){
  .vv-cm{margin-top:20px}
  .vv-cm-field{min-height:54px;padding:11px 16px;font-size:18px}
  .vv-cm-btn{min-height:52px;padding:6px 18px;font-size:16px}
  .vv-cm-c{grid-template-columns:44px minmax(0,1fr) auto;padding:9px 10px 13px 12px}
  .vv-cm-avatar{width:38px;height:38px;margin-top:9px}
  .vv-cm-meta{font-size:13px}
  .vv-cm-u{font-size:17px}
  .vv-cm-body{font-size:19px}
  .vv-cm-line{font-size:16px}
  .vv-cm-big{font-size:88px}
  .vv-cm-seg{height:18px}
  .vv-cm-s{min-height:48px;font-size:15px}
}
`;

export function mountCommunity(box, opts) {
  const o = opts || {};
  let dead = false, gen = 0, key = null, tmp = 0, rateBusy = false, postBusy = false, pending = null;
  let S = { avg: null, count: 0, mine: null, comments: [], next: null, owner: false };

  box.className = 'vv-cm';
  injectStyle(box, 'vv-cm-style', CSS);
  const field = el('input', 'vv-cm-field');
  field.type = 'text';
  // field.maxLength is set from the server's commentMax when a record loads (shared/vault-community.js owns the limit; the section stays hidden until then)
  field.placeholder = 'Add a comment';
  field.setAttribute('aria-label', 'Your comment');
  field.autocomplete = 'off';
  const post = el('button', 'vv-cm-btn vv-cm-post', 'Post');
  post.type = 'button';
  const comp = el('div', 'vv-cm-comp');
  comp.append(field, post);
  const note = el('p', 'vv-y');
  note.setAttribute('role', 'status');
  note.hidden = true;
  const list = el('ul', 'vv-cm-list');
  const more = el('button', 'vv-cm-btn vv-cm-more', 'More comments');
  more.type = 'button';
  more.hidden = true;
  // the rating block, LAST: big average (or the words when there is none), a meter of one segment per score, the rail of numbered score buttons.
  // The score bounds (so the number of segments and buttons) come from the server's scoreMin/scoreMax (shared/vault-community.js owns them).
  const big = el('b', 'vv-cm-big');
  const tail = el('span');
  const line = el('p', 'vv-cm-line');
  line.append(big, tail);
  const meter = el('div', 'vv-cm-meter');
  meter.setAttribute('aria-hidden', 'true');
  const rail = el('div', 'vv-cm-rail');
  rail.setAttribute('role', 'group');
  rail.setAttribute('aria-label', 'Your score');
  const rating = el('div', 'vv-cm-rating');
  rating.append(line, meter, rail);
  let sq = [], segs = [], lo = 0, hi = 0;
  function buildSquares(min, max) {
    if (min === lo && max === hi) return;
    lo = min; hi = max;
    sq = []; segs = [];
    for (let n = min; n <= max; n++) {
      const b = el('button', 'vv-cm-s', String(n));
      b.type = 'button';
      b.setAttribute('aria-label', 'Rate ' + n + ' out of ' + max);
      b.addEventListener('click', () => rateTap(n));
      sq.push(b);
      segs.push(el('i', 'vv-cm-seg'));
    }
    rating.style.setProperty('--cm-n', String(sq.length));
    rail.replaceChildren(...sq);
    meter.replaceChildren(...segs);
  }
  box.append(comp, note, list, more, rating);

  const say = (text) => { note.textContent = text || ''; note.hidden = !text; };
  const account = () => { try { return (o.account && o.account()) || {}; } catch (_) { return {}; } };
  const askSignIn = () => { try { if (o.signIn) o.signIn(); } catch (_) { /* ignore */ } };

  // ---- painting (state -> DOM; every user string goes through textContent) ----
  function paintTop() {
    const words = ratingLine(S.avg, S.count, hi);
    const avg = S.count > 0 && typeof S.avg === 'number';
    big.hidden = !avg;
    big.textContent = avg ? S.avg.toFixed(1) : '';
    tail.textContent = avg ? words.slice(big.textContent.length) : words;   // the words are exactly ratingLine's: the number, then the rest of its sentence; or its words alone when there is no average
    segs.forEach((g, i) => {
      const f = avg ? Math.max(0, Math.min(1, S.avg - (lo - 1) - i)) : 0;
      g.className = 'vv-cm-seg' + (f >= 1 ? ' vv-cm-full' : f > 0 ? ' vv-cm-part' : '');
      if (f > 0 && f < 1) g.style.setProperty('--fill', Math.round(f * 100) + '%');
    });
    sq.forEach((b, i) => {
      const on = S.mine === lo + i;
      b.classList.toggle('vv-cm-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function rowOf(c) {
    const row = el('li', 'vv-cm-c' + (c.mine ? ' vv-cm-mine' : ''));
    const avatar = el('span', 'vv-cm-avatar');
    avatar.setAttribute('aria-hidden', 'true');
    const suffix = c.state === 'held' ? ' · Waiting for review' : c.state === 'hidden' ? ' · Hidden' : c.state === 'posting' ? ' · Posting…' : '';
    const meta = el('p', 'vv-cm-meta');
    meta.append(el('span', 'vv-cm-u', c.username), ' · ' + relTime(c.at, Date.now()) + suffix);
    row.append(avatar, meta, el('p', 'vv-cm-body', c.body));
    // the owner's moderation chips (Approve / Hide / Restore); nobody else gets a button on a comment
    const acts = [];
    if (S.owner && c.state !== 'posting') {
      if (c.state === 'held') acts.push(['Approve', 'approve']);
      acts.push(c.state !== 'hidden' ? ['Hide', 'hide'] : ['Restore', 'restore']);
    }
    if (acts.length) {
      const bar = el('div', 'vv-cm-acts');
      for (const [label, action] of acts) {
        const b = el('button', 'vv-cm-btn vv-cm-chip', label);
        b.type = 'button';
        b.addEventListener('click', () => modTap(c, action));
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

  // ---- owner moderation (change the row now, ask the server, undo on a no) ----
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
      say(''); paint();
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
