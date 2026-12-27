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

  const darkCut = paperLum * 0.52, colorCut = Math.max(48, paperLum * 0.32);
  const isPaper = (x, y) => {
    const i = (y * width + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2], brightness = lum(r, g, b);
    if (brightness < darkCut) return false;
    const colorDistance = Math.hypot(r - pr, g - pg, b - pb);
    return colorDistance <= colorCut || brightness >= paperLum;
  };
  const spanIsPaper = (vertical, fixed, from, to) => {
    let paper = 0;
    for (let at = from; at < to; at++) if (vertical ? isPaper(fixed, at) : isPaper(at, fixed)) paper++;
    return paper >= (to - from) * 0.55;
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

  const insetX = 0, insetY = 0;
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

const DOCUMENT_MAX_EDGE = 280;
const DOCUMENT_ANGLE_LIMIT = 22;

function downsampleGray(gray, width, height, maxEdge) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
  const small = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.min(width - 1, Math.floor((x + 0.5) * width / w));
    const sy = Math.min(height - 1, Math.floor((y + 0.5) * height / h));
    small[y * w + x] = gray[sy * width + sx];
  }
  return { data: small, width: w, height: h };
}

function documentGray({ data, width, height }) {
  const scale = Math.min(1, DOCUMENT_MAX_EDGE / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
  const gray = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.min(width - 1, Math.floor((x + 0.5) * width / w));
    const sy = Math.min(height - 1, Math.floor((y + 0.5) * height / h));
    const i = (sy * width + sx) * 4;
    gray[y * w + x] = lum(data[i], data[i + 1], data[i + 2]);
  }
  return { data: gray, width: w, height: h };
}

/** Separable grayscale dilation / erosion with sliding-window extrema. Closing first lifts dark ink and rules out of the paper. */
function morphGray(source, width, height, radius, dilate) {
  const temp = new Uint8ClampedArray(source.length), out = new Uint8ClampedArray(source.length), queue = new Int32Array(Math.max(width, height));
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let head = 0, tail = 0;
    for (let xx = 0, end = Math.min(width - 1, radius); xx <= end; xx++) {
      const value = source[row + xx];
      while (tail > head) {
        const previous = source[row + queue[tail - 1]];
        if (dilate ? previous > value : previous < value) break;
        tail--;
      }
      queue[tail++] = xx;
    }
    for (let x = 0; x < width; x++) {
      while (head < tail && queue[head] < x - radius) head++;
      temp[row + x] = source[row + queue[head]];
      const xx = x + radius + 1;
      if (xx >= width) continue;
      const value = source[row + xx];
      while (tail > head) {
        const previous = source[row + queue[tail - 1]];
        if (dilate ? previous > value : previous < value) break;
        tail--;
      }
      queue[tail++] = xx;
    }
  }
  for (let x = 0; x < width; x++) {
    let head = 0, tail = 0;
    for (let yy = 0, end = Math.min(height - 1, radius); yy <= end; yy++) {
      const value = temp[yy * width + x];
      while (tail > head) {
        const previous = temp[queue[tail - 1] * width + x];
        if (dilate ? previous > value : previous < value) break;
        tail--;
      }
      queue[tail++] = yy;
    }
    for (let y = 0; y < height; y++) {
      while (head < tail && queue[head] < y - radius) head++;
      out[y * width + x] = temp[queue[head] * width + x];
      const yy = y + radius + 1;
      if (yy >= height) continue;
      const value = temp[yy * width + x];
      while (tail > head) {
        const previous = temp[queue[tail - 1] * width + x];
        if (dilate ? previous > value : previous < value) break;
        tail--;
      }
      queue[tail++] = yy;
    }
  }
  return out;
}

