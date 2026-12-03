// shared/zp-chat-engines.js (t721u) — the engine list and the failover runner.
// SINGLE OWNER of: ENGINES (engine ids, models, timeouts, reasoning effort), ENGINE_TIMEOUT_MS, the Groq URL,
// the response-shape reader and the ZP_CHAT_DEBUG force-429 hook.
//
// POP AN ENGINE IN OR OUT: each engine is one entry in ENGINES. Set enabled:true / false. Order = failover order.
// ADD AN ENGINE: one new entry in ENGINES. If its kind is new (not 'cloudflare' or 'groq'), add one adapter to
// ADAPTERS below. The runner has no engine-specific code.
//
// Runner rules (runChat): tries enabled engines in order. On HTTP 429, 5xx, timeout, network error, or empty /
// malformed output it records the reason and moves to the NEXT engine. A non-retryable 4xx (400/401/403/404/422)
// also moves on but is flagged. An engine whose credentials or binding are missing is SKIPPED, not fatal.
// If every engine fails: {ok:false, kind:'unavailable'}; the function then answers fail-closed.
// Nothing here logs or returns an env value, a key, or a response body. Errors carry a short reason only.

export const ENGINE_TIMEOUT_MS = 12000;
export const groqChatUrl = 'https://api.groq.com/openai/v1/chat/completions';
// t780u round 3 (live: 8 of 9 answers had ONE sentence; the 300-token budget was eaten by gpt-oss reasoning, the JSON was cut off, and the lexical fallback
// answered). The JSON itself is about 60 tokens for 4 picks with sentence numbers; reasoning (effort low) is typically 150-500. Budget 300 -> 800.
// TOKEN MATH (Groq free, gpt-oss-120b: 8,000 tokens/minute, 200,000 tokens/day): prompt <= 2,500 + output <= 800 = <= 3,300 per question worst case
// -> 2 questions/minute and about 60 per day worst case; typical (prompt about 1,400 + about 450 used) = about 1,850 -> 4 per minute, about 108 per day.
// The per-visitor and global rate limits (shared/zp-chat-limits.js) sit below that; the failover engines (Workers AI, groq-20b) take the overflow.
export const ENGINE_MAX_OUTPUT_TOKENS = 800;
// Workers AI gpt-oss reasoning shares max_tokens with the answer, so it gets a little more than Groq's (one tunable).
export const WORKERS_AI_MAX_OUTPUT_TOKENS = 900;
// t780u: the selection is deterministic as far as the API allows: temperature 0 and a fixed seed on every engine that accepts them
// (the Groq chat API). The Workers AI input stays exactly the documented set (messages, max_tokens): see checks/t721u-zp-chat.mjs (h) F1.
export const SELECTION_SAMPLING = Object.freeze({ temperature: 0, seed: 780 });

// t737u (Blake t737u: "idk if the llm we put in is gonna work"): the bigger free model answers FIRST. Order = failover order;
// this array is the ONE place the order lives (checks read it). groq-120b (gpt-oss-120b, reasoning low, ENGINE_MAX_OUTPUT_TOKENS output tokens:
// short answers) -> workers-ai (gpt-oss-20b) -> groq-20b.
export const ENGINES = Object.freeze([
  Object.freeze({
    id: 'groq-120b',
    enabled: true,
    kind: 'groq',
    model: 'openai/gpt-oss-120b',
    url: groqChatUrl,
    keyName: 'GROQ_API_KEY',
    timeoutMs: ENGINE_TIMEOUT_MS,
    maxOutputTokens: ENGINE_MAX_OUTPUT_TOKENS,
    reasoningEffort: 'low',
  }),
  Object.freeze({
    id: 'workers-ai',
    enabled: true,
    kind: 'cloudflare',
    model: '@cf/openai/gpt-oss-20b',
    binding: 'AI',                         // env.AI (Workers AI binding; no API key)
    timeoutMs: ENGINE_TIMEOUT_MS,
    maxOutputTokens: WORKERS_AI_MAX_OUTPUT_TOKENS,
  }),
  Object.freeze({
    id: 'groq-20b',
    enabled: true,
    kind: 'groq',
    model: 'openai/gpt-oss-20b',
    url: groqChatUrl,
    keyName: 'GROQ_API_KEY',               // env.GROQ_API_KEY, read at call time only
    timeoutMs: ENGINE_TIMEOUT_MS,
    maxOutputTokens: ENGINE_MAX_OUTPUT_TOKENS,
    reasoningEffort: 'low',
  }),
]);

