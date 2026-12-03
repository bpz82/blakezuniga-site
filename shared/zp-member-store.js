/*
 * shared/zp-member-store.js (WB-38, preview only). OWNS the membership record store. One interface:
 *   const store = openStore(env); await store.get(key) -> object|null; await store.put(key, object); await store.has(key) -> bool;
 *   store.durable -> true only when backed by KV.
 * Backing: the Workers KV namespace bound as env.ZP_MEMBERS (config ENV_NAMES.membersKv) when present; otherwise an in-memory Map that
 * lives only as long as one isolate. The Map is NOT durable (lost on redeploy / isolate recycle, not shared between isolates or
 * edge locations): fine for the mock / preview flow, NOT for real members. Bind a KV namespace before going real.
 * Keys (written by functions/api/zp-webhook.js):
 *   cus:<customer id>  {plan, email, status, createdAt, lastEventId, sessionId, mode}   (the record the notes gate reads)
 *   cs:<session id>    same record, keyed by the Checkout Session
 *   evt:<event id>     {at}  idempotency marker: an event id is applied once
 */
import { ENV_NAMES } from './zp-pay-config.js';

const memory = new Map();

function kvStore(kv) {
  return {
    durable: true,
    async get(key) {
      const v = await kv.get(key);
      if (v == null) return null;
      try { return JSON.parse(v); } catch (_) { return null; }
    },
    async put(key, value) { await kv.put(key, JSON.stringify(value)); },
    async has(key) { return (await kv.get(key)) != null; },
  };
}

const memoryStore = {
  durable: false,
  async get(key) { return memory.has(key) ? JSON.parse(memory.get(key)) : null; },
  async put(key, value) { memory.set(key, JSON.stringify(value)); },
  async has(key) { return memory.has(key); },
};

export function openStore(env) {
  const kv = env && env[ENV_NAMES.membersKv];
  return kv && typeof kv.get === 'function' && typeof kv.put === 'function' ? kvStore(kv) : memoryStore;
}