/** One wide, separable box blur; the running sums avoid a per-pixel kernel walk. */
function blurGray(source, width, height, radius) {
  const temp = new Uint8ClampedArray(source.length), out = new Uint8ClampedArray(source.length);
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let x = 0; x <= Math.min(width - 1, radius); x++) sum += source[y * width + x];
    for (let x = 0; x < width; x++) {
      if (x) {
        const add = x + radius, remove = x - radius - 1;
        if (add < width) sum += source[y * width + add];
        if (remove >= 0) sum -= source[y * width + remove];
      }
      const count = Math.min(width - 1, x + radius) - Math.max(0, x - radius) + 1;
      temp[y * width + x] = sum / count;
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = 0; y <= Math.min(height - 1, radius); y++) sum += temp[y * width + x];
    for (let y = 0; y < height; y++) {
      if (y) {
        const add = y + radius, remove = y - radius - 1;
        if (add < height) sum += temp[add * width + x];
        if (remove >= 0) sum -= temp[remove * width + x];
      }
      const count = Math.min(height - 1, y + radius) - Math.max(0, y - radius) + 1;
      out[y * width + x] = sum / count;
    }
  }
  return out;
}

/** Orientation-limited Hough transform, followed by greedy non-maximum suppression in rho / theta. */
function documentHough(gx, gy, magnitude, width, height, cutoff, horizontal) {
  const firstAngle = horizontal ? 90 - DOCUMENT_ANGLE_LIMIT : -DOCUMENT_ANGLE_LIMIT;
  const bins = DOCUMENT_ANGLE_LIMIT * 2 + 1, diagonal = Math.ceil(Math.hypot(width, height));
  const rhos = diagonal * 2 + 1, votes = new Float32Array(bins * rhos);
  const cosines = new Float32Array(bins), sines = new Float32Array(bins);
  for (let b = 0; b < bins; b++) {
    const theta = (firstAngle + b) * Math.PI / 180;
    cosines[b] = Math.cos(theta); sines[b] = Math.sin(theta);
  }
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const n = y * width + x;
    if (magnitude[n] < cutoff) continue;
    let theta = Math.atan2(gy[n], gx[n]) * 180 / Math.PI;
    if (theta < 0) theta += 180;
    if (!horizontal && theta > 90) theta -= 180;
    if (Math.abs(theta - (horizontal ? 90 : 0)) > DOCUMENT_ANGLE_LIMIT) continue;
    const b = Math.round(theta - firstAngle);
    if (b < 0 || b >= bins) continue;
    for (let bb = Math.max(0, b - 1); bb <= Math.min(bins - 1, b + 1); bb++) {
      const rho = Math.round(x * cosines[bb] + y * sines[bb]) + diagonal;
      votes[bb * rhos + rho] += bb === b ? 1 : 0.5;
    }
  }
  let peak = 0;
  for (const value of votes) peak = Math.max(peak, value);
  if (peak < 12) return [];
  const peaks = [], floor = Math.max(12, peak * 0.14);
  for (let b = 0; b < bins; b++) for (let r = 0; r < rhos; r++) {
    const value = votes[b * rhos + r];
    if (value >= floor) peaks.push({ b, r, value });
  }
  peaks.sort((a, b) => b.value - a.value);
  const lines = [];
  for (const p of peaks) {
    if (lines.some((line) => Math.abs(line.bin - p.b) <= 3 && Math.abs(line.r - p.r) <= 5)) continue;
    const theta = (firstAngle + p.b) * Math.PI / 180;
    lines.push({ bin: p.b, r: p.r, votes: p.value, a: Math.cos(theta), b: Math.sin(theta), c: diagonal - p.r });
    if (lines.length === 12) break;
  }
  return lines;
}

function grayAt(gray, width, height, x, y) {
  return gray[clamp(Math.round(y), 0, height - 1) * width + clamp(Math.round(x), 0, width - 1)];
}

