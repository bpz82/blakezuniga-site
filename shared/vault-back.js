/*
 * shared/vault-back.js (t971u, Blake Dec 10 2026: "On that test site, vinyl vault doesn't work"). The hosted vault page's small back arrow.
 *   mountVaultBack(doc = document) -> the <a class="vv-back"> it added, or null.
 * Shown ONLY when a valid ?return=<origin> (shared/return-origin.js allowlist) is in the URL or remembered in sessionStorage for this tab.
 * No valid return (normal visitors) -> nothing is added, no style injected, no layout change. Plain same-tab link to <origin>/ (no target, no history tricks).
 * z-index 30: above the full-screen .zg-panel--full (harness.css z-index 20) so the arrow is visible and tappable; below the record popup .vv-pop (50), which should cover it.
 * Never throws; storage failures are swallowed. Look = the ZP back arrow (quiet, muted ink, chevron path), 44x44 tap target, fixed top-left.
 */
import { returnOriginFrom } from './return-origin.js';

const RETURN_KEY = 'vv-return-origin';   // sessionStorage: the validated ?return= origin for this tab
const CLASS = 'vv-back';
const STYLE_ID = 'vv-back-style';
const LABEL = 'Back';

const CSS = `.${CLASS}{position:fixed;top:max(16px,env(safe-area-inset-top));left:max(16px,env(safe-area-inset-left));z-index:30;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:999px;background:transparent;color:rgba(241,233,230,.62);text-decoration:none;-webkit-tap-highlight-color:transparent}
.${CLASS}:hover{color:rgba(241,233,230,.95)}
.${CLASS}:focus-visible{outline:2px solid rgba(241,233,230,.95);outline-offset:2px}
.${CLASS} svg{display:block;width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.zg-panel--full .zg-head{padding-left:max(66px,calc(env(safe-area-inset-left) + 66px))}`;

function backOrigin(doc) {
  let store = null;
  try { store = (doc.defaultView && doc.defaultView.sessionStorage) || null; } catch (_) { /* storage blocked */ }
  let fromUrl = null;
  try { fromUrl = returnOriginFrom(new URLSearchParams((doc.location && doc.location.search) || '').get('return')); } catch (_) { /* no usable location */ }
  if (fromUrl) {
    try { if (store) store.setItem(RETURN_KEY, fromUrl); } catch (_) { /* the param alone still works for this page */ }
    return fromUrl;
  }
  try { return store ? returnOriginFrom(store.getItem(RETURN_KEY)) : null; } catch (_) { return null; }
}

export function mountVaultBack(doc = typeof document === 'undefined' ? null : document) {
  try {
    if (!doc || !doc.head || !doc.body) return null;
    const had = doc.querySelector('a.' + CLASS);
    if (had) return had;
    const origin = backOrigin(doc);
    if (!origin) return null;
    if (!doc.getElementById(STYLE_ID)) {
      const s = doc.createElement('style');
      s.id = STYLE_ID;
      s.textContent = CSS;
      doc.head.appendChild(s);
    }
    const a = doc.createElement('a');
    a.className = CLASS;
    a.setAttribute('href', origin + '/');
    a.setAttribute('aria-label', LABEL);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const p = doc.createElementNS(NS, 'path');
    p.setAttribute('d', 'M14.5 5.5 8 12l6.5 6.5');
    svg.appendChild(p);
    a.appendChild(svg);
    doc.body.appendChild(a);
    return a;
  } catch (e) {
    try { console.warn('[vinyl-vault] back link unavailable:', e && e.message ? e.message : e); } catch (_) { /* nothing more to do */ }
    return null;
  }
}
