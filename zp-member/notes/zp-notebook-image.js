// zp-member/notes/zp-notebook-image.js — the page-scan maths for the notebook scanner (Blake t1311u). Pure: works on { data, width, height } RGBA
// pixels, no DOM and no network, so Node checks run the exact code the phone runs. A quad is four {x, y} source points: top-left, top-right,
// bottom-right, bottom-left.
export const SCAN_MAX_EDGE = 1500;

const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export const fullQuad = (width, height) => [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }];

export function isConvexQuad(quad) {
  if (!Array.isArray(quad) || quad.length !== 4 || quad.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return false;
  return quad.every((p, i) => {
    const q = quad[(i + 1) % 4], r = quad[(i + 2) % 4];
    return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x) > 1;
  });
}

function quadArea(quad) {
  return Math.abs(quad.reduce((sum, p, i) => { const q = quad[(i + 1) % 4]; return sum + p.x * q.y - q.x * p.y; }, 0)) / 2;
}

function cornerAngle(quad, i) {
  const p = quad[i], a = quad[(i + 3) % 4], b = quad[(i + 1) % 4];
  const ax = a.x - p.x, ay = a.y - p.y, bx = b.x - p.x, by = b.y - p.y;
  const cosine = (ax * bx + ay * by) / Math.max(1e-6, Math.hypot(ax, ay) * Math.hypot(bx, by));
  return Math.acos(clamp(cosine, -1, 1)) * 180 / Math.PI;
}

function matchingSides(a, b) {
  const ratio = a / Math.max(1e-6, b);
  return ratio >= 0.84 && ratio <= 1.19;
}

/** Conservative geometry gate: a near-rectangular page filling enough of the guide and most of its own bright blob. */
export function isSafePageQuad(quad, blobArea, guideArea) {
  if (!isConvexQuad(quad) || !(blobArea > 0) || !(guideArea > 0)) return false;
  const area = quadArea(quad);
  if (area < guideArea * 0.25) return false;
  const fill = blobArea / area;
  if (fill < 0.84 || fill > 1.08) return false;
  if (!quad.every((_, i) => { const angle = cornerAngle(quad, i); return angle >= 78 && angle <= 102; })) return false;
  return matchingSides(dist(quad[0], quad[1]), dist(quad[3], quad[2])) && matchingSides(dist(quad[0], quad[3]), dist(quad[1], quad[2]));
}

/** Add a 0.8% safety margin on every side, without ever leaving the source video/photo. */
export function expandPageQuad(quad, width, height, margin = 0.008) {
  const center = quad.reduce((at, p) => ({ x: at.x + p.x / 4, y: at.y + p.y / 4 }), { x: 0, y: 0 });
  const scale = 1 + margin * 2;
  return quad.map((p) => ({
    x: clamp(center.x + (p.x - center.x) * scale, 0, width),
    y: clamp(center.y + (p.y - center.y) * scale, 0, height),
  }));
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

// Sample the paper once; the expensive per-pixel work is reduced to three lookup-table reads.
function samplePaper({ data, width, height }) {
  const step = Math.max(1, Math.floor(Math.sqrt(width * height / 24000)));
  const samples = new Uint8Array(Math.ceil(width / step) * Math.ceil(height / step) * 3), hist = new Uint32Array(256);
  let count = 0;
  for (let y = 0; y < height; y += step) for (let x = 0; x < width; x += step) {
    const i = (y * width + x) * 4, n = count * 3;
    samples[n] = data[i]; samples[n + 1] = data[i + 1]; samples[n + 2] = data[i + 2];
    hist[lum(samples[n], samples[n + 1], samples[n + 2]) | 0]++; count++;
  }
  const wanted = count * 0.82;
  let seen = 0, paper = 0;
  for (let v = 0; v < 256; v++) { seen += hist[v]; if (seen >= wanted) { paper = v; break; } }
  const sums = [0, 0, 0];
  let whites = 0;
  for (let n = 0; n < count; n++) {
    const i = n * 3, r = samples[i], g = samples[i + 1], b = samples[i + 2];
    if (lum(r, g, b) < paper * 0.9) continue;
    sums[0] += r; sums[1] += g; sums[2] += b; whites++;
  }
  return { paper, mean: whites ? sums.map((sum) => sum / whites) : [paper, paper, paper] };
}

function colorLuts(paper, mean) {
  const target = Math.max(paper, Math.min(242, paper * 1.3));
  const meanLum = lum(...mean), cast = Math.max(...mean) - Math.min(...mean);
  const balance = cast < 48 ? 0.35 : 0.12; // ease lamp cast without bleaching yellow legal paper white
  return mean.map((value) => {
    const white = 1 + balance * (meanLum / Math.max(1, value) - 1), lut = new Uint8ClampedArray(256);
    for (let v = 0; v < 256; v++) lut[v] = target * Math.pow(v / Math.max(1, paper), 1.12) * white; // darker ink, brighter paper
    return lut;
  });
}

/** Fast colour scan in place: sampled white balance, then one typed-array pass through three 256-entry contrast LUTs. */
export function enhanceColorScan(image) {
  const { data } = image, { paper, mean } = samplePaper(image);
  if (paper < 110) return image; // a dark cover is not paper; leave its colour alone
  const [rLut, gLut, bLut] = colorLuts(paper, mean);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rLut[data[i]]; data[i + 1] = gLut[data[i + 1]]; data[i + 2] = bLut[data[i + 2]];
  }
  return image;
}

