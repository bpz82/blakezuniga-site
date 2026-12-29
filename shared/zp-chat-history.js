// shared/zp-chat-history.js — saved ZP Ask threads. Pure ESM: no DOM, globals or environment reads.
// The browser and functions/api/zp-chat-history.js share these exact validation, merge and byte-cap rules.
import { RESPONSE_KINDS, TITLE_MAX_WORDS, cleanResponseTitle } from './zp-chat-contract.js';
import { cleanText, LIMITS } from './zp-chat-limits.js';

export const HISTORY_API = Object.freeze({ path: '/api/zp-chat-history' });
export const STORE_KEY = 'zp_chat_threads_v1';
export const LIMITS_H = Object.freeze({ maxThreads: 50, maxBytes: 900000, maxTurnsPerThread: 60 });

const MAX_TOMBSTONES = LIMITS_H.maxThreads;
const OWNER_RE = /^[0-9a-f]{16}$/;
const EMPTY = () => ({ v: 1, threads: [], deleted: [] });
const validTime = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const validId = (id) => typeof id === 'string' && !!id.trim() && id.trim().length <= 128 && !/[\u0000-\u001f\u007f]/.test(id);

export const QUOTE_ANALYSIS_STEM = 'What does this quote mean, and how does it connect to a few other quotes in these notes?';

// Feed quote -> one bounded Ask question. cleanText is the server's own normalization, so its 500-character decision is the same one.
export function buildQuoteAnalysisQuestion({ quote, book, author } = {}) {
  const text = cleanText(quote ?? '');
  const source = [cleanText(book ?? ''), cleanText(author ?? '')].filter(Boolean).join(', ');
  const suffix = source ? ` — ${source}` : '';
  const compose = (q) => cleanText(`${QUOTE_ANALYSIS_STEM} "${q}"${suffix}`);
  const full = compose(text);
  if (full.length <= LIMITS.maxMessageChars) return full;
  const room = LIMITS.maxMessageChars - compose('').length - 1; // one character for the ellipsis
  if (room < 1) return buildQuoteAnalysisQuestion({ quote: text }); // a pathological source may not crowd out the whole quote
  const head = text.slice(0, room + 1);
  const boundary = head.lastIndexOf(' ');
  const clipped = (boundary > 0 ? head.slice(0, boundary) : '').trimEnd();
  return compose(`${clipped}…`);
}

function quoteAnalysisLabelSource(raw) {
  const prefix = QUOTE_ANALYSIS_STEM + ' "';
  if (!raw.startsWith(prefix)) return null;
  const rest = raw.slice(prefix.length);
  const close = rest.lastIndexOf('"');
  if (close < 0) return null;
  return rest.slice(0, close).trim() || rest.slice(close + 1).replace(/^\s*—\s*/, '').trim() || null;
}

