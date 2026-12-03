// functions/api/zp-embed.js (t737u) — DEPLOY-TIME ONLY embedding endpoint: POST /api/zp-embed. THIN WIRING ONLY.
// How the notes get embedded "inside the server function" without committing anything: WEBSITE stages a TEMPORARY preview
// with this file (tools/stage-zp-chat-preview.sh --with-embed), sets the Pages secret ZP_EMBED_TOKEN, runs
// tools/zp-chat-deploy-data.mjs against it, then stages the FINAL deploy WITHOUT this file (the default; the stage verify
// asserts it is absent). Wire: shared/zp-chat-embed.js EMBED_API; model/dims/batch/caps: EMBED.
// FAIL CLOSED: 404 with an empty body unless env[EMBED_API.tokenEnv] is a non-empty string AND the request header
// EMBED_API.tokenHeader equals it (constant-time compare of SHA-256 digests). 404 for every other method.
// Caps: body <= EMBED_API.maxBodyBytes, 1..EMBED.batch texts, each a non-empty string <= EMBED.maxTextChars.
// Request { texts:[string...] } -> { ok:true, dims, vectors:[[number...]] }. Never logs text; never returns anything but
// vectors; no CORS; Cache-Control: no-store.
import { EMBED, EMBED_API, embedTexts } from '../../shared/zp-chat-embed.js';

const HEADERS = Object.freeze({
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
});
const notFound = () => new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } });
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: HEADERS });

async function digest(s) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
}

// Constant-time: both sides are hashed to 32 bytes, every byte is compared.
export async function tokenOk(request, env) {
  const want = env ? env[EMBED_API.tokenEnv] : undefined;
  if (typeof want !== 'string' || want.length === 0) return false;
  const got = request.headers.get(EMBED_API.tokenHeader);
  if (typeof got !== 'string' || got.length === 0) return false;
  const [a, b] = await Promise.all([digest(want), digest(got)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function validTexts(body) {
  const texts = body && Array.isArray(body.texts) ? body.texts : null;
  if (!texts || texts.length < 1 || texts.length > EMBED.batch) return null;
  for (const t of texts) if (typeof t !== 'string' || !t.trim() || t.length > EMBED.maxTextChars) return null;
  return texts;
}

export function createEmbedHandler({ embed = embedTexts } = {}) {
  return async function handle(request, env) {
    try {
      if (request.method !== EMBED_API.method) return notFound();
      if (!(await tokenOk(request, env))) return notFound();
      const len = Number(request.headers.get('content-length') || 0);
      if (!Number.isFinite(len) || len > EMBED_API.maxBodyBytes) return json(413, { ok: false });
      const raw = await request.text();
      if (new TextEncoder().encode(raw).length > EMBED_API.maxBodyBytes) return json(413, { ok: false });
      let body;
      try { body = JSON.parse(raw); } catch (_) { return json(400, { ok: false }); }
      const texts = validTexts(body);
      if (!texts) return json(400, { ok: false });
      let vectors;
      try { vectors = await embed(env, texts, EMBED); } catch (_) { return json(502, { ok: false }); }
      try { console.log(JSON.stringify({ ev: 'zp-embed', n: texts.length })); } catch (_) { /* counts only */ }
      return json(200, { ok: true, dims: EMBED.dims, vectors });
    } catch (_) {
      return notFound();
    }
  };
}

const HANDLE = createEmbedHandler();

export async function onRequest(context) {
  return HANDLE(context.request, context.env);
}
