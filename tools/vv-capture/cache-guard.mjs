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
