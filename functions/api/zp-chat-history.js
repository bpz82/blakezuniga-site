// functions/api/zp-chat-history.js — one bounded saved-chat store per member.
// GET -> {ok:true, store, owner}; PUT {store} -> merge with the member's one KV value, save and return the merged store and owner.
// No key listing, no shared/global history key, no-store on every response.
import { acceptanceOf } from '../../shared/zp-accept-gate.js';
import { emailHash } from '../../shared/zp-access-token.js';
import { STORE_KEY, mergeStores, normalizeStore } from '../../shared/zp-chat-history.js';
import { checkAccess } from '../../shared/zp-membership.js';
import { ENV_NAMES } from '../../shared/zp-pay-config.js';
import { fail, json, modeInvalid, readJson, PRIVATE_NO_STORE } from '../_lib/zp-pay-wire.js';

const BODY_BYTES = 1024 * 1024;
const OWNER_RE = /^[0-9a-f]{16}$/;

async function readStore(kv, key) {
  const raw = await kv.get(key);
  if (!raw) return normalizeStore(null);
  if (typeof raw === 'object') return normalizeStore(raw);
  try { return normalizeStore(JSON.parse(raw)); } catch (_) { return normalizeStore(null); }
}

// Dependency injection is only for the $0 Node route check; production uses the one real access checks.
export function createHandler({ membership = checkAccess, acceptance = acceptanceOf, hashEmail = emailHash } = {}) {
  return async function handle(request, env) {
    if (modeInvalid(env)) return fail(env, 503);
    if (request.method !== 'GET' && request.method !== 'PUT') return fail(env, 405);
    try {
      let owner = null;
      try {
        const member = await membership(request, env);
        if (member && member.ok === true && typeof member.email === 'string' && member.email.trim()) owner = await hashEmail(member.email);
      } catch (_) { /* an acceptance cookie may still identify the same member */ }
      if (!OWNER_RE.test(owner || '')) {
        try {
          const accepted = await acceptance(request, env);
          if (accepted && accepted.ok === true && accepted.payload && OWNER_RE.test(accepted.payload.h || '')) owner = accepted.payload.h;
        } catch (_) { /* no owner */ }
      }
      if (!OWNER_RE.test(owner || '')) return fail(env, 401);
      const kv = env && env[ENV_NAMES.membersKv];
      if (!kv || typeof kv.get !== 'function' || typeof kv.put !== 'function') return fail(env, 503);
      const key = STORE_KEY + ':' + owner;

      if (request.method === 'GET') {
        const store = await readStore(kv, key);
        return json(env, 200, { ok: true, store, owner }, PRIVATE_NO_STORE);
      }
      const body = await readJson(request, BODY_BYTES);
      if (body.status) return fail(env, body.status);
      if (!body.value.store || typeof body.value.store !== 'object' || Array.isArray(body.value.store)) return fail(env, 400);
      const current = await readStore(kv, key);
      const store = mergeStores(current, body.value.store);
      await kv.put(key, JSON.stringify(store));
      return json(env, 200, { ok: true, store, owner }, PRIVATE_NO_STORE);
    } catch (_) {
      return fail(env, 503);
    }
  };
}

const HANDLE = createHandler();
export async function onRequestGet({ request, env }) { return HANDLE(request, env); }
export async function onRequestPut({ request, env }) { return HANDLE(request, env); }
export function onRequest({ env }) { return fail(env, 405); }
