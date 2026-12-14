// shared/device.js: the device rules (t640u step 6; F4 device rule copies, F5 light slot). Owns PHONE_TIER, TOUCH_INPUT,
// coarseNow, reducedMotion, LIGHT_SLOT_COARSE, anisoFor. The viewport (width < 600 or portrait) is NOT here: layout/doc.js viewportOf.
// Constants are evaluated once, at import; evaluation never throws (each value has its own try/catch). Imports nothing. Append-only.
//
// THREE separate questions, kept separate on purpose (merging them changes behaviour on touch laptops and tablets with keyboards):
//   Q1 image budget  PHONE_TIER             coarse || touch handler || min(screen w, h) < 600   (was index.html MOBILE, amp.js AMP10_PHONE)
//   Q2 touch input   TOUCH_INPUT (boot)     coarse || touch handler                               (was index.html TOUCH, amp-walk isTouch,
//                                                                                                   amp-chrome body.touch / HINT_WALK_TOUCH)
//                    coarseNow() (live)     the coarse media query; the touch handler only when there is no matchMedia (walk-help.js)
//   Q3 reduced motion reducedMotion() (live)
// F5: LIGHT_SLOT_COARSE is the ONE value behind both the index.html AMP7_SLOTS point light and the amp13/amp.js pilot pointLight,
// so the scene light count (and so every shader program) cannot drift between them (t166u recompile freeze).

const COARSE = '(pointer: coarse)';
const coarseBoot = () => !!(window.matchMedia && matchMedia(COARSE).matches);   // no window (bare Node): throws, caught by each caller

// Q2 boot-time: was `(window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window` (index.html TOUCH).
export const TOUCH_INPUT = (() => { try { return coarseBoot() || 'ontouchstart' in window; } catch (_) { return false; } })();

// Q1: was `TOUCH || Math.min(screen.width, screen.height) < 600` (index.html MOBILE; amp.js AMP10_PHONE is the same test).
export const PHONE_TIER = TOUCH_INPUT || (() => { try { return Math.min(screen.width, screen.height) < 600; } catch (_) { return false; } })();

// Q2 live: walk-help.js `mq ? mq.matches : 'ontouchstart' in window`, mq = the coarse MediaQueryList (read live on every call).
const COARSE_MQ = (() => { try { return window.matchMedia ? matchMedia(COARSE) : null; } catch (_) { return null; } })();
export function coarseNow() {
  try { return !!(COARSE_MQ ? COARSE_MQ.matches : 'ontouchstart' in window); } catch (_) { return false; }
}

// Q3 live: was `!!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)` in a try/catch (false on error).
export function reducedMotion() {
  try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; }
}

// F5: true = coarse pointer = NO pilot point light (index.html AMP7_SLOTS keeps 2 slots, amp.js pilot gets pointLight:false).
// Was index.html `try { if (!(window.matchMedia && matchMedia(coarse).matches)) AMP7_SLOTS.push(PointLight) } catch {}` and
// amp.js `!(typeof matchMedia === 'function' && matchMedia(coarse).matches)`. No matchMedia: false (both sites added the light).
// If the media query itself throws, true: index.html's try/catch skipped the point light then, and the slot count is what the
// amp's pilot must match (today amp.js had no light at all in that case: setPilot's catch kept the old pilot). No window at all
// (bare Node): false (desktop), as amp.js's `typeof matchMedia === 'function'` guard gave.
export const LIGHT_SLOT_COARSE = (() => {
  if (typeof window === 'undefined') return false;
  try { return coarseBoot(); } catch (_) { return true; }
})();

// Was index.html `Math.min(renderer.capabilities.getMaxAnisotropy(), MOBILE ? 4 : 8)` (Q.aniso). Same formula; the caller passes
// its renderer (a bad renderer throws here exactly as the inline formula did).
export function anisoFor(renderer) {
  return Math.min(renderer.capabilities.getMaxAnisotropy(), PHONE_TIER ? 4 : 8);
}