function sampleGray(gray, width, height, x, y) {
  const px = Math.round(x), py = Math.round(y);
  return px >= 0 && px < width && py >= 0 && py < height ? gray[py * width + px] : null;
}

function sideSample(gray, width, height, x, y, nx, ny, band, direction) {
  const a = sampleGray(gray, width, height, x + nx * band * direction * 0.65, y + ny * band * direction * 0.65);
  const b = sampleGray(gray, width, height, x + nx * band * direction * 1.35, y + ny * band * direction * 1.35);
  return a === null || b === null ? null : (a + b) / 2;
}

/** At least three edges must have bright paper on the inside and a clearly darker background on the outside. */
function hasClearPaperEdges(gray, width, height, quad) {
  const band = Math.max(2, Math.min(width, height) * 0.025);
  let clearEdges = 0;
  for (let i = 0; i < 4; i++) {
    const p = quad[i], q = quad[(i + 1) % 4], dx = q.x - p.x, dy = q.y - p.y, length = Math.hypot(dx, dy);
    const nx = -dy / Math.max(1e-6, length), ny = dx / Math.max(1e-6, length), contrasts = [];
    let clipped = false;
    for (let sample = 1; sample <= 9; sample++) {
      const t = sample / 10, x = p.x + dx * t, y = p.y + dy * t;
      const inside = sideSample(gray, width, height, x, y, nx, ny, band, 1);
      const outside = sideSample(gray, width, height, x, y, nx, ny, band, -1);
      if (inside === null || outside === null) { clipped = true; break; }
      contrasts.push(inside - outside);
    }
    if (clipped) continue;
    contrasts.sort((a, b) => a - b);
    if (contrasts[4] >= 22 && contrasts.filter((value) => value >= 32).length >= 7) clearEdges++;
  }
  return clearEdges >= 3;
}

/** Otsu table/paper split, followed by the largest connected bright region. */
function largestBrightBlob({ data, width, height }) {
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
  return !count || blob.length < count * 0.18 ? null : { light, blob };
}

/** Tight axis-aligned paper bounds, trimmed against sparse shadow/reflection edges in the bright blob. */
export function findPaperBounds(image) {
  const found = largestBrightBlob(image);
  if (!found) return null;
  const { blob } = found, { width, height } = image, count = width * height;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (const n of blob) {
    const x = n % width, y = (n / width) | 0;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const rows = new Uint32Array(maxY - minY + 1), columns = new Uint32Array(maxX - minX + 1);
  for (const n of blob) { const x = n % width, y = (n / width) | 0; rows[y - minY]++; columns[x - minX]++; }
  const rowPeak = rows.reduce((peak, value) => Math.max(peak, value), 0), columnPeak = columns.reduce((peak, value) => Math.max(peak, value), 0);
  let firstRow = 0, lastRow = rows.length - 1, firstColumn = 0, lastColumn = columns.length - 1;
  while (firstRow <= lastRow && rows[firstRow] < rowPeak * 0.3) firstRow++;
  while (lastRow >= firstRow && rows[lastRow] < rowPeak * 0.3) lastRow--;
  while (firstColumn <= lastColumn && columns[firstColumn] < columnPeak * 0.3) firstColumn++;
  while (lastColumn >= firstColumn && columns[lastColumn] < columnPeak * 0.3) lastColumn--;
  const left = minX + firstColumn, top = minY + firstRow, right = minX + lastColumn + 1, bottom = minY + lastRow + 1;
  const padX = (right - left) * 0.008, padY = (bottom - top) * 0.008;
  const x0 = clamp(left - padX, 0, width), y0 = clamp(top - padY, 0, height), x1 = clamp(right + padX, 0, width), y1 = clamp(bottom + padY, 0, height);
  const bounds = { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
  return bounds.width * bounds.height < count * 0.18 ? null : bounds;
}

/** Find a bright page only when geometry and at least three paper/dark-background edges are unmistakable. */
export function findPageQuad(image) {
  const found = largestBrightBlob(image);
  if (!found) return null;
  const { light, blob } = found, { width, height } = image;
  const far = (score) => { let top = -Infinity, at = null; for (const n of blob) { const x = n % width, y = (n / width) | 0, s = score(x, y); if (s > top) { top = s; at = { x: x + 0.5, y: y + 0.5 }; } } return at; };
  const quad = [far((x, y) => -x - y), far((x, y) => x - y), far((x, y) => x + y), far((x, y) => y - x)];
  return isSafePageQuad(quad, blob.length, width * height) && hasClearPaperEdges(light, width, height, quad) ? quad : null;
}
