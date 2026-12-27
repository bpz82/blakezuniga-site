// zp-member/notes/zp-notebook-scan-engine.js — hands-free flip-through decisions for the notebook scanner (Blake t1315u). Pure: numbers and
// { data, width, height } RGBA pixels only, no DOM, camera or network, so Node checks run the exact code the phone runs.
// Imported only by zp-notebook-scanner.js (master-only, loaded on tap), so customers never download it.

export const ANALYSIS = Object.freeze({ width: 96, height: 128, everyMs: 100 }); // 10 fps on a tiny portrait canvas
export const GUIDE = Object.freeze({ widthShare: 0.86, aspect: 1.29, topShare: 0.11, bottomShare: 0.2 }); // tall portrait page guide between the floating bars
const STEADY_MS = 550, MOTION_MAX = 11, FLIP_MOTION = 20, CAPTURE_COOLDOWN_MS = 900;
const SHARPNESS_MIN = 80, FLIP_CHANGE_MIN = 0.36, SIGNATURE = Object.freeze({ width: 32, height: 40 });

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

/** Variance of the four-neighbour Laplacian; low values mean a soft or out-of-focus RGBA frame. */
export function laplacianVariance({ data, width, height }) {
  if (width < 3 || height < 3) return 0;
  const gray = toGray({ data, width, height });
  let sum = 0, squares = 0, count = 0;
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const n = y * width + x;
    const value = 4 * gray[n] - gray[n - 1] - gray[n + 1] - gray[n - width] - gray[n + width];
    sum += value;
    squares += value * value;
    count++;
  }
  const mean = sum / count;
  return Math.max(0, squares / count - mean * mean);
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

function alignedCosine(a, b, dx, dy) {
  const { width: sw, height: sh } = SIGNATURE;
  let dot = 0, aEnergy = 0, bEnergy = 0;
  for (let y = 0; y < sh; y++) {
    const by = y + dy;
    if (by < 0 || by >= sh) continue;
    for (let x = 0; x < sw; x++) {
      const bx = x + dx;
      if (bx < 0 || bx >= sw) continue;
      const av = a[y * sw + x], bv = b[by * sw + bx];
      dot += av * bv; aEnergy += av * av; bEnergy += bv * bv;
    }
  }
  if (aEnergy < 1e-12 && bEnergy < 1e-12) return 1;
  if (aEnergy < 1e-12 || bEnergy < 1e-12) return 0;
  return dot / Math.sqrt(aEnergy * bEnergy);
}

/** Exposure-invariant ink-layout distance, allowing two signature cells of hand tremor in any direction. */
export function signatureDistance(a, b) {
  if (!a || !b || a.length !== b.length || a.length !== SIGNATURE.width * SIGNATURE.height) return Infinity;
  let best = -Infinity;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) best = Math.max(best, alignedCosine(a, b, dx, dy));
  return Math.max(0, Math.min(1, 1 - best));
}

/**
 * Flip-through state machine. Feed it one analysis frame per tick; it answers whether to capture now.
 * moving -> steady for STEADY_MS -> capture -> TURN_PAGE -> a different ink layout -> steady -> capture.
 */
export function createAutoCapture() {
  let prev = null, steadyFrom = null, held = null, flipped = false, flipFrames = 0, capturedAt = -Infinity;
  const answer = (status, phase, progress = 0, capture = false) => ({ capture, status, phase, progress });
  const turn = () => answer('Flip page', 'turn');
  const forget = () => { held = null; steadyFrom = null; flipped = false; flipFrames = 0; capturedAt = -Infinity; };
  const pause = () => { prev = null; steadyFrom = null; flipped = false; flipFrames = 0; };
  return {
    reset() { prev = null; forget(); },
    /** Pause analysis without forgetting the captured-page lock or losing time while a viewer is open. */
    pause,
    /** Forget the last captured page (after Undo), so the page in view can be scanned again. */
    forget,
    /** A manual shutter: remember this page so Auto does not scan it again right after. */
    noteCaptured(gray, width, height, now = -Infinity) { prev = gray; held = pageSignature(gray, width, height); steadyFrom = null; flipped = false; flipFrames = 0; capturedAt = now; },
    tick(gray, width, height, now, sharpness = 0) {
      const motion = frameMotion(prev, gray);
      prev = gray;
      if (held !== null) {
        flipFrames = motion >= FLIP_MOTION ? flipFrames + 1 : 0;
        if (flipFrames >= 3) flipped = true; // latched only by sustained motion, never one-frame jitter
      }
      if (held !== null && now - capturedAt < CAPTURE_COOLDOWN_MS) return turn();
      if (sharpness < SHARPNESS_MIN) {
        steadyFrom = null;
        return answer('Focusing…', 'focus');
      }
      if (!pagePresence(gray, width, height).present) {
        steadyFrom = null;
        return held !== null ? turn() : answer('Point the camera at a page…', 'seek');
      }
      const signature = pageSignature(gray, width, height);
      if (held !== null) {
        if (motion > MOTION_MAX) { steadyFrom = null; return turn(); }
        const distance = signatureDistance(signature, held);
        const changed = flipped && distance >= FLIP_CHANGE_MIN;
        if (!changed) { steadyFrom = null; return turn(); }
        held = null; steadyFrom = null; flipped = false; flipFrames = 0;
      }
      if (motion > MOTION_MAX) {
        steadyFrom = null;
        return answer(motion >= FLIP_MOTION ? 'Flip page' : 'Hold steady…', 'move');
      }
      if (steadyFrom === null) steadyFrom = now;
      const progress = Math.min(1, (now - steadyFrom) / STEADY_MS);
      if (progress < 1) return answer('Hold steady…', 'lock', progress);
      held = signature;
      capturedAt = now;
      steadyFrom = null;
      flipped = false;
      flipFrames = 0;
      return answer('Flip page', 'captured', 1, true);
    },
  };
}
