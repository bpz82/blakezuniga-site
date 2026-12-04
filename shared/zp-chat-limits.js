// shared/zp-chat-limits.js (t721u) — SINGLE OWNER of the input limits and the rate limits of the ZP notes chat.
// Input validation (types, length, body size, content type, control characters) and an in-memory sliding-window
// rate limiter keyed by client IP (CF-Connecting-IP), with bounded memory.
//
// HONEST NOTE: a Pages Function isolate keeps its memory per isolate. Cloudflare may run many isolates, and an
// isolate may be recycled at any time, so the in-memory limiter is a per-isolate brake, not a global quota. For a
// real global limit, wire a binding through the LIMITS.store hook below (Durable Object, KV, or the Rate Limiting
// binding). A store only needs: check(key, nowMs) -> {allowed:boolean, retryAfterSec:number}.

export const LIMITS = Object.freeze({
  maxBodyBytes: 8192,          // request body cap (JSON), checked on Content-Length and on the decoded bytes
  maxMessageChars: 500,        // the question, after control characters are removed
  maxReplyChars: 2400,         // the reply is clipped to this before it is returned (t770u: 1200 -> 2400; a ~300-word markdown answer with citation links is ~2,000 characters)
  maxRepairChars: 6000,        // t770u fix2: the model reply is clipped to this BEFORE the citation repair (bounds its cost on bracket-heavy input). Above any real reply (Groq max_tokens 1000 is ~4,500 characters) so a long raw reply is repaired, then clipped to maxReplyChars
  maxHistoryTurns: 6,        // most recent turns kept
  maxHistoryTurnChars: 400,    // each history turn is clipped to this
  maxHistoryChars: 800,        // all history together; oldest turns are dropped first
  perIpPerMinute: 6,
  perIpPerDay: 60,
  globalPerDay: 1000,          // per isolate, see the note above
  maxKeys: 5000,               // memory bound: most client keys held at once; the oldest are evicted
  // t737u: the suggested-questions endpoint has its OWN limiter (one GET per page visit; it never spends chat quota)
  suggestPerIpPerMinute: 20,
  suggestPerIpPerDay: 400,
  suggestGlobalPerDay: 20000,  // per isolate, see the note above
  // HOOK (not wired): set to an object with check(key, nowMs) to replace the in-memory limiter with a shared store.
  store: null,
});

const MINUTE = 60000;
const DAY = 86400000;
const GLOBAL_KEY = '*';

// Sliding-window limiter. check(key) records the request when allowed. Memory: each key holds at most
// perIpPerDay timestamps; the number of keys is capped at maxKeys (oldest inserted keys are dropped first).
export function createLimiter(limits = LIMITS, nowFn = () => Date.now()) {
  if (limits.store && typeof limits.store.check === 'function') {
    return { check: (key) => limits.store.check(key, nowFn()), peek: (key) => (limits.store.peek || limits.store.check)(key, nowFn()), record: (key) => (limits.store.record ? limits.store.record(key, nowFn()) : undefined) };
  }
  const hits = new Map();   // key -> timestamps (ms), ascending

  const prune = (arr, now) => {
    let k = 0;
    while (k < arr.length && arr[k] <= now - DAY) k++;
    if (k) arr.splice(0, k);
    return arr;
  };
  const trimKeys = () => {
    // The global counter is never evicted: it is the shared daily brake, not a client key.
    for (const key of hits.keys()) {
      if (hits.size <= limits.maxKeys) break;
      if (key !== GLOBAL_KEY) hits.delete(key);
    }
  };

  // t792u: limits.windowMs (default one minute) is the "short" window the perIpPerMinute count applies to (the sign-in limiter uses 15 minutes);
  // peek(key) is check() without recording; record(key) records a hit without deciding (the sign-in limiter counts FAILURES only).
  const win = limits.windowMs || MINUTE;
  const decide = (key, write) => {
    const now = nowFn();
    const k = String(key || 'unknown').slice(0, 64);
    const ip = prune(hits.get(k) || [], now);
    const global = prune(hits.get(GLOBAL_KEY) || [], now);
    const inMinute = ip.filter((t) => t > now - win);
    if (inMinute.length >= limits.perIpPerMinute) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((inMinute[0] + win - now) / 1000)), reason: 'minute' };
    }
    if (ip.length >= limits.perIpPerDay) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((ip[0] + DAY - now) / 1000)), reason: 'day' };
    }
    if (global.length >= limits.globalPerDay) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((global[0] + DAY - now) / 1000)), reason: 'global' };
    }
    if (write) {
      ip.push(now);
      global.push(now);
      hits.set(k, ip);
      hits.set(GLOBAL_KEY, global);
      trimKeys();
    }
    return { allowed: true, retryAfterSec: 0, reason: 'ok' };
  };
  return {
    check: (key) => decide(key, true),
    peek: (key) => decide(key, false),
    record(key) {
      const now = nowFn();
      const k = String(key || 'unknown').slice(0, 64);
      const ip = prune(hits.get(k) || [], now);
      ip.push(now);
      hits.set(k, ip);
      trimKeys();
    },
  };
}

// True when a Content-Length header value is over the body cap or not a number. Used before the body is read.
export function contentLengthTooBig(contentLength, limits = LIMITS) {
  if (contentLength === undefined || contentLength === null || contentLength === '') return false;
  const n = Number(contentLength);
  return !Number.isFinite(n) || n > limits.maxBodyBytes;
}

// Removes control characters (keeps ordinary spaces), collapses whitespace, trims.
export function cleanText(s) {
  return String(s)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Validates a raw request body. Returns {ok:true, message, history} or {ok:false, reason}. Never throws.
export function validateInput({ raw, contentType, contentLength }, limits = LIMITS) {
  const ct = String(contentType || '').split(';')[0].trim().toLowerCase();
  if (ct !== 'application/json') return { ok: false, reason: 'content-type' };
  if (contentLengthTooBig(contentLength, limits)) return { ok: false, reason: 'body-size' };
  if (typeof raw !== 'string') return { ok: false, reason: 'body' };
  if (new TextEncoder().encode(raw).length > limits.maxBodyBytes) return { ok: false, reason: 'body-size' };
  let body;
  try { body = JSON.parse(raw); } catch (_) { return { ok: false, reason: 'json' }; }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, reason: 'shape' };
  if (typeof body.message !== 'string') return { ok: false, reason: 'message-type' };
  const message = cleanText(body.message);
  if (!message) return { ok: false, reason: 'message-empty' };
  if (message.length > limits.maxMessageChars) return { ok: false, reason: 'message-long' };

  let history = [];
  if (body.history !== undefined && body.history !== null) {
    if (!Array.isArray(body.history)) return { ok: false, reason: 'history-type' };
    for (const t of body.history) {
      if (!t || typeof t !== 'object' || (t.role !== 'user' && t.role !== 'assistant') || typeof t.content !== 'string') {
        return { ok: false, reason: 'history-item' };
      }
      const content = cleanText(t.content).slice(0, limits.maxHistoryTurnChars);
      if (content) history.push({ role: t.role, content });
    }
    history = history.slice(-limits.maxHistoryTurns);
    let total = history.reduce((n, t) => n + t.content.length, 0);
    while (history.length && total > limits.maxHistoryChars) {
      total -= history[0].content.length;
      history.shift();
    }
  }
  return { ok: true, message, history };
}
