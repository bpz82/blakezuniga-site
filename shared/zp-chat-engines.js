// shared/zp-chat-engines.js — the OpenRouter engine and its bounded request runner.
// SINGLE OWNER of the engine configuration, response reader, credentials check, timeout and debug trail.
// Credentials are read from env only at request time and never logged or returned.

export const ENGINE_TIMEOUT_MS = 35000;

export const ENGINES = Object.freeze([
  Object.freeze({
    id: 'openrouter-kimi',
    enabled: true,
    kind: 'openrouter',
    model: 'moonshotai/kimi-k3.1-pro',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    keyName: 'ZP_OPENROUTER_API_KEY',
    timeoutMs: ENGINE_TIMEOUT_MS,
    maxOutputTokens: 2500,
    reasoningEffort: 'low',
    temperature: 0.4,
  }),
]);

function failure(reason, status = 0, flagged = false) {
  const e = new Error(reason);
  e.zpReason = reason;
  e.zpStatus = status;
  e.zpFlagged = flagged;
  return e;
}

function malformed(out) {
  const e = failure('malformed');
  e.zpKeys = out && typeof out === 'object'
    ? Object.keys(out).slice(0, 12).map((k) => String(k).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24))
    : [];
  return e;
}

// OpenRouter chat completions return either a string or text content parts.
export function extractText(out) {
  const content = out && out.choices && out.choices[0] && out.choices[0].message && out.choices[0].message.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    const parts = content.filter((part) => part && typeof part.text === 'string').map((part) => part.text);
    if (parts.length) return parts.join('');
  }
  throw malformed(out);
}

const ADAPTERS = Object.freeze({
  openrouter: Object.freeze({
    hasCredentials: (engine, env) => Boolean(env && typeof env[engine.keyName] === 'string' && env[engine.keyName].length > 0),
    call: async (engine, env, messages, signal, fetchImpl) => {
      const res = await fetchImpl(engine.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer ' + env[engine.keyName],
          'HTTP-Referer': 'https://zp.blakezuniga.com',
          'X-Title': 'Zuniga Philosophy',
        },
        body: JSON.stringify({
          model: engine.model,
          messages,
          max_tokens: engine.maxOutputTokens,
          reasoning: { effort: engine.reasoningEffort },
          temperature: engine.temperature,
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

// Classifies a thrown value without exposing its message or response body.
export function classify(err) {
  if (err && err.zpReason) return { reason: err.zpReason, status: err.zpStatus || 0, flagged: Boolean(err.zpFlagged), keys: err.zpKeys };
  const msg = err && typeof err.message === 'string' ? err.message : '';
  const status = err && typeof err.status === 'number' ? err.status : 0;
  if (status === 429) return { reason: 'capacity', status, flagged: false };
  if (status >= 500) return { reason: 'server', status, flagged: false };
  if (status >= 400) return { reason: 'client', status, flagged: true };
  if (/quota|rate limit|capacity/i.test(msg)) return { reason: 'capacity', status: 0, flagged: false };
  return { reason: 'network', status: 0, flagged: false };
}

// Debug-only forced-capacity hook; it never calls a forced engine.
export function forcedEngineIds(headerValue, env) {
  if (!env || env.ZP_CHAT_DEBUG !== '1' || typeof headerValue !== 'string') return new Set();
  return new Set(headerValue.split(',').map((s) => s.trim()).filter((s) => /^[a-z0-9-]{1,40}$/.test(s)));
}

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
  return Promise.race([start(controller.signal), timeout]).finally(() => clearTimeout(timer));
}

const RETRYABLE_REASONS = new Set(['malformed', 'server', 'capacity', 'network']);

// Returns {ok:true, kind:'answered', text, engine, attempts} or {ok:false, kind:'unavailable', attempts}.
// Attempts contain only engine ids and fixed reason codes, never credentials or response content.
export async function runChat({ messages, env = {}, engines = ENGINES, fetchImpl = globalThis.fetch, forced = new Set() }) {
  const attempts = [];
  for (const engine of engines) {
    if (!engine || engine.enabled !== true) continue;
    const adapter = ADAPTERS[engine.kind];
    if (!adapter) { attempts.push({ id: engine.id, outcome: 'skipped', reason: 'no-adapter' }); continue; }
    if (!adapter.hasCredentials(engine, env)) { attempts.push({ id: engine.id, outcome: 'skipped', reason: 'missing-credentials' }); continue; }
    if (forced.has(engine.id)) { attempts.push({ id: engine.id, outcome: 'failed', reason: 'capacity', status: 429, flagged: false, forced: true }); continue; }
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const text = await withTimeout(engine, (signal) => adapter.call(engine, env, messages, signal, fetchImpl));
        if (typeof text !== 'string' || !text.trim()) throw failure('malformed');
        attempts.push({ id: engine.id, outcome: 'ok' });
        return { ok: true, kind: 'answered', text: text.trim(), engine: engine.id, attempts };
      } catch (err) {
        const c = classify(err);
        attempts.push({ id: engine.id, outcome: 'failed', reason: c.reason, status: c.status, flagged: c.flagged, ...(c.keys ? { keys: c.keys } : {}) });
        if (!RETRYABLE_REASONS.has(c.reason) || attempt === 1) break;
      }
    }
  }
  return { ok: false, kind: 'unavailable', attempts };
}
