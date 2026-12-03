// shared/zp-chat-embed.js (t737u) — embeddings for the ZP notes chat: config, query embedding, packed int8 vectors, cosine.
// SINGLE OWNER of: EMBED (model, dims, binding, batch, timeouts, vector file format, price constant, bundle size guard),
// EMBED_API (the deploy-time embed endpoint wire: path, token header, token env NAME, caps), the vector binary format,
// embedQuery, the Workers AI output reader, pack/unpack, cosine, top-k, the deterministic fake embedder (tests and
// --offline-fake). Pure + dependency-free; the only I/O is env.AI.run inside embedQuery / embedTexts.
//
// POP OUT: EMBED.enabled = false -> the chat never embeds and answers with BM25 only (shared/zp-chat-retrieval.js).
// SMALLER MODEL: set model '@cf/baai/bge-small-en-v1.5' and dims 384 (nothing else changes; re-run the deploy tool).
//
// Workers AI bge input/output (developers.cloudflare.com/workers-ai/models/bge-base-en-v1.5/):
//   input  { text: string | string[] }        output { shape: [n, dims], data: [[...dims], ...], pooling? }
//
// VECTOR FILE FORMAT (version 1, little-endian). Written by tools/zp-chat-deploy-data.mjs, never committed:
//   offset 0  4 bytes  magic 'ZPV1'
//   offset 4  u16      format version (EMBED.formatVersion)
//   offset 6  u16      dims
//   offset 8  u32      count (vectors; equals the index passages, same order)
//   offset 12 u32      idsHash: FNV-1a 32 over the passage ids joined by '\n' (vectors must match THIS index)
//   offset 16 count records, each: f32 scale, then dims x int8 (symmetric: value = int8 * scale)
// Vectors are L2-normalized BEFORE quantization; unpack computes each dequantized norm so cosine stays exact-ish.
// The function imports the vectors as a generated JS module (zp-chat-data/notes-vectors.js: export default '<base64>'),
// because Node (the checks) cannot import a .bin; wrangler would also accept the .bin as a Data module (tested t737u).

export const EMBED = Object.freeze({
  enabled: true,
  model: '@cf/baai/bge-base-en-v1.5',
  dims: 768,
  binding: 'AI',                    // env.AI (Workers AI binding; no key)
  batch: 50,                        // texts per embed request (deploy tool and the embed endpoint cap)
  maxTextChars: 2000,               // each text sent to the model is at most this long
  queryTimeoutMs: 1500,             // the chat never waits longer than this for the question's embedding
  quant: 'int8',
  formatVersion: 1,
  vectorFile: 'notes-vectors.bin',  // private artifact (zp-chat-data/), packed by the deploy tool
  vectorModule: 'notes-vectors.js', // generated at stage time from the .bin: export default '<base64>'
  // PRICE: neurons per 1M input tokens for EMBED.model, from the official pricing table
  // https://developers.cloudflare.com/workers-ai/platform/pricing/ (bge-base-en-v1.5: $0.067 per M input tokens =
  // 6058 neurons per M input tokens; bge-small-en-v1.5: 1841). t737u could not open the page (no web permission in
  // that job): WEBSITE confirms this row before the first real run; the deploy tool refuses runs over its budget.
  neuronsPerMInputTokens: 6058,
  freeNeuronsPerDay: 10000,         // Workers AI free allocation per day (shared with the chat's own LLM calls)
  defaultBudgetNeurons: 3000,       // deploy tool refuses to start when its estimate is above this (--budget-neurons)
  charsPerToken: 4,                 // token estimate for the budget guard
  bundleGzipMaxBytes: Math.round(2.6 * 1024 * 1024),   // stage verify: gzip -9 of the built worker must stay under this
});

// Deploy-time embed endpoint (functions/api/zp-embed.js). Gated by a secret token; staged only with --with-embed.
export const EMBED_API = Object.freeze({
  path: '/api/zp-embed',
  method: 'POST',
  tokenHeader: 'x-zp-embed-token',
  tokenEnv: 'ZP_EMBED_TOKEN',       // the NAME of the Pages secret; its value is never in code, tests or logs
  maxBodyBytes: 400 * 1024,
});

const MAGIC = 0x3156505a;           // 'ZPV1' read as little-endian u32
const HEADER = 16;

