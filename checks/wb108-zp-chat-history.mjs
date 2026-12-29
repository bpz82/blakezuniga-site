#!/usr/bin/env node
// wb108-zp-chat-history: saved ZP Ask threads, restored through the real librarian() DOM path, plus the member KV route.
// $0, Node only: no network, model or browser. The DOM and localStorage stubs exist only in this process.
// Fail-before: the unchanged 0db8bd5 tree fails "history modules present" (both new modules are absent).
// Run: node checks/wb108-zp-chat-history.mjs. Restyle assertions were updated without running suites in this task.
// WB-113 MEASUREMENT CHANGE: owner-scoped cache + five-word titles. Fail-before: .scratch/wb113/wb108-before.log; pass-after: .scratch/wb113/wb108-after.log.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const rel = (p) => pathToFileURL(path.join(ROOT, p)).href;
let pass = 0;
const failures = [];
function expect(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); }
  else { failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`); }
}
function finish() {
  console.log(`\n${failures.length ? 'FAIL' : 'PASS'} wb108-zp-chat-history: ${pass} passed, ${failures.length} failed`);
  process.exit(failures.length ? 1 : 0);
}

let H, UI, API;
try {
  [H, UI, API] = await Promise.all([
    import(rel('shared/zp-chat-history.js')),
    import(rel('shared/zp-chat-ui.js')),
    import(rel('functions/api/zp-chat-history.js')),
  ]);
  expect('history modules present', true);
} catch (e) {
  expect('history modules present', false, String(e && e.message).split('\n')[0]);
  finish();
}

// Minimal DOM: HTML sinks throw, event listeners really fire, and every restored citation uses the production renderer.
class Text {
  constructor(t) { this.nodeType = 3; this.data = String(t); this.parentNode = null; }
  get textContent() { return this.data; }
}
class El {
  constructor(tag, doc) {
    this.nodeType = 1; this.tagName = tag.toUpperCase(); this.ownerDocument = doc; this.childNodes = []; this.parentNode = null;
    this.attrs = {}; this.className = ''; this.hidden = false; this.disabled = false; this.value = '';
    this.scrollTop = 0; this.scrollHeight = 0; this.listeners = {};
    this.style = { props: {}, setProperty: (k, v) => { this.style.props[k] = v; } };
  }
  get firstChild() { return this.childNodes[0] || null; }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  appendChild(n) { if (n.parentNode) n.parentNode.removeChild(n); n.parentNode = this; this.childNodes.push(n); this.scrollHeight = this.childNodes.length * 100; return n; }
  insertBefore(n, before) { if (n.parentNode) n.parentNode.removeChild(n); const i = before ? this.childNodes.indexOf(before) : -1; n.parentNode = this; if (i < 0) this.childNodes.push(n); else this.childNodes.splice(i, 0, n); return n; }
  removeChild(n) { const i = this.childNodes.indexOf(n); if (i < 0) throw new Error('removeChild: not a child'); this.childNodes.splice(i, 1); n.parentNode = null; return n; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(v) { for (const n of this.childNodes) n.parentNode = null; this.childNodes = []; if (v !== '' && v != null) this.appendChild(new Text(v)); }
  set innerHTML(_) { throw new Error('innerHTML used'); }
  get innerHTML() { throw new Error('innerHTML read'); }
  set outerHTML(_) { throw new Error('outerHTML used'); }
  insertAdjacentHTML() { throw new Error('insertAdjacentHTML used'); }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
  removeEventListener(t, f) { const a = this.listeners[t] || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); }
  fire(t, ev = {}) { for (const f of [...(this.listeners[t] || [])]) f({ preventDefault() { this.prevented = true; }, target: this, ...ev }); }
  focus() { this.ownerDocument.activeElement = this; }
  blur() { if (this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = null; }
  querySelector(selector) { return all(this).find((n) => n !== this && selector.startsWith('.') && n.className.split(/\s+/).includes(selector.slice(1))) || null; }
}
const makeDoc = () => {
  const doc = { activeElement: null, listeners: {} };
  doc.createElement = (t) => new El(t, doc);
  doc.createTextNode = (t) => new Text(t);
  doc.addEventListener = (t, f) => { (doc.listeners[t] ||= []).push(f); };
  doc.removeEventListener = (t, f) => { const a = doc.listeners[t] || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); };
  doc.fire = (t, ev = {}) => { for (const f of [...(doc.listeners[t] || [])]) f({ preventDefault() { this.prevented = true; }, ...ev }); };
  return doc;
};
const all = (n) => (n.nodeType === 1 ? [n, ...n.childNodes.flatMap(all)] : []);
const byClass = (root, c) => all(root).filter((n) => n.className.split(/\s+/).includes(c));
const one = (root, c) => byClass(root, c)[0];
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

class MemoryStorage {
  constructor() { this.map = new Map(); this.reads = []; this.writes = []; this.removals = []; }
  getItem(k) { this.reads.push(k); return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.writes.push(k); this.map.set(k, String(v)); }
  removeItem(k) { this.removals.push(k); this.map.delete(k); }
}

const OWNER_A = 'aaaaaaaaaaaaaaaa';
const OWNER_B = 'bbbbbbbbbbbbbbbb';
const answer = {
  kind: 'notes', reply: 'A thought from [Meditations](#n:med-1).', sources: [{ book: 'Meditations', author: 'Marcus Aurelius' }], contact: null,
  cards: [{ id: 'meditations', book: 'Meditations', author: 'Marcus Aurelius', cited: true, highlights: [{ id: 'med-1', text: 'You have power over your mind.' }] }],
};
const scopedKey = (owner) => H.STORE_KEY + ':' + owner;
const stored = (storage, owner = OWNER_A) => JSON.parse(storage.getItem(scopedKey(owner)));
const openButtons = (el) => byClass(el, 'zpc-history-open');

async function main() {
  // Pure title and merge rules.
  expect('label: markdown, Core idea, quotes, trailing punctuation and capitalization',
    H.labelFromQuestion('  **Core idea:** "what is virtue?!" ') === 'What is virtue');
  expect('label: markdown links keep their text', H.labelFromQuestion('[What is patience?](https://example.com).') === 'What is patience');
  expect('label: at most five words at a word boundary, with no ellipsis',
    H.labelFromQuestion('What is the nature of true courage and resilience?') === 'What is the nature of'
    && H.labelFromQuestion('one two three four five six seven eight') === 'One two three four five'
    && H.labelFromQuestion('One two…') === 'One two'
    && !H.labelFromQuestion('one two three four five six seven eight').includes('…'));
  expect('label: empty and punctuation-only questions fall back to Conversation', H.labelFromQuestion(' *** ??? ') === 'Conversation' && H.labelFromQuestion(null) === 'Conversation');

  const thread = (updatedAt, reply = 'old') => ({ id: 't1', title: 'Thread', createdAt: 1, updatedAt, turns: [{ q: 'Q', a: { kind: 'notes', reply, sourcesLine: '', cards: [], contact: null, failed: false } }] });
  const deleted = H.mergeStores({ v: 1, threads: [thread(10)], deleted: [] }, { v: 1, threads: [], deleted: [{ id: 't1', deletedAt: 20 }] });
  const revived = H.mergeStores({ v: 1, threads: [thread(30, 'new')], deleted: [] }, { v: 1, threads: [], deleted: [{ id: 't1', deletedAt: 20 }] });
  expect('mergeStores: a newer tombstone deletes; a newer thread survives it', deleted.threads.length === 0 && revived.threads.length === 1 && revived.threads[0].turns[0].a.reply === 'new');
  const normalized = H.normalizeStore({ v: 1, threads: [{ ...thread(1), turns: Array.from({ length: 70 }, (_, i) => ({ q: `q${i}`, a: thread(1).turns[0].a })) }], deleted: [] });
  expect('normalizeStore: valid shape, newest-first ordering and the per-thread turn cap', normalized.v === 1 && normalized.threads[0].turns.length === H.LIMITS_H.maxTurnsPerThread && normalized.threads[0].turns[0].q === 'q10');
  const legacyTitle = H.normalizeStore({ v: 1, threads: [{ ...thread(1), title: 'New chat', turns: [{ q: '???', a: thread(1).turns[0].a }] }], deleted: [] });
  expect('normalizeStore: the retired fallback title is migrated to Conversation', legacyTitle.threads[0].title === 'Conversation');
  const titleQuestion = 'What is the nature of true courage and resilience?';
  const titled = (title) => ({ ...thread(1), title, turns: [{ q: titleQuestion, a: thread(1).turns[0].a }] });
  const migratedTitles = H.normalizeStore({ v: 1, threads: [
    { ...titled('What is the nature of true courage and…'), id: 'legacy-label' },
    { ...titled('A model title with six words'), id: 'long-title' },
    { ...titled('Courage Under Pressure'), id: 'model-title' },
  ], deleted: [] });
  expect('normalizeStore: old/long labels become the five-word fallback; a clean model title survives',
    migratedTitles.threads.find((t) => t.id === 'legacy-label')?.title === 'What is the nature of'
    && migratedTitles.threads.find((t) => t.id === 'long-title')?.title === 'What is the nature of'
    && migratedTitles.threads.find((t) => t.id === 'model-title')?.title === 'Courage Under Pressure'
    && migratedTitles.threads.every((t) => t.title.split(/\s+/).length <= 5 && !t.title.includes('…')));

  // WB-113 (a)/(b): legacy and account-A entries can neither paint nor leak into account B.
  const isolatedStorage = new MemoryStorage();
  const legacy = { ...thread(5, 'legacy'), id: 'legacy', title: 'Legacy Secret' };
  const accountA = { ...thread(6, 'account-a'), id: 'account-a', title: 'Account A' };
  isolatedStorage.setItem(H.STORE_KEY, JSON.stringify({ v: 1, threads: [legacy], deleted: [] }));
  isolatedStorage.setItem(scopedKey(OWNER_A), JSON.stringify({ v: 1, threads: [accountA], deleted: [] }));
  isolatedStorage.reads.length = 0; isolatedStorage.writes.length = 0; isolatedStorage.removals.length = 0;
  const isolatedPushes = [];
  const isolatedFetch = async (url, init = {}) => {
    if (url === H.HISTORY_API.path) {
      const store = init.body ? JSON.parse(init.body).store : { v: 1, threads: [], deleted: [] };
      if ((init.method || 'GET') === 'PUT') isolatedPushes.push(store);
      return { status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ ok: true, store, owner: OWNER_B }) };
    }
    return { status: 200, headers: { get: () => null }, text: async () => JSON.stringify(answer) };
  };
  globalThis.localStorage = isolatedStorage;
  const isolatedEl = makeDoc().createElement('main');
  const isolated = UI.mount(isolatedEl, { header: false, layout: 'bar', fetch: isolatedFetch });
  expect('mount: starts with empty history and deletes legacy without reading it', openButtons(isolatedEl).length === 0
    && !isolatedStorage.map.has(H.STORE_KEY) && isolatedStorage.removals.includes(H.STORE_KEY)
    && !isolatedStorage.reads.includes(H.STORE_KEY));
  await tick();
  await isolated.ask('A fresh account question');
  await tick();
  expect('WB-113(a): legacy threads are deleted and never shown or pushed', !isolatedEl.textContent.includes('Legacy Secret')
    && isolatedPushes.length > 0 && isolatedPushes.every((store) => !store.threads.some((t) => t.id === 'legacy')));
  expect('WB-113(b): account A cache is never read, shown or pushed when remote owner is B', !isolatedStorage.reads.includes(scopedKey(OWNER_A))
    && !isolatedEl.textContent.includes('Account A') && isolatedPushes.every((store) => !store.threads.some((t) => t.id === 'account-a'))
    && stored(isolatedStorage, OWNER_B)?.threads.length === 1 && stored(isolatedStorage, OWNER_B).threads.every((t) => t.id !== 'legacy' && t.id !== 'account-a'));
  isolated.unmount();

  // A response can arrive after the first answer: that turn remains in memory, then becomes owner-scoped.
  const pendingStorage = new MemoryStorage();
  const pendingCalls = [];
  let releaseOwner;
  const ownerGate = new Promise((resolve) => { releaseOwner = resolve; });
  const pendingFetch = async (url, init = {}) => {
    if (url === H.HISTORY_API.path) {
      pendingCalls.push(init.method || 'GET');
      if ((init.method || 'GET') === 'GET') return ownerGate;
    }
    return { status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ ...answer, title: 'Fear And Courage' }) };
  };
  globalThis.localStorage = pendingStorage;
  const pendingEl = makeDoc().createElement('main');
  const pending = UI.mount(pendingEl, { header: false, layout: 'bar', fetch: pendingFetch });
  await pending.ask('What gives us courage?');
  expect('pre-owner turn: memory renders a model title without local history writes or a PUT', openButtons(pendingEl)[0]?.textContent === 'Fear And Courage'
    && !pendingStorage.writes.some((k) => k.startsWith(H.STORE_KEY)) && !pendingCalls.includes('PUT'));
  releaseOwner({ status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ ok: true, store: { v: 1, threads: [], deleted: [] }, owner: OWNER_A }) });
  await tick();
  const pendingLocal = stored(pendingStorage);
  expect('pre-owner turn: a valid owner persists the memory turn and its model title to only that owner key',
    pendingLocal?.threads.length === 1 && pendingLocal.threads[0].title === 'Fear And Courage'
    && pendingLocal.threads[0].turns[0].q === 'What gives us courage?' && !pendingStorage.map.has(scopedKey(OWNER_B)));
  pending.unmount();

  // An invalid owner disables both local history persistence and remote pushes, but not the in-memory thread.
  const invalidOwnerStorage = new MemoryStorage();
  const invalidOwnerCalls = [];
  const invalidOwnerFetch = async (url, init = {}) => {
    if (url === H.HISTORY_API.path) {
      invalidOwnerCalls.push(init.method || 'GET');
      return { status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ ok: true, store: { v: 1, threads: [], deleted: [] }, owner: 'invalid' }) };
    }
    return { status: 200, headers: { get: () => null }, text: async () => JSON.stringify(answer) };
  };
  globalThis.localStorage = invalidOwnerStorage;
  const invalidOwnerEl = makeDoc().createElement('main');
  const invalidOwnerMount = UI.mount(invalidOwnerEl, { header: false, layout: 'bar', fetch: invalidOwnerFetch });
  await tick();
  await invalidOwnerMount.ask('Memory only question');
  expect('invalid remote owner: memory only, with no local history reads/writes and no PUT', openButtons(invalidOwnerEl).length === 1
    && !invalidOwnerStorage.reads.some((k) => k.startsWith(H.STORE_KEY)) && !invalidOwnerStorage.writes.some((k) => k.startsWith(H.STORE_KEY))
    && !invalidOwnerCalls.includes('PUT'));
  invalidOwnerMount.unmount();

  // Mounted bar UI with local storage and an entirely stubbed fetch.
  const storage = new MemoryStorage();
  globalThis.localStorage = storage;
  const historyCalls = [];
  const fetchImpl = async (url, init = {}) => {
    if (url === H.HISTORY_API.path) {
      historyCalls.push({ method: init.method || 'GET', init });
      const incoming = init.body ? JSON.parse(init.body).store : { v: 1, threads: [], deleted: [] };
      const store = H.normalizeStore(incoming);
      return { status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ ok: true, store, owner: OWNER_A }) };
    }
    return { status: 200, headers: { get: () => null }, text: async () => JSON.stringify(answer) };
  };
  const doc = makeDoc();
  const el = doc.createElement('main');
  const mounted = UI.mount(el, { header: false, layout: 'bar', fetch: fetchImpl });
  await tick();
  expect('mount: empty render precedes one same-origin remote history GET', historyCalls.length === 1 && historyCalls[0].method === 'GET' && historyCalls[0].init.credentials === 'same-origin' && !!one(el, 'zpc-history-sidebar'));
  const suggestionRows = byClass(el, 'zpc-chips');
  expect('fresh Ask: Mission heading, Conversations and exactly two visible suggestion rows', one(el, 'zpc-start-title')?.textContent === 'Ask the librarian to look for you'
    && one(el, 'zpc-start-title').hidden === false && one(el, 'zpc-history-heading')?.textContent === 'Conversations'
    && suggestionRows.length === 2 && suggestionRows.every((row) => row.hidden === false));
  expect('fresh Ask: the old add-chat control and its label are absent; send keeps accessible name Ask', !one(el, 'zpc-history-new')
    && !el.textContent.includes('New chat') && one(el, 'zpc-send').getAttribute('aria-label') === 'Ask');

  const firstQ = 'What does Marcus say about fear?';
  one(el, 'zpc-input').value = firstQ;
  one(el, 'zpc-form').fire('submit');
  await tick();
  let local = stored(storage);
  expect('submitting the fresh ask bar starts and saves a thread with the raw markdown answer view model locally', local.threads.length === 1 && local.threads[0].turns.length === 1
    && local.threads[0].turns[0].q === firstQ && local.threads[0].turns[0].a.reply === answer.reply && local.threads[0].turns[0].a.cards.length === 1
    && byClass(el, 'zpc-msg--user').length === 1 && one(el, 'zpc-input').value === '');
  expect('an active conversation hides the start heading and both suggestion rows', one(el, 'zpc-start-title').hidden === true
    && suggestionRows.every((row) => row.hidden === true));
  expect('first question creates the automatic sidebar label', openButtons(el).length === 1 && openButtons(el)[0].textContent === 'What does Marcus say about' && openButtons(el)[0].getAttribute('aria-current') === 'true');
  await tick();
  expect('a completed answer also pushes history remotely', historyCalls.some((c) => c.method === 'PUT'));

  const firstId = local.threads[0].id;
  doc.fire('click', { target: { closest: (selector) => selector === '[data-view="ask"]' ? { tagName: 'BUTTON' } : null } });
  expect('clicking the mounted header Ask tab returns to fresh centered content with both rows and no user turns', one(el, 'zpc-panel--bar').getAttribute('data-bar') === 'open'
    && one(el, 'zpc-start-title').hidden === false && suggestionRows.every((row) => row.hidden === false) && byClass(el, 'zpc-msg--user').length === 0);
  const secondQ = 'How do I build good habits?';
  await mounted.ask(secondQ);
  local = stored(storage);
  expect('a second chat is created and listed newest first', local.threads.length === 2 && local.threads[0].id !== firstId
    && openButtons(el).length === 2 && openButtons(el)[0].textContent === 'How do I build good' && openButtons(el)[1].textContent === 'What does Marcus say about');
  one(el, 'zpc-history-heading').fire('click');
  expect('Conversations returns to the fresh Ask view without deleting saved chats', one(el, 'zpc-start-title').hidden === false
    && suggestionRows.every((row) => row.hidden === false) && byClass(el, 'zpc-msg--user').length === 0 && openButtons(el).length === 2);

  openButtons(el).find((b) => b.textContent === 'What does Marcus say about').fire('click');
  expect('switching threads redraws exactly its stored question and answer', byClass(el, 'zpc-msg--user').length === 1
    && one(el, 'zpc-msg--user').textContent === firstQ && byClass(el, 'zpc-msg--lib').length === 1 && one(el, 'zpc-reply').textContent.includes('A thought from Meditations.'));
  const cite = one(one(el, 'zpc-msg--lib'), 'zpc-cite');
  expect('restored [Meditations](#n:id) and cards make a real zpc-cite anchor', !!cite && cite.tagName === 'A' && cite.getAttribute('data-note') === 'med-1');
  cite.fire('click');
  expect('a restored citation is clickable and opens its matching referenced book card', !!cite && one(el, 'zpc-card-btn').getAttribute('aria-expanded') === 'true' && one(el, 'zpc-card-body').hidden === false);

  const beforeContinue = stored(storage).threads.find((t) => t.id === firstId).updatedAt;
  await mounted.ask('And what about courage?');
  await tick();
  local = stored(storage);
  const continued = local.threads.find((t) => t.id === firstId);
  expect('continuing appends to the same thread, bumps updatedAt and moves it to the top', local.threads.length === 2 && local.threads[0].id === firstId
    && continued.turns.length === 2 && continued.turns[1].q === 'And what about courage?' && continued.updatedAt > beforeContinue);

  const deleteButtons = byClass(el, 'zpc-history-delete');
  const activeDelete = deleteButtons.find((b) => b.parentNode && one(b.parentNode, 'zpc-history-open')?.getAttribute('aria-current') === 'true');
  activeDelete.fire('click');
  await tick();
  local = stored(storage);
  expect('deleting a thread removes it from the list, localStorage and adds a tombstone', !local.threads.some((t) => t.id === firstId)
    && local.deleted.some((d) => d.id === firstId) && openButtons(el).length === 1 && !openButtons(el).some((b) => b.textContent === 'What does Marcus say about'));
  expect('deleting the active chat returns to the fresh Ask view', one(el, 'zpc-panel--bar').getAttribute('data-bar') === 'open' && byClass(el, 'zpc-msg--user').length === 0
    && one(el, 'zpc-start-title').hidden === false && suggestionRows.every((row) => row.hidden === false));
  mounted.unmount();

  // No localStorage means no history requests at all (the existing chat tests count every fetch).
  delete globalThis.localStorage;
  const noStorageCalls = [];
  const noStorageFetch = async (url, init = {}) => { noStorageCalls.push(url); return { status: 200, headers: { get: () => null }, text: async () => JSON.stringify(answer) }; };
  const el2 = makeDoc().createElement('main');
  const withoutStorage = UI.mount(el2, { header: false, layout: 'bar', fetch: noStorageFetch });
  await tick();
  expect('without globalThis.localStorage, mount skips every history network call', noStorageCalls.length === 0 && !!one(el2, 'zpc-history-sidebar'));
  withoutStorage.unmount();

  // API: real handler wiring, fake KV, injected member check (no token or secret needed for this route test).
  const env = { ZP_PAY_MODE: 'mock' };
  const unauth = await API.onRequestGet({ request: new Request('https://localhost/api/zp-chat-history'), env });
  const post = await API.onRequest({ request: new Request('https://localhost/api/zp-chat-history', { method: 'POST' }), env });
  expect('API: no member or acceptance owner -> 401 JSON; POST -> 405 JSON', unauth.status === 401 && post.status === 405
    && unauth.headers.get('content-type').includes('application/json') && post.headers.get('content-type').includes('application/json'));

  const kvMap = new Map();
  const touched = [];
  const kv = {
    async get(key) { touched.push(['get', key]); return kvMap.get(key) || null; },
    async put(key, value) { touched.push(['put', key]); kvMap.set(key, value); },
  };
  const memberEnv = { ZP_PAY_MODE: 'mock', ZP_MEMBERS: kv };
  const handler = API.createHandler({
    membership: async () => ({ ok: true, email: 'member@example.com' }),
    acceptance: async () => ({ ok: false }),
  });
  const seed = { v: 1, threads: [thread(44, 'stored')], deleted: [] };
  const memberHash = await (await import(rel('shared/zp-access-token.js'))).emailHash('member@example.com');
  const ownerKey = H.STORE_KEY + ':' + memberHash;
  kvMap.set(ownerKey, JSON.stringify(seed));
  const found = await handler(new Request('https://localhost/api/zp-chat-history'), memberEnv);
  const foundBody = await found.json();
  expect('API: a mocked member reads only their owner key and receives stored threads plus the owner', found.status === 200 && foundBody.ok === true
    && foundBody.owner === memberHash && foundBody.store.threads.length === 1 && foundBody.store.threads[0].turns[0].a.reply === 'stored' && touched.length === 1 && touched[0][0] === 'get' && touched[0][1] === ownerKey);
  expect('API: successful reads are private/no-store', found.headers.get('cache-control').includes('no-store'));

  const put = await handler(new Request('https://localhost/api/zp-chat-history', {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ store: { v: 1, threads: [thread(50, 'merged')], deleted: [] } }),
  }), memberEnv);
  const putBody = await put.json();
  expect('API: PUT merges, saves the same single member key and returns its owner', put.status === 200 && putBody.owner === memberHash && putBody.store.threads[0].turns[0].a.reply === 'merged'
    && JSON.parse(kvMap.get(ownerKey)).threads[0].turns[0].a.reply === 'merged' && touched.filter(([method]) => method === 'put').length === 1
    && touched.every(([, key]) => key === ownerKey));
}

main().then(finish).catch((e) => {
  expect('focused check completed without an exception', false, String(e && e.stack || e).split('\n')[0]);
  finish();
});
