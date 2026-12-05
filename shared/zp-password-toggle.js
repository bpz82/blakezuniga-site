/*
 * shared/zp-password-toggle.js (Blake t837u, Dec 5 2026, live testing: "the password page needs an option to SHOW the password while typing").
 * The ONE show/hide-password implementation in ZP. Every password input reuses it; nothing else sets type = 'text' on a password field.
 * Browser ESM, no imports, no window globals, no side effects on import. Its CSS rules live once, in ZP_PWTOGGLE_CSS below (structure only, no
 * colour or font literals: the button inherits currentColor and the page's own tokens); shared/zp-password-toggle.css is generated from it.
 *   ZP_PWTOGGLE_CSS                     the eye's rules as text (the sign-in form appends it to its own <style>; the .css file is built from it)
 *   attachPasswordToggle(input, opts?)  -> { button, show(), hide(), isShown() } | null   one eye <button type="button"> per input, idempotent
 *   watchPasswordInputs(root, opts?)    -> { stop() }   decorates every input[type=password] under root now and every one added later (MutationObserver)
 * Behaviour: a real <button> (keyboard focusable; Enter / Space reach the click handler natively), aria-label 'Show password' / 'Hide password',
 * aria-pressed 'false' / 'true'. pointerdown and mousedown are default-prevented so the input keeps focus (the phone keyboard stays up) and the caret
 * is kept: the selection range is restored after the type flips. While shown the input gets autocapitalize / autocorrect / spellcheck / autocomplete
 * off (so the password is not autocorrected or remembered as text); the original attributes are put back when hidden. A form reset hides it. A page
 * that re-renders (new input elements) starts hidden. An input we turned to type text carries data-zppt, so it is never decorated twice.
 * Caught: a failure to decorate one input never breaks the page (the input stays a plain password field).
 */
