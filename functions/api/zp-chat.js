// functions/api/zp-chat.js (t721u) — Cloudflare Pages Function: POST /api/zp-chat (ZP notes chat backend).
// THIN WIRING ONLY. The logic lives in shared/: gate -> rate limit -> validate -> set answer -> retrieval ->
// engine failover -> shaped response. Wire format and path: shared/zp-chat-contract.js.
//
// NOTES INDEX (the deploy stage supplies it; the notes text is never a static file):
//   The import below bundles ../../zp-chat-data/notes-index.json. That file is built from the private books file by
//   tools/build-zp-notes-index.mjs and is written only into the deploy staging dir (tools/stage-zp-chat-preview.sh
//   <out> <books.clean.json>) as <out>/zp-chat-data/notes-index.json, beside <out>/functions and <out>/shared.
//   It is gitignored in the repo (zp-chat-data/) and must never be placed under the site/ directory.
//
// MEANING (t737u): two more private files are imported the same way (static imports of zp-chat-data/, written by the
//   stage from tools/zp-chat-deploy-data.mjs output; names in shared/zp-chat-retrieval.js DATA_FILES):
//   notes-vectors.js  a GENERATED module, export default '<base64 of notes-vectors.bin>' ('' = no vectors);
//   calibration.json  {model, dims, minCosine, ...} ({} = no floor). Either missing/foreign -> BM25 only.
//   The question is embedded once (shared/zp-chat-embed.js embedQuery, env.AI, at most EMBED.queryTimeoutMs; never for a
//   set answer or invalid input); any embed failure silently falls back to BM25. The embed call is not an engine and
//   never counts as an engine failure. Committed test fixtures live in checks/fixtures/ (invented text, fake vectors).
//
// Secrets: GROQ_API_KEY is read from env at request time, inside shared/zp-chat-engines.js, only.
// Env switches (set in the Pages dashboard for a preview only, never in code): ZP_CHAT_PREVIEW_OPEN='1' opens the
// gate; ZP_CHAT_DEBUG='1' enables the X-ZP-Engine and X-ZP-Engine-Trail headers and the x-zp-force-429 test hook.
// Logging: counts and ids only. Never the question text, never a key, never a stack trace.
// t779u: the append-only question log (shared/zp-chat-log.js owns binding, key, record, scrub). This file only calls appendQuestion once a validated question has a kind.
import NOTES_INDEX from '../../zp-chat-data/notes-index.json' with { type: 'json' };
import NOTES_VECTORS_B64 from '../../zp-chat-data/notes-vectors.js';
import CALIBRATION from '../../zp-chat-data/calibration.json' with { type: 'json' };
import ANCHOR_VECTORS_B64 from '../../zp-chat-data/anchor-vectors.js';
import { CHAT_API, HTTP_STATUS, shapeResponse } from '../../shared/zp-chat-contract.js';
import { PERSONA, NOT_IN_NOTES, buildSelectionMessages, contactLine, groupByBook } from '../../shared/zp-chat-persona.js';
import { hybridSearch, semanticFloor, anchorsBound, topicStems, HYBRID } from '../../shared/zp-chat-retrieval.js';
import { publishedRetrieval } from '../../shared/zp-library-overlay.js';
import { masterAccess } from '../../shared/zp-master.js';
import { masterRetrieval } from '../../shared/zp-library-private.js';
import { guardReason } from '../../shared/zp-chat-guard.js';
import { EMBED, embedQuery, unpackVectors, bytesFromBase64 } from '../../shared/zp-chat-embed.js';
import { clipMarkdown } from '../../shared/zp-chat-md.js';
import { EXTRACT, isQuotable, parseSelection, resolvePicks, completePicks, fallbackPicks, absentAuthor, assembleAnswer } from '../../shared/zp-chat-sources.js';
import { matchSetAnswer } from '../../shared/zp-chat-setanswers.js';
import { ENGINES, runChat, forcedEngineIds, engineTrail } from '../../shared/zp-chat-engines.js';
import { LIMITS, createLimiter, validateInput, contentLengthTooBig } from '../../shared/zp-chat-limits.js';
import { checkAccess, MEMBERSHIP_CHECK } from '../../shared/zp-chat-gate.js';
import { appendQuestion } from '../../shared/zp-chat-log.js';

const SECURITY_HEADERS = Object.freeze({
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
});

const DEFAULT_LIMITER = createLimiter(LIMITS);

