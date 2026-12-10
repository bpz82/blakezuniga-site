// t936u-vv-h10-ui (Blake Dec 9 2026, 1:07 PM "Have + build the UI like h10." 1:08 PM "We don't need delete or report buttons.").
// Runs: Node 22+, no browser. Runtime ~4 s. Exit 0 = PASS, 1 = FAIL. BEHAVIOUR of the H10 "Reel to Reel" Vinyl Vault popup, with the REAL apps/vinyl-vault/*.js mounted on the
// DOM stand-in checks/lib/t921u-fake-dom.mjs (records.json real; /api/vault/* answered by this file). Look rules are asserted from the CSS the modules really contain.
// Protects: (i) the popup has four 44px circular controls (aria-labels Spotify / Apple Music / YouTube / Copy, svg aria-hidden, no visible text, CSS width/height 44px + radius 50%),
//   links only when a record has them, the "Not on X" / "only on vinyl" sentences unchanged, Copy still copies and shows "Copied" (aria-label + status + check mark) for 1.8 s;
// (ii) every svg path string lives only in vv-icons.js; (iii) community DOM order: sign-in control, composer, list, "More comments", rating block LAST (composer visible signed out);
// (iv) no Report / Reported / Delete anywhere, no call to the report or delete-comment endpoints, the words are absent from the client modules, Approve / Hide / Restore owner-only;
// (v) comment card = avatar + stacked byline + body, text only via textContent, H10 look rules; (vi) the rating block behaves (optimistic, rollback, sign-in on tap, wording, server bounds);
// (vii) the sheet's buttons / fields carry the H10 classes and rules while email -> code -> username works; (viii) shared/ functions/ migrations/ unchanged since fa11c60.
// Evidence (FAIL before, PASS after): checks/logs/t936u-before.log (fa11c60, exit 1), checks/logs/t936u-after.log (exit 0); mutation: checks/logs/t936u-mutation.log (runner checks/lib/t936u-mutation-runner.mjs).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { install } from './lib/t921u-fake-dom.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const finish = () => { console.log(fails ? `FAIL t936u-vv-h10-ui (${fails} failing)` : 'PASS t936u-vv-h10-ui'); process.exit(fails ? 1 : 0); };
const read = (rel) => { try { return readFileSync(path.join(ROOT, rel), 'utf8'); } catch (_) { return ''; } };
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const tick = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
const until = async (fn, ms = 3000) => { const end = Date.now() + ms; while (Date.now() < end) { if (fn()) return true; await new Promise((r) => setTimeout(r, 5)); } return !!fn(); };
const R = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const VVJS = read('apps/vinyl-vault/vinyl-vault.js'), COMM = read('apps/vinyl-vault/vault-community.js'), ACCT = read('apps/vinyl-vault/vault-account.js'), ICONS = read('apps/vinyl-vault/vv-icons.js');
const RECORDS_TXT = read('apps/vinyl-vault/records.json');
const RECORDS = JSON.parse(RECORDS_TXT);

// ---- CSS helpers: a rule's declarations from a module's source, with var(--x) resolved from the module's own root rule ----
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ruleText = (src, sel) => { const ms = [...src.matchAll(new RegExp('\\n' + esc(sel) + '\\{([^}]*)\\}', 'g'))]; return ms.length ? ms.map((m) => m[1]).join(';') : null; };   // all rules of that selector, merged
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/[^\n]*/g, '$1');   // source without comments
const rule = (src, sel, rootSel) => {
  let txt = ruleText(src, sel);
  if (txt === null) return null;
  if (rootSel) { const vars = {}; for (const m of (ruleText(src, rootSel) || '').matchAll(/(--[\w-]+):([^;]+)/g)) vars[m[1]] = m[2].trim(); txt = txt.replace(/var\((--[\w-]+)\)/g, (_, k) => vars[k] || 'UNDEFINED:' + k); }
  const d = {};
  for (const part of txt.replace(/\s+/g, ' ').split(';')) { const i = part.indexOf(':'); if (i > 0) d[part.slice(0, i).trim()] = part.slice(i + 1).trim(); }
  return d;
};
const sameAll = (d, want) => !!d && Object.entries(want).every(([k, v]) => d[k] === v);

// ---- the world: the real vinyl-vault.js on the DOM stand-in; /api/vault/* answered by `server` ----
const vv = await import(pathToFileURL(path.join(ROOT, 'apps/vinyl-vault/vinyl-vault.js')).href);
const calls = [];
let server = {};
const workable = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !/\/search(\/|$)/i.test(x.pathname) && !/search/i.test(x.search); } catch (_) { return false; } };
const svcs = (r) => ['spotify', 'apple', 'youtube'].filter((k) => workable(r[k]));
const recFull = RECORDS.find((r) => svcs(r).length === 3);
const recPart = RECORDS.find((r) => svcs(r).length === 1 && svcs(r)[0] === 'spotify') || RECORDS.find((r) => svcs(r).length === 1);
const recNone = RECORDS.find((r) => svcs(r).length === 0);
const summaryOf = (over = {}) => ({ ok: true, record_key: recFull.id, avg: 8.3, count: 3, mine: null, owner: false, commentMax: 500, scoreMin: 1, scoreMax: 10, next: null, comments: [], ...over });
const ME_OUT = () => R(200, { ok: true, signedIn: false, username: null, sitekey: '' });
const ME_IN = () => R(200, { ok: true, signedIn: true, username: 'zed', sitekey: '' });

