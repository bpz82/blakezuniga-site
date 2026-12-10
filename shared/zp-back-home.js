/*
 * shared/zp-back-home.js (t952u, Blake 7:57 PM ET Dec 9 2026: "put a small back button in the top left corner of ZP ... that way we can get back to the home page").
 * THE ONE small "back to blakezuniga.com" button on every Zuniga Philosophy visitor page. Mounted by one line per page (landing zp-landing.js, the
 * success + notes pages via the members page script, and the signed-out by-invitation gate page (shared/zp-accept-gate.js inline caught import)); no page owns markup or CSS for it. NOT on the chat page (it keeps its own "‹ Back" to the ZP landing).
 *   mountBackHome(doc = document)  adds ONE <a class="zp-back-home" href=backOrigin + '/' (t970u: the allowlisted ?return= origin, kept in sessionStorage for the tab; else MAIN_ORIGIN)> (same tab, a real link, so it works for someone who lands on
 *                          ZP directly; not history.back) and injects <style id="zp-back-home-style"> once. Idempotent, never throws; no document -> null.
 * The main-site URL is MAIN_ORIGIN (shared/zp-main-origin.js, its one owner; ZP_ROUTES.mainOrigin reads the same constant); it is imported, never retyped.
 * It is NOT read from shared/zp-routes.js: that would put the whole ZP route table (member and pay paths) into the public cover's static closure.
 * The export is named mountBackHome (not mount) so each page's one mount line stays distinct from the page's own mount(...) call and 'mount(document)' (landing).
 * Look: only var(--zp-*) tokens (shared/zp-theme.js), styled like the quiet top-right "Sign in" (.zps-cover-btn in shared/zp-signin-form.js):
 * transparent, muted ink, stronger on hover, focus-visible outline. Fixed top-left, 44x44 tap target, safe-area aware (every ZP page has viewport-fit=cover).
 * Room (the only layout nudges, scoped here, narrow screens only where the button would otherwise sit on content): the notes header and the success mark.
 * A modal <dialog> is in the top layer, so it always sits above the button.
 */
import { MAIN_ORIGIN, returnOriginFrom } from './zp-main-origin.js';

const RETURN_KEY = 'zp-return-origin';   // sessionStorage: the validated ?return= origin, so the success / notes / gate pages in this tab keep it
const COPY = Object.freeze({ label: 'Back to blakezuniga.com' });
const STYLE_ID = 'zp-back-home-style';
const CLASS = 'zp-back-home';
const TOP = 'max(16px, env(safe-area-inset-top))';
const LEFT = 'max(16px, env(safe-area-inset-left))';
const CLEAR = 'calc(16px + 44px + 4px)';   // the button's right edge + 4px: the width the nudges below keep clear

function css() {
  return `.${CLASS}{position:fixed;top:${TOP};left:${LEFT};z-index:6;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:999px;background:transparent;color:var(--zp-ink-muted);text-decoration:none;-webkit-tap-highlight-color:transparent;}
.${CLASS}:hover{color:var(--zp-ink-strong);}
.${CLASS}:focus-visible{outline:2px solid var(--zp-ink-strong);outline-offset:2px;}
.${CLASS} svg{display:block;width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;}
body[data-page="notes"] .zp-head{padding-left:max(18px, calc(env(safe-area-inset-left) + ${CLEAR}));}
@media (max-width:700px){body[data-page="success"] main{padding-top:calc(max(16px, env(safe-area-inset-top)) + 48px);}}`;
}

// ?return=<allowlisted origin> (shared/zp-main-origin.js returnOriginFrom) -> remembered for this tab; else a valid remembered one; else MAIN_ORIGIN.
function backOrigin(doc) {
  let fromUrl = null;
  try {
    const q = new URLSearchParams((doc.location && doc.location.search) || '');
    fromUrl = returnOriginFrom(q.get('return'));
  } catch (_) { /* no usable location */ }
  let store = null;
  try { store = (doc.defaultView && doc.defaultView.sessionStorage) || (typeof sessionStorage === 'undefined' ? null : sessionStorage); } catch (_) { /* storage blocked */ }
  if (fromUrl) {
    try { if (store) store.setItem(RETURN_KEY, fromUrl); } catch (_) { /* private mode: the param alone still works for this page */ }
    return fromUrl;
  }
  try { return (store && returnOriginFrom(store.getItem(RETURN_KEY))) || MAIN_ORIGIN; } catch (_) { return MAIN_ORIGIN; }
}

export function mountBackHome(doc = typeof document === 'undefined' ? null : document) {
  try {
    if (!doc || !doc.head || !doc.body) return null;
    const had = doc.querySelector('a.' + CLASS);
    if (had) return had;
    if (!doc.getElementById(STYLE_ID)) {
      const s = doc.createElement('style');
      s.id = STYLE_ID;
      s.textContent = css();
      doc.head.appendChild(s);
    }
    const a = doc.createElement('a');
    a.className = CLASS;
    a.setAttribute('href', backOrigin(doc) + '/');
    a.setAttribute('aria-label', COPY.label);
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
    try { console.warn('[zp] back button unavailable:', e && e.message ? e.message : e); } catch (_) { /* nothing more to do */ }
    return null;
  }
}