function sideParallelism(a, b, c, d) {
  const ax = b.x - a.x, ay = b.y - a.y, bx = d.x - c.x, by = d.y - c.y;
  const cosine = Math.abs(ax * bx + ay * by) / Math.max(1e-6, Math.hypot(ax, ay) * Math.hypot(bx, by));
  return Math.acos(clamp(cosine, -1, 1)) * 180 / Math.PI;
}

/** Reject tempting desk / text lines, then measure actual paper contrast on the four proposed sides. */
function scoreDocumentQuad(raw, lines, gray, width, height) {
  const margin = Math.max(width, height) * 0.04;
  if (raw.some((p) => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < -margin || p.x > width + margin || p.y < -margin || p.y > height + margin)) return null;
  const quad = raw.map((p) => ({ x: clamp(p.x, 0, width), y: clamp(p.y, 0, height) }));
  if (!isConvexQuad(quad)) return null;
  const area = quadArea(quad) / (width * height);
  if (area < 0.38) return null;
  let worstAngle = 0;
  for (let i = 0; i < 4; i++) {
    const angle = cornerAngle(quad, i);
    if (angle < 74 || angle > 106) return null;
    worstAngle = Math.max(worstAngle, Math.abs(90 - angle));
  }
  const topLength = dist(quad[0], quad[1]), rightLength = dist(quad[1], quad[2]);
  const bottomLength = dist(quad[3], quad[2]), leftLength = dist(quad[0], quad[3]);
  const horizontalRatio = Math.max(topLength, bottomLength) / Math.max(1e-6, Math.min(topLength, bottomLength));
  const verticalRatio = Math.max(leftLength, rightLength) / Math.max(1e-6, Math.min(leftLength, rightLength));
  if (horizontalRatio > 1.45 || verticalRatio > 1.45) return null;
  const horizontalTilt = sideParallelism(quad[0], quad[1], quad[3], quad[2]);
  const verticalTilt = sideParallelism(quad[0], quad[3], quad[1], quad[2]);
  if (horizontalTilt > 20 || verticalTilt > 20) return null;
  const averageWidth = (topLength + bottomLength) / 2, averageHeight = (leftLength + rightLength) / 2;
  const aspect = averageHeight / Math.max(1e-6, averageWidth);
  if (aspect < 0.45 || aspect > 2.25) return null;

  const center = quad.reduce((at, p) => ({ x: at.x + p.x / 4, y: at.y + p.y / 4 }), { x: 0, y: 0 });
  const sideOrder = [0, 1, 2, 3], contrastScores = [], supports = [];
  let outsideMean = 0;
  for (let side = 0; side < 4; side++) {
    const p = quad[side], q = quad[(side + 1) % 4], length = dist(p, q);
    let nx = -(q.y - p.y) / Math.max(1e-6, length), ny = (q.x - p.x) / Math.max(1e-6, length);
    const middle = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    if ((center.x - middle.x) * nx + (center.y - middle.y) * ny < 0) { nx = -nx; ny = -ny; }
    let contrast = 0, outside = 0;
    const samples = 12;
    for (let i = 0; i < samples; i++) {
      const t = 0.1 + 0.8 * i / (samples - 1), x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t;
      const inside = grayAt(gray, width, height, x + nx * 4, y + ny * 4);
      const beyond = grayAt(gray, width, height, x - nx * 4, y - ny * 4);
      contrast += inside - beyond; outside += beyond;
    }
    contrast /= samples; outsideMean += outside / samples / 4;
    if (contrast < 5) return null;
    contrastScores.push(clamp(contrast / 96, 0, 1));
    const houghLine = lines[sideOrder[side]];
    supports.push(clamp(houghLine.votes / Math.max(12, length * 0.28), 0, 1));
  }
  let insideMean = 0, interiorSamples = 0;
  for (let iy = 0; iy < 8; iy++) for (let ix = 0; ix < 8; ix++) {
    const u = 0.2 + 0.6 * ix / 7, v = 0.2 + 0.6 * iy / 7;
    const tx = quad[0].x + (quad[1].x - quad[0].x) * u, ty = quad[0].y + (quad[1].y - quad[0].y) * u;
    const bx = quad[3].x + (quad[2].x - quad[3].x) * u, by = quad[3].y + (quad[2].y - quad[3].y) * u;
    insideMean += grayAt(gray, width, height, tx + (bx - tx) * v, ty + (by - ty) * v); interiorSamples++;
  }
  insideMean /= interiorSamples;
  if (insideMean < 70 || insideMean - outsideMean < 12) return null;
  const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const contrastScore = mean(contrastScores), supportScore = mean(supports);
  if (contrastScore < 0.2 || supportScore < 0.18) return null;
  const angleScore = clamp(1 - worstAngle / 16, 0, 1);
  const parallelScore = clamp(1 - Math.max(horizontalTilt, verticalTilt) / 20, 0, 1);
  const coverageScore = clamp((area - 0.38) / 0.3, 0, 1);
  const brightnessScore = clamp((insideMean - 70) / 110, 0, 1);
  const confidence = contrastScore * 0.28 + supportScore * 0.18 + angleScore * 0.16 + parallelScore * 0.1 + coverageScore * 0.1 + brightnessScore * 0.18;
  return confidence >= 0.58 ? { quad, confidence } : null;
}

