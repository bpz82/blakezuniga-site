// functions/api/zp-library-edit.js — POST the master publisher's add / edit / delete / combine / undo actions.
// Authentication is deliberately repeated at this boundary; hiding the client controls is not a security check.
import LIBRARY from '../../zp-chat-data/notes-library.json' with { type: 'json' };
import { masterAccess } from '../../shared/zp-master.js';
import { LIBRARY_EDIT_LIMITS, editReceipt, publishEdit } from '../../shared/zp-library-overlay.js';
import { fail, json, modeInvalid, readJson , PRIVATE_NO_STORE } from '../_lib/zp-pay-wire.js';

export function createHandler({ library = LIBRARY, access = masterAccess } = {}) {
  return async function handle(request, env) {
    if (modeInvalid(env)) return fail(env, 403);
    if (!(await access(request, env))) return fail(env, 403);
    const body = await readJson(request, LIBRARY_EDIT_LIMITS.bodyBytes);
    if (body.status) return fail(env, body.status);
    try {
      const { entry } = await publishEdit(env, library, body.value);
      return json(env, 200, editReceipt(entry), PRIVATE_NO_STORE);
    } catch (error) {
      return fail(env, Number.isInteger(error && error.status) ? error.status : 503);
    }
  };
}

const HANDLE = createHandler();
export async function onRequestPost({ request, env }) {
  return HANDLE(request, env);
}

export function onRequest({ env }) {
  return fail(env, 405);
}
