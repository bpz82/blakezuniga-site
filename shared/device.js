// Device-class tests: the ONE owner (Modular bylaw). Four separate predicates on purpose; they are NOT the same
// question and merging them changes behaviour on touch laptops, tablets and browsers without matchMedia.
// All are functions (not import-time constants): each caller evaluates at the same moment as its old inline code.

// Any touch input: coarse primary pointer OR ontouchstart. No-matchMedia safe. False if anything throws.
export function touchInput() {
  try { return !!((window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window); } catch (_) { return false; }
}

// Phone tier for texture/quality choices: coarse pointer, ontouchstart, or a short screen side. False if anything throws.
export function phoneTier() {
  try { return matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || Math.min(screen.width, screen.height) < 600; } catch (_) { return false; }
}

// Returns a live reader: the MediaQueryList is made once (when called), `.matches` is read at every call.
// Coarse primary pointer only ('ontouchstart' alone is the fallback ONLY when matchMedia is missing).
export function coarseNow() {
  const mq = window.matchMedia ? matchMedia('(pointer: coarse)') : null;
  return () => (mq ? mq.matches : 'ontouchstart' in window);
}

// Light-slot test: true on a coarse pointer. May throw (as the old inline code did); callers keep their own try/catch.
export function lightSlotCoarse() {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}