function refineDetectedQuad(quad, width, height) {
  const inset = 0.018, bottomPadding = 0.02;
  const adjusted = quad.map((p) => ({ ...p }));
  const [tl, tr, br, bl] = quad;
  adjusted[0] = { x: tl.x + (tr.x - tl.x) * inset + (bl.x - tl.x) * inset, y: tl.y + (tr.y - tl.y) * inset + (bl.y - tl.y) * inset };
  adjusted[1] = { x: tr.x + (tl.x - tr.x) * inset + (br.x - tr.x) * inset, y: tr.y + (tl.y - tr.y) * inset + (br.y - tr.y) * inset };
  adjusted[2] = { x: br.x + (br.x - adjusted[1].x) * bottomPadding, y: br.y + (br.y - adjusted[1].y) * bottomPadding };
  adjusted[3] = { x: bl.x + (bl.x - adjusted[0].x) * bottomPadding, y: bl.y + (bl.y - adjusted[0].y) * bottomPadding };
  for (const p of adjusted) { p.x = clamp(p.x, 0, width); p.y = clamp(p.y, 0, height); }
  return isConvexQuad(adjusted) ? adjusted : quad;
}

/**
 * Bank-check-style four-edge detection: closed / blurred paper, oriented Sobel edges, two Hough spaces, then geometric and contrast gates.
 * Returns source-image TL, TR, BR, BL coordinates only for a confident bright page; ambiguous scenes return null for the caller's safe fallback.
 */
