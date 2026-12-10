// shared/vault-capture/geometry.js : pure pixel/geometry helpers for the Vinyl Vault recognizer (t947u). No DOM, no Node APIs.
// Images are plain {data: Uint8ClampedArray|Uint8Array RGBA, width, height}. Used by the sleeve finder (warp a found quad to a square),
// by the embedder (crops) and by the synthetic-shelf generator (render a square cover into a perspective quad = the inverse warp).

/** Solve the 3x3 homography H (row-major, h22=1) mapping 4 src points to 4 dst points. pts = [[x,y]x4]. */
export function solveHomography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const n = 8;   // gaussian elimination with partial pivoting
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
  }
  const h = new Array(n);
  for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s -= A[r][k] * h[k]; h[r] = s / A[r][r]; }
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

export function applyH(H, x, y) { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; }

/** Signed polygon area (shoelace); positive for clockwise in image coords (y down). */
export function polyArea(q) { let s = 0; for (let i = 0; i < q.length; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % q.length]; s += x1 * y2 - x2 * y1; } return s / 2; }

export function quadBBox(q) { const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }

/** Order 4 points TL,TR,BR,BL (by angle around the centroid, starting at the top-left-most). */
export function orderQuad(pts) {
  const cx = pts.reduce((s, p) => s + p[0], 0) / 4, cy = pts.reduce((s, p) => s + p[1], 0) / 4;
  const s = pts.slice().sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));   // clockwise on screen from the left
  let k = 0, best = Infinity; for (let i = 0; i < 4; i++) { const d = s[i][0] + s[i][1]; if (d < best) { best = d; k = i; } }
  return [s[k], s[(k + 1) % 4], s[(k + 2) % 4], s[(k + 3) % 4]];
}

export function pointInQuad(q, x, y) {
  let pos = 0, neg = 0;
  for (let i = 0; i < 4; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % 4]; const c = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1); if (c > 0) pos++; else if (c < 0) neg++; }
  return pos === 0 || neg === 0;
}

/** Intersection-over-union of two quads, rasterised on a coarse grid (good enough for matching boxes to ground truth). */
export function quadIoU(a, b, step = 4) {
  const [ax0, ay0, ax1, ay1] = quadBBox(a), [bx0, by0, bx1, by1] = quadBBox(b);
  const x0 = Math.min(ax0, bx0), y0 = Math.min(ay0, by0), x1 = Math.max(ax1, bx1), y1 = Math.max(ay1, by1);
  step = Math.max(step, Math.max(x1 - x0, y1 - y0) / 28);   // cost stays ~28x28 samples however large the quads are
  let i = 0, u = 0;
  for (let y = y0 + step / 2; y < y1; y += step) for (let x = x0 + step / 2; x < x1; x += step) { const ia = pointInQuad(a, x, y), ib = pointInQuad(b, x, y); if (ia && ib) i++; if (ia || ib) u++; }
  return u ? i / u : 0;
}

function sampleBilinear(img, x, y, out, o) {
  const { data, width: w, height: h } = img;
  if (x < 0) x = 0; else if (x > w - 1) x = w - 1; if (y < 0) y = 0; else if (y > h - 1) y = h - 1;
  const x0 = x | 0, y0 = y | 0, x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), fx = x - x0, fy = y - y0;
  const i00 = (y0 * w + x0) * 4, i10 = (y0 * w + x1) * 4, i01 = (y1 * w + x0) * 4, i11 = (y1 * w + x1) * 4;
  for (let c = 0; c < 3; c++) {
    out[o + c] = (data[i00 + c] * (1 - fx) + data[i10 + c] * fx) * (1 - fy) + (data[i01 + c] * (1 - fx) + data[i11 + c] * fx) * fy;
  }
  out[o + 3] = 255;
}