async function open(rec, { me = ME_OUT, record, discover = false } = {}) {
  Math.random = () => 0.37;
  const dom = install({});
  server = { me, record: record || (() => R(200, summaryOf({ record_key: rec ? rec.id : recFull.id }))) };
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.endsWith('records.json')) return new Response(RECORDS_TXT, { status: 200, headers: { 'Content-Type': 'application/json' } });
    const name = u.replace(/^.*\/api\/vault\//, '').split('?')[0];
    calls.push({ name, u, body: init.body ? JSON.parse(init.body) : null });
    const h = server[name];
    return h ? h(init.body ? JSON.parse(init.body) : null, u) : R(404, '');
  };
  const host = new (dom.document.createElement('div').constructor)('div');
  const h = vv.mountVinylVault(host, { recordsUrl: 'https://blakezuniga.com/apps/vinyl-vault/records.json' });
  await tick();
  const rootEl = host.children.find((c) => c.tagName === 'DIV');
  if (discover) await rootEl.all((e) => e.has('vv-disc'))[0].click();
  else await rootEl.all((e) => e.has('vv-cell')).find((c) => c.all((e) => e.has('vv-a'))[0].textContent === rec.artist && c.all((e) => e.has('vv-b'))[0].textContent === rec.album).click();
  await tick(40);
  const pop = rootEl.all((e) => e.has('vv-pop'))[0];
  return { h, dom, host, rootEl, pop, card: pop.children[0] };
}
const circles = (pop) => pop.all((e) => e.has('vv-ico'));

// ================= (i) the popup row: four 44px circles =================
let P;
try { P = await open(recFull); } catch (e) { P = null; t('the popup opens on a record with all three services', false, String(e && e.message).slice(0, 160)); }
if (P) {
  const cs = circles(P.pop);
  t('(i) exactly four circular controls: Spotify, Apple Music, YouTube, Copy, in that order, by aria-label', cs.map((c) => c.getAttribute('aria-label')).join('|') === 'Spotify|Apple Music|YouTube|Copy', cs.map((c) => c.getAttribute('aria-label')).join('|'));
  t('(i) each circle is icon only: no visible text, one svg child with aria-hidden="true" and no text', cs.length === 4 && cs.every((c) => c.textContent === '' && c.children.length === 1 && c.children[0].tagName === 'SVG' && c.children[0].getAttribute('aria-hidden') === 'true'));
  const links = cs.slice(0, 3);
  t('(i) the three services are links (a) with the record\'s https url, target=_blank rel=noopener noreferrer; Copy is a button', links.every((a, i) => a.tagName === 'A' && a.href === recFull[['spotify', 'apple', 'youtube'][i]] && a.target === '_blank' && a.rel === 'noopener noreferrer') && cs[3] && cs[3].tagName === 'BUTTON' && cs[3].type === 'button');
  t('(i) no "Not on" sentence and no "only on vinyl" sentence on a record that has all three', P.pop.all((e) => e.has('vv-only')).length === 0);
  const row = P.pop.all((e) => e.has('vv-actions'))[0];
  t('(i) the four circles are siblings in ONE row element', !!row && cs.every((c) => c.parent === row));
  const ico = rule(VVJS, '.vv-ico'), actions = rule(VVJS, '.vv-actions');
  t('(i) CSS: .vv-ico is 44px x 44px (min-height 44px) with border-radius 50%, coral fill #ff6b5a, dark icon #251719, rim #ae786e', sameAll(ico, { width: '44px', height: '44px', 'min-height': '44px', 'border-radius': '50%' }) && /#ff6b5a/.test(rule(VVJS, '.vv-ico', '.vv') ? JSON.stringify(rule(VVJS, '.vv-ico', '.vv')) : '') && /#251719/.test(JSON.stringify(rule(VVJS, '.vv-ico', '.vv') || {})) && /#ae786e/.test(JSON.stringify(rule(VVJS, '.vv-ico', '.vv') || {})), JSON.stringify(ico));
  t('(i) CSS: the row is centred with gap 8px; the svg is 22px', sameAll(actions, { 'justify-content': 'center', gap: '8px' }) && sameAll(rule(VVJS, '.vv-ico svg'), { width: '22px', height: '22px' }), JSON.stringify(actions));
  t('(i) tap target: 44px is at least 40px', parseInt((ico || {}).width, 10) >= 40);
  P.h.unmount();
}
try {
  const part = await open(recPart);
  const cs = circles(part.pop).map((c) => c.getAttribute('aria-label'));
  const missing = ['Spotify', 'Apple Music', 'YouTube'].filter((l) => !cs.includes(l));
  const only = part.pop.all((e) => e.has('vv-only')).map((e) => e.textContent);
  t('(i) a record missing services: only its own links get a circle, plus Copy', cs.length === 1 + svcs(recPart).length && cs[cs.length - 1] === 'Copy', cs.join('|'));
  t('(i) each missing service keeps its sentence exactly: "Not on X — try searching it by name."', missing.length > 0 && only.length === missing.length && missing.every((l) => only.includes('Not on ' + l + ' — try searching it by name.')), only.join(' / '));
  const row = part.pop.all((e) => e.has('vv-actions'))[0];
  t('(i) the sentences come AFTER the circles in the row element (own lines under the row)', row.children.findIndex((c) => c.has && c.has('vv-only')) > row.children.findIndex((c) => c.getAttribute && c.getAttribute('aria-label') === 'Copy'));
  part.h.unmount();
  const none = await open(recNone);
  const cn = circles(none.pop).map((c) => c.getAttribute('aria-label'));
  t('(i) a record on no service: ONE circle (Copy) and the sentence "This one\'s only on vinyl — try searching it by name." (no "Not on X")', cn.join() === 'Copy' && none.pop.all((e) => e.has('vv-only')).map((e) => e.textContent).join('|') === "This one's only on vinyl — try searching it by name.");
  none.h.unmount();
  const disc = await open(null, { discover: true });
  t('(i) Discover mode keeps "Pull Another Record" and the circles; the sign-in control stays', disc.pop.all((e) => e.tagName === 'BUTTON' && e.textContent === 'Pull Another Record' && !e.hidden).length === 1 && circles(disc.pop).some((c) => c.getAttribute('aria-label') === 'Copy') && disc.pop.all((e) => e.tagName === 'BUTTON' && e.textContent === 'Sign in to rate & comment').length === 1);
  disc.h.unmount();
} catch (e) { t('this section ran to its end: ' + String(e && e.message).slice(0, 160), false); }
// Copy: clipboard works -> the circle flips to the check, aria-label "Copied", status words "Copied", back to Copy after 1.8 s; clipboard fails -> the selectable field, no "Copied"
try {
  const wrote = [];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async (x) => { wrote.push(x); } } } });
  const c = await open(recFull);
  const copy = circles(c.pop).find((e) => e.tagName === 'BUTTON');
  const idle = copy.children[0];
  await copy.click(); await tick();
  const status = c.pop.all((e) => e.getAttribute && e.getAttribute('role') === 'status' && e.has('vv-sr'))[0];
  t('(i) Copy writes the record\'s copyText to the clipboard', wrote.length === 1 && wrote[0] === (recFull.copyText || recFull.artist + ' — ' + recFull.album), wrote.join('|'));
  t('(i) after a copy the circle shows a DIFFERENT mark (check), aria-label "Copied", and the status line says "Copied"', copy.getAttribute('aria-label') === 'Copied' && copy.children.length === 1 && copy.children[0] !== idle && copy.children[0].getAttribute('aria-hidden') === 'true' && !!status && status.textContent === 'Copied' && copy.textContent === '');
  await new Promise((r) => setTimeout(r, 1900));
  t('(i) 1.8 s later it is the Copy circle again (aria-label "Copy", status empty)', copy.getAttribute('aria-label') === 'Copy' && copy.children[0] === idle && status.textContent === '');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async () => { throw new Error('denied'); } } } });
  await copy.click(); await tick();
  const fb = c.pop.all((e) => e.tagName === 'INPUT' && e.readOnly)[0];
  t('(i) clipboard refused: the selectable fallback field shows the text, no "Copied"', !!fb && fb.hidden === false && fb.value === (recFull.copyText || recFull.artist + ' — ' + recFull.album) && copy.getAttribute('aria-label') === 'Copy' && status.textContent === '');
  c.h.unmount();
} catch (e) { t('this section ran to its end: ' + String(e && e.message).slice(0, 160), false); }