// FNV-1a 32 over the passage ids (order matters). Binds a vector file to one index.
export function idsHash(ids) {
  let h = 0x811c9dc5;
  const s = (ids || []).join('\n');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function normalize(vec) {
  let n = 0;
  for (let i = 0; i < vec.length; i++) n += vec[i] * vec[i];
  const out = new Float32Array(vec.length);
  const inv = n > 0 ? 1 / Math.sqrt(n) : 0;
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] * inv;
  return out;
}

// vectors: array of number arrays (all the same dims). Returns a Uint8Array in the format above.
export function packVectors(vectors, { ids = [], version = EMBED.formatVersion } = {}) {
  const count = vectors.length;
  const dims = count ? vectors[0].length : 0;
  const rec = 4 + dims;
  const buf = new ArrayBuffer(HEADER + count * rec);
  const dv = new DataView(buf);
  dv.setUint32(0, MAGIC, true);
  dv.setUint16(4, version, true);
  dv.setUint16(6, dims, true);
  dv.setUint32(8, count, true);
  dv.setUint32(12, idsHash(ids), true);
  const bytes = new Int8Array(buf);
  for (let k = 0; k < count; k++) {
    if (vectors[k].length !== dims) throw new Error('vector dims differ');
    const v = normalize(vectors[k]);
    let max = 0;
    for (let i = 0; i < dims; i++) max = Math.max(max, Math.abs(v[i]));
    const scale = max > 0 ? max / 127 : 0;
    const off = HEADER + k * rec;
    dv.setFloat32(off, scale, true);
    for (let i = 0; i < dims; i++) bytes[off + 4 + i] = scale > 0 ? Math.max(-127, Math.min(127, Math.round(v[i] / scale))) : 0;
  }
  return new Uint8Array(buf);
}

// bytes: Uint8Array | ArrayBuffer. Returns {version, dims, count, idsHash, data:Int8Array(count*dims), scales, invNorms}
// or null when the header or the length is wrong (never throws).
export function unpackVectors(input) {
  try {
    const u8 = input instanceof Uint8Array ? input : input instanceof ArrayBuffer ? new Uint8Array(input) : null;
    if (!u8 || u8.byteLength < HEADER) return null;
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (dv.getUint32(0, true) !== MAGIC) return null;
    const version = dv.getUint16(4, true);
    const dims = dv.getUint16(6, true);
    const count = dv.getUint32(8, true);
    const hash = dv.getUint32(12, true);
    const rec = 4 + dims;
    if (version !== EMBED.formatVersion || !dims || u8.byteLength !== HEADER + count * rec) return null;
    const data = new Int8Array(count * dims);
    const scales = new Float32Array(count);
    const invNorms = new Float32Array(count);
    const all = new Int8Array(u8.buffer, u8.byteOffset, u8.byteLength);
    for (let k = 0; k < count; k++) {
      const off = HEADER + k * rec;
      const scale = dv.getFloat32(off, true);
      scales[k] = scale;
      let n = 0;
      for (let i = 0; i < dims; i++) {
        const q = all[off + 4 + i];
        data[k * dims + i] = q;
        n += q * q;
      }
      const norm = Math.sqrt(n) * scale;
      invNorms[k] = norm > 0 ? 1 / norm : 0;
    }
    return { version, dims, count, idsHash: hash, data, scales, invNorms };
  } catch (_) {
    return null;
  }
}

// The k-th packed vector, dequantized (Float32Array), or null.
export function vectorAt(packed, k) {
  if (!packed || k < 0 || k >= packed.count) return null;
  const out = new Float32Array(packed.dims);
  for (let i = 0; i < packed.dims; i++) out[i] = packed.data[k * packed.dims + i] * packed.scales[k];
  return out;
}

// Cosine of the query with every packed vector. Returns a Float32Array(count), or null on a dims mismatch.
export function cosineAll(queryVec, packed) {
  if (!packed || !queryVec || queryVec.length !== packed.dims) return null;
  const q = normalize(queryVec);
  const { dims, count, data, scales, invNorms } = packed;
  const out = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    let s = 0;
    const base = k * dims;
    for (let i = 0; i < dims; i++) s += q[i] * data[base + i];
    out[k] = s * scales[k] * invNorms[k];
  }
  return out;
}

// Best k indexes by score, ties by index; only scores >= floor. Returns [{i, score}].
export function topK(scores, k, floor = -Infinity) {
  const out = [];
  if (!scores) return out;
  for (let i = 0; i < scores.length; i++) if (scores[i] >= floor) out.push({ i, score: scores[i] });
  out.sort((a, b) => b.score - a.score || a.i - b.i);
  return out.slice(0, Math.max(0, k));
}

