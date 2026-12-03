// functions/api/zp-chat-suggest.js (t737u) — Cloudflare Pages Function: GET /api/zp-chat-suggest?n=3. THIN WIRING ONLY.
// Path + response shape: shared/zp-chat-contract.js (SUGGEST_API, shapeSuggestions). Picking + clamp: shared/zp-chat-suggest.js.
// The pool is zp-chat-data/suggestions.json, generated AND verified against the notes at deploy time by
// tools/zp-chat-deploy-data.mjs (questions only, no note text; private, gitignored, staged beside functions/, never site/).
// Every request returns a fresh random pick (crypto-quality shuffle), so each visit differs.
// Same fail-closed gate as the chat (shared/zp-chat-gate.js) and its own cheap per-IP limiter (shared/zp-chat-limits.js).
// On ANY problem (denied, rate, empty/missing pool, error): { ok:true, suggestions:[] } -> the UI shows no suggestions.
// There is never a generic fallback question. No CORS headers; Cache-Control: no-store. Logs counts only.
import SUGGESTIONS from '../../zp-chat-data/suggestions.json' with { type: 'json' };
import { SUGGEST_API, shapeSuggestions } from '../../shared/zp-chat-contract.js';
import { pickSuggestions, clampCount } from '../../shared/zp-chat-suggest.js';
import { LIMITS, createLimiter } from '../../shared/zp-chat-limits.js';
import { checkAccess, MEMBERSHIP_CHECK } from '../../shared/zp-chat-gate.js';

const HEADERS = Object.freeze({
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
});

const SUGGEST_LIMITS = Object.freeze({
  ...LIMITS,
  perIpPerMinute: LIMITS.suggestPerIpPerMinute,
  perIpPerDay: LIMITS.suggestPerIpPerDay,
  globalPerDay: LIMITS.suggestGlobalPerDay,
});

// crypto-quality uniform [0, 1)
const cryptoRng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;

const send = (list, status = 200) => new Response(JSON.stringify(shapeSuggestions(list)), { status, headers: HEADERS });

export function createSuggestHandler({
  pool = SUGGESTIONS && Array.isArray(SUGGESTIONS.pool) ? SUGGESTIONS.pool : [],
  limiter = createLimiter(SUGGEST_LIMITS),
  membership = MEMBERSHIP_CHECK,
  rng = cryptoRng,
} = {}) {
  return async function handle(request, env) {
    try {
      const access = await checkAccess(request, env, membership);
      if (!access.allowed) return send([], 403);
      const rl = limiter.check(request.headers.get('CF-Connecting-IP') || 'unknown');
      if (!rl.allowed) return send([], 429);
      const url = new URL(request.url);
      const n = clampCount(url.searchParams.get(SUGGEST_API.countParam));
      const picked = pickSuggestions(pool, n, rng);
      try { console.log(JSON.stringify({ ev: 'zp-chat-suggest', n, picked: picked.length })); } catch (_) { /* never breaks */ }
      return send(picked);
    } catch (_) {
      return send([]);
    }
  };
}

const HANDLE = createSuggestHandler();

export async function onRequestGet(context) {
  return HANDLE(context.request, context.env);
}

const notAllowed = () => new Response(JSON.stringify(shapeSuggestions([])), { status: 405, headers: { ...HEADERS, allow: SUGGEST_API.method } });
export const onRequest = notAllowed;
export const onRequestPost = notAllowed;
export const onRequestPut = notAllowed;
export const onRequestPatch = notAllowed;
export const onRequestDelete = notAllowed;
export const onRequestHead = notAllowed;
export const onRequestOptions = notAllowed;