// ================= (ii) the svg path strings live only in vv-icons.js =================
try {
  const ds = [...ICONS.matchAll(/\bd: '([^']+)'/g)].map((m) => m[1]);
  const others = readdirSync(path.join(ROOT, 'apps/vinyl-vault')).filter((f) => f.endsWith('.js') && f !== 'vv-icons.js').map((f) => [f, read('apps/vinyl-vault/' + f)]);
  t('(ii) vv-icons.js holds the path data (five marks: Spotify, Apple Music, YouTube, Copy, check)', ds.length >= 5, 'paths: ' + ds.length);
  t('(ii) none of those path strings, nor an svg path/rect element, appears in any other client module', ds.length >= 5 && others.every(([f, s]) => ds.every((d) => !s.includes(d.slice(0, 24))) && !/createElementNS\(['"]http:\/\/www\.w3\.org\/2000\/svg/.test(s) && !/'path'|"path"|<path/.test(s)), others.filter(([f, s]) => ds.some((d) => s.includes(d.slice(0, 24)))).map(([f]) => f).join(','));
  t('(ii) vinyl-vault.js imports icon from ./vv-icons.js and builds with it; no innerHTML anywhere in the client', /import \{ icon \} from '\.\/vv-icons\.js'/.test(VVJS) && /icon\(key\)/.test(VVJS) && !/innerHTML/.test(code(VVJS + COMM + ACCT + ICONS)));
  let I = null; try { I = await imp('apps/vinyl-vault/vv-icons.js'); } catch (_) { /* reported below */ }
  const svg = I && I.icon ? (() => { install({}); return I.icon('spotify'); })() : null;
  t('(ii) icon(name) builds a namespaced svg with aria-hidden, null for an unknown name', !!svg && svg.tagName === 'SVG' && svg.getAttribute('aria-hidden') === 'true' && svg.namespaceURI === 'http://www.w3.org/2000/svg' && I.icon('nope') === null);
} catch (e) { t('this section ran to its end: ' + String(e && e.message).slice(0, 160), false); }

// ================= (iii) the community DOM order =================
const names = (box) => box.children.map((c) => c.className.split(' ')[0]);
const commOf = (P_) => P_.card.children.find((c) => c.has && c.has('vv-cm'));
try {
  const o = await open(recFull, { record: () => R(200, summaryOf({ next: '123.cursor', comments: [
    { id: 'c1', username: 'ann', at: Date.now() - 12 * 60e3, body: 'first one', state: 'visible', mine: false },
    { id: 'c2', username: 'bo', at: Date.now() - 2 * 3600e3, body: 'second one', state: 'visible', mine: false }] })) });
  const comm = commOf(o);
  const kids = comm ? comm.children : [];
  const cls = (c) => c.className.split(' ');
  const idx = (k) => kids.findIndex((c) => cls(c).includes(k));
  t('(iii) the community box is shown (composer visible although signed out)', !!comm && comm.hidden === false && idx('vv-cm-comp') === 0);
  t('(iii) order inside it: composer, status line, comment list, "More comments", rating block LAST', !!comm && idx('vv-cm-comp') < idx('vv-cm-list') && idx('vv-cm-list') < idx('vv-cm-more') && idx('vv-cm-more') < idx('vv-cm-rating') && idx('vv-cm-rating') === kids.length - 1 && kids.some((c) => c.tagName === 'BUTTON' && c.textContent === 'More comments' && !c.hidden), names(comm || { children: [] }).join(','));
  const comp = kids[idx('vv-cm-comp')];
  t('(iii) the composer is the comment field (input, aria-label "Your comment", maxLength from the server) then the Post button', !!comp && comp.children[0].tagName === 'INPUT' && comp.children[0].getAttribute('aria-label') === 'Your comment' && comp.children[0].maxLength === 500 && comp.children[1].tagName === 'BUTTON' && comp.children[1].textContent === 'Post');
  const rating = kids[idx('vv-cm-rating')];
  t('(iii) the rating block is: words/number line, meter, then the rail of numbered buttons', !!rating && rating.children.map((c) => c.className.split(' ')[0]).join(',') === 'vv-cm-line,vv-cm-meter,vv-cm-rail');
  const ci = o.card.children;
  const signin = ci.find((c) => c.tagName === 'BUTTON' && c.textContent === 'Sign in to rate & comment');
  t('(iii) signed out: the sign-in control ("Sign in to rate & comment") is visible and sits directly above the community box, below the circle row', !!signin && !signin.hidden && ci.indexOf(signin) + 1 === ci.indexOf(comm) && ci.indexOf(signin) > ci.findIndex((c) => c.has && c.has('vv-actions')));
  const post = comp.children[1], fld = comp.children[0];
  fld.value = 'a draft'; calls.length = 0;
  await post.click(); await tick(40);
  t('(iii) signed out: Post opens the sign-in sheet (title "Sign in to rate & comment"), sends nothing, keeps the draft', o.rootEl.all((e) => e.getAttribute && e.getAttribute('aria-label') === 'Sign in to Vinyl Vault').length === 1 && fld.value === 'a draft' && !calls.some((c) => c.name === 'comment'));
  const sg = signin && rule(VVJS, '.vv-signin', '.vv');
  t('(iii) CSS: the sign-in control is a full-width pill with the #cc8c80 border (rule .vv-signin)', !!sg && sg.width === '100%' && /#cc8c80/.test(JSON.stringify(sg)) && signin.className.split(' ').includes('vv-signin'));
  o.h.unmount();
  const inn = await open(recFull, { me: ME_IN });
  const cm2 = commOf(inn);
  t('(iii) signed in: the control reads @zed, the composer is still first in the box, the rating block still last', !!cm2 && inn.card.children.some((c) => c.tagName === 'BUTTON' && c.textContent === '@zed') && cm2.children[0].has('vv-cm-comp') && cm2.children[cm2.children.length - 1].has('vv-cm-rating'));
  inn.h.unmount();
} catch (e) { t('this section ran to its end: ' + String(e && e.message).slice(0, 160), false); }

// ================= (iv) no Report / Reported / Delete, owner chips only =================
try {
  const mkc = (id, state, mine, over = {}) => ({ id, username: 'u' + id, at: Date.now() - 5 * 60e3, body: 'body ' + id, state, mine, ...over });
  const all = [mkc('c1', 'visible', false), mkc('c2', 'visible', true), mkc('c3', 'held', false), mkc('c4', 'held', true), mkc('c5', 'hidden', false), mkc('c6', 'hidden', true)];
  const forbidden = (b) => b.all((e) => e.tagName === 'BUTTON' && /^(Report|Reported|Delete)$/i.test(e.textContent.trim())).length + b.all((e) => /^(Report|Reported|Delete)$/i.test(e.textContent.trim()) && e.tagName !== 'BUTTON').length;
  const labels = (b) => b.all((e) => e.tagName === 'BUTTON' && ['Approve', 'Hide', 'Restore'].includes(e.textContent)).map((e) => e.textContent);
  server = {};
  const nonOwner = await open(recFull, { record: () => R(200, summaryOf({ owner: false, comments: all })) });
  const cn = commOf(nonOwner);
  t('(iv) non-owner: no Report / Reported / Delete element for own, others\', held or hidden comments', !!cn && cn.all((e) => e.has('vv-cm-c')).length === 6 && forbidden(cn) === 0);
  t('(iv) non-owner: no Approve / Hide / Restore either', labels(cn).length === 0 && cn.all((e) => e.tagName === 'BUTTON' && !['Post', 'More comments'].includes(e.textContent) && !/^\d+$/.test(e.textContent)).length === 0);
  calls.length = 0;
  for (const b of cn.all((e) => e.tagName === 'BUTTON')) await b.click();
  await tick(20);
  t('(iv) tapping every button in the area calls neither the report nor the delete-comment endpoint', !calls.some((c) => /report|delete-comment/.test(c.name)));
  nonOwner.h.unmount();
  const owner = await open(recFull, { record: () => R(200, summaryOf({ owner: true, comments: all })) });
  const co = commOf(owner);
  t('(iv) owner: still no Report / Reported / Delete (own, others\', held, hidden)', !!co && forbidden(co) === 0);
  t('(iv) owner: Approve on the 2 held, Hide on the 4 held+visible, Restore on the 2 hidden', labels(co).filter((x) => x === 'Approve').length === 2 && labels(co).filter((x) => x === 'Hide').length === 4 && labels(co).filter((x) => x === 'Restore').length === 2, labels(co).join(','));
  server.moderate = (b) => R(200, { ok: true, id: b.comment_id, state: b.action === 'hide' ? 'hidden' : 'visible' });
  calls.length = 0;
  await co.all((e) => e.tagName === 'BUTTON' && e.textContent === 'Approve')[0].click(); await tick(20);
  const mc = calls.find((c) => c.name === 'moderate');
  t('(iv) owner: Approve sends {comment_id, action:"approve"} to moderate and the chip goes', !!mc && mc.body.action === 'approve' && mc.body.comment_id === 'c3' && labels(co).filter((x) => x === 'Approve').length === 1);
  owner.h.unmount();
  const posting = await open(recFull, { me: ME_IN, record: () => R(200, summaryOf({ owner: true, comments: [] })) });
  t('(iv) the client modules contain no "report" or "delete-comment" (case-insensitive), no reportTap / deleteTap / reported set', [VVJS, COMM, ACCT, ICONS, read('apps/vinyl-vault/vault-api.js'), read('apps/vinyl-vault/vv-motion.js')].every((s) => !/report|delete-comment|deleteTap/i.test(s)));
  posting.h.unmount();
} catch (e) { t('this section ran to its end: ' + String(e && e.message).slice(0, 160), false); }

// ================= (v) the comment card =================
try {
  const bad = '<img src=x onerror=alert(1)><script>alert(1)</script> <b>bold</b> & "q"';
  const cmts = [
    { id: 'a', username: '<i>ann</i>', at: Date.now() - 12 * 60e3, body: bad, state: 'visible', mine: false },
    { id: 'b', username: 'zed', at: Date.now() - 36 * 60e3, body: 'mine', state: 'visible', mine: true },
    { id: 'c', username: 'zed', at: Date.now() - 60e3, body: 'held', state: 'held', mine: true },
    { id: 'd', username: 'ann', at: Date.now() - 3 * 3600e3, body: 'hid', state: 'hidden', mine: false }];
  const o = await open(recFull, { me: ME_IN, record: () => R(200, summaryOf({ owner: true, comments: cmts })) });
  const cm = commOf(o);
  const cards = cm.all((e) => e.has('vv-cm-c'));
  const c0 = cards[0];
  const part = (card, k) => card.children.find((e) => e.has(k));
  t('(v) each comment is a card: avatar, stacked byline, body (in that order)', cards.length === 4 && cards.every((c) => c.tagName === 'LI' && c.children[0].has('vv-cm-avatar') && c.children[1].has('vv-cm-meta') && c.children[2].has('vv-cm-body')));
  t('(v) the avatar is decorative: aria-hidden="true", no letters, no children', cards.every((c) => { const a = part(c, 'vv-cm-avatar'); return a.getAttribute('aria-hidden') === 'true' && a.textContent === '' && a.children.length === 0; }));
  const u = part(c0, 'vv-cm-meta').children[0];
  t('(v) the byline is stacked: username in its own element (class vv-cm-u) and the time text after it ("12m ago")', u.has('vv-cm-u') && u.textContent === '<i>ann</i>' && part(c0, 'vv-cm-meta').textContent === '<i>ann</i> · 12m ago');
  t('(v) an HTML-looking body and username stay text: shown verbatim, no img / script / b / i element made, no innerHTML', part(c0, 'vv-cm-body').textContent === bad && cm.all((e) => e.has('vv-cm-list') ).every((l) => l.all((e) => ['IMG', 'SCRIPT', 'B', 'I'].includes(e.tagName)).length === 0) && cm.all((e) => Object.prototype.hasOwnProperty.call(e, 'innerHTML')).length === 0);
  t('(v) states stay in the time line: " · Waiting for review", " · Hidden"; (own held comment too)', part(cards[2], 'vv-cm-meta').textContent.endsWith(' · Waiting for review') && part(cards[3], 'vv-cm-meta').textContent.endsWith(' · Hidden'));
  t('(v) the signed-in user\'s own comments carry vv-cm-mine, others do not', cards.map((c) => c.has('vv-cm-mine')).join() === 'false,true,true,false');
  const st = (sel) => rule(COMM, sel, '.vv-cm');
  const card = st('.vv-cm-c'), mine = st('.vv-cm-mine'), av = st('.vv-cm-avatar'), nm = st('.vv-cm-u'), tm = st('.vv-cm-meta'), bd = st('.vv-cm-body');
  t('(v) H10 card look: stripes #372426/#402a2a, 1px top/bottom border #c27769, radius 5px', !!card && /#372426/.test(card.background) && /#402a2a/.test(card.background) && /repeating-linear-gradient/.test(card.background) && card['border-block'] === '1px solid #c27769' && card['border-radius'] === '5px', JSON.stringify(card));
  t('(v) own-comment look: stripes #4c2a28/#59322e and border #ff917f', !!mine && /#4c2a28/.test(mine.background) && /#59322e/.test(mine.background) && mine['border-color'] === '#ff917f', JSON.stringify(mine));
  t('(v) avatar: 31px record disc made of radial gradients', !!av && av.width === '31px' && av.height === '31px' && /radial-gradient/.test(av.background) && /repeating-radial-gradient/.test(av.background));
  t('(v) byline: username 15px display font uppercase coral #ffad9f tracking .095em; time 11px #dec0b7', !!nm && /^15px/.test(nm.font) && /Zuniga Mission/.test(nm.font) && nm['text-transform'] === 'uppercase' && nm.color === '#ffad9f' && nm['letter-spacing'] === '.095em' && !!tm && /^11px/.test(tm.font) && tm.color === '#dec0b7');
  t('(v) body: bold cream #fff5ef, 17px, weight 650', !!bd && bd.color === '#fff5ef' && /^650 17px/.test(bd.font));
  const f = st('.vv-cm-field'), pb = st('.vv-cm-post');
  t('(v) composer look: field radius 18px 5px (bg #2a1d21, border #82625e); coral Post radius 10px', !!f && f['border-radius'] === '18px 5px' && f.background === '#2a1d21' && /#82625e/.test(f.border) && !!pb && pb['border-radius'] === '10px' && pb.background === '#ff6b5a');
  t('(v) the area owns ONE <style id="vv-cm-style"> and reuses no inline style for looks (no .style.x = assignment in the lazy modules)', o.dom.document.head.children.filter((c) => c.id === 'vv-cm-style').length === 1 && !/\.style\.[a-zA-Z]+\s*=[^=]/.test(COMM + ACCT));
  o.h.unmount();
  const d2 = install({}), Cl = await imp('apps/vinyl-vault/vault-community.js');
  Cl.mountCommunity(d2.document.createElement('div'), {}); Cl.mountCommunity(d2.document.createElement('div'), {});
  t('(v) mounting the area twice on one page still leaves ONE <style id="vv-cm-style"> (idempotent by id)', d2.document.head.children.filter((c) => c.id === 'vv-cm-style').length === 1);
} catch (e) { t('this section ran to its end: ' + String(e && e.message).slice(0, 160), false); }

// ================= (vi) the rating block =================
try {
  const o = await open(recFull, { me: ME_IN, record: () => R(200, summaryOf({ avg: 8.3, count: 3, mine: 8 })) });
  const cm = commOf(o);
  const rating = cm.children[cm.children.length - 1];
  const [line, meter, rail] = rating.children;
  const big = line.children[0], tail = line.children[1];
  const segs = meter.children, btns = rail.children;
  t('(vi) big average "8.3" and, under it, " / 10 · 3 ratings"', big.textContent === '8.3' && !big.hidden && tail.textContent === ' / 10 · 3 ratings' && big.className === 'vv-cm-big', big.textContent + '|' + tail.textContent);
  t('(vi) the meter has one segment per score: 8 full, the 9th partial (30%), the 10th empty', segs.length === 10 && segs.slice(0, 8).every((s) => s.has('vv-cm-full')) && segs[8].has('vv-cm-part') && segs[8].style.getPropertyValue('--fill') === '30%' && !segs[9].has('vv-cm-full') && !segs[9].has('vv-cm-part'));
  t('(vi) the rail is ten numbered buttons "Rate N out of 10" with aria-pressed; the user\'s own score (8) is the pressed, marked one', btns.length === 10 && btns.every((b, i) => b.tagName === 'BUTTON' && b.textContent === String(i + 1) && b.getAttribute('aria-label') === 'Rate ' + (i + 1) + ' out of 10' && b.getAttribute('aria-pressed') === (i === 7 ? 'true' : 'false') && b.has('vv-cm-on') === (i === 7)) && rail.getAttribute('role') === 'group');
  const m = rule(COMM, '.vv-cm-big', '.vv-cm'), sg = rule(COMM, '.vv-cm-seg', '.vv-cm'), fl = rule(COMM, '.vv-cm-full', '.vv-cm');
  t('(vi) H10 look: big number display font 68px; segments 14px tall radius 4px, filled coral #ff6b5a', !!m && /^400 68px/.test(m.font) && /Zuniga Mission/.test(m.font) && !!sg && sg.height === '14px' && sg['border-radius'] === '4px' && !!fl && fl.background === '#ff6b5a');
  // optimistic + rollback
  let release; const gate = new Promise((r) => { release = r; });
  server.rate = async (b) => { await gate; return R(200, { ok: true, mine: b.score, avg: 8.1, count: 4 }); };
  calls.length = 0;
  const pend = btns[2].click(); await tick(3);
  t('(vi) optimistic: the tapped score (3) is marked BEFORE the server answers', btns[2].has('vv-cm-on') && btns[2].getAttribute('aria-pressed') === 'true' && !btns[7].has('vv-cm-on'));
  release(); await pend; await tick();
  t('(vi) the server\'s answer is applied: line "8.1 / 10 · 4 ratings", mark stays on 3, POST rate {record_key, score:3}', big.textContent === '8.1' && tail.textContent === ' / 10 · 4 ratings' && btns[2].has('vv-cm-on') && calls.some((c) => c.name === 'rate' && c.body.score === 3 && c.body.record_key === recFull.id));
  server.rate = () => R(429, { ok: false, message: 'Too many tries. Please wait a while and try again.' });
  await btns[5].click(); await tick();
  const note = cm.all((e) => e.getAttribute && e.getAttribute('role') === 'status')[0];
  t('(vi) a refused rating rolls back (mark returns to 3) and shows the server\'s sentence', btns[2].has('vv-cm-on') && !btns[5].has('vv-cm-on') && note.textContent === 'Too many tries. Please wait a while and try again.' && note.hidden === false);
  o.h.unmount();
  // signed out: tap opens the sheet, sends nothing
  const so = await open(recFull, { record: () => R(200, summaryOf({ avg: null, count: 2 })) });
  const sc = commOf(so), sr = sc.children[sc.children.length - 1];
  calls.length = 0;
  await sr.children[2].children[6].click(); await tick(40);
  t('(vi) signed out: tapping a score opens the sign-in sheet and sends no rating', so.rootEl.all((e) => e.getAttribute && e.getAttribute('aria-label') === 'Sign in to Vinyl Vault').length === 1 && !calls.some((c) => c.name === 'rate'));
  t('(vi) 2 ratings (no average yet): no big number, the words "2 ratings", an empty meter', sr.children[0].children[0].hidden === true && sr.children[0].children[1].textContent === '2 ratings' && sr.children[1].children.every((s) => !s.has('vv-cm-full') && !s.has('vv-cm-part')));
  so.h.unmount();
  const Cl = await imp('apps/vinyl-vault/vault-community.js');
  t('(vi) the words stay exactly ratingLine\'s: "Be the first to rate", "1 rating", "N ratings", "8.4 / 10 · 37 ratings"', Cl.ratingLine(null, 0, 10) === 'Be the first to rate' && Cl.ratingLine(null, 1, 10) === '1 rating' && Cl.ratingLine(null, 2, 10) === '2 ratings' && Cl.ratingLine(8.4, 37, 10) === '8.4 / 10 · 37 ratings');
  const z = await open(recFull, { me: ME_IN, record: () => R(200, summaryOf({ avg: null, count: 0, mine: null })) });
  const zc = commOf(z), zl = zc.children[zc.children.length - 1].children[0];
  t('(vi) no ratings at all: "Be the first to rate" instead of a big number', zl.children[0].hidden === true && zl.children[1].textContent === 'Be the first to rate');
  z.h.unmount();
  // bounds from the server: 2..7, commentMax 280
  const b = await open(recFull, { me: ME_IN, record: () => R(200, summaryOf({ scoreMin: 2, scoreMax: 7, commentMax: 280, avg: 5.5, count: 4, mine: null })) });
  const bc = commOf(b), br = bc.children[bc.children.length - 1];
  const bb = br.children[2].children;
  t('(vi) the segment count, button count, labels and limit follow the SERVER\'s scoreMin/scoreMax/commentMax (2..7, 280): 6 segments, "Rate 3 out of 7", field maxLength 280, big 5.5 " / 7 · 4 ratings"',
    br.children[1].children.length === 6 && bb.length === 6 && bb[0].textContent === '2' && bb[5].textContent === '7' && bb[1].getAttribute('aria-label') === 'Rate 3 out of 7' && bc.children[0].children[0].maxLength === 280 && br.children[0].children[1].textContent === ' / 7 · 4 ratings' && br.children[1].children[3].has('vv-cm-full') && br.children[1].children[4].has('vv-cm-part'),
    br.children[1].children.map((s) => s.className).join(','));
  b.h.unmount();
  t('(vi) no typed 10 / 1 / 500 in the client: no "/ 10", "out of 10", no 500 in the community module', !/\/ 10|out of 10|\b500\b|\b280\b/.test(code(COMM.replace(/`[\s\S]*?`;\n/, ''))));
} catch (e) { t('this section ran to its end: ' + String(e && e.message).slice(0, 160), false); }

// ================= (vii) the sign-in sheet: H10 classes, same flow =================
try {
  server = {};
  const o = await open(recFull, { record: () => R(404, '') });
  server.code = () => R(200, { ok: true });
  server.verify = () => R(200, { ok: true, signedIn: true, needsUsername: true });
  server.username = (b) => R(200, { ok: true, username: b.username });
  const sign = o.card.children.find((c) => c.tagName === 'BUTTON' && c.textContent === 'Sign in to rate & comment');
  await sign.click();
  await until(() => o.rootEl.all((e) => e.has('vv-sheet')).length === 1);
  const sheet = o.rootEl.all((e) => e.has('vv-sheet'))[0];
  const btnsOf = () => sheet.all((e) => e.tagName === 'BUTTON' && e.has('vv-sh-btn'));
  const vis = (b) => b.filter((x) => !x.hidden).map((x) => x.textContent);
  const ins = () => sheet.all((e) => e.tagName === 'INPUT');
  t('(vii) step 1 (email): heading in the display-font class, two H10 fields, primary "Email me a code"', !!sheet && sheet.all((e) => e.tagName === 'H3')[0].has('vv-sh-title') && sheet.all((e) => e.tagName === 'H3')[0].textContent === 'Sign in to rate & comment' && ins().filter((i) => !i.hidden).length === 2 && ins().every((i) => i.has('vv-sh-field')) && vis(btnsOf()).join('|') === 'Email me a code' && btnsOf()[0].has('vv-sh-primary'));
  ins()[0].value = 'zed@example.org';
  await btnsOf()[0].click(); await tick(20);
  t('(vii) step 2 (code): primary "Sign in" and the ghost secondary "Use a different email"; the sheet says where the code went', vis(btnsOf()).join('|') === 'Sign in|Use a different email' && btnsOf()[0].has('vv-sh-primary') && !btnsOf()[0].has('vv-sh-ghost') && btnsOf()[1].has('vv-sh-ghost') && sheet.textContent.includes('We sent a code to zed@example.org.'));
  ins()[0].value = '123456';
  await btnsOf()[0].click(); await tick(20);
  t('(vii) step 3 (username): primary "Save name", ghost "Not now", heading "Pick a username"', vis(btnsOf()).join('|') === 'Save name|Not now' && sheet.all((e) => e.tagName === 'H3')[0].textContent === 'Pick a username' && btnsOf()[1].has('vv-sh-ghost'));
  ins()[0].value = 'zed';
  await btnsOf()[0].click(); await tick(30);
  t('(vii) the flow still finishes: the sheet closes and the control reads @zed', o.rootEl.all((e) => e.has('vv-sheet')).length === 0 && o.card.children.some((c) => c.tagName === 'BUTTON' && c.textContent === '@zed'));
  const pr = rule(ACCT, '.vv-sheet .vv-sh-primary', '.vv-sheet'), gh = rule(ACCT, '.vv-sheet .vv-sh-ghost', '.vv-sheet'), fl = rule(ACCT, '.vv-sheet .vv-sh-field', '.vv-sheet'), ti = rule(ACCT, '.vv-sheet .vv-sh-title', '.vv-sheet');
  t('(vii) H10 rules: primary radius 10px coral #ff6b5a dark text #241516', !!pr && pr['border-radius'] === '10px' && pr.background === '#ff6b5a' && pr.color === '#241516', JSON.stringify(pr));
  t('(vii) H10 rules: secondary is ghost, radius 6px, cream text, transparent', !!gh && gh['border-radius'] === '6px' && gh.background === 'transparent' && gh.color === '#f4ecea', JSON.stringify(gh));
  t('(vii) H10 rules: fields radius 18px 5px, bg #2a1d21, border #82625e; heading in the display font', !!fl && fl['border-radius'] === '18px 5px' && fl.background === '#2a1d21' && /#82625e/.test(fl.border) && !!ti && /Zuniga Mission/.test(ti.font), JSON.stringify([fl, ti]));
  t('(vii) the sheet module owns ONE <style id="vv-sh-style"> in the DOM, once', (() => { const all = []; const walk = (e) => { if (e.id === 'vv-sh-style') all.push(e); (e.children || []).forEach((c) => c.children && walk(c)); }; walk(o.dom.document.head); o.rootEl.parent && walk(o.rootEl.parent); return all.length === 1; })());
  o.h.unmount();
} catch (e) { t('this section ran to its end: ' + String(e && e.message).slice(0, 160), false); }

// ================= (viii) the server is untouched =================
try {
  const files = ['shared/vault-community.js', 'functions/api/vault/report.js', 'functions/api/vault/delete-comment.js', 'functions/api/vault/moderate.js', 'functions/api/vault/record.js'];
  t('(viii) the community server files and both leftover endpoints (report, delete-comment) still exist', files.every((f) => existsSync(path.join(ROOT, f))), files.filter((f) => !existsSync(path.join(ROOT, f))).join(','));
  let diff = null;
  try { diff = execFileSync('git', ['diff', '--name-only', 'fa11c60', '--', 'shared', 'functions', 'migrations', ':(exclude)shared/return-origin.js', ':(exclude)shared/vault-back.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (_) { diff = null; }
  t('(viii) git diff fa11c60 shows no change under shared/ functions/ migrations/ (no git here: skipped, the existence check above stands)', diff === null || diff === '', diff || (diff === null ? 'no git history' : ''));
} catch (e) { t('this section ran to its end: ' + String(e && e.message).slice(0, 160), false); }

finish();
