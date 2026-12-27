// functions/api/zp-notebooks.js — scanned notebooks: member reads, master-only writes (Blake t1311u).
// GET  /api/zp-notebooks                      -> { ok, version, notebooks, isMaster }   (no-store)
// GET  /api/zp-notebooks?nb=<id>&page=<id>    -> the exact stored image bytes            (private browser cache only)
// POST /api/zp-notebooks { action, ... }      -> { ok, version, notebooks, notebookId, pageId }
// READ access is the same decision as /api/zp-library (acceptance link OR membership). WRITE access is shared/zp-master.js, checked before
// the body or any notebook key is read. Schema, keys and limits: shared/zp-notebooks.js. This route never touches the library overlays.
import { acceptanceOf } from '../../shared/zp-accept-gate.js';
import { checkAccess } from '../../shared/zp-membership.js';
import { isMasterAccess, masterAccess } from '../../shared/zp-master.js';
import { ENV_NAMES } from '../../shared/zp-pay-config.js';
import {
  NOTEBOOK_INDEX_KEY, NOTEBOOK_LIMITS, NOTEBOOK_MIMES, editNotebookIndex, normalizeNotebookIndex, notebookError, notebookPageKey, notebookPagesPrefix, sniffNotebookImage,
} from '../../shared/zp-notebooks.js';
import { fail, json, modeInvalid, readJson } from '../_lib/zp-pay-wire.js';

const PRIVATE = { 'Cache-Control': 'private, no-store' };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function store(env) {
  const kv = env && env[ENV_NAMES.membersKv];
  if (!kv || typeof kv.get !== 'function') throw notebookError(503);
  return kv;
}

async function readIndex(kv) {
  const raw = await kv.get(NOTEBOOK_INDEX_KEY);
  return normalizeNotebookIndex(raw ? JSON.parse(raw) : null); // a corrupt index throws -> 503; it is never replaced by an empty one
}

// KV can briefly serve an older index. Writing on top of one would drop pages, so wait for the version this writer already saw.
async function currentIndex(kv, baseVersion) {
  const floor = Number.isInteger(baseVersion) && baseVersion > 0 ? baseVersion : 0;
  for (let tries = 0; ; tries++) {
    const index = await readIndex(kv);
    if (index.version >= floor) return index;
    if (tries === 3) throw notebookError(503);
    await wait(400 * (tries + 1));
  }
}

// KV takes one write a second per key; quick page edits can meet that limit.
async function writeIndex(kv, index) {
  for (let tries = 0; ; tries++) {
    try { return await kv.put(NOTEBOOK_INDEX_KEY, JSON.stringify(index)); }
    catch (error) { if (tries === 2) throw error; await wait(1100); }
  }
}

function decodeImage(input) {
  const text = input.imageBase64;
  if (typeof text !== 'string' || !text || text.length % 4 || !NOTEBOOK_MIMES.includes(input.mime)) throw notebookError(400);
  if (text.length > Math.ceil(NOTEBOOK_LIMITS.pageBytes / 3) * 4) throw notebookError(413);
  let bytes;
  try {
    if (typeof Uint8Array.fromBase64 === 'function') bytes = Uint8Array.fromBase64(text);
    else { const raw = atob(text); bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i); }
  } catch { throw notebookError(400); }
  if (bytes.length > NOTEBOOK_LIMITS.pageBytes) throw notebookError(413);
  if (sniffNotebookImage(bytes) !== input.mime) throw notebookError(400);
  return bytes;
}

async function deletePages(kv, edit) {
  const keys = new Set(edit.removedPages.map((pageId) => notebookPageKey(edit.notebookId, pageId)));
  if (edit.removedNotebook && typeof kv.list === 'function') {
    let cursor;
    do { // also clears a scan whose index write never finished
      const found = await kv.list({ prefix: notebookPagesPrefix(edit.notebookId), cursor });
      for (const { name } of found.keys) keys.add(name);
      cursor = found.list_complete ? undefined : found.cursor;
    } while (cursor);
  }
  for (const key of keys) await kv.delete(key);
}

async function publish(kv, input) {
  const bytes = input.action === 'add-page' ? decodeImage(input) : null;
  const edit = editNotebookIndex(await currentIndex(kv, input.baseVersion), input, { page: bytes && { mime: input.mime, bytes: bytes.length } });
  if (!edit.changed) return edit;
  if (bytes) await kv.put(notebookPageKey(edit.notebookId, edit.pageId), bytes.buffer, { metadata: { contentType: input.mime } }); // image first: the index never names a missing page
  await writeIndex(kv, edit.index);
  await deletePages(kv, edit); // index first: readers stop seeing the page before its bytes go
  return edit;
}

async function pageImage(kv, env, params) {
  const found = await kv.getWithMetadata(notebookPageKey(params.get('nb'), params.get('page')), 'arrayBuffer');
  if (!found || !found.value) return fail(env, 404);
  const type = found.metadata && NOTEBOOK_MIMES.includes(found.metadata.contentType) ? found.metadata.contentType : 'image/jpeg';
  return new Response(found.value, { status: 200, headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=86400', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' } });
}

async function handle(request, env) {
  if (modeInvalid(env)) return fail(env, 503);
  try {
    if (request.method === 'POST') {
      if (!(await masterAccess(request, env))) return fail(env, 403);
      const body = await readJson(request, NOTEBOOK_LIMITS.bodyBytes);
      if (body.status) return fail(env, body.status);
      const edit = await publish(store(env), body.value);
      return json(env, 200, { ok: true, version: edit.index.version, notebooks: edit.index.notebooks, isMaster: true, notebookId: edit.notebookId, pageId: edit.pageId }, PRIVATE);
    }
    const access = await checkAccess(request, env);
    if (!access.ok && !(await acceptanceOf(request, env)).ok) return fail(env, access.status === 503 ? 503 : 403);
    const params = new URL(request.url).searchParams;
    if (params.has('page') || params.has('nb')) return await pageImage(store(env), env, params);
    const index = await readIndex(store(env));
    return json(env, 200, { ok: true, version: index.version, notebooks: index.notebooks, isMaster: isMasterAccess(access) }, PRIVATE);
  } catch (error) {
    return fail(env, error && Number.isInteger(error.status) ? error.status : 503);
  }
}

export async function onRequestGet({ request, env }) { return handle(request, env); }
export async function onRequestPost({ request, env }) { return handle(request, env); }
export function onRequest({ env }) { return fail(env, 405); }