export function detectDocumentQuad(image) {
  if (!image || !image.data || image.width < 16 || image.height < 16 || image.data.length < image.width * image.height * 4) return null;
  const small = documentGray(image), width = small.width, height = small.height;
  const closed = morphGray(morphGray(small.data, width, height, 2, true), width, height, 2, false);
  const gray = blurGray(closed, width, height, 2), count = width * height;
  const gx = new Int16Array(count), gy = new Int16Array(count), magnitude = new Float32Array(count), hist = new Uint32Array(256);
  let gradients = 0;
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const n = y * width + x, tl = n - width - 1, tr = n - width + 1, bl = n + width - 1, br = n + width + 1;
    const dx = -gray[tl] + gray[tr] - 2 * gray[n - 1] + 2 * gray[n + 1] - gray[bl] + gray[br];
    const dy = -gray[tl] - 2 * gray[n - width] - gray[tr] + gray[bl] + 2 * gray[n + width] + gray[br];
    const value = Math.sqrt(dx * dx + dy * dy) / 4;
    gx[n] = dx; gy[n] = dy; magnitude[n] = value;
    if (value >= 1) { hist[Math.min(255, value | 0)]++; gradients++; }
  }
  if (!gradients) return null;
  let seen = 0, percentile = 12;
  const wanted = gradients * 0.7;
  for (; percentile < 255; percentile++) { seen += hist[percentile]; if (seen >= wanted) break; }
  const cutoff = Math.max(12, percentile);
  const horizontal = documentHough(gx, gy, magnitude, width, height, cutoff, true);
  const vertical = documentHough(gx, gy, magnitude, width, height, cutoff, false);
  if (!horizontal.length || !vertical.length) return null;
  const cx = width / 2, cy = height / 2;
  const yAt = (line) => (-line.c - line.a * cx) / line.b;
  const xAt = (line) => (-line.c - line.b * cy) / line.a;
  let best = null;
  const candidates = [];
  for (const top of horizontal) for (const bottom of horizontal) {
    if (top === bottom || yAt(top) >= cy || yAt(bottom) <= cy || yAt(top) >= yAt(bottom)) continue;
    for (const left of vertical) for (const right of vertical) {
      if (left === right || xAt(left) >= cx || xAt(right) <= cx || xAt(left) >= xAt(right)) continue;
      const raw = [intersectLines(top, left), intersectLines(top, right), intersectLines(bottom, right), intersectLines(bottom, left)];
      const scored = scoreDocumentQuad(raw, [top, right, bottom, left], gray, width, height);
      if (scored) {
        candidates.push({ ...scored, top, right, bottom, left });
        if (!best || scored.confidence > best.confidence) best = candidates[candidates.length - 1];
      }
    }
  }
  if (!best) return null;
  const anchor = best, maxConfidence = best.confidence, bottomY = (quad) => (quad[2].y + quad[3].y) / 2;
  for (const candidate of candidates) {
    if (candidate.top === anchor.top && candidate.right === anchor.right && candidate.left === anchor.left && candidate.confidence >= maxConfidence - 0.06 && bottomY(candidate.quad) > bottomY(best.quad)) best = candidate;
  }
  const kx = image.width / width, ky = image.height / height;
  const sourceQuad = best.quad.map((p) => ({ x: p.x * kx, y: p.y * ky }));
  return { quad: refineDetectedQuad(sourceQuad, image.width, image.height), confidence: best.confidence };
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

/**
 * Shadow-free monochrome scan in place. A small, locally closed and lightly blurred paper map divides away lamp falloff and yellow cast;
 * the final smoothstep-like shoulder keeps antialiased ink instead of turning the page into a hard one-bit bitmap.
 */
