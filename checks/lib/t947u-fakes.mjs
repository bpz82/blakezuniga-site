// checks/lib/t947u-fakes.mjs : stand-ins for the t947u recognizer checks (no model download, no network). Data/helper module, NOT a registered check.
// Scene: a grey noisy "table" with N flat-coloured block-pattern squares (stand-ins for sleeves). Embedder: 4x4 mean-centred colour grid (deterministic, ~orthogonal
// for different patterns). Instrumented fetch: records every call and REJECTS any request that carries a body / binary / data: URL (the privacy contract).
export function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** pattern(seed) -> 4x4 grid of [r,g,b] strongly coloured blocks. */
export function pattern(seed) { const r = mulberry(seed * 7919 + 13), g = []; for (let i = 0; i < 16; i++) g.push([r() < 0.5 ? 20 + r() * 60 : 180 + r() * 70, r() < 0.5 ? 20 + r() * 60 : 180 + r() * 70, r() < 0.5 ? 20 + r() * 60 : 180 + r() * 70]); return g; }

export function drawScene(W, H, squares, seed = 1) {
  const rng = mulberry(seed), data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { const v = 118 + rng() * 6; data[i * 4] = v; data[i * 4 + 1] = v; data[i * 4 + 2] = v; data[i * 4 + 3] = 255; }
  for (const s of squares) {   // axis-aligned square of side s.size at (s.x, s.y), drawn from its 4x4 pattern with a thin white border
    for (let y = 0; y < s.size; y++) for (let x = 0; x < s.size; x++) {
      const gx = Math.min(3, Math.floor(x / s.size * 4)), gy = Math.min(3, Math.floor(y / s.size * 4)), edge = x < 3 || y < 3 || x >= s.size - 3 || y >= s.size - 3, c = edge ? [245, 245, 245] : s.pat[gy * 4 + gx], o = ((s.y + y) * W + s.x + x) * 4;
      data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2];
    }
  }
  return { data, width: W, height: H };
}

function l2(v) { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1; return Float32Array.from(v, (x) => x / s); }
/** 4x4 grid of mean colours of an RGBA image, mean-centred and L2-normalised (dim 48). */
export function gridVec(im) {
  const v = []; for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) {
    let r = 0, g = 0, b = 0, n = 0; const x0 = Math.floor(gx * im.width / 4) + 6, x1 = Math.floor((gx + 1) * im.width / 4) - 6, y0 = Math.floor(gy * im.height / 4) + 6, y1 = Math.floor((gy + 1) * im.height / 4) - 6;
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const o = (y * im.width + x) * 4; r += im.data[o]; g += im.data[o + 1]; b += im.data[o + 2]; n++; }
    v.push(r / n - 128, g / n - 128, b / n - 128);
  }
  return l2(v);
}
export function fakeEmbedder() { const calls = { batches: 0, images: 0 }; return { name: 'fake-grid', dim: 48, calls, async embed(imgs) { calls.batches++; calls.images += imgs.length; return imgs.map(gridVec); } }; }
export function patternImage(pat, size = 224) { const d = new Uint8ClampedArray(size * size * 4); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const c = pat[Math.min(3, Math.floor(y / size * 4)) * 4 + Math.min(3, Math.floor(x / size * 4))], o = (y * size + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; } return { data: d, width: size, height: size }; }

/** fetch spy. Throws (and records a violation) if a call carries a body, binary, FormData or data:/blob: URL; otherwise answers from `routes`. */
export function instrumentedFetch(routes = {}) {
  const log = [], violations = [];
  const fn = async (url, opts = {}) => {
    const u = String(url); log.push({ url: u, method: (opts.method || 'GET').toUpperCase(), hasBody: opts.body != null });
    if (opts.body != null || (opts.method && opts.method.toUpperCase() !== 'GET') || /^(data|blob):/.test(u) || typeof url !== 'string' || u.length > 600) { violations.push(u.slice(0, 80)); throw new Error('privacy contract: request must be a plain text GET'); }
    for (const [re, reply] of Object.entries(routes)) if (new RegExp(re).test(u)) return reply(u);
    return { ok: false, status: 404, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
  };
  return { fn, log, violations };
}
export const jsonReply = (obj) => ({ ok: true, status: 200, json: async () => obj, arrayBuffer: async () => new ArrayBuffer(0) });
export const bytesReply = (buf) => ({ ok: true, status: 200, json: async () => ({}), arrayBuffer: async () => buf });