// Only counts and ids. The message text, history and env values never reach a log line.
function logCounts(fields) {
  try { console.log(JSON.stringify({ ev: 'zp-chat', ...fields })); } catch (_) { /* logging never breaks a reply */ }
}

function respond(kind, body, extra = {}, status = HTTP_STATUS[kind] ?? 500) {
  const headers = { ...SECURITY_HEADERS, ...extra };
  return new Response(JSON.stringify(body), { status, headers });
}

function unavailable(extra) {
  return respond('unavailable', shapeResponse({
    ok: false,
    kind: 'unavailable',
    reply: `${PERSONA.copy.unavailable} ${contactLine()}`,
    contact: PERSONA.contactEmail,
  }), extra);
}

// The packed vectors, decoded once per isolate on first use (null = none: BM25 only).
let DEFAULT_VECTORS;
function defaultVectors() {
  if (DEFAULT_VECTORS === undefined) {
    const bytes = bytesFromBase64(NOTES_VECTORS_B64);
    DEFAULT_VECTORS = bytes ? unpackVectors(bytes) : null;
  }
  return DEFAULT_VECTORS;
}

// t759u: the anchor vectors (probe vectors of the meaning rule), decoded once per isolate. null = none (semantic off).
let DEFAULT_ANCHORS;
function defaultAnchors() {
  if (DEFAULT_ANCHORS === undefined) {
    const bytes = bytesFromBase64(ANCHOR_VECTORS_B64);
    DEFAULT_ANCHORS = bytes ? { vectors: unpackVectors(bytes), topical: CALIBRATION?.anchors?.topical ?? 0 } : null;
  }
  return DEFAULT_ANCHORS;
}