/** Warp quad (TL,TR,BR,BL in photo pixels) to a size x size square RGBA image. */
export function warpQuadToSquare(img, quad, size) {
  const H = solveHomography([[0, 0], [size, 0], [size, size], [0, size]], quad);   // square -> photo
  const out = new Uint8ClampedArray(size * size * 4);
  if (!H) return { data: out, width: size, height: size };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const [px, py] = applyH(H, x + 0.5, y + 0.5); sampleBilinear(img, px, py, out, (y * size + x) * 4); }
  return { data: out, width: size, height: size };
}

/** Axis-aligned crop with bilinear resize to outW x outH. box = [x0,y0,x1,y1] in source pixels. */
export function cropResize(img, box, outW, outH) {
  const [x0, y0, x1, y1] = box, out = new Uint8ClampedArray(outW * outH * 4);
  for (let y = 0; y < outH; y++) for (let x = 0; x < outW; x++) sampleBilinear(img, x0 + (x + 0.5) / outW * (x1 - x0) - 0.5, y0 + (y + 0.5) / outH * (y1 - y0) - 0.5, out, (y * outW + x) * 4);
  return { data: out, width: outW, height: outH };
}

/** Box-filter downscale so the long edge is <= maxEdge. Returns {img, scale} (scale = new/old). */
export function downscaleToMax(img, maxEdge) {
  const s = Math.min(1, maxEdge / Math.max(img.width, img.height)); if (s >= 1) return { img, scale: 1 };
  const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s)), out = new Uint8ClampedArray(w * h * 4);
  const sx = img.width / w, sy = img.height / h;
  for (let y = 0; y < h; y++) {
    const ya = Math.floor(y * sy), yb = Math.max(ya + 1, Math.min(img.height, Math.ceil((y + 1) * sy)));
    for (let x = 0; x < w; x++) {
      const xa = Math.floor(x * sx), xb = Math.max(xa + 1, Math.min(img.width, Math.ceil((x + 1) * sx)));
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = ya; yy < yb; yy++) for (let xx = xa; xx < xb; xx++) { const i = (yy * img.width + xx) * 4; r += img.data[i]; g += img.data[i + 1]; b += img.data[i + 2]; n++; }
      const o = (y * w + x) * 4; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255;
    }
  }
  return { img: { data: out, width: w, height: h }, scale: w / img.width };
}

/** Photometric normalisation of a crop, in place-copy. mode: 'none' | 'levels' (luma stretch, hue preserved) | 'levels+wb' (+ partial gray-world cast removal).
 *  Dim, warm, uneven shelf lighting is the main thing that separates a phone photo of a sleeve from its catalog artwork. */
export function normalizeCrop(img, { levels = true, wb = 0.6, lo = 0.02, hi = 0.985 } = {}) {
  const { data, width: w, height: h } = img, n = w * h, out = new Uint8ClampedArray(data.length), hist = new Uint32Array(256);
  let mr = 0, mg = 0, mb = 0;
  for (let i = 0; i < n; i++) { const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2]; hist[(0.299 * r + 0.587 * g + 0.114 * b) | 0]++; mr += r; mg += g; mb += b; }
  mr /= n; mg /= n; mb /= n; const m = (mr + mg + mb) / 3 || 1;
  let a = 0, acc = 0, p1 = 0, p99 = 255; for (let v = 0; v < 256; v++) { acc += hist[v]; if (!a && acc >= n * lo) { p1 = v; a = 1; } if (acc >= n * hi) { p99 = v; break; } }
  const gain = levels ? 255 / Math.max(40, p99 - p1) : 1, off = levels ? p1 : 0;
  const k = [wb ? Math.pow(m / Math.max(1, mr), wb) : 1, wb ? Math.pow(m / Math.max(1, mg), wb) : 1, wb ? Math.pow(m / Math.max(1, mb), wb) : 1];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[i * 4 + c] = (data[i * 4 + c] * k[c] - off) * gain; 
  for (let i = 0; i < n; i++) out[i * 4 + 3] = 255;
  return { data: out, width: w, height: h };
}
