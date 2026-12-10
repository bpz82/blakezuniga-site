// shared/vault-capture/descriptor.js : the cheap, blur-tolerant sleeve descriptor (t947u). A T x T colour thumbnail with each channel's mean removed and L2-normalised.
// It survives blur, dim light and colour casts far better than a neural embedding, costs microseconds, and is used twice: (1) to verify finder candidates before any model runs,
// (2) fused with the neural embedding for the final ranking. Pure; same function builds the index (catalog art) and the query (warped crop).

export const THUMB_T = 12;

/** img: {data RGBA, width, height} -> Float32Array(T*T*3), unit norm. */
export function thumbDescriptor(img, T = THUMB_T) {
  const { data, width: w, height: h } = img, out = new Float32Array(T * T * 3);
  for (let ty = 0; ty < T; ty++) for (let tx = 0; tx < T; tx++) {
    let r = 0, g = 0, b = 0, c = 0; const x0 = Math.floor(tx * w / T), x1 = Math.max(x0 + 1, Math.floor((tx + 1) * w / T)), y0 = Math.floor(ty * h / T), y1 = Math.max(y0 + 1, Math.floor((ty + 1) * h / T));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const o = (y * w + x) * 4; r += data[o]; g += data[o + 1]; b += data[o + 2]; c++; }
    const o2 = (ty * T + tx) * 3; out[o2] = r / c; out[o2 + 1] = g / c; out[o2 + 2] = b / c;
  }
  for (let ch = 0; ch < 3; ch++) { let m = 0; for (let i = 0; i < T * T; i++) m += out[i * 3 + ch]; m /= T * T; for (let i = 0; i < T * T; i++) out[i * 3 + ch] -= m; }
  let s = 0; for (let i = 0; i < out.length; i++) s += out[i] * out[i]; s = Math.sqrt(s) || 1; for (let i = 0; i < out.length; i++) out[i] /= s;
  return out;
}