// base64 <-> bytes (atob/btoa exist in Workers and Node >= 16).
export function base64FromBytes(u8) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
  return btoa(s);
}
export function bytesFromBase64(b64) {
  if (typeof b64 !== 'string' || !b64) return null;
  try {
    const s = atob(b64);
    const u8 = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    return u8;
  } catch (_) {
    return null;
  }
}
// The generated module the function imports (zp-chat-data/notes-vectors.js). Empty bytes -> '' (no vectors: BM25 only).
export function vectorsModuleSource(u8) {
  return `// GENERATED at stage time from ${EMBED.vectorFile} (private, gitignored). Do not edit, never commit.\nexport default '${u8 && u8.length ? base64FromBytes(u8) : ''}';\n`;
}

// Reads Workers AI embedding output. Returns n arrays of `dims` finite numbers, or null.
export function readEmbedOutput(out, n, dims = EMBED.dims) {
  const data = out && Array.isArray(out.data) ? out.data : null;
  if (!data || data.length !== n) return null;
  for (const v of data) {
    if (!Array.isArray(v) || v.length !== dims) return null;
    for (const x of v) if (typeof x !== 'number' || !Number.isFinite(x)) return null;
  }
  return data;
}

// Embeds a batch with the binding. Throws on any failure (the callers decide: the chat returns null, the endpoint 502).
export async function embedTexts(env, texts, cfg = EMBED, signal) {
  const ai = env && env[cfg.binding];
  if (!ai || typeof ai.run !== 'function') throw new Error('no-binding');
  const out = await ai.run(cfg.model, { text: texts }, signal ? { signal } : undefined);
  const vecs = readEmbedOutput(out, texts.length, cfg.dims);
  if (!vecs) throw new Error('bad-output');
  return vecs;
}

// The question's embedding, or null (absent binding, error, timeout, wrong dims, EMBED.enabled false). Never throws.
// embedImpl (tests): async (env, texts) => number[][]; defaults to embedTexts.
export async function embedQuery(env, text, { embedImpl = null, cfg = EMBED } = {}) {
  if (!cfg.enabled || typeof text !== 'string' || !text.trim()) return null;
  const run = embedImpl || ((e, t, signal) => embedTexts(e, t, cfg, signal));
  if (!embedImpl && !(env && env[cfg.binding] && typeof env[cfg.binding].run === 'function')) return null;
  const ctrl = new AbortController();
  let timer = null;
  try {
    const timeout = new Promise((resolve) => { timer = setTimeout(() => { ctrl.abort(); resolve(null); }, cfg.queryTimeoutMs); });
    const vecs = await Promise.race([Promise.resolve().then(() => run(env, [text.slice(0, cfg.maxTextChars)], ctrl.signal)), timeout]);
    const v = Array.isArray(vecs) ? vecs[0] : null;
    if (!v || v.length !== cfg.dims) return null;
    for (const x of v) if (typeof x !== 'number' || !Number.isFinite(x)) return null;
    return Float32Array.from(v);
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Budget guard: neurons for `chars` characters of input (chars / charsPerToken tokens x price).
export function estimateNeurons(chars, cfg = EMBED) {
  const tokens = Math.ceil(Math.max(0, chars) / cfg.charsPerToken);
  return { tokens, neurons: Math.ceil((tokens / 1e6) * cfg.neuronsPerMInputTokens) };
}

// Deterministic fake embedder (tests, tools --offline-fake): each token hashes to 3 signed dims; `concepts` maps a token
// to a concept name so different words land on the same dims (a stand-in for "meaning" in tests). tokenize is injected.
export function fakeEmbed(text, { dims = EMBED.dims, tokenize, concepts = null } = {}) {
  const v = new Float32Array(dims);
  const toks = typeof tokenize === 'function' ? tokenize(String(text || '')) : String(text || '').toLowerCase().split(/\W+/).filter(Boolean);
  for (const t of toks) {
    const key = concepts && concepts[t] ? 'concept:' + concepts[t] : t;
    let h = 0x811c9dc5;
    for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    for (let j = 0; j < 3; j++) {
      h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
      v[h % dims] += (h & 0x10000) ? 1 : -1;
    }
  }
  return Array.from(v);
}
