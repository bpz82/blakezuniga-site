// shared/vault-capture/index.js : the reference index of catalog-artwork descriptors (t947u). Pure: serialise, parse, search. No I/O.
// File pair the browser loads lazily: vv-index.json (metadata, one row per catalog album) + vv-index.bin (int8 rows with a float32 scale each).
// Each album carries `views` consecutive rows (view 0 = the clean catalog artwork, later views = the SAME artwork degraded like a phone photo: soft, dim, warm).
// Each row holds TWO descriptors: a neural embedding (dim) and a small colour thumbnail (thumbDim). Search fuses them and takes the best view per album.
// Built ONLY from catalog artwork (Deezer / Apple iTunes 600x600 / Cover Art Archive). The repo's own apps/vinyl-vault/covers are the test queries and are never indexed.

export const INDEX_VERSION = 2;
export const FUSION_DEFAULT = Object.freeze({ wThumb: 0.5 });

function packRows(vecs, dim, bin, base, scaleBase) {
  const dv = new DataView(bin.buffer);
  vecs.forEach((vec, i) => {
    let m = 0; for (let k = 0; k < dim; k++) m = Math.max(m, Math.abs(vec[k]));
    const scale = m / 127 || 1; dv.setFloat32(scaleBase + i * 4, scale, true);
    for (let k = 0; k < dim; k++) bin[base + i * dim + k] = (Math.round(vec[k] / scale) + 256) & 255;   // two's-complement int8
  });
}
function unpackRows(u8, n, dim, base, scaleBase) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = new Float32Array(n * dim);
  for (let i = 0; i < n; i++) {
    const scale = dv.getFloat32(scaleBase + i * 4, true); let s = 0;
    for (let k = 0; k < dim; k++) { let q = u8[base + i * dim + k]; if (q > 127) q -= 256; const v = q * scale; out[i * dim + k] = v; s += v * v; }
    s = Math.sqrt(s) || 1; for (let k = 0; k < dim; k++) out[i * dim + k] /= s;
  }
  return out;
}

/** albums: [{meta, views: [{vec Float32Array(dim), thumb Float32Array(thumbDim)}, ...]}] (same view count for all) -> {metaJson, bin ArrayBuffer}. */
export function serializeIndex(albums, { model, dim, thumbDim, extra = {} }) {
  const V = albums[0].views.length, flat = albums.flatMap((a) => a.views), n = flat.length, bin = new Uint8Array(n * 8 + n * dim + n * thumbDim);
  packRows(flat.map((r) => r.vec), dim, bin, n * 8, 0);
  packRows(flat.map((r) => r.thumb), thumbDim, bin, n * 8 + n * dim, n * 4);
  return { metaJson: { version: INDEX_VERSION, model, dim, thumbDim, views: V, count: albums.length, ...extra, entries: albums.map((a) => a.meta) }, bin: bin.buffer };
}

/** -> {entries, dim, thumbDim, views, count, vecs, thumbs, mean}. vecs are mean-centred (removes "hub" albums) and unit-normed when center=true. */
export function parseIndex(metaJson, bin, { center = true } = {}) {
  const { dim, thumbDim, entries, count } = metaJson, V = metaJson.views || 1; if (!entries || entries.length !== count) throw new Error('index meta/count mismatch');
  const n = count * V, u8 = new Uint8Array(bin); if (u8.length !== n * 8 + n * dim + n * thumbDim) throw new Error('index bin size mismatch');
  const vecs = unpackRows(u8, n, dim, n * 8, 0), thumbs = unpackRows(u8, n, thumbDim, n * 8 + n * dim, n * 4);
  let mean = null;
  if (center) {
    mean = new Float32Array(dim); for (let i = 0; i < n; i += V) for (let k = 0; k < dim; k++) mean[k] += vecs[i * dim + k] / count;   // mean of the clean views
    for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < dim; k++) { const v = vecs[i * dim + k] - mean[k]; vecs[i * dim + k] = v; s += v * v; } s = Math.sqrt(s) || 1; for (let k = 0; k < dim; k++) vecs[i * dim + k] /= s; }
  }
  return { version: metaJson.version, model: metaJson.model, dim, thumbDim, views: V, count, entries, vecs, thumbs, mean, viewNames: metaJson.viewNames || null };   // viewNames (t976u r5): lets the scoring tools refuse a PRODUCTION index that holds owner real crops
}