export function enhanceBWScan(image) {
  if (!image || !image.data || image.width < 1 || image.height < 1 || image.data.length < image.width * image.height * 4) return image;
  const { data, width, height } = image, count = width * height, gray = new Uint8ClampedArray(count);
  for (let n = 0, i = 0; n < count; n++, i += 4) gray[n] = 0.22 * data[i] + 0.55 * data[i + 1] + 0.23 * data[i + 2];
  const small = downsampleGray(gray, width, height, 400), sw = small.width, sh = small.height;
  const scale = Math.min(sw / width, sh / height);
  const radius = Math.max(2, Math.round(width * 0.017 * scale));
  const dilated = morphGray(small.data, sw, sh, radius, true);
  const closed = morphGray(dilated, sw, sh, radius, false);
  const background = blurGray(closed, sw, sh, Math.max(1, Math.round(width * 0.003 * scale)));
  const blueMinusRed = new Uint8ClampedArray(sw * sh);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    const sx = Math.min(width - 1, Math.floor((x + 0.5) * width / sw));
    const sy = Math.min(height - 1, Math.floor((y + 0.5) * height / sh));
    const i = (sy * width + sx) * 4;
    blueMinusRed[y * sw + x] = data[i + 2] - data[i] + 128;
  }
  const blueBackground = blurGray(blueMinusRed, sw, sh, radius * 2);
  const x0s = new Uint16Array(width), x1s = new Uint16Array(width), axs = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    const bx = width === 1 ? 0 : x * (sw - 1) / (width - 1), x0 = Math.floor(bx);
    x0s[x] = x0; x1s[x] = Math.min(sw - 1, x0 + 1); axs[x] = bx - x0;
  }
  const blueStrength = new Float32Array(count), smoothRow = new Float32Array(width);
  for (let y = 0, n = 0; y < height; y++) {
    const by = height === 1 ? 0 : y * (sh - 1) / (height - 1), y0 = Math.floor(by), y1 = Math.min(sh - 1, y0 + 1), ay = by - y0;
    const row0 = y0 * sw, row1 = y1 * sw;
    for (let x = 0; x < width; x++, n++) {
      const x0 = x0s[x], x1 = x1s[x], ax = axs[x], i = n * 4;
      const topBlue = blueBackground[row0 + x0] * (1 - ax) + blueBackground[row0 + x1] * ax;
      const bottomBlue = blueBackground[row1 + x0] * (1 - ax) + blueBackground[row1 + x1] * ax;
      const localBgBlueMinusRed = topBlue * (1 - ay) + bottomBlue * ay - 128;
      blueStrength[n] = (data[i + 2] - data[i]) - localBgBlueMinusRed;
    }
  }
  const smoothRadius = 3, ridgeDistance = clamp(Math.round(height * 0.0045), 4, 9);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) smoothRow[x] = blueStrength[row + x];
    let sum = 0;
    for (let x = 0; x <= Math.min(width - 1, smoothRadius); x++) sum += smoothRow[x];
    for (let x = 0; x < width; x++) {
      if (x) {
        const add = x + smoothRadius, remove = x - smoothRadius - 1;
        if (add < width) sum += smoothRow[add];
        if (remove >= 0) sum -= smoothRow[remove];
      }
      const samples = Math.min(width - 1, x + smoothRadius) - Math.max(0, x - smoothRadius) + 1;
      blueStrength[row + x] = sum / samples;
    }
  }
  for (let y = 0, n = 0, i = 0; y < height; y++) {
    const by = height === 1 ? 0 : y * (sh - 1) / (height - 1), y0 = Math.floor(by), y1 = Math.min(sh - 1, y0 + 1), ay = by - y0;
    const row0 = y0 * sw, row1 = y1 * sw;
    const aboveRow = Math.max(0, y - ridgeDistance) * width, belowRow = Math.min(height - 1, y + ridgeDistance) * width;
    for (let x = 0; x < width; x++, n++, i += 4) {
      const x0 = x0s[x], x1 = x1s[x], ax = axs[x];
      const top = background[row0 + x0] * (1 - ax) + background[row0 + x1] * ax;
      const bottom = background[row1 + x0] * (1 - ax) + background[row1 + x1] * ax;
      const paper = top * (1 - ay) + bottom * ay;
      const normalized = clamp(255 * gray[n] / Math.max(24, paper), 0, 255);
      let bwVal;
      if (normalized <= 160) bwVal = 12 * normalized / 160;
      else if (normalized >= 218) bwVal = 255;
      else {
        const t = (normalized - 160) / 58;
        bwVal = 12 + 243 * t * t * (3 - 2 * t);
      }
      const smoothed = blueStrength[n];
      const ridge = smoothed - 0.5 * (blueStrength[aboveRow + x] + blueStrength[belowRow + x]);
      let lineVal = 255;
      if (bwVal >= 160 && (data[i] !== data[i + 1] || data[i + 1] !== data[i + 2]) && ridge > 3 && smoothed > 2.5) {
        const strength = clamp((ridge - 3) / 8, 0, 1);
        lineVal = 210 - 35 * strength;
      }
      const finalVal = Math.min(bwVal, lineVal);
      data[i] = data[i + 1] = data[i + 2] = finalVal; data[i + 3] = 255;
    }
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
