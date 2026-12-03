/*
 * shared/zp-join.js (WB-38 pop-in insert, preview only). The Join buttons on the Zuniga Philosophy landing: 'Join Monthly - $100'
 * and 'Join Lifetime - $500' (labels from shared/zp-pay-config.js joinLabel; no price is typed here). Each POSTs
 * /api/zp-checkout {plan} and goes to the returned url (a same-origin path in mock mode, https://checkout.stripe.com/... in stripe
 * mode; anything else is refused). Disabled + aria-busy while waiting; a plain error line on failure.
 *
 * POP IN / OUT (zuniga-philosophy/zp-landing.js has ONE caught dynamic-import line that calls mount(main)):
 *   - pop OUT: JOIN.enabled = false here, or PAY.enabled = false in shared/zp-pay-config.js: mount() adds nothing, returns null.
 *     (Deleting the one mount line in zp-landing.js also removes it.)
 *   - mount() never throws: on any error it returns null and the page is as before.
 * Layout: one row inserted right AFTER the .zp-apply button (the Apply button itself is never touched, re-classed or given a listener;
 * its size is only READ, via getBoundingClientRect / a ResizeObserver, to place the row). zp-pay3 (bylaw 13): the row is taken OUT of
 * the 100svh flex column so the hero / notebook canvas and the Apply button keep exactly the baseline (28f131a) size and place:
 *   - 'inline' (viewport >= JOIN.layout.inlineMinW and the pair fits): absolutely positioned in the Apply row, inlineGapPx right of
 *     Apply, same top and height as Apply (Apply stays centred).
 *   - 'top' (narrower, e.g. phones, or the inline pair would overflow): an overlay centred at the top of the hero, topPx below the
 *     top (or the safe-area inset), in the dark space above the notebook; the row ignores pointer events between the two buttons so
 *     a drag there still orbits the pad.
 * The stacked in-flow row (the base .zp-join rule; hero gives up rowMinH + --zp-bottom) is only the fallback if placement cannot run.
 * checks/wb38-zp-join-one-screen.mjs proves the page stays one screen and (browser) that canvas + Apply rects equal the baseline.
 * Look: the pill look is READ from the live Apply button (getComputedStyle -> CSS custom properties on the row), so no colour or
 * border value is copied here. CSS is injected once as <style id="zp-join-style"> (nothing added to zuniga-philosophy/).
 * t727u/t728u (Blake: only titles in the Mission font, buttons / errors / small text Times): the buttons and the error line use
 * var(--zp-font-body) from shared/zp-theme.js (the cover's installTheme({surface:'landing'}) token node), never a font literal here.
 */
import { PAY, PATHS, PLANS, joinLabel } from './zp-pay-config.js';

export const JOIN = Object.freeze({ enabled: true, plans: Object.freeze(Object.keys(PLANS)), layout: Object.freeze({ rowMinH: 44, fontScale: 0.78, gapPx: 10, inlineMinW: 700, inlineGapPx: 16, edgePx: 12, topPx: 8 }) });
// zp-pay3 tunables (one value, one file): inlineMinW = breakpoint (px of viewport width) for the inline placement; inlineGapPx = Apply ->
// Join gap there; edgePx = minimum room kept at the right viewport edge (plus the safe-area inset) else 'top'; topPx = 'top' overlay offset.

const ERROR_TEXT = 'Checkout is unavailable right now. Try again later.';
// Apply pill computed style -> row custom property
const LOOK = [['--zj-bg', 'background-color'], ['--zj-bc', 'border-top-color'], ['--zj-bw', 'border-top-width'], ['--zj-radius', 'border-top-left-radius'], ['--zj-shadow', 'box-shadow'], ['--zj-color', 'color'], ['--zj-ls', 'letter-spacing']];

