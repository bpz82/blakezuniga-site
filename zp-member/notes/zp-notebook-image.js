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

/** Trim dark lap/background at the guide edges, allowing the left and right sides to follow a slight page taper. */
export function trimDarkBorders(image) {
  const { data, width, height } = image, whole = fullQuad(width, height);
  if (!data || width < 4 || height < 4 || data.length < width * height * 4) return whole;

  // The inner half supplies a bright-paper percentile, then per-channel medians reject ink and colour outliers.
  const sampleLeft = Math.floor(width * 0.25), sampleRight = Math.ceil(width * 0.75);
  const sampleTop = Math.floor(height * 0.25), sampleBottom = Math.ceil(height * 0.75);
  const hist = new Uint32Array(256), channels = [[], [], []];
  let count = 0;
  for (let y = sampleTop; y < sampleBottom; y++) for (let x = sampleLeft; x < sampleRight; x++) {
    const i = (y * width + x) * 4;
    hist[lum(data[i], data[i + 1], data[i + 2]) | 0]++;
    count++;
  }
  let seen = 0, cut = 0;
  for (; cut < 256; cut++) { seen += hist[cut]; if (seen >= count * 0.75) break; }
  for (let y = sampleTop; y < sampleBottom; y++) for (let x = sampleLeft; x < sampleRight; x++) {
    const i = (y * width + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2];
    if (lum(r, g, b) < cut) continue;
    channels[0].push(r); channels[1].push(g); channels[2].push(b);
  }
  if (!channels[0].length) return whole;
  const median = (values) => {
    values.sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
  };
  const [pr, pg, pb] = channels.map(median), paperLum = lum(pr, pg, pb);
  if (paperLum < 70) return whole; // a dark centre is not a reliable paper sample

  const darkCut = paperLum * 0.74, colorCut = Math.max(48, paperLum * 0.32);
  const isPaper = (x, y) => {
    const i = (y * width + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2], brightness = lum(r, g, b);
    if (brightness < darkCut) return false;
    const colorDistance = Math.hypot(r - pr, g - pg, b - pb);
    return colorDistance <= colorCut || brightness >= paperLum;
  };
  const spanIsPaper = (vertical, fixed, from, to) => {
    let paper = 0;
    for (let at = from; at < to; at++) if (vertical ? isPaper(fixed, at) : isPaper(at, fixed)) paper++;
    return paper >= (to - from) * 0.82;
  };
  const scan = (vertical, start, step, cap, [from, to]) => {
    let trimmed = 0;
    for (let n = 0; n < cap; n++) {
      if (spanIsPaper(vertical, start + step * n, from, to)) break;
      trimmed = n + 1;
    }
    return trimmed;
  };

  const middleX = [Math.floor(width * 0.15), Math.ceil(width * 0.85)];
  const middleY = [Math.floor(height * 0.15), Math.ceil(height * 0.85)];
  const split = clamp(Math.round(height * 0.5), middleY[0] + 1, middleY[1] - 1);
  const upperY = [middleY[0], split], lowerY = [split, middleY[1]];
  const sideCap = Math.floor(width * 0.12);
  const bottom = scan(false, height - 1, -1, Math.floor(height * 0.18), middleX);
  const top = 0; // Never cut the legal-pad binding edge: its shadow is not a removable border.
  const left = scan(true, 0, 1, sideCap, middleY), right = scan(true, width - 1, -1, sideCap, middleY);
  const leftTop = Math.max(left, scan(true, 0, 1, sideCap, upperY));
  const leftBottom = Math.max(left, scan(true, 0, 1, sideCap, lowerY));
  const rightTop = Math.max(right, scan(true, width - 1, -1, sideCap, upperY));
  const rightBottom = Math.max(right, scan(true, width - 1, -1, sideCap, lowerY));
  if (!top && !bottom && !leftTop && !leftBottom && !rightTop && !rightBottom) return whole;

  const insetX = width * 0.005, insetY = height * 0.005;
  const quad = [
    { x: leftTop ? leftTop + insetX : 0, y: top ? top + insetY : 0 },
    { x: rightTop ? width - rightTop - insetX : width, y: top ? top + insetY : 0 },
    { x: rightBottom ? width - rightBottom - insetX : width, y: bottom ? height - bottom - insetY : height },
    { x: leftBottom ? leftBottom + insetX : 0, y: bottom ? height - bottom - insetY : height },
  ];
  return isConvexQuad(quad) ? quad : whole;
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

/** The bright 60% of the guaranteed-page centre patch supplies the paper colour, not the desk or ink. */
function paperSwatch({ data, width, height }) {
  const left = Math.floor(width * 0.35), right = Math.ceil(width * 0.65);
  const top = Math.floor(height * 0.35), bottom = Math.ceil(height * 0.65);
  const hist = new Uint32Array(256);
  let count = 0;
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
    const i = (y * width + x) * 4;
    hist[lum(data[i], data[i + 1], data[i + 2]) | 0]++;
    count++;
  }
  let seen = 0, cut = 0;
  for (; cut < 255; cut++) { seen += hist[cut]; if (seen >= count * 0.4) break; }
  const sums = [0, 0, 0];
  let whites = 0;
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
    const i = (y * width + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2];
    if (lum(r, g, b) < cut) continue;
    sums[0] += r; sums[1] += g; sums[2] += b; whites++;
  }
  if (!whites) return null;
  const [pr, pg, pb] = sums.map((sum) => sum / whites), pLum = lum(pr, pg, pb);
  let colorMad = 0, lumSquares = 0;
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
    const i = (y * width + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2], l = lum(r, g, b);
    if (l < cut) continue;
    colorMad += (Math.abs(r - pr) + Math.abs(g - pg) + Math.abs(b - pb)) / 3;
    lumSquares += (l - pLum) ** 2;
  }
  const spread = clamp(colorMad / whites + Math.sqrt(lumSquares / whites) * 0.35, 5, 38);
  return { pr, pg, pb, pLum, spread };
}

