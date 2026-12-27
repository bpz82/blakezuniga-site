// zp-member/notes/zp-notebook-image.js — the page-scan maths for the notebook scanner (Blake t1311u). Pure: works on { data, width, height } RGBA
// pixels, no DOM and no network, so Node checks run the exact code the phone runs. A quad is four {x, y} source points: top-left, top-right,
// bottom-right, bottom-left.
export const SCAN_MAX_EDGE = 1800;

const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const fullQuad = (width, height) => [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }];

export function isConvexQuad(quad) {
  return quad.every((p, i) => {
    const q = quad[(i + 1) % 4], r = quad[(i + 2) % 4];
    return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x) > 1;
  });
}

export function scanSize(quad, maxEdge = SCAN_MAX_EDGE) {
  const w = Math.max(dist(quad[0], quad[1]), dist(quad[3], quad[2]));
  const h = Math.max(dist(quad[0], quad[3]), dist(quad[1], quad[2]));
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

/** Projective map from the unit square to a quad: (u, v) -> source point. */
export function squareToQuad([p0, p1, p2, p3]) {
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, sx = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, sy = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den;
  const m = [p1.x - p0.x + g * p1.x, p3.x - p0.x + h * p3.x, p0.x, p1.y - p0.y + g * p1.y, p3.y - p0.y + h * p3.y, p0.y, g, h];
  return (u, v) => { const w = m[6] * u + m[7] * v + 1; return { x: (m[0] * u + m[1] * v + m[2]) / w, y: (m[3] * u + m[4] * v + m[5]) / w }; };
}

/** Flatten the quad into out (RGBA pixels, already the wanted size) with bilinear sampling. */
export function warpPage(src, quad, out) {
  const map = squareToQuad(quad);
  const S = src.data, D = out.data, sw = src.width, sh = src.height;
  for (let y = 0, o = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++, o += 4) {
      const p = map((x + 0.5) / out.width, (y + 0.5) / out.height);
      const fx = Math.max(0, Math.min(sw - 1, p.x - 0.5)), fy = Math.max(0, Math.min(sh - 1, p.y - 0.5));
      const x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0;
      const a = (y0 * sw + x0) * 4, b = x0 + 1 < sw ? a + 4 : a, c = y0 + 1 < sh ? a + sw * 4 : a, d = c + (b - a);
      for (let k = 0; k < 3; k++) D[o + k] = (S[a + k] * (1 - ax) + S[b + k] * ax) * (1 - ay) + (S[c + k] * (1 - ax) + S[d + k] * ax) * ay;
      D[o + 3] = 255;
    }
  }
  return out;
}

// The light on the page: the bright (paper) level of each grid cell. Dark cells are drawing or cover, not shadow, so they are left alone.
function readPaper({ data, width, height }) {
  const cell = Math.max(8, Math.ceil(Math.max(width, height) / 24));
  const gw = Math.ceil(width / cell), gh = Math.ceil(height / cell);
  const level = new Float32Array(gw * gh);
  const tint = [];
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const px = [];
    for (let y = gy * cell; y < Math.min(height, (gy + 1) * cell); y += 3) for (let x = gx * cell; x < Math.min(width, (gx + 1) * cell); x += 3) {
      const i = (y * width + x) * 4;
      px.push([lum(data[i], data[i + 1], data[i + 2]), i]);
    }
    px.sort((a, b) => a[0] - b[0]);
    const [value, i] = px[Math.floor(px.length * 0.8)];
    level[gy * gw + gx] = value;
    tint.push([value, data[i], data[i + 1], data[i + 2]]);
  }
  const paper = [...level].sort((a, b) => a - b)[Math.floor(level.length * 0.75)];
  let map = level.map((value) => (value < paper * 0.6 ? 0 : Math.max(1, value))); // 0 = no paper seen in this cell
  const near = (x, y) => { const out = []; for (let j = Math.max(0, y - 1); j <= Math.min(gh - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(gw - 1, x + 1); i++) out.push(map[j * gw + i]); return out; };
  const spread = (pick) => {
    const next = new Float32Array(map.length);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) next[y * gw + x] = pick(near(x, y), map[y * gw + x]);
    map = next;
  };
  const average = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
  while (map.some((value) => !value)) spread((list, own) => own || average(list.filter(Boolean))); // solid colour takes the light of the paper beside it
  spread((list) => Math.max(...list));
  spread(average);
  const whites = tint.filter(([value]) => value >= paper * 0.9);
  const mean = [1, 2, 3].map((k) => whites.reduce((sum, item) => sum + item[k], 0) / Math.max(1, whites.length));
  const lightAt = (x, y) => {
    const fx = Math.max(0, Math.min(gw - 1, (x + 0.5) / cell - 0.5)), fy = Math.max(0, Math.min(gh - 1, (y + 0.5) / cell - 0.5));
    const x0 = fx | 0, y0 = fy | 0, x1 = Math.min(gw - 1, x0 + 1), y1 = Math.min(gh - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
    return (map[y0 * gw + x0] * (1 - ax) + map[y0 * gw + x1] * ax) * (1 - ay) + (map[y1 * gw + x0] * (1 - ax) + map[y1 * gw + x1] * ax) * ay;
  };
  return { paper, mean, lightAt };
}

