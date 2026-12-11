// tools/vv-capture/cache-guard.mjs : pure helpers that decide whether an embedding cache may supply rows to a build (t976u round 6). No sharp, no model, no fs.
// Lives once here; build-index.mjs calls it for the seed cache AND the output dir's own cache.
export const baseId = (key) => String(key).split('#')[0];   // rows are keyed <id>, <id>#v1, <id>#glare ...

/** The cache's sibling vv-index.json must PRESENT model + dim, equal to this build's model and the cache's vector width. Missing metadata or fields = refuse. */
export function checkCacheMeta(meta, { model, width, where }) {
  if (!meta || typeof meta !== 'object') throw new Error('refusing: ' + where + ' has no vv-index.json (cannot tell which model made its vectors)');
  if (typeof meta.model !== 'string' || !meta.model) throw new Error('refusing: ' + where + ' vv-index.json has no model field');
  if (!Number.isInteger(meta.dim) || meta.dim <= 0) throw new Error('refusing: ' + where + ' vv-index.json has no dim field');
  if (meta.model !== model) throw new Error('refusing: ' + where + ' is model ' + meta.model + ', this build is ' + model);
  if (meta.dim !== width) throw new Error('refusing: ' + where + ' declares dim ' + meta.dim + ' but its vectors are ' + width + ' wide');
}

/** id -> artSha256 for a cache: the sidecar if present, else derived from the sibling index entries (no embedding). Returns {map, legacy} or throws. */
export function cacheArtHashes({ sidecar, meta, where, allowUnverified = false }) {
  if (sidecar && typeof sidecar === 'object') return { map: new Map(Object.entries(sidecar)), legacy: false, unverified: false };
  const ents = meta && Array.isArray(meta.entries) ? meta.entries.filter((e) => e && e.id && e.artSha256) : [];
  if (ents.length) return { map: new Map(ents.map((e) => [e.id, e.artSha256])), legacy: true, unverified: false };
  if (allowUnverified) return { map: new Map(), legacy: true, unverified: true };
  throw new Error('refusing: ' + where + ' has no emb-cache.art.json and its vv-index.json carries no artSha256 entries, so its artwork cannot be verified (pass --trust-legacy-cache to reuse it unverified)');
}

/** rows: Map key -> Float32Array. Keeps a row only when the width is `width` and its base id's recorded artSha256 equals the catalog item's current one. Returns {kept: Map, stale: [ids], dropped: n}. */
export function reuseRows(rows, { items, hashes, unverified = false, width }) {
  const cur = new Map(items.map((it) => [it.id, it.artSha256])), kept = new Map(), stale = new Set(); let dropped = 0;
  for (const [k, v] of rows) {
    if (v.length !== width) throw new Error('refusing: cached row ' + k + ' is ' + v.length + ' wide, expected ' + width);
    const id = baseId(k), now = cur.get(id), was = hashes.get(id);
    const ok = now !== undefined && (unverified || (was !== undefined && was === now));
    if (ok) kept.set(k, v); else { dropped++; if (now !== undefined) stale.add(id); }
  }
  return { kept, stale: [...stale], dropped };
}

/** Before anything is mixed or written: freshly embedded rows must be as wide as the reused rows. */
export function checkWidth(reusedWidth, newWidth) {
  if (reusedWidth && newWidth && reusedWidth !== newWidth) throw new Error('refusing: reused rows are ' + reusedWidth + ' wide but the embedder makes ' + newWidth + ' wide vectors; nothing written');
}

/** id -> artSha256 sidecar for the rows in `keys`, taken from the catalog items. */
export const artSidecar = (keys, items) => { const cur = new Map(items.map((it) => [it.id, it.artSha256])), o = {}; for (const k of keys) { const id = baseId(k); if (cur.get(id) !== undefined) o[id] = cur.get(id); } return o; };

/** Width of a cache's vector file: bytes must be a multiple of 4 and exactly ids x width x 4 for an integer width. Throws before any Float32Array view is built. */
export function binWidth(byteLength, nIds, where = 'cache') {
  if (!nIds) { if (byteLength > 0) throw new Error('refusing: ' + where + ' has a ' + byteLength + ' byte vector file but zero ids (corrupt cache)'); return 0; }
  if (byteLength % 4 !== 0) throw new Error('refusing: ' + where + ' vector file is ' + byteLength + ' bytes, not a multiple of 4');
  const w = byteLength / 4 / nIds;
  if (!Number.isInteger(w) || w <= 0) throw new Error('refusing: ' + where + ' vector file (' + byteLength + ' bytes) is not ' + nIds + ' whole rows');
  return w;
}

/**
 * The embed step, pure (the embedder and image loaders are injected). `cache` (Map key -> Float32Array) holds the reused rows, `width` is their width (0 = none).
 * EVERY returned batch (including the extra-crop batch) is validated against the retained width (or, with no reused rows, the first batch's width) BEFORE any row is inserted into `cache`:
 * the real embedder's dim is 0 until its first call, so a width mismatch is only visible in the returned vectors. New rows are staged and committed to `cache` only when all batches passed,
 * so a refusal leaves `cache` untouched and the caller (which writes only after this returns) writes nothing. Returns the width.
 */
export async function embedMissing({ cache, width = 0, need, extraNeed = [], embed, keyOf, extraKey, imageOf, extraImageOf, chunk = 16, onProgress }) {
  const staged = new Map(); let w = width;
  const take = (vs, n, keys) => {
    if (!vs || typeof vs.length !== 'number') throw new Error('refusing: the embedder returned no vectors');
    if (vs.length !== n) throw new Error('refusing: the embedder returned ' + vs.length + ' vectors for ' + n + ' images; nothing written');
    for (const v of vs) { if (!v || !v.length) throw new Error('refusing: the embedder returned an empty vector; nothing written'); if (!w) w = v.length; if (v.length !== w) throw new Error('refusing: the embedder returned a ' + v.length + ' wide vector but the cache is ' + w + ' wide; nothing written'); }
    keys.forEach((k, i) => staged.set(k, vs[i]));
  };
  for (let i = 0; i < need.length; i += chunk) {
    const c = need.slice(i, i + chunk); take(await embed(await Promise.all(c.map(([it, v]) => imageOf(it, v)))), c.length, c.map(([it, v]) => keyOf(it, v)));
    if (onProgress) onProgress(i + c.length, need.length);
  }
  if (extraNeed.length) take(await embed(await Promise.all(extraNeed.map((it) => extraImageOf(it)))), extraNeed.length, extraNeed.map((it) => extraKey(it)));
  for (const [k, v] of staged) cache.set(k, v);
  return w;
}