// A failure we raise ourselves. `reason` is a fixed word; `status` is an HTTP status when there was one.
function failure(reason, status = 0, flagged = false) {
  const e = new Error(reason);
  e.zpReason = reason;
  e.zpStatus = status;
  e.zpFlagged = flagged;
  return e;
}

// Reads the final answer text from any of the shapes gpt-oss endpoints return. Reasoning items are skipped.
//  - a plain string
//  - OpenAI chat: choices[0].message.content (string)
//  - Responses API: output[] items of type 'message' with content[].text (output_text), reasoning items ignored
//  - output_text string, or a plain `response` string
export function extractText(out) {
  if (typeof out === 'string') return out;
  if (!out || typeof out !== 'object') throw malformed(out);
  const chat = out.choices && out.choices[0] && out.choices[0].message && out.choices[0].message.content;
  if (typeof chat === 'string') return chat;
  if (Array.isArray(out.output)) {
    const parts = [];
    for (const item of out.output) {
      if (!item || item.type === 'reasoning') continue;
      const content = Array.isArray(item.content) ? item.content : [];
      for (const c of content) {
        if (c && typeof c.text === 'string' && (c.type === undefined || c.type === 'output_text' || c.type === 'text')) parts.push(c.text);
      }
      if (typeof item.text === 'string' && !content.length) parts.push(item.text);
    }
    if (parts.length) return parts.join('');
  }
  if (typeof out.output_text === 'string') return out.output_text;
  if (typeof out.response === 'string') return out.response;
  throw malformed(out);
}

// A malformed-output failure. Carries ONLY the top-level key names of the raw response (never content), for the debug trail.
function malformed(out) {
  const e = failure('malformed');
  e.zpKeys = out && typeof out === 'object' ? Object.keys(out).slice(0, 12).map((k) => String(k).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24)) : [];
  return e;
}

// Groq and Workers AI credentials. Both return a boolean and never read the value into anything but the check.
const ADAPTERS = Object.freeze({
  cloudflare: Object.freeze({
    hasCredentials: (engine, env) => Boolean(env && env[engine.binding] && typeof env[engine.binding].run === 'function'),
    call: async (engine, env, messages, signal) => {
      // Documented gpt-oss-20b input (developers.cloudflare.com/workers-ai/models/gpt-oss-20b): messages + max_tokens only.
      const input = { messages, max_tokens: engine.maxOutputTokens };
      return extractText(await env[engine.binding].run(engine.model, input, { signal }));
    },
  }),
  groq: Object.freeze({
    hasCredentials: (engine, env) => Boolean(env && typeof env[engine.keyName] === 'string' && env[engine.keyName].length > 0),
    call: async (engine, env, messages, signal, fetchImpl) => {
      const res = await fetchImpl(engine.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer ' + env[engine.keyName],
        },
        body: JSON.stringify({
          model: engine.model,
          messages,
          max_completion_tokens: engine.maxOutputTokens,
          reasoning_effort: engine.reasoningEffort,
          ...SELECTION_SAMPLING,
        }),
        signal,
      });
      if (!res || !res.ok) {
        const status = res ? res.status : 0;
        throw failure(status === 429 ? 'capacity' : status >= 500 ? 'server' : 'client', status, status >= 400 && status < 500 && status !== 429);
      }
      return extractText(await res.json());
    },
  }),
});

// Classifies a thrown value into {reason, status, flagged}. Reasons: capacity, server, client, timeout, malformed, network.
export function classify(err) {
  if (err && err.zpReason) return { reason: err.zpReason, status: err.zpStatus || 0, flagged: Boolean(err.zpFlagged), keys: err.zpKeys };
  const msg = err && typeof err.message === 'string' ? err.message : '';
  const status = err && typeof err.status === 'number' ? err.status : 0;
  if (status === 429) return { reason: 'capacity', status, flagged: false };
  if (status >= 500) return { reason: 'server', status, flagged: false };
  if (status >= 400) return { reason: 'client', status, flagged: status !== 429 };
  // Workers AI reports an exhausted daily allowance as a binding error (no HTTP status). Match its wording, not a key.
  if (/4006|daily free allocation|neuron|quota|rate limit|capacity/i.test(msg)) return { reason: 'capacity', status: 0, flagged: false };
  return { reason: 'network', status: 0, flagged: false };
}

