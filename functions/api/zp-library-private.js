// functions/api/zp-library-private.js — master-only Private Books & Highlights reads/writes (Blake t1303u).
// Authentication is always before any public or private overlay read. Customers, trials, acceptance visitors and
// signed-out callers receive the same 403 and cannot use this route as a private-data oracle.
import LIBRARY from '../../zp-chat-data/notes-library.json' with { type: 'json' };
import { masterAccess } from '../../shared/zp-master.js';
import { LIBRARY_EDIT_LIMITS, editReceipt } from '../../shared/zp-library-overlay.js';
import { masterLibrary, publishPrivateEdit } from '../../shared/zp-library-private.js';
import { fail, json, modeInvalid, readJson } from '../_lib/zp-pay-wire.js';

const PRIVATE = { 'Cache-Control': 'private, no-store' };

export function createHandler({ library = LIBRARY } = {}) {
  return async function handle(request, env) {
    if (modeInvalid(env)) return fail(env, 403);
    if (!(await masterAccess(request, env))) return fail(env, 403);
    if (request.method === 'GET') {
      try { return json(env, 200, await masterLibrary(library, env), PRIVATE); }
      catch (_) { return fail(env, 503); }
    }
    if (request.method !== 'POST') return fail(env, 405);
    const body = await readJson(request, LIBRARY_EDIT_LIMITS.bodyBytes);
    if (body.status) return fail(env, body.status);
    try {
      const { entry } = await publishPrivateEdit(env, library, body.value);
      return json(env, 200, editReceipt(entry), PRIVATE);
    } catch (error) {
      return fail(env, Number.isInteger(error && error.status) ? error.status : 503);
    }
  };
}

const HANDLE = createHandler();
export async function onRequestGet({ request, env }) { return HANDLE(request, env); }
export async function onRequestPost({ request, env }) { return HANDLE(request, env); }
export function onRequest({ env }) { return fail(env, 405); }
