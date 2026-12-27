// shared/zp-notebooks.js — the ONE owner of the scanned-notebook schema: KV keys, limits, validation and index edits (Blake t1311u).
// Pure and import-free: Pages Functions, the browser view / scanner and Node checks share these rules. No DOM, no KV calls.
//   nb:index                       compact JSON { version, updatedAt, notebooks: [{ id, title, subtitle, coverPageId, createdAt, updatedAt, pages: [...] }] }
//   nb:page:<notebookId>:<pageId>  one page scan as raw image bytes, metadata { contentType }. A page's bytes never change after it is saved.
// 'version' counts index writes. A writer sends the last version it saw as baseVersion, so the server can tell a stale KV read from a current one.
export const NOTEBOOK_INDEX_KEY = 'nb:index';
export const NOTEBOOK_PAGE_PREFIX = 'nb:page:';
export const NOTEBOOK_MIMES = Object.freeze(['image/jpeg', 'image/webp', 'image/png']);
export const NOTEBOOK_LIMITS = Object.freeze({
  titleChars: 120, subtitleChars: 160, labelChars: 80,
  notebooks: 200, pagesPerNotebook: 500, edgePx: 8000,
  pageBytes: 4 * 1024 * 1024,
  bodyBytes: Math.ceil(4 * 1024 * 1024 * 4 / 3) + 4096, // one base64 page plus its small JSON envelope
});

const ID = /^[a-z0-9]{8,32}$/;
export const isNotebookId = (value) => typeof value === 'string' && ID.test(value);
export const notebookPagesPrefix = (notebookId) => {
  if (!isNotebookId(notebookId)) throw notebookError(400);
  return NOTEBOOK_PAGE_PREFIX + notebookId + ':';
};
export const notebookPageKey = (notebookId, pageId) => {
  if (!isNotebookId(pageId)) throw notebookError(400);
  return notebookPagesPrefix(notebookId) + pageId;
};

export function notebookError(status) {
  const error = new Error('notebook ' + status);
  error.status = status;
  return error;
}