// The debug-only force hook: only when env.ZP_CHAT_DEBUG === '1'. Header x-zp-force-429: a comma list of engine ids.
// Those engines are treated as having answered 429 WITHOUT being called. Any other value (or debug unset) = empty set.
export function forcedEngineIds(headerValue, env) {
  if (!env || env.ZP_CHAT_DEBUG !== '1' || typeof headerValue !== 'string') return new Set();
  return new Set(headerValue.split(',').map((s) => s.trim()).filter((s) => /^[a-z0-9-]{1,40}$/.test(s)));
}

// Debug trail text for the X-ZP-Engine-Trail header: each tried engine id and a short code, e.g.
// "workers-ai:http-400,groq-20b:ok". A malformed output adds the top-level key names only: "workers-ai:malformed[a|b]".
export function engineTrail(attempts) {
  return (attempts || []).map((a) => {
    let code = 'ok';
    if (a.outcome === 'skipped') code = 'skipped-' + a.reason;
    else if (a.outcome === 'failed') {
      code = a.status > 0 ? 'http-' + a.status : a.reason;
      if (a.reason === 'malformed' && Array.isArray(a.keys)) code += '[' + a.keys.join('|') + ']';
    }
    return `${a.id}:${code}`;
  }).join(',');
}

function withTimeout(engine, start) {
  const controller = new AbortController();
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(failure('timeout'));
    }, engine.timeoutMs);
  });
  return { signal: controller.signal, promise: Promise.race([start(controller.signal), timeout]).finally(() => clearTimeout(timer)) };
}

// Returns {ok:true, kind:'answered', text, engine, attempts} or {ok:false, kind:'unavailable', attempts}.
// attempts: [{id, outcome:'ok'|'failed'|'skipped', reason?, status?, flagged?}] (ids and reasons only).
// accept(text) -> boolean (optional): a reply it rejects counts as a 'malformed' failure and the NEXT engine is tried (t780u round 3: a truncated JSON reply
// must fail over before any lexical fallback). When every engine failed and at least one returned unusable text, the result carries rejected:true.
export async function runChat({ messages, env = {}, engines = ENGINES, fetchImpl = globalThis.fetch, forced = new Set(), accept = null }) {
  const attempts = [];
  let rejected = false;
  for (const engine of engines) {
    if (!engine || engine.enabled !== true) continue;
    const adapter = ADAPTERS[engine.kind];
    if (!adapter) { attempts.push({ id: engine.id, outcome: 'skipped', reason: 'no-adapter' }); continue; }
    if (!adapter.hasCredentials(engine, env)) { attempts.push({ id: engine.id, outcome: 'skipped', reason: 'missing-credentials' }); continue; }
    if (forced.has(engine.id)) { attempts.push({ id: engine.id, outcome: 'failed', reason: 'capacity', status: 429, flagged: false, forced: true }); continue; }
    const { promise } = withTimeout(engine, (signal) => adapter.call(engine, env, messages, signal, fetchImpl));
    try {
      const text = await promise;
      if (typeof text !== 'string' || !text.trim()) throw failure('malformed');
      if (typeof accept === 'function' && !accept(text.trim())) { rejected = true; throw failure('malformed'); }
      attempts.push({ id: engine.id, outcome: 'ok' });
      return { ok: true, kind: 'answered', text: text.trim(), engine: engine.id, attempts };
    } catch (err) {
      const c = classify(err);
      attempts.push({ id: engine.id, outcome: 'failed', reason: c.reason, status: c.status, flagged: c.flagged, ...(c.keys ? { keys: c.keys } : {}) });
    }
  }
  return { ok: false, kind: 'unavailable', attempts, ...(rejected ? { rejected: true } : {}) };
}