function segmentPaper(image, swatch) {
  const { data, width, height } = image, count = width * height, mask = new Uint8Array(count);
  const { pr, pg, pb, pLum } = swatch;
  const threshold = clamp(54 + swatch.spread * 2.1, 58, 118);
  for (let n = 0, i = 0; n < count; n++, i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const color = Math.abs(r - pr) + Math.abs(g - pg) + Math.abs(b - pb);
    const brightness = Math.abs(lum(r, g, b) - pLum) * 0.35;
    mask[n] = color + brightness <= threshold ? 1 : 0;
  }
  return mask;
}

/** One-pixel closing fills handwriting and ruled lines without joining the page to nearby objects. */
function morphMask(mask, width, height, dilate) {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let value = dilate ? 0 : 1;
    search: for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) {
      const bit = xx >= 0 && xx < width && yy >= 0 && yy < height ? mask[yy * width + xx] : 0;
      if (dilate ? bit : !bit) { value = dilate ? 1 : 0; break search; }
    }
    out[y * width + x] = value;
  }
  return out;
}

function centerConnectedPaper(mask, width, height) {
  const cx = (width - 1) / 2, cy = (height - 1) / 2;
  let seed = -1, nearest = Infinity;
  for (let y = Math.floor(height * 0.35); y < Math.ceil(height * 0.65); y++) {
    for (let x = Math.floor(width * 0.35); x < Math.ceil(width * 0.65); x++) {
      const n = y * width + x, distance = (x - cx) ** 2 + (y - cy) ** 2;
      if (mask[n] && distance < nearest) { seed = n; nearest = distance; }
    }
  }
  if (seed < 0) return null;
  const connected = new Uint8Array(mask.length), stack = new Int32Array(mask.length);
  let top = 1;
  stack[0] = seed;
  connected[seed] = 1;
  while (top) {
    const n = stack[--top], x = n % width;
    const neighbours = [x > 0 ? n - 1 : -1, x < width - 1 ? n + 1 : -1, n - width, n + width];
    for (const next of neighbours) if (next >= 0 && next < mask.length && mask[next] && !connected[next]) {
      connected[next] = 1;
      stack[top++] = next;
    }
  }
  return connected;
}

function boundaryPoints(mask, width, height) {
  const top = [], bottom = [], left = [], right = [];
  for (let x = 0; x < width; x++) {
    let first = -1, last = -1;
    for (let y = 0; y < height; y++) if (mask[y * width + x]) { if (first < 0) first = y; last = y; }
    if (first >= 0) {
      top.push({ x: x + 0.5, y: first + 0.5 });
      bottom.push({ x: x + 0.5, y: last + 0.5 });
    }
  }
  for (let y = 0; y < height; y++) {
    let first = -1, last = -1;
    for (let x = 0; x < width; x++) if (mask[y * width + x]) { if (first < 0) first = x; last = x; }
    if (first >= 0) {
      left.push({ x: first + 0.5, y: y + 0.5 });
      right.push({ x: last + 0.5, y: y + 0.5 });
    }
  }
  return { top, bottom, left, right };
}

function leastSquares(points) {
  const center = points.reduce((sum, p) => ({ u: sum.u + p.u / points.length, v: sum.v + p.v / points.length }), { u: 0, v: 0 });
  let numerator = 0, denominator = 0;
  for (const p of points) { numerator += (p.u - center.u) * (p.v - center.v); denominator += (p.u - center.u) ** 2; }
  if (denominator < 1e-6) return null;
  const slope = numerator / denominator;
  return { slope, intercept: center.v - slope * center.u };
}