export const ZP_PWTOGGLE = Object.freeze({
  wrapClass: 'zppt-wrap',
  buttonClass: 'zppt-btn',
  markerAttr: 'data-zppt',
  svgNs: 'http://www.w3.org/2000/svg',
  copy: Object.freeze({ show: 'Show password', hide: 'Hide password' }),
  // attributes switched off while the password is visible (restored from what the input had before)
  shownAttrs: Object.freeze({ autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', autocomplete: 'off' }),
  // stroke icons (24 x 24 viewBox): eye = password hidden (tap to show); eye-off (struck) = password shown (tap to hide)
  iconEye: 'M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12zm11-3a3 3 0 100 6 3 3 0 000-6z',
  iconEyeOff: 'M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12zm11-3a3 3 0 100 6 3 3 0 000-6zM3 3l18 18',
});

// The eye's CSS rules, typed ONCE here (structure only: no colour or font literals; the eye inherits currentColor and the page's focus outline;
// tap target 44 x 44 px inside the field's right edge, the input keeps room for it). Hosts that inject their own <style> (shared/zp-signin-form.js)
// append this text; shared/zp-password-toggle.css (linked by the notes page) is GENERATED from it by tools/build-zp-password-toggle-css.mjs.
const W = '.' + ZP_PWTOGGLE.wrapClass, B = '.' + ZP_PWTOGGLE.buttonClass;
export const ZP_PWTOGGLE_CSS = `${W} { position: relative; display: block; }
${W} > input { padding-right: 48px; box-sizing: border-box; width: 100%; }
${B} { position: absolute; top: 50%; right: 0; transform: translateY(-50%); display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; min-width: 44px; min-height: 44px; margin: 0; padding: 0; border: 0; border-radius: 999px; background: transparent; color: inherit; opacity: .7; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
${B}[aria-pressed="true"] { opacity: 1; }
${B}:focus-visible { outline: 2px solid currentColor; outline-offset: -4px; opacity: 1; }
`;

function icon(doc, d) {
  const svg = doc.createElementNS(ZP_PWTOGGLE.svgNs, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '22');
  svg.setAttribute('height', '22');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const p = doc.createElementNS(ZP_PWTOGGLE.svgNs, 'path');
  p.setAttribute('d', d);
  svg.appendChild(p);
  return svg;
}

export function attachPasswordToggle(input, opts = {}) {
  try {
    if (!input || input.nodeType !== 1 || !input.parentNode) return null;
    if (input.getAttribute(ZP_PWTOGGLE.markerAttr) === '1') return input.__zpptApi || null;
    const doc = input.ownerDocument;
    const wrap = doc.createElement('span');
    wrap.setAttribute('class', ZP_PWTOGGLE.wrapClass);
    const button = doc.createElement('button');
    button.setAttribute('type', 'button');
    button.setAttribute('class', ZP_PWTOGGLE.buttonClass);
    const saved = {};
    let shown = false;

    const paint = () => {
      button.setAttribute('aria-pressed', shown ? 'true' : 'false');
      button.setAttribute('aria-label', shown ? ZP_PWTOGGLE.copy.hide : ZP_PWTOGGLE.copy.show);
      while (button.firstChild) button.removeChild(button.firstChild);
      button.appendChild(icon(doc, shown ? ZP_PWTOGGLE.iconEyeOff : ZP_PWTOGGLE.iconEye));
    };
    const set = (next) => {
      if (next === shown) return;
      const focused = doc.activeElement === input;
      let a = null, b = null;
      try { a = input.selectionStart; b = input.selectionEnd; } catch (_) { /* type password / text both support it; be safe */ }
      shown = next;
      if (shown) {
        for (const k of Object.keys(ZP_PWTOGGLE.shownAttrs)) { saved[k] = input.hasAttribute(k) ? input.getAttribute(k) : null; input.setAttribute(k, ZP_PWTOGGLE.shownAttrs[k]); }
        input.type = 'text';
      } else {
        input.type = 'password';
        for (const k of Object.keys(saved)) { if (saved[k] === null) input.removeAttribute(k); else input.setAttribute(k, saved[k]); delete saved[k]; }
      }
      paint();
      if (focused) { try { input.focus({ preventScroll: true }); } catch (_) { /* ignore */ } }
      if (a !== null && b !== null) { try { input.setSelectionRange(a, b); } catch (_) { /* ignore */ } }
    };

    // keep focus in the input: the mouse / touch press on the button must not blur it (no keyboard drop, caret kept)
    const keepFocus = (ev) => { ev.preventDefault(); };
    button.addEventListener('pointerdown', keepFocus);
    button.addEventListener('mousedown', keepFocus);
    button.addEventListener('click', () => set(!shown));   // Enter / Space on a focused real button fire click
    if (input.form) input.form.addEventListener('reset', () => set(false));

    input.setAttribute(ZP_PWTOGGLE.markerAttr, '1');
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    wrap.appendChild(button);
    paint();
    const api = { button, show: () => set(true), hide: () => set(false), isShown: () => shown };
    input.__zpptApi = api;
    return api;
  } catch (e) {
    try { console.warn('[zp] password toggle unavailable:', e && e.message ? e.message : e); } catch (_) { /* ignore */ }
    return null;
  }
}

function scan(root, opts) {
  const list = root && root.querySelectorAll ? root.querySelectorAll('input') : [];
  for (const el of list) {
    if (el.getAttribute(ZP_PWTOGGLE.markerAttr) === '1') continue;
    if (String(el.type).toLowerCase() === 'password') attachPasswordToggle(el, opts);
  }
}

export function watchPasswordInputs(root, opts = {}) {
  scan(root, opts);
  const MO = opts.MutationObserver || globalThis.MutationObserver;
  let mo = null;
  if (typeof MO === 'function') {
    mo = new MO(() => scan(root, opts));
    mo.observe(root, { childList: true, subtree: true });
  }
  return { stop() { if (mo) { mo.disconnect(); mo = null; } } };
}