export function newNotebookId(random = globalThis.crypto) {
  return [...random.getRandomValues(new Uint8Array(12))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** One line of plain text: control and direction-override characters out, whitespace collapsed. Markup stays literal text. */
export function cleanNotebookText(value, maxChars, { required = false } = {}) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') throw notebookError(400);
  const text = value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  if (text.length > maxChars || (required && !text)) throw notebookError(400);
  return text;
}

export function escapeNotebookText(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const pageCountLabel = (count) => count + (count === 1 ? ' page' : ' pages');

/** The type the bytes really are, or '' when they are not one of the allowed images. */
export function sniffNotebookImage(bytes) {
  const at = (offset, ...values) => values.every((value, i) => bytes[offset + i] === value);
  if (!bytes || bytes.length < 12) return '';
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  return '';
}

const stamp = (value) => (typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : '');
const edge = (value) => (Number.isInteger(value) && value > 0 && value <= NOTEBOOK_LIMITS.edgePx ? value : 0);
const clip = (value, max) => { try { return cleanNotebookText(String(value ?? '').slice(0, max), max); } catch { return ''; } };

function normalizePage(page) {
  if (!page || !isNotebookId(page.id) || !NOTEBOOK_MIMES.includes(page.mime)) return null;
  return { id: page.id, label: clip(page.label, NOTEBOOK_LIMITS.labelChars), width: edge(page.width), height: edge(page.height), mime: page.mime,
    bytes: Number.isInteger(page.bytes) && page.bytes > 0 ? page.bytes : 0, createdAt: stamp(page.createdAt) };
}

/** Stored JSON -> a safe index. Malformed rows are skipped; a missing cover falls back to the first page. */
export function normalizeNotebookIndex(raw) {
  const notebooks = [];
  const seen = new Set();
  for (const item of raw && Array.isArray(raw.notebooks) ? raw.notebooks : []) {
    if (!item || !isNotebookId(item.id) || seen.has(item.id)) continue;
    const title = clip(item.title, NOTEBOOK_LIMITS.titleChars);
    if (!title) continue;
    seen.add(item.id);
    const pageIds = new Set();
    const pages = (Array.isArray(item.pages) ? item.pages : []).map(normalizePage).filter((page) => page && !pageIds.has(page.id) && pageIds.add(page.id));
    notebooks.push({ id: item.id, title, subtitle: clip(item.subtitle, NOTEBOOK_LIMITS.subtitleChars),
      coverPageId: pageIds.has(item.coverPageId) ? item.coverPageId : pages.length ? pages[0].id : '',
      createdAt: stamp(item.createdAt), updatedAt: stamp(item.updatedAt), pages });
  }
  return { version: raw && Number.isInteger(raw.version) && raw.version > 0 ? raw.version : 0, updatedAt: stamp(raw && raw.updatedAt), notebooks };
}

/**
 * Apply one master action to an index without changing the input. page (add-page only) = { mime, bytes } measured by the server.
 * Returns { index, notebookId, pageId, changed, removedPages: [pageId], removedNotebook }. Throws notebookError(400 | 404 | 413).
 * Creates carry a caller-made id, so a retry after a lost reply finds the finished work and changes nothing.
 */
export function editNotebookIndex(current, input, { now = new Date().toISOString(), page = null } = {}) {
  const index = normalizeNotebookIndex(current);
  const result = { index, notebookId: '', pageId: '', changed: true, removedPages: [], removedNotebook: false };
  const same = () => ({ ...result, changed: false });
  const L = NOTEBOOK_LIMITS;
  const finish = (notebook) => {
    if (notebook) notebook.updatedAt = now;
    index.version += 1;
    index.updatedAt = now;
    return result;
  };
  if (!input || typeof input !== 'object') throw notebookError(400);

  if (input.action === 'create-notebook') {
    const id = input.notebookId === undefined ? newNotebookId() : input.notebookId;
    if (!isNotebookId(id)) throw notebookError(400);
    result.notebookId = id;
    if (index.notebooks.some((notebook) => notebook.id === id)) return same();
    if (index.notebooks.length >= L.notebooks) throw notebookError(413);
    const notebook = { id, title: cleanNotebookText(input.title, L.titleChars, { required: true }), subtitle: cleanNotebookText(input.subtitle, L.subtitleChars),
      coverPageId: '', createdAt: now, updatedAt: now, pages: [] };
    index.notebooks.unshift(notebook);
    return finish(notebook);
  }

  if (!isNotebookId(input.notebookId)) throw notebookError(400);
  const notebook = index.notebooks.find((item) => item.id === input.notebookId);
  if (!notebook) throw notebookError(404);
  result.notebookId = notebook.id;

  if (input.action === 'update-notebook') {
    if (input.title !== undefined) notebook.title = cleanNotebookText(input.title, L.titleChars, { required: true });
    if (input.subtitle !== undefined) notebook.subtitle = cleanNotebookText(input.subtitle, L.subtitleChars);
    if (input.coverPageId !== undefined) {
      if (!notebook.pages.some((item) => item.id === input.coverPageId)) throw notebookError(400);
      notebook.coverPageId = input.coverPageId;
    }
    return finish(notebook);
  }
  if (input.action === 'delete-notebook') {
    index.notebooks.splice(index.notebooks.indexOf(notebook), 1);
    result.removedNotebook = true;
    result.removedPages = notebook.pages.map((item) => item.id);
    return finish(null);
  }
  if (input.action === 'add-page') {
    const id = input.pageId === undefined ? newNotebookId() : input.pageId;
    if (!isNotebookId(id) || !page) throw notebookError(400);
    result.pageId = id;
    if (notebook.pages.some((item) => item.id === id)) return same();
    if (notebook.pages.length >= L.pagesPerNotebook) throw notebookError(413);
    const width = edge(input.width), height = edge(input.height);
    if (!width || !height || !NOTEBOOK_MIMES.includes(page.mime)) throw notebookError(400);
    notebook.pages.push({ id, label: cleanNotebookText(input.label, L.labelChars), width, height, mime: page.mime, bytes: page.bytes, createdAt: now });
    if (!notebook.coverPageId) notebook.coverPageId = id;
    return finish(notebook);
  }

  if (!isNotebookId(input.pageId)) throw notebookError(400);
  const from = notebook.pages.findIndex((item) => item.id === input.pageId);
  if (from < 0) throw notebookError(404);
  result.pageId = input.pageId;
  if (input.action === 'update-page') {
    notebook.pages[from].label = cleanNotebookText(input.label, L.labelChars);
    return finish(notebook);
  }
  if (input.action === 'reorder-page') {
    const wanted = input.direction === 'up' ? from - 1 : input.direction === 'down' ? from + 1 : input.toIndex;
    if (!Number.isInteger(wanted)) throw notebookError(400);
    const to = Math.max(0, Math.min(notebook.pages.length - 1, wanted));
    if (to === from) return same();
    notebook.pages.splice(to, 0, notebook.pages.splice(from, 1)[0]);
    return finish(notebook);
  }
  if (input.action === 'delete-page') {
    notebook.pages.splice(from, 1);
    if (notebook.coverPageId === input.pageId) notebook.coverPageId = notebook.pages.length ? notebook.pages[0].id : '';
    result.removedPages = [input.pageId];
    return finish(notebook);
  }
  throw notebookError(400);
}