/** Trim both ends of a side, then its residual outliers, before the final straight-line fit. */
function boundaryLine(points, vertical) {
  if (points.length < 8) return null;
  const ordered = points.map((p) => vertical ? { u: p.y, v: p.x } : { u: p.x, v: p.y }).sort((a, b) => a.u - b.u);
  let kept = ordered.slice(Math.floor(ordered.length * 0.15), Math.max(Math.ceil(ordered.length * 0.85), Math.floor(ordered.length * 0.15) + 8));
  let fit = leastSquares(kept);
  if (!fit) return null;
  for (let pass = 0; pass < 2; pass++) {
    const residuals = kept.map((p) => Math.abs(p.v - fit.slope * p.u - fit.intercept)).sort((a, b) => a - b);
    const cutoff = Math.max(1.5, residuals[Math.floor((residuals.length - 1) * 0.85)] * 1.5);
    const inliers = kept.filter((p) => Math.abs(p.v - fit.slope * p.u - fit.intercept) <= cutoff);
    if (inliers.length < 8) break;
    kept = inliers;
    fit = leastSquares(kept);
    if (!fit) return null;
  }
  return vertical ? { a: 1, b: -fit.slope, c: -fit.intercept } : { a: -fit.slope, b: 1, c: -fit.intercept };
}

function intersectLines(a, b) {
  const determinant = a.a * b.b - b.a * a.b;
  if (Math.abs(determinant) < 1e-6) return null;
  return { x: (a.b * b.c - b.b * a.c) / determinant, y: (a.c * b.a - b.c * a.a) / determinant };
}

function fittedPageQuad(mask, width, height) {
  const sides = boundaryPoints(mask, width, height);
  const top = boundaryLine(sides.top, false), bottom = boundaryLine(sides.bottom, false);
  const left = boundaryLine(sides.left, true), right = boundaryLine(sides.right, true);
  if (!top || !bottom || !left || !right) return null;
  return [intersectLines(top, left), intersectLines(top, right), intersectLines(bottom, right), intersectLines(bottom, left)];
}

function validPerspective(quad, width, height) {
  if (!quad || quad.some((p) => !p) || !isConvexQuad(quad) || quadArea(quad) < width * height * 0.22) return false;
  if (!quad.every((_, i) => { const angle = cornerAngle(quad, i); return angle >= 78 && angle <= 102; })) return false;
  return matchingSides(dist(quad[0], quad[1]), dist(quad[3], quad[2])) && matchingSides(dist(quad[0], quad[3]), dist(quad[1], quad[2]));
}

function trimmedBounds(mask, width, height) {
  const rows = new Uint32Array(height), columns = new Uint32Array(width);
  let area = 0;
  for (let n = 0; n < mask.length; n++) if (mask[n]) { rows[(n / width) | 0]++; columns[n % width]++; area++; }
  if (!area) return null;
  const rowPeak = rows.reduce((peak, value) => Math.max(peak, value), 0);
  const columnPeak = columns.reduce((peak, value) => Math.max(peak, value), 0);
  let top = 0, bottom = height - 1, left = 0, right = width - 1;
  while (top <= bottom && rows[top] < rowPeak * 0.35) top++;
  while (bottom >= top && rows[bottom] < rowPeak * 0.35) bottom--;
  while (left <= right && columns[left] < columnPeak * 0.35) left++;
  while (right >= left && columns[right] < columnPeak * 0.35) right--;
  if (top > bottom || left > right) return null;
  const rawWidth = right - left + 1, rawHeight = bottom - top + 1;
  const x0 = clamp(left - rawWidth * 0.005, 0, width), y0 = clamp(top - rawHeight * 0.005, 0, height);
  const x1 = clamp(right + 1 + rawWidth * 0.005, 0, width), y1 = clamp(bottom + 1 + rawHeight * 0.005, 0, height);
  const bounds = { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
  return bounds.width * bounds.height >= width * height * 0.18 ? bounds : null;
}

const boundsQuad = (bounds) => [
  { x: bounds.left, y: bounds.top },
  { x: bounds.left + bounds.width, y: bounds.top },
  { x: bounds.left + bounds.width, y: bounds.top + bounds.height },
  { x: bounds.left, y: bounds.top + bounds.height },
];

function livePaper(image) {
  if (!image || image.width < 4 || image.height < 4 || !image.data || image.data.length < image.width * image.height * 4) return null;
  const { width, height } = image, swatch = paperSwatch(image);
  if (!swatch || swatch.pLum < 35) return null;
  const segmented = segmentPaper(image, swatch);
  const closed = morphMask(morphMask(segmented, width, height, true), width, height, false);
  const paperMask = centerConnectedPaper(closed, width, height);
  if (!paperMask) return null;
  const bounds = trimmedBounds(paperMask, width, height);
  if (!bounds) return null;
  const fitted = fittedPageQuad(paperMask, width, height);
  const quad = validPerspective(fitted, width, height) ? expandPageQuad(fitted, width, height, 0.005) : boundsQuad(bounds);
  return { bounds, quad };
}

/** Centre-swatch segmentation, connected-paper flood fill, and four fitted lines (or a tight rectangular fallback). */
export function detectLivePageQuad(image) {
  const found = livePaper(image);
  return found ? found.quad : null;
}

/** Compatibility exports use the same live detector, so still photos and the green overlay agree. */
export function findPaperBounds(image) {
  const found = livePaper(image);
  return found ? found.bounds : null;
}

export function findPageQuad(image) {
  return detectLivePageQuad(image);
}