// flow mode (deps.after): the same pill look from the light theme tokens (shared/zp-theme.js), no value typed here
const FLOW_LOOK = [['--zj-bg', 'var(--zp-pill-bg)'], ['--zj-bc', 'var(--zp-pill-border)'], ['--zj-bw', '1px'], ['--zj-radius', '999px'], ['--zj-shadow', 'var(--zp-pill-shadow)'], ['--zj-color', 'var(--zp-on-gold)'], ['--zj-ls', 'normal']];

export function joinCss() {
  const L = JOIN.layout;
  return `.zp-join { display: flex; flex-wrap: nowrap; justify-content: center; gap: ${L.gapPx}px; box-sizing: border-box; flex: none; align-self: center; position: relative; z-index: 3; max-width: calc(100% - 24px); min-height: ${L.rowMinH}px; margin: 0 auto max(var(--zp-bottom, 16px), env(safe-area-inset-bottom)); }
.zp-join-btn { -webkit-appearance: none; appearance: none; box-sizing: border-box; flex: 0 1 auto; min-width: 0; min-height: ${L.rowMinH}px; padding: 0 14px; display: inline-flex; align-items: center; justify-content: center; white-space: nowrap; font-family: var(--zp-font-body); font-weight: 400; font-size: min(calc(var(--zp-btn-fs, 18px) * ${L.fontScale}), 3.7vw); line-height: 1; letter-spacing: var(--zj-ls); color: var(--zj-color); background: var(--zj-bg); border: var(--zj-bw) solid var(--zj-bc); border-radius: var(--zj-radius); box-shadow: var(--zj-shadow); cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: opacity 0.15s ease; }
.zp-join-btn:hover { opacity: 0.85; }
.zp-join-btn:disabled { opacity: 0.5; cursor: default; }
.zp-join-btn:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
.zp-join-err { position: absolute; left: 0; right: 0; top: 100%; margin: 4px 0 0; font: 13px/1.2 var(--zp-font-body); text-align: center; color: var(--zj-color); opacity: 0.85; }
.zp-join-err:empty { display: none; }
.zp-join-flow { margin: 12px auto; max-width: 100%; flex-wrap: wrap; }
.zp-join-flow .zp-join-btn { font-size: min(16px, 3.9vw); }
.zp-join-flow .zp-join-err { position: static; flex-basis: 100%; }
.zp-join[data-zj-mode] { position: absolute; margin: 0; max-width: none; pointer-events: none; }
.zp-join[data-zj-mode] .zp-join-btn { pointer-events: auto; }
.zp-join[data-zj-mode="inline"] { top: var(--zj-top); left: var(--zj-left); height: var(--zj-h); align-items: center; margin-right: env(safe-area-inset-right, 0px); }
.zp-join[data-zj-mode="top"] { top: max(${L.topPx}px, env(safe-area-inset-top, 0px)); left: 0; right: 0; width: fit-content; max-width: calc(100% - 24px); margin: 0 auto; }`;
}

// a same-site path ('/...', never '//...' or '/\\...': browsers read a backslash as '/') or the Stripe hosted Checkout url; any
// backslash anywhere -> refused (zp-pay5 F5). Exported for the proof.
export const safeUrl = (u) => typeof u === 'string' && !u.includes('\\') && ((u.startsWith('/') && !u.startsWith('//')) || u.startsWith(PATHS.stripeCheckoutPrefix));

function injectCss(doc) {
  if (doc.getElementById('zp-join-style')) return;
  const s = doc.createElement('style');
  s.id = 'zp-join-style';
  s.textContent = joinCss();
  doc.head.appendChild(s);
}