// A short, readable title; never markup, never an empty label, never more than five words.
function formatQuestionLabel(q, maxWords, withEllipsis) {
  try {
    const raw = String(q ?? '').trim();
    let s = (quoteAnalysisLabelSource(raw) || raw)
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<[^>]*>/g, ' ')
      .replace(/[\[\]`*_~>#]/g, ' ')
      .replace(/["'“”‘’«»„‟]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    s = s.replace(/^Core idea\s*:\s*/i, '').replace(/[\s?.!…]+$/g, '').trim();
    if (!s) return 'Conversation';
    const words = s.split(' ');
    const cut = words.length > maxWords;
    s = words.slice(0, maxWords).join(' ') + (cut && withEllipsis ? '…' : '');
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Conversation';
  } catch (_) {
    return 'Conversation';
  }
}

const legacyLabelFromQuestion = (q) => formatQuestionLabel(q, 8, true);
export function labelFromQuestion(q) { return formatQuestionLabel(q, TITLE_MAX_WORDS, false); }

// Cards remain JSON data here. zp-chat-ui.js runs its existing shapeCards() again before rendering them.
function cloneCards(value) {
  if (!Array.isArray(value)) return [];
  try {
    const copy = JSON.parse(JSON.stringify(value.slice(0, 24)));
    return Array.isArray(copy) ? copy : [];
  } catch (_) {
    return [];
  }
}

function cleanTurn(turn) {
  if (!turn || typeof turn !== 'object' || typeof turn.q !== 'string' || !turn.q.trim()) return null;
  const a = turn.a;
  if (!a || typeof a !== 'object' || !RESPONSE_KINDS.includes(a.kind) || typeof a.reply !== 'string' || !a.reply.trim()) return null;
  return {
    q: turn.q.trim(),
    a: {
      kind: a.kind,
      reply: a.reply,
      sourcesLine: typeof a.sourcesLine === 'string' ? a.sourcesLine : '',
      cards: cloneCards(a.cards),
      contact: typeof a.contact === 'string' ? a.contact : null,
      failed: a.failed === true,
    },
  };
}

function cleanThread(raw) {
  if (!raw || typeof raw !== 'object' || !validId(raw.id)) return null;
  const createdValid = validTime(raw.createdAt), updatedValid = validTime(raw.updatedAt);
  if (!createdValid && !updatedValid) return null;
  const createdAt = createdValid ? raw.createdAt : raw.updatedAt;
  let updatedAt = updatedValid ? raw.updatedAt : createdAt;
  if (updatedAt < createdAt) updatedAt = createdAt;
  const turns = (Array.isArray(raw.turns) ? raw.turns : []).map(cleanTurn).filter(Boolean).slice(-LIMITS_H.maxTurnsPerThread);
  if (!turns.length) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 200) : '';
  const firstQuestion = turns[0].q;
  const modelTitle = title && title !== 'New chat' && title !== legacyLabelFromQuestion(firstQuestion) && title.split(/\s+/).length <= TITLE_MAX_WORDS
    ? cleanResponseTitle(title)
    : '';
  return {
    id: raw.id.trim(),
    title: modelTitle || labelFromQuestion(firstQuestion),
    createdAt,
    updatedAt,
    turns,
  };
}

function cleanDeleted(raw) {
  if (!raw || typeof raw !== 'object' || !validId(raw.id) || !validTime(raw.deletedAt)) return null;
  return { id: raw.id.trim(), deletedAt: raw.deletedAt };
}

const byNewest = (key) => (a, b) => b[key] - a[key] || String(a.id).localeCompare(String(b.id));
const byteLength = (value) => new TextEncoder().encode(JSON.stringify(value)).length;

// Accept only the v1 envelope, repair what can be repaired, and return a bounded JSON-safe copy.
export function normalizeStore(obj) {
  try {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || obj.v !== 1) return EMPTY();
    const threadsById = new Map();
    for (const raw of Array.isArray(obj.threads) ? obj.threads : []) {
      const t = cleanThread(raw);
      if (!t) continue;
      const old = threadsById.get(t.id);
      if (!old || t.updatedAt >= old.updatedAt) threadsById.set(t.id, t);
    }
    const deletedById = new Map();
    for (const raw of Array.isArray(obj.deleted) ? obj.deleted : []) {
      const d = cleanDeleted(raw);
      if (!d) continue;
      const old = deletedById.get(d.id);
      if (!old || d.deletedAt >= old.deletedAt) deletedById.set(d.id, d);
    }
    const out = {
      v: 1,
      threads: [...threadsById.values()].sort(byNewest('updatedAt')).slice(0, LIMITS_H.maxThreads),
      deleted: [...deletedById.values()].sort(byNewest('deletedAt')).slice(0, MAX_TOMBSTONES),
    };
    // The newest threads win both caps. Tombstones are capped too, so an empty store still fits.
    while (out.threads.length && byteLength(out) > LIMITS_H.maxBytes) out.threads.pop();
    while (out.deleted.length && byteLength(out) > LIMITS_H.maxBytes) out.deleted.pop();
    return out;
  } catch (_) {
    return EMPTY();
  }
}

// Three-way-safe last-writer-wins merge. A deletion wins a tie; only a strictly newer edit revives a thread.
export function mergeStores(a, b) {
  const left = normalizeStore(a), right = normalizeStore(b);
  const threads = new Map();
  for (const t of [...left.threads, ...right.threads]) {
    const old = threads.get(t.id);
    if (!old || t.updatedAt >= old.updatedAt) threads.set(t.id, t);
  }
  const deleted = new Map();
  for (const d of [...left.deleted, ...right.deleted]) {
    const old = deleted.get(d.id);
    if (!old || d.deletedAt >= old.deletedAt) deleted.set(d.id, d);
  }
  for (const [id, d] of deleted) {
    const t = threads.get(id);
    if (t && t.updatedAt <= d.deletedAt) threads.delete(id);
  }
  return normalizeStore({ v: 1, threads: [...threads.values()], deleted: [...deleted.values()] });
}

const scopedKey = (owner) => OWNER_RE.test(owner || '') ? STORE_KEY + ':' + owner : '';

// One-way cleanup: the legacy value is never read, parsed, merged or returned.
export function removeLegacyLocal(storage) {
  try {
    if (!storage || typeof storage.removeItem !== 'function') return false;
    storage.removeItem(STORE_KEY);
    return true;
  } catch (_) {
    return false;
  }
}

export function loadLocal(storage, owner) {
  try {
    const key = scopedKey(owner);
    if (!key || !storage || typeof storage.getItem !== 'function') return EMPTY();
    const raw = storage.getItem(key);
    return raw ? normalizeStore(JSON.parse(raw)) : EMPTY();
  } catch (_) {
    return EMPTY();
  }
}

export function saveLocal(storage, store, owner) {
  try {
    const key = scopedKey(owner);
    if (!key || !storage || typeof storage.setItem !== 'function') return false;
    storage.setItem(key, JSON.stringify(normalizeStore(store)));
    return true;
  } catch (_) {
    return false;
  }
}

async function readRemote(response) {
  if (!response || response.status !== 200) return null;
  const body = JSON.parse(await response.text());
  return body && body.ok === true && OWNER_RE.test(body.owner || '') && body.store && typeof body.store === 'object' && !Array.isArray(body.store)
    ? { store: normalizeStore(body.store), owner: body.owner }
    : null;
}

export async function fetchRemote(fetchImpl) {
  try {
    if (typeof fetchImpl !== 'function') return null;
    const response = await fetchImpl(HISTORY_API.path, { method: 'GET', headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store' });
    return await readRemote(response);
  } catch (_) {
    return null;
  }
}

export async function pushRemote(fetchImpl, store) {
  try {
    if (typeof fetchImpl !== 'function') return null;
    const response = await fetchImpl(HISTORY_API.path, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ store: normalizeStore(store) }),
      credentials: 'same-origin',
      cache: 'no-store',
    });
    return await readRemote(response);
  } catch (_) {
    return null;
  }
}
