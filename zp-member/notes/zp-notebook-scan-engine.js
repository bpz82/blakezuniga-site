// zp-member/notes/zp-notebook-scan-engine.js — hands-free flip-through decisions for the notebook scanner (Blake t1315u). Pure: numbers and
// { data, width, height } RGBA pixels only, no DOM, camera or network, so Node checks run the exact code the phone runs.
// Imported only by zp-notebook-scanner.js (master-only, loaded on tap), so customers never download it.

export const ANALYSIS = Object.freeze({ width: 96, height: 128, everyMs: 100 }); // 10 fps on a tiny portrait canvas
export const GUIDE = Object.freeze({ widthShare: 0.86, aspect: 1.36, topShare: 0.11, bottomShare: 0.2 }); // tall portrait page guide between the floating bars
const STEADY_MS = 320, MOTION_MAX = 11, FLIP_MOTION = 22;
const CHANGE_MIN = 2, FLIP_CHANGE_MIN = 1.25, SIGNATURE = Object.freeze({ width: 32, height: 40 });

const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Tall portrait page guide in view (CSS px) coordinates, centred in the space between the top bar and the bottom controls. */
export function portraitGuide(viewWidth, viewHeight) {
  const top = viewHeight * GUIDE.topShare, bottom = viewHeight * (1 - GUIDE.bottomShare), room = bottom - top;
  let width = viewWidth * GUIDE.widthShare, height = width * GUIDE.aspect;
  if (height > room) { height = room; width = Math.min(width, height / GUIDE.aspect); }
  return { left: (viewWidth - width) / 2, top: top + (room - height) / 2, width, height };
}

/**
 * Where the video pixels land inside a view that shows them with object-fit: cover.
 * view point = video point * scale + offset; the parts outside the view are cropped away.
 */
export function coverTransform(view, video) {
  const scale = Math.max(view.width / video.width, view.height / video.height);
  return { scale, offsetX: (view.width - video.width * scale) / 2, offsetY: (view.height - video.height * scale) / 2 };
}

/** A view rectangle -> the same rectangle in video pixels, clamped to the frame. */
export function viewRectToVideo(rect, view, video) {
  const { scale, offsetX, offsetY } = coverTransform(view, video);
  const left = Math.max(0, (rect.left - offsetX) / scale), top = Math.max(0, (rect.top - offsetY) / scale);
  const right = Math.min(video.width, (rect.left + rect.width - offsetX) / scale), bottom = Math.min(video.height, (rect.top + rect.height - offsetY) / scale);
  return { left, top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
}

export const rectQuad = ({ left, top, width, height }) => [{ x: left, y: top }, { x: left + width, y: top }, { x: left + width, y: top + height }, { x: left, y: top + height }];

/** A quad found in a small copy of a video rectangle -> the same quad in video pixels. */
export const quadFromCrop = (quad, crop, small) => quad.map((p) => ({ x: crop.left + p.x * crop.width / small.width, y: crop.top + p.y * crop.height / small.height }));

export function toGray({ data, width, height }) {
  const gray = new Uint8Array(width * height);
  for (let n = 0; n < gray.length; n++) gray[n] = lum(data[n * 4], data[n * 4 + 1], data[n * 4 + 2]);
  return gray;
}

/** Mean absolute change per pixel between two analysis frames (0-255). */
export function frameMotion(prev, next) {
  if (!prev || prev.length !== next.length) return 255;
  let sum = 0;
  for (let n = 0; n < next.length; n++) sum += Math.abs(next[n] - prev[n]);
  return sum / next.length;
}

/** A real page in the guide: bright paper, and enough ink / edge detail that a dark table or a blurry mid-flip frame is rejected. */
export function pagePresence(gray, width, height) {
  let sum = 0, edges = 0, edgeCount = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const n = y * width + x;
    sum += gray[n];
    if (x > 0) { edges += Math.abs(gray[n] - gray[n - 1]); edgeCount++; }
    if (y > 0) { edges += Math.abs(gray[n] - gray[n - width]); edgeCount++; }
  }
  const mean = sum / gray.length, sharpness = edges / Math.max(1, edgeCount);
  return { mean, sharpness, present: mean >= 105 && sharpness >= 1.6 };
}

/**
 * Handwriting-layout fingerprint: 32 x 40 cell means, then a local high-pass that keeps dark ink deficits.
 * Uniform paper colour and broad lighting gradients cancel; handwriting strokes and paragraph placement remain.
 */