function centre(index, vec) { if (!index.mean) return vec; const c = new Float32Array(index.dim); let n = 0; for (let d = 0; d < index.dim; d++) { c[d] = vec[d] - index.mean[d]; n += c[d] * c[d]; } n = Math.sqrt(n) || 1; for (let d = 0; d < index.dim; d++) c[d] /= n; return c; }

// best row per album, then top-k albums. rowScores: Float32Array(count*views). Returns [{i (album), row (winning row), score}] best first.
// views (t976u): optional list of view indices to consider (null = all). Lets one index file hold several photo-like views and the caller choose which are searched.
function topAlbums(rowScores, V, k, views = null) {
  const best = [], fv = views ? views.filter((v) => Number.isInteger(v) && v >= 0 && v < V) : [], vs = fv.length ? fv : null;   // t976u r5 review: only INTEGER view ids (a fractional id would read a row that does not exist)
  for (let a = 0, N = rowScores.length / V; a < N; a++) {
    let row = a * V + (vs ? vs[0] : 0), s = rowScores[row]; for (let v = vs ? 0 : 1; v < (vs ? vs.length : V); v++) { const r = a * V + (vs ? vs[v] : v); if (rowScores[r] > s) { s = rowScores[r]; row = r; } }
    if (best.length < k || s > best[best.length - 1].score) { best.push({ i: a, row, score: s }); best.sort((x, y) => y.score - x.score); if (best.length > k) best.pop(); }
  }
  return best;
}

const viewOn = (views, V) => { const fv = views ? views.filter((v) => Number.isInteger(v) && v >= 0 && v < V) : []; if (!fv.length) return null; const on = new Uint8Array(V); for (const v of fv) on[v] = 1; return on; };   // same validity rule as topAlbums

/** Thumbnail-only top-k (cheap; no model). Returns [{i, score}]. */
export function searchThumb(index, thumb, k = 5, { views = null } = {}) {
  const { thumbDim, thumbs } = index, V = index.views, rows = index.count * V, s = new Float32Array(rows), on = viewOn(views, V);
  for (let r = 0; r < rows; r++) { if (on && !on[r % V]) continue; let u = 0; const o = r * thumbDim; for (let d = 0; d < thumbDim; d++) u += thumbs[o + d] * thumb[d]; s[r] = u; }
  return topAlbums(s, V, k, views);
}

/** Fused top-k: embedding cosine (centred) + wThumb * thumbnail cosine, best view per album. Returns [{i, score, sEmb, sThumb}]. */
export function searchIndex(index, q, k = 5, { wThumb = FUSION_DEFAULT.wThumb, views = null } = {}) {
  const { dim, thumbDim, vecs, thumbs } = index, V = index.views, rows = index.count * V, vec = centre(index, q.vec), s = new Float32Array(rows), se = new Float32Array(rows), st = new Float32Array(rows), on = viewOn(views, V);
  for (let r = 0; r < rows; r++) {
    if (on && !on[r % V]) continue;   // t976u r6: rows of views that are not searched are never read (topAlbums only looks at the masked views): same result, fewer dot products
    let a = 0, o = r * dim; for (let d = 0; d < dim; d++) a += vecs[o + d] * vec[d];
    let u = 0; o = r * thumbDim; for (let d = 0; d < thumbDim; d++) u += thumbs[o + d] * q.thumb[d];
    se[r] = a; st[r] = u; s[r] = a + wThumb * u;
  }
  return topAlbums(s, V, k, views).map((t) => ({ i: t.i, score: t.score, sEmb: se[t.row], sThumb: st[t.row] }));
}

/** t976u (production only): add ONE view to every album = that album's extra view if `extra` (Map album id -> {vec, thumb}) has one, else a repeat of its view 0 (a repeat never changes a
 * search: best view per album). Pure; build-index.mjs --extra-views and checks/t976u-recognizer-r5.mjs both use it. The extra views are real crops of the owner's own sleeves: never score with them. */
export function addExtraViews(albums, extra) { return albums.map((a) => ({ ...a, views: [...a.views, extra.get(a.meta.id) || a.views[0]] })); }
