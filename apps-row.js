// t560u pass 3 (Blake 3:24 PM ET: "Make it so the customer can see you can scroll the apps list."): pure layout maths for the
// home apps row, shared by harness.js and the Node check checks/t560u-apps-scroll.mjs. No DOM, no side effects.
// Tiles NEVER shrink to fit (size = round(vw * 0.225) clamp 56..100 on a phone, 106..129 on desktop, labels 0.16 * size).
// When the row is wider than the viewport it scrolls (native overflow-x + scroll-snap, see harness.css .zg-track) and the next
// tile peeks past the right edge at rest (30-45% visible) so the customer can see there is more. When it fits, the row is centred
// as before, with no peek, no fades and no dots.
import { widthOnlyPhone } from './shared/device.js';   // t640u predicates step: the H9 width-only phone rule (vw < 600), one owner
export const GAP = 16;          // px between tiles
export const PEEK_MIN = 0.25;
export const PEEK_MAX = 0.6;
export const PAD_SLACK_LO = 8;    // leading pad may go this far under the margin ...
export const PAD_SLACK_HI = 40;   // ... or this far over it, to land the peek (the pad is only the start offset)

export function tileSize(vw, phone) {
  return phone
    ? Math.max(56, Math.min(100, Math.round(vw * 0.225)))
    : Math.round(Math.min(129, Math.max(106, vw * 0.168)));
}

// rowLayout({ vw, count, sc, sl }) -> { size, vwid, pitch, labelPx, overflow, centred, leftPad, rightPad, contentW,
//   peekFraction, dots, fade, rowMin, phone }
//   sc = tiles.s phone scale (default 1), sl = left safe-area inset.
export function rowLayout({ vw, count, sc = 1, sl = 0, phone }) {
  if (phone === undefined) phone = widthOnlyPhone(vw);
  const n = Math.max(1, count | 0);
  const margin = phone ? 16 : 24;
  const rowMin = Math.max(margin, sl + margin);
  const size = tileSize(vw, phone);
  const vwid = phone ? size * (sc > 0 ? sc : 1) : size;   // visual tile width
  const pitch = vwid + GAP;
  const total = n * vwid + (n - 1) * GAP;
  const labelPx = size * 0.16;                            // harness.css .zg-label font-size
  const overflow = total > vw - 2 * rowMin + 0.5;
  if (!overflow) {
    return { size, vwid, pitch, labelPx, overflow: false, centred: true, leftPad: (vw - total) / 2, rightPad: (vw - total) / 2,
      contentW: vw, peekFraction: 0, dots: 0, fade: false, rowMin, phone };
  }
  // overflowing: pick k whole tiles (+ gaps) in view and a leading pad so the next tile shows PEEK_TARGET of itself.
  let leftPad = rowMin, best = null;
  for (let k = 1; k < n; k++) {
    // pad range that shows 30-45% of tile k (tile k starts at pad + k * pitch), within the allowed slack around the margin
    const lo = Math.max(rowMin - PAD_SLACK_LO, vw - k * pitch - 0.45 * vwid);
    const hi = Math.min(rowMin + PAD_SLACK_HI, vw - k * pitch - 0.3 * vwid);
    if (lo > hi) continue;
    const pad = Math.max(lo, Math.min(hi, rowMin));    // closest to the normal margin
    if (best === null || Math.abs(pad - rowMin) < Math.abs(best - rowMin)) best = pad;
  }
  // no pad lands 30-45%: take the smallest allowed start so the most of the next tile shows
  leftPad = best !== null ? best : rowMin - PAD_SLACK_LO;
  // fraction of the first off-screen tile that shows at rest
  let k = 0;
  while (k < n && leftPad + k * pitch + vwid <= vw + 0.5) k++;     // tiles fully visible
  const peekFraction = k < n ? Math.max(0, Math.min(1, (vw - (leftPad + k * pitch)) / vwid)) : 0;
  const rightPad = rowMin;
  return { size, vwid, pitch, labelPx, overflow: true, centred: false, leftPad, rightPad,
    contentW: leftPad + total + rightPad, peekFraction,
    dots: pagePositions({ maxScroll: Math.max(0, leftPad + total + rightPad - vw), pitch, count: n }).length, fade: true, rowMin, phone };
}

// t560u pass 4: where the dots go. Dots are DOT_H tall (the 24 px tap target). Prefer the gap between the visible tile bottom and
// the Explore pill top (centred, >= DOT_CLEAR px clear each side); if the gap is too small, put them just above the visible tile top.
// All values are viewport y in px. Returns { y, where: 'gap' | 'above' }.
export const DOT_H = 24;
export const DOT_CLEAR = 4;
export function dotsPlacement({ tilesTop, tilesBottom, exploreTop }) {
  const gapTop = tilesBottom + DOT_CLEAR;
  const gapBot = exploreTop - DOT_CLEAR;
  if (Number.isFinite(exploreTop) && gapBot - gapTop >= DOT_H) return { y: gapTop + (gapBot - gapTop - DOT_H) / 2, where: 'gap' };
  return { y: tilesTop - DOT_CLEAR - DOT_H, where: 'above' };
}

// t560u pass 5: dots = reachable scroll-snap rest positions ("pages"). Tile i snaps at i * pitch but the track can't scroll past
// maxScroll, so those starts clamp; positions = min(i * pitch, maxScroll) deduplicated (within 1 px). Pure.
export function pagePositions({ maxScroll, pitch, count }) {
  const out = [];
  const ms = Math.max(0, maxScroll || 0);
  for (let i = 0; i < Math.max(0, count | 0); i++) {
    const p = Math.min(i * pitch, ms);
    if (out.length === 0 || p - out[out.length - 1] > 1) out.push(p);
  }
  return out;
}

// scroll position -> index of the active dot (nearest reachable position). Pure.
export function activeDot({ scrollLeft, positions }) {
  let best = 0;
  for (let i = 1; i < positions.length; i++) if (Math.abs(positions[i] - scrollLeft) < Math.abs(positions[best] - scrollLeft)) best = i;
  return best;
}