// Factory: the defaults are the real wiring. Tests inject index, limiter, limits, engines, fetchImpl, membership, and
// (t737u) vectors (unpacked or a function returning them), calibration, embedImpl; (t759u) anchors (or a function).
export function createHandler({
  index = NOTES_INDEX,
  limiter = DEFAULT_LIMITER,
  limits = LIMITS,
  engines = ENGINES,
  fetchImpl = globalThis.fetch,
  membership = MEMBERSHIP_CHECK,
  vectors = defaultVectors,
  anchors = defaultAnchors,
  calibration = CALIBRATION,
  embedImpl = null,
} = {}) {
  return async function handle(request, env, waitUntil = null) {
    try {
      const access = await checkAccess(request, env, membership);
      if (!access.allowed) {
        logCounts({ kind: 'denied' });
        return respond('denied', shapeResponse({
          ok: false,
          kind: 'denied',
          reply: `${PERSONA.copy.denied} ${contactLine()}`,
          contact: PERSONA.contactEmail,
        }));
      }

      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const rl = limiter.check(ip);
      if (!rl.allowed) {
        logCounts({ kind: 'rate', reason: rl.reason });
        return respond('rate', shapeResponse({ ok: false, kind: 'rate', reply: PERSONA.copy.rate }), {
          'retry-after': String(rl.retryAfterSec),
        });
      }

      // Cap check on the declared length BEFORE the body is read; validateInput still enforces it on the read text.
      if (contentLengthTooBig(request.headers.get('content-length'), limits)) {
        logCounts({ kind: 'invalid', reason: 'body-size' });
        return respond('invalid', shapeResponse({ ok: false, kind: 'invalid', reply: PERSONA.copy.invalid }));
      }
      const raw = await request.text();
      const v = validateInput({
        raw,
        contentType: request.headers.get('content-type'),
        contentLength: request.headers.get('content-length'),
      }, limits);
      if (!v.ok) {
        logCounts({ kind: 'invalid', reason: v.reason });
        return respond('invalid', shapeResponse({ ok: false, kind: 'invalid', reply: PERSONA.copy.invalid }));
      }

      // A chat-gate allowance is not an identity: only this independent session check may unlock private retrieval.
      // It also selects question-log redaction so private wording pasted into a master question is not persisted.
      const master = await masterAccess(request, env);

      // t779u: one call per validated question (never for denied / rate / invalid). Fire and forget; never throws; the module scrubs and shapes the record.
      const record = (kind, path = null, picksBefore = 0, picksAfter = 0) => {
        const p = appendQuestion(env, { question: master ? '[master question redacted]' : v.message, kind, path, picksBefore, picksAfter });
        if (typeof waitUntil === 'function') { try { waitUntil(p); } catch (_) { /* the log never breaks a reply */ } }
      };
      const debugOn = env && env.ZP_CHAT_DEBUG === '1';
      const set = matchSetAnswer(v.message, { index });
      if (set) {
        logCounts({ kind: 'set', id: set.id });
        record('set');
        return respond('set', shapeResponse({ ok: true, kind: 'set', reply: set.reply }));
      }

      // t759u INPUT GUARD: request types the notes can never serve are refused before any embed call (no neurons spent).
      const guard = guardReason(v.message);
      if (guard) {
        logCounts({ kind: 'none', guard });
        record('none');
        return respond('none', shapeResponse({
          ok: true,
          kind: 'none',
          reply: `${PERSONA.copy.notCovered} ${contactLine()}`,
          contact: PERSONA.contactEmail,
        }));
      }

      // The master publisher's live overlay owns both the passage order and its aligned vectors. With no effective edits
      // both original objects pass through unchanged; an unembedded new note gets a zero cosine row but remains in BM25.
      let activeIndex = index;
      let vecs = null;
      let queryVec = null;
      let anc = null;
      try { anc = typeof anchors === 'function' ? anchors() : anchors; } catch (_) { anc = null; }
      const ready = anchorsBound(anc, calibration);   // t759u: the anchors must be the ones this calibration was made with
      const minCosine = ready ? semanticFloor(calibration) : null;
      if (minCosine !== null && HYBRID.enabled && EMBED.enabled) {
        try { vecs = typeof vectors === 'function' ? vectors() : vectors; } catch (_) { vecs = null; }
      }
      try {
        const active = master ? await masterRetrieval(index, vecs, env) : await publishedRetrieval(index, vecs, env);
        activeIndex = active.index;
        vecs = active.vectors;
      } catch (_) { activeIndex = index; }

      // Meaning: embed the question only when everything semantic is on and present; any failure -> null -> BM25.
      if (vecs) queryVec = await embedQuery(env, v.message, { embedImpl });
      const found = hybridSearch(activeIndex, v.message, { queryVec, vectors: vecs, minCosine, anchors: ready ? anc : null });
      if (!found.covered) {
        logCounts({ kind: 'none' });
        record('none');
        return respond('none', shapeResponse({
          ok: true,
          kind: 'none',
          reply: `${PERSONA.copy.notCovered} ${contactLine()}`,
          contact: PERSONA.contactEmail,
        }));
      }

      // t780u EXTRACTIVE: only notes that can be quoted are offered (long enough, not an excluded book, a clean sentence-bounded quote).
      // They are numbered in book-grouped order; the model returns pick numbers only; the server writes every word of the answer.
      const ranked = found.hits.filter(isQuotable);
      const ordered = groupByBook(ranked);
      if (!ordered.length) {
        logCounts({ kind: 'none', reason: 'no-quotable' });
        record('none');
        return respond('none', shapeResponse({ ok: true, kind: 'none', reply: `${PERSONA.copy.notCovered} ${contactLine()}`, contact: PERSONA.contactEmail }));
      }
      const messages = buildSelectionMessages({ question: v.message, passages: ordered, maxPicks: EXTRACT.maxPicks });
      const forced = forcedEngineIds(request.headers.get('x-zp-force-429'), env);
      // Round 3: a reply that LOOKS like JSON but does not parse (truncated by the token budget) fails over to the next engine; only when ALL engines fail to give valid JSON
      // (rejected) does the lexical fallback answer; when no engine answered at all it stays 'unavailable'.
      const out = await runChat({ messages, env, engines, fetchImpl, forced, accept: (t) => !/^(\{|```)/.test(t) || parseSelection(t).ok });
      const engineHeader = debugOn ? { ...(out.ok ? { 'x-zp-engine': out.engine } : {}), 'x-zp-engine-trail': engineTrail(out.attempts) } : {};
      if (!out.ok && !out.rejected) {
        logCounts({ kind: 'unavailable', attempts: out.attempts.map((a) => `${a.id}:${a.outcome}:${a.reason || ''}`) });
        record('unavailable');
        return unavailable(engineHeader);
      }
      // A key-shaped string in the model's output is never shown: treat the engine as failed.
      if (out.ok && /gsk_[A-Za-z0-9]/.test(out.text)) {
        logCounts({ kind: 'unavailable', reason: 'key-shaped-output' });
        record('unavailable');
        return unavailable(engineHeader);
      }

      if (out.ok && out.text === NOT_IN_NOTES) {
        logCounts({ kind: 'none', engine: out.engine });
        record('none', 'model');
        return respond('none', shapeResponse({
          ok: true,
          kind: 'none',
          reply: `${PERSONA.copy.notCovered} ${contactLine()}`,
          contact: PERSONA.contactEmail,
        }), engineHeader);
      }

      // t780u: the model's text is never shown. Strict JSON parse -> validated picks (unknown / repeated / short / excluded / unquotable
      // numbers are dropped). Not the JSON shape -> the top retrieved notes (fallback, never prose). No valid pick -> not in the notes.
      // Round 2: the picks are SENTENCE numbers; the server applies the relevance gate (the question's topic stems, retrieval owner), the referent
      // rule and the length cap (shared/zp-chat-sources.js resolvePicks). A pick that fails a gate is dropped, never shown.
      const topic = topicStems(activeIndex, v.message);
      const parsed = out.ok ? parseSelection(out.text) : { ok: false, reason: 'all-engines-invalid' };
      const via = parsed.ok ? 'model' : 'fallback';
      const engineId = out.ok ? out.engine : 'none';
      const rawPicks = parsed.ok ? parsed.picks : fallbackPicks(ranked, ordered, v.message, topic);
      const first = resolvePicks(rawPicks, ordered, { topic });
      // Round 4: a thin answer (fewer than EXTRACT.minAnswerQuotes quotes) is topped up by the deterministic fill (shared/zp-chat-sources.js completePicks):
      // other offered notes with a sentence holding a topic stem, same gates, no model words. 0 survivors + under 2 fill quotes stays the none path.
      const done = completePicks(first.picks, ordered, { topic });
      const resolved = { picks: done.picks, dropped: first.dropped };
      if (!resolved.picks.length) {
        record('none', 'none', rawPicks.length, 0);
        logCounts({ kind: 'none', engine: engineId, via, path: 'none', picksBefore: rawPicks.length, picksAfter: 0, reason: parsed.ok ? 'no-valid-pick' : parsed.reason, gates: resolved.dropped });
        return respond('none', shapeResponse({ ok: true, kind: 'none', reply: `${PERSONA.copy.notCovered} ${contactLine()}`, contact: PERSONA.contactEmail }), engineHeader);
      }
      const ans = assembleAnswer(resolved.picks, absentAuthor(v.message, activeIndex));
      const dropped = Object.values(resolved.dropped).reduce((a, b) => a + b, 0);
      logCounts({ kind: 'notes', engine: engineId, via, path: via, picksBefore: rawPicks.length, picksAfter: resolved.picks.length, filled: done.filled, picks: resolved.picks.length, books: ans.books, words: ans.words, dropped, gates: resolved.dropped, meaning: queryVec !== null, ...(parsed.ok ? {} : { parse: parsed.reason }) });
      record('notes', via, rawPicks.length, resolved.picks.length);
      const pickHeader = debugOn ? { 'x-zp-picks': `${via}:${resolved.picks.length}` } : {};
      return respond('notes', shapeResponse({
        ok: true,
        kind: 'notes',
        reply: clipMarkdown(ans.reply, limits.maxReplyChars),
        sources: ans.cited.map((h) => ({ id: h.id, book: h.title, author: h.author })),
        cards: ans.cards,   // one card per picked book, holding only the picked notes' text (nothing of an unpicked note leaves the server)
      }), { ...engineHeader, ...pickHeader });
    } catch (_) {
      // Fail closed: a calm message and the contact. The error object is deliberately not inspected or shown.
      logCounts({ kind: 'error' });
      return unavailable({});
    }
  };
}

const HANDLE = createHandler();

export async function onRequestPost(context) {
  return HANDLE(context.request, context.env, context.waitUntil ? (p) => context.waitUntil(p) : null);
}

function methodNotAllowed() {
  return respond('invalid', shapeResponse({ ok: false, kind: 'invalid', reply: PERSONA.copy.methodNotAllowed }), { allow: CHAT_API.method }, 405);
}

export const onRequest = methodNotAllowed;
export const onRequestGet = methodNotAllowed;
export const onRequestPut = methodNotAllowed;
export const onRequestPatch = methodNotAllowed;
export const onRequestDelete = methodNotAllowed;
export const onRequestHead = methodNotAllowed;
export const onRequestOptions = methodNotAllowed;