/**
 * Color Scan, in place: evens the light across the page, eases a colour cast from the lamp, deepens ink and sharpens strokes.
 * One gain per pixel for all three channels, so ink, highlighter and paper keep their hue. A dark cover is only sharpened.
 */
export function enhanceColorScan(image) {
  const { data, width, height } = image;
  const { paper, mean, lightAt } = readPaper(image);
  const isPaper = paper >= 120;
  const target = Math.max(paper, Math.min(240, paper * 1.5));
  const meanLum = lum(...mean);
  const cast = Math.max(...mean) - Math.min(...mean);
  const white = isPaper && cast < 48 ? mean.map((value) => 1 + 0.35 * (meanLum / Math.max(1, value) - 1)) : [1, 1, 1];
  const light = new Float32Array(width * height);
  for (let y = 0, i = 0, n = 0; y < height; y++) for (let x = 0; x < width; x++, i += 4, n++) {
    let r = data[i] * white[0], g = data[i + 1] * white[1], b = data[i + 2] * white[2];
    if (isPaper) {
      let gain = target / Math.max(1, lightAt(x, y));
      const t = lum(r, g, b) * gain / target;
      if (t < 0.92) gain *= 1 - 0.28 * (1 - t / 0.92);
      gain = Math.min(gain, 255 / Math.max(1, r, g, b));
      r *= gain; g *= gain; b *= gain;
    }
    data[i] = r; data[i + 1] = g; data[i + 2] = b;
    light[n] = lum(r, g, b);
  }
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const n = y * width + x;
    const around = (light[n - width - 1] + light[n - width] + light[n - width + 1] + light[n - 1] + light[n + 1] + light[n + width - 1] + light[n + width] + light[n + width + 1]) / 8;
    const edge = light[n] - around;
    if (edge > -2 && edge < 2) continue; // paper grain and sensor noise stay as they are
    const i = n * 4, add = Math.max(-40, Math.min(40, edge * 0.5));
    data[i] += add; data[i + 1] += add; data[i + 2] += add; // clamped by Uint8ClampedArray
  }
  return image;
}

/** Find one bright page on a darker table in a small image. Returns its quad, or null when unsure (the caller then keeps the full frame). */
export function findPageQuad({ data, width, height }) {
  const count = width * height;
  const light = new Uint8Array(count), hist = new Uint32Array(256);
  for (let n = 0; n < count; n++) { light[n] = lum(data[n * 4], data[n * 4 + 1], data[n * 4 + 2]); hist[light[n]]++; }
  let total = 0, below = 0, sumBelow = 0, best = -1, cut = 0;
  for (let v = 0; v < 256; v++) total += v * hist[v];
  for (let v = 0; v < 256; v++) { // Otsu: the split that best separates table and paper
    below += hist[v]; sumBelow += v * hist[v];
    if (!below || below === count) continue;
    const gap = sumBelow / below - (total - sumBelow) / (count - below), score = below * (count - below) * gap * gap;
    if (score > best) { best = score; cut = v; }
  }
  const seen = new Uint8Array(count);
  let blob = [];
  for (let start = 0; start < count; start++) {
    if (seen[start] || light[start] <= cut) continue;
    const stack = [start], part = [];
    seen[start] = 1;
    while (stack.length) {
      const n = stack.pop(), x = n % width;
      part.push(n);
      for (const next of [x > 0 ? n - 1 : -1, x < width - 1 ? n + 1 : -1, n - width, n + width]) if (next >= 0 && next < count && !seen[next] && light[next] > cut) { seen[next] = 1; stack.push(next); }
    }
    if (part.length > blob.length) blob = part;
  }
  if (blob.length < count * 0.2) return null;
  const inside = new Uint8Array(count);
  let sumIn = 0;
  for (const n of blob) { inside[n] = 1; sumIn += light[n]; }
  let sumOut = 0, countOut = 0;
  for (let n = 0; n < count; n++) if (!inside[n] && light[n] <= cut) { sumOut += light[n]; countOut++; }
  if (countOut < count * 0.05 || sumIn / blob.length - sumOut / countOut < 45) return null;
  const far = (score) => { let top = -Infinity, at = null; for (const n of blob) { const x = n % width, y = (n / width) | 0, s = score(x, y); if (s > top) { top = s; at = { x: x + 0.5, y: y + 0.5 }; } } return at; };
  const quad = [far((x, y) => -x - y), far((x, y) => x - y), far((x, y) => x + y), far((x, y) => y - x)];
  if (!isConvexQuad(quad)) return null;
  const area = Math.abs(quad.reduce((sum, p, i) => { const q = quad[(i + 1) % 4]; return sum + p.x * q.y - q.x * p.y; }, 0)) / 2;
  const fit = blob.length / area;
  return area > count * 0.2 && fit > 0.8 && fit < 1.12 ? quad : null;
}