export function pageSignature(gray, width, height) {
  const { width: sw, height: sh } = SIGNATURE, cells = new Float32Array(sw * sh), out = new Float32Array(sw * sh);
  for (let sy = 0; sy < sh; sy++) for (let sx = 0; sx < sw; sx++) {
    const x0 = Math.floor(sx * width / sw), x1 = Math.max(x0 + 1, Math.floor((sx + 1) * width / sw));
    const y0 = Math.floor(sy * height / sh), y1 = Math.max(y0 + 1, Math.floor((sy + 1) * height / sh));
    let sum = 0, count = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { sum += gray[y * width + x]; count++; }
    cells[sy * sw + sx] = sum / count;
  }
  for (let sy = 0; sy < sh; sy++) for (let sx = 0; sx < sw; sx++) {
    let sum = 0, count = 0;
    for (let y = Math.max(0, sy - 1); y <= Math.min(sh - 1, sy + 1); y++) {
      for (let x = Math.max(0, sx - 1); x <= Math.min(sw - 1, sx + 1); x++) { sum += cells[y * sw + x]; count++; }
    }
    const n = sy * sw + sx;
    out[n] = Math.max(0, sum / count - cells[n]);
  }
  return out;
}

function plainDistance(a, b) {
  let sum = 0;
  for (let n = 0; n < a.length; n++) sum += Math.abs(a[n] - b[n]);
  return sum / a.length;
}

function alignedDistance(a, b, dx, dy) {
  const { width: sw, height: sh } = SIGNATURE;
  let sum = 0, count = 0;
  for (let y = 0; y < sh; y++) {
    const by = y + dy;
    if (by < 0 || by >= sh) continue;
    for (let x = 0; x < sw; x++) {
      const bx = x + dx;
      if (bx < 0 || bx >= sw) continue;
      sum += Math.abs(a[y * sw + x] - b[by * sw + bx]); count++;
    }
  }
  return count ? sum / count : Infinity;
}

/** Mean ink-layout distance, allowing one signature cell of hand tremor in any direction. */
export function signatureDistance(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  if (a.length !== SIGNATURE.width * SIGNATURE.height) return plainDistance(a, b);
  let best = Infinity;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) best = Math.min(best, alignedDistance(a, b, dx, dy));
  return best;
}

/**
 * Flip-through state machine. Feed it one analysis frame per tick; it answers whether to capture now.
 * moving -> steady for STEADY_MS -> capture -> TURN_PAGE -> a different ink layout -> steady -> capture.
 */
export function createAutoCapture() {
  let prev = null, steadyFrom = null, held = null, flipped = false;
  const answer = (status, phase, progress = 0, capture = false) => ({ capture, status, phase, progress });
  const turn = () => answer('Flip page', 'turn');
  return {
    /** Forget the last captured page (after Undo), so the page in view can be scanned again. */
    forget() { held = null; steadyFrom = null; flipped = false; },
    /** A manual shutter: remember this page so Auto does not scan it again right after. */
    noteCaptured(gray, width, height) { prev = gray; held = pageSignature(gray, width, height); steadyFrom = null; flipped = false; },
    tick(gray, width, height, now) {
      const motion = frameMotion(prev, gray);
      prev = gray;
      if (held && motion >= FLIP_MOTION) flipped = true;
      if (!pagePresence(gray, width, height).present) {
        steadyFrom = null;
        return held ? turn() : answer('Point the camera at a page…', 'seek');
      }
      const signature = pageSignature(gray, width, height);
      if (held) {
        if (motion > MOTION_MAX) { steadyFrom = null; return turn(); }
        const distance = signatureDistance(signature, held);
        const changed = distance >= CHANGE_MIN || (flipped && distance >= FLIP_CHANGE_MIN);
        if (!changed) { steadyFrom = null; return turn(); }
        held = null; steadyFrom = null; flipped = false;
      }
      if (motion > MOTION_MAX) {
        steadyFrom = null;
        return answer(motion >= FLIP_MOTION ? 'Flip page' : 'Hold steady…', 'move');
      }
      if (steadyFrom === null) steadyFrom = now;
      const progress = Math.min(1, (now - steadyFrom) / STEADY_MS);
      if (progress < 1) return answer('Hold steady…', 'lock', progress);
      held = signature;
      steadyFrom = null;
      flipped = false;
      return answer('Flip page', 'captured', 1, true);
    },
  };
}
