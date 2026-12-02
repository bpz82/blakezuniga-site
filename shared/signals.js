// t640u step 10 (H3, H8): the one writer for the scene mode and the intro reveal signals.
// A small DOM helper (document.body + CustomEvent on document). No THREE. Never throws.
//   setMode(m)              sets body.dataset.mode AND dispatches 'zg:mode' (detail m)
//   onMode(fn)              calls fn(mode) on every 'zg:mode'; returns an unsubscribe function
//   setReveal(phase, extra) sets/removes class zg-reveal-done, body.dataset.reveal ('widgets' -> 'down')
//                           AND dispatches 'zg:reveal' (detail Object.assign({ phase }, extra)) together
// Readers (body[data-mode] CSS, MutationObservers, zg:mode / zg:reveal listeners) are unchanged.

export function setMode(m) {
  try {
    const b = document.body;
    if (!b) return;
    b.dataset.mode = m;
    document.dispatchEvent(new CustomEvent('zg:mode', { detail: m }));
  } catch (_) {
    /* ignore */
  }
}

export function onMode(fn) {
  const h = (e) => { try { fn(e && e.detail); } catch (_) { /* ignore */ } };
  try { document.addEventListener('zg:mode', h); } catch (_) { /* ignore */ }
  return () => { try { document.removeEventListener('zg:mode', h); } catch (_) { /* ignore */ } };
}

export function setReveal(phase, extra) {
  try {
    const b = document.body;
    if (!b) return;
    if (phase === 'done') b.classList.add('zg-reveal-done');
    else b.classList.remove('zg-reveal-done');
    b.dataset.reveal = phase === 'widgets' ? 'down' : phase;
    document.dispatchEvent(new CustomEvent('zg:reveal', { detail: Object.assign({ phase }, extra || {}) }));
  } catch (_) {
    /* ignore */
  }
}