// zp-pay3: choose 'inline' (right of Apply) or 'top' (overlay above the notebook); both are out of the flex flow, so the Apply rect
// read here is the baseline one. Never throws (a DOM without layout, e.g. the proof's fake DOM, keeps the stacked fallback).
function placer(doc, row, apply, gcs) {
  const L = JOIN.layout;
  return function place() {
    try {
      if (typeof apply.getBoundingClientRect !== 'function' || typeof row.getBoundingClientRect !== 'function') return;
      row.setAttribute('data-zj-mode', 'top'); // out of the flow FIRST, so Apply is read at its baseline place
      const vw = doc.documentElement.clientWidth;
      const a = apply.getBoundingClientRect();
      if (vw >= L.inlineMinW) {
        row.style.setProperty('--zj-top', a.top + 'px');
        row.style.setProperty('--zj-left', (a.right + L.inlineGapPx) + 'px');
        row.style.setProperty('--zj-h', a.height + 'px');
        row.setAttribute('data-zj-mode', 'inline');
        const r = row.getBoundingClientRect();
        const sar = gcs ? parseFloat(gcs(row).marginRight) || 0 : 0;
        if (r.right + Math.max(L.edgePx, sar) <= vw) return;
      }
      row.setAttribute('data-zj-mode', 'top');
    } catch (_) { /* keep whatever placement there is */ }
  };
}

export function mount(container, deps = {}) {
  try {
    if (!JOIN.enabled || !PAY.enabled || !container || typeof container.querySelector !== 'function') return null;
    const doc = container.ownerDocument;
    // deps.after (t640u Step 2): mount in the flow right after that element (the welcome page's #offer line), no .zp-apply needed; the
    // look then comes from the theme tokens (shared/zp-theme.js) instead of the Apply pill. Without deps.after nothing changes.
    const after = deps.after || null;
    const apply = after || container.querySelector('.zp-apply');
    if (!doc || !apply || !apply.parentNode) return null;
    injectCss(doc);
    const row = doc.createElement('div');
    row.className = 'zp-join';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Join');
    const gcs = deps.getComputedStyle || (typeof getComputedStyle === 'function' ? getComputedStyle : null);
    if (after) { row.className = 'zp-join zp-join-flow'; for (const [v, tok] of FLOW_LOOK) row.style.setProperty(v, tok); }
    else if (gcs) { const cs = gcs(apply); for (const [v, p] of LOOK) row.style.setProperty(v, cs.getPropertyValue(p)); }
    const error = doc.createElement('p');
    error.className = 'zp-join-err';
    error.setAttribute('role', 'status');
    let busy = false;
    const buttons = JOIN.plans.map((plan) => {
      const b = doc.createElement('button');
      b.setAttribute('type', 'button');
      b.className = 'zp-join-btn';
      b.textContent = joinLabel(plan);
      b.addEventListener('click', () => go(plan));
      return b;
    });
    const setBusy = (on) => { for (const b of buttons) { b.disabled = on; if (on) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy'); } };
    async function go(plan) {
      if (busy) return;
      busy = true;
      setBusy(true);
      error.textContent = '';
      try {
        const f = deps.fetch || globalThis.fetch.bind(globalThis);
        const res = await f(PATHS.checkoutApi, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ plan }) });
        let j = null;
        try { j = await res.json(); } catch (_) { j = null; }
        const url = res.ok && j ? j.url : null;
        if (!safeUrl(url)) throw new Error('no checkout url');
        (deps.assign || ((u) => location.assign(u)))(url);
      } catch (_) {
        error.textContent = ERROR_TEXT;
      } finally {
        busy = false;
        setBusy(false);
      }
    }
    row.append(...buttons, error);
    apply.after(row);
    if (after) return { row, buttons, error, place() {}, unmount() { row.remove(); } };
    const place = placer(doc, row, apply, gcs);
    place(); // synchronous, before the first paint with the row: the hero never gives up the row's height
    const RO = doc.defaultView && doc.defaultView.ResizeObserver;
    const ro = RO ? new RO(() => place()) : null;
    if (ro) { ro.observe(container); ro.observe(apply); } // container = the 100svh column (viewport); apply = its width (font load)
    return { row, buttons, error, place, unmount() { if (ro) ro.disconnect(); row.remove(); } };
  } catch (_) {
    return null;
  }
}
