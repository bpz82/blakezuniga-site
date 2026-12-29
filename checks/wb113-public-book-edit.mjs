// checks/wb113-public-book-edit.mjs — WB-113 job 2; no network or model calls.
// Pre-fix FAIL / fixed PASS evidence: .scratch/wb113/public-book-edit-before.log and public-book-edit-after.log.
import assert from 'node:assert/strict';
import { createHandler } from '../functions/api/zp-library-edit.js';
import { publishEdit, publishedLibrary } from '../shared/zp-library-overlay.js';
import { ENV_NAMES } from '../shared/zp-pay-config.js';
import { isMasterAccess } from '../shared/zp-master.js';
import { mergeMeta, normalizeLibrary } from '../zp-member/notes/app/zuniga-philosophy.js';

const library = {
  books: [
    { id: 'public-book', title: 'Original title', author: 'Original author', toc_page: 1, notes: [] },
    { id: 'untouched-book', title: 'Untouched', author: 'Author', toc_page: 2, notes: [] },
  ],
};
const meta = {
  books: [
    { id: 'public-book', cover: 'https://images.example.com/meta.jpg', amazon: 'https://www.amazon.com/dp/meta' },
    { id: 'untouched-book', cover: 'https://images.example.com/untouched.jpg', amazon: 'https://www.amazon.com/dp/untouched' },
  ],
};
const edit = {
  action: 'edit_book', bookId: 'public-book', title: 'Edited title', author: 'Edited author', blurb: 'Edited blurb',
  cover: 'https://images.example.com/edited.jpg', amazon: 'https://www.amazon.com/dp/edited',
};

function fixture() {
  const values = new Map();
  const kv = {
    async get(key) { return values.has(key) ? values.get(key) : null; },
    async put(key, value) { values.set(key, value); },
  };
  return { env: { [ENV_NAMES.membersKv]: kv }, values };
}

function post(handler, env, body) {
  return handler(new Request('https://example.test/api/zp-library-edit', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }), env);
}

// Exercise the scoped write directly first so the pre-fix private-only rule fails for its own reason.
{
  const { env } = fixture();
  const { entry } = await publishEdit(env, library, edit);
  assert.equal(entry.action, 'edit_book');
  assert.equal(entry.bookId, 'public-book');
}

const master = { ok: true, kind: 'member', email: 'bpzuniga82@gmail.com' };
const customerAccess = { ok: true, kind: 'member', email: 'reader@example.com' };
const { env, values } = fixture();
const masterHandler = createHandler({ library, access: async () => isMasterAccess(master) ? master : null });
const nonMasterHandler = createHandler({ library, access: async () => isMasterAccess(customerAccess) ? customerAccess : null });

const rejected = await post(nonMasterHandler, env, edit);
assert.equal(rejected.status, 403, 'non-master public edit_book must be rejected');
assert.equal(values.size, 0, 'a rejected non-master write must not append an edit');

const accepted = await post(masterHandler, env, edit);
assert.equal(accepted.status, 200, 'master public edit_book must be accepted');
assert.equal((await accepted.json()).action, 'edit_book');

let customer = mergeMeta(normalizeLibrary(await publishedLibrary(library, env)), meta);
let edited = customer.books.find((book) => book.id === 'public-book');
assert.equal(edited.title, 'Edited title');
assert.equal(edited.cover, 'https://images.example.com/edited.jpg', 'edited cover must beat books-meta.json for customers');
assert.equal(edited.amazon, 'https://www.amazon.com/dp/edited', 'edited Amazon link must beat books-meta.json for customers');
let untouched = customer.books.find((book) => book.id === 'untouched-book');
assert.equal(untouched.cover, 'https://images.example.com/untouched.jpg', 'unedited cover keeps meta behavior');
assert.equal(untouched.amazon, 'https://www.amazon.com/dp/untouched', 'unedited Amazon link keeps meta behavior');

const cleared = await post(masterHandler, env, { ...edit, cover: '', amazon: '' });
assert.equal(cleared.status, 200);
customer = mergeMeta(normalizeLibrary(await publishedLibrary(library, env)), meta);
edited = customer.books.find((book) => book.id === 'public-book');
assert.equal(edited.cover, '', 'a cleared cover must stay cleared after mergeMeta');
assert.equal(edited.amazon, '', 'a cleared Amazon link must stay cleared after mergeMeta');
untouched = customer.books.find((book) => book.id === 'untouched-book');
assert.equal(untouched.cover, 'https://images.example.com/untouched.jpg');
assert.equal(untouched.amazon, 'https://www.amazon.com/dp/untouched');

const deleted = await post(masterHandler, env, { action: 'delete_book', bookId: 'public-book' });
assert.equal(deleted.status, 400, 'public delete_book must remain rejected');
const afterDelete = await publishedLibrary(library, env);
assert.ok(afterDelete.books.some((book) => book.id === 'public-book'));

console.log('PASS wb113-public-book-edit');