// t640u predicates step (Blake via the parent, 2:05 AM ET Dec 2): two more rules moved here VERBATIM. Each is its OWN rule, not an
// alias of TOUCH_INPUT / PHONE_TIER / coarseNow, and not layout/doc.js viewportOf (merging any of them changes behaviour).
// Q4 touch points: was zuniga-philosophy/zp-landing.js start3D() `(navigator.maxTouchPoints || 0) > 0`. Read live at call time, NO
// try/catch (as the inline expression: no navigator throws exactly as before). zp-landing calls it at the same spot.
export function hasTouchPoints() {
  return (navigator.maxTouchPoints || 0) > 0;
}
// H9 width-only phone: was apps-row.js rowLayout `phone = vw < 600` and harness.js `vw < 600` (tile scale, row margin, phone flag).
// Width only, portrait ignored: DISTINCT from viewportOf (`w < 600 || w < h`), which stays in layout/doc.js.
export function widthOnlyPhone(vw) {
  return vw < 600;
}

// t965u F1 (ChatGPT review, call-time reads). APPEND-ONLY: function declarations, NO import-time work. The constants above are
// sampled once when this module first evaluates; a caller that used to read the device at its own moment (module evaluation of a
// lazy module, driver creation, init(), a boot statement) calls one of these at that SAME moment, so the answer is the one the
// pre-B1 inline code gave. Each is the formula of its constant, per-value try/catch, evaluated now.
// Q2 touch input at call time: the formula of TOUCH_INPUT.
export function touchInputNow() {
  try { return coarseBoot() || 'ontouchstart' in window; } catch (_) { return false; }
}
// Q1 image budget at call time: the formula of PHONE_TIER (touch first, then the small-screen test; each catches to false).
export function phoneTierNow() {
  return touchInputNow() || (() => { try { return Math.min(screen.width, screen.height) < 600; } catch (_) { return false; } })();
}
// amp13/amp.js AMP10_PHONE, exactly as it was: matchMedia called unconditionally, ONE try/catch, false on ANY throw (no
// matchMedia, or a throwing query, is false even on a small touch screen: NOT the same as phoneTierNow in those cases).
export function ampPhoneTierNow() {
  try { return matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || Math.min(screen.width, screen.height) < 600; } catch (_) { return false; }
}
// anisoFor with the phone flag passed by the caller (index.html passes the MOBILE it already derived at boot).
export function anisoForTier(renderer, phone) {
  return Math.min(renderer.capabilities.getMaxAnisotropy(), phone ? 4 : 16);   // t1017 review: desktop 16x (was 8x): the tortoise pickguard / body photo stay sharp at grazing close-up angles
}
// t965u G1 (ChatGPT review r4, boot parity). APPEND-ONLY. index.html sampled touch ONCE at boot (`const TOUCH = ...`) and derived
// MOBILE from that same TOUCH (`TOUCH || Math.min(screen.width, screen.height) < 600`): given the already-sampled touch value, this is
// that formula (touch first, short-circuit; the small-screen test only runs when touch is false; it catches to false).
export function phoneTierFromTouch(touch) {
  return touch || (() => { try { return Math.min(screen.width, screen.height) < 600; } catch (_) { return false; } })();
}

// t1017 (speed round, Blake): walk-help.js listened to an undefined `mq` (a leftover of the t965u refactor), so the walking-controls card never started.
// The coarse MediaQueryList is owned here (COARSE_MQ above); this is the one way to follow it. Calls fn() when the primary pointer's coarse state changes.
// Returns true when a listener was attached, false when there is nothing to follow (no matchMedia / a throwing query). Never throws.
export function onCoarseChange(fn) {
  try {
    if (!COARSE_MQ) return false;
    try { COARSE_MQ.addEventListener('change', fn); } catch (_) { COARSE_MQ.addListener(fn); }
    return true;
  } catch (_) { return false; }
}
