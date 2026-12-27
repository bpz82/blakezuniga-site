// zp-member/notes/zp-notebook-scan-engine.js — hands-free flip-through decisions for the notebook scanner (Blake t1315u). Pure: numbers and
// { data, width, height } RGBA pixels only, no DOM, camera or network, so Node checks run the exact code the phone runs.
// Imported only by zp-notebook-scanner.js (master-only, loaded on tap), so customers never download it.

export const ANALYSIS = Object.freeze({ width: 160, height: 220, everyMs: 140 }); // ~7 frames a second on a tiny portrait canvas
export const GUIDE = Object.freeze({ widthShare: 0.86, aspect: 1.36, topShare: 0.11, bottomShare: 0.2 }); // tall portrait page guide between the floating bars
const STEADY_MS = 800, MOTION_MAX = 5.5, CHANGE_MIN = 9, SIGNATURE = Object.freeze({ width: 16, height: 20 });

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

/** Compact page signature: 16 x 20 block averages with the mean removed, so light changes do not look like a new page. */
export function pageSignature(gray, width, height) {
  const { width: sw, height: sh } = SIGNATURE, out = new Float32Array(sw * sh);
  for (let sy = 0; sy < sh; sy++) for (let sx = 0; sx < sw; sx++) {
    const x0 = Math.floor(sx * width / sw), x1 = Math.max(x0 + 1, Math.floor((sx + 1) * width / sw));
    const y0 = Math.floor(sy * height / sh), y1 = Math.max(y0 + 1, Math.floor((sy + 1) * height / sh));
    let sum = 0, count = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { sum += gray[y * width + x]; count++; }
    out[sy * sw + sx] = sum / count;
  }
  const mean = out.reduce((a, b) => a + b, 0) / out.length;
  return out.map((v) => v - mean);
}

export function signatureDistance(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  let sum = 0;
  for (let n = 0; n < a.length; n++) sum += Math.abs(a[n] - b[n]);
  return sum / a.length;
}

/**
 * Flip-through state machine. Feed it one analysis frame per tick; it answers whether to capture now.
 * moving -> steady for STEADY_MS -> capture -> the same page never captures again -> a clearly different page -> steady -> capture.
 */
export function createAutoCapture() {
  let prev = null, steadyFrom = null, held = null;
  const answer = (status, phase, progress = 0, capture = false) => ({ capture, status, phase, progress });
  return {
    /** Forget the last captured page (after Undo), so the page in view can be scanned again. */
    forget() { held = null; steadyFrom = null; },
    /** A manual shutter: remember this page so Auto does not scan it again right after. */
    noteCaptured(gray, width, height) { held = pageSignature(gray, width, height); steadyFrom = null; },
    tick(gray, width, height, now) {
      const motion = frameMotion(prev, gray);
      prev = gray;
      if (!pagePresence(gray, width, height).present) {
        steadyFrom = null;
        return answer(held ? 'Turn to next page…' : 'Point the camera at a page…', 'seek');
      }
      const signature = pageSignature(gray, width, height);
      if (held) {
        if (signatureDistance(signature, held) < CHANGE_MIN) { steadyFrom = null; return answer('Turn to next page…', 'wait'); }
        held = null;
      }
      if (motion > MOTION_MAX) { steadyFrom = null; return answer(motion > MOTION_MAX * 3 ? 'Flip to next page…' : 'Hold steady…', 'move'); }
      if (steadyFrom === null) steadyFrom = now;
      const progress = Math.min(1, (now - steadyFrom) / STEADY_MS);
      if (progress < 1) return answer('Hold steady…', 'lock', progress);
      held = signature;
      steadyFrom = null;
      return answer('Scanned', 'captured', 1, true);
    },
  };
}
