/*
 * shared/zp-back-home.js (t952u, Blake 7:57 PM ET Dec 9 2026: "put a small back button in the top left corner of ZP ... that way we can get back to the home page").
 * THE ONE small "back to blakezuniga.com" button on every Zuniga Philosophy visitor page. Mounted by one line per page (landing zp-landing.js, the
 * success + notes pages via the members page script, and the signed-out by-invitation gate page (shared/zp-accept-gate.js inline caught import)); no page owns markup or CSS for it. NOT on the chat page (it keeps its own "‹ Back" to the ZP landing).
 *   mountBackHome(doc = document)  adds ONE <a class="zp-back-home" href=backOrigin + '/' (t970u: the allowlisted ?return= origin, kept in sessionStorage for the tab; else MAIN_ORIGIN)> (same tab, a real link, so it works for someone who lands on
 *                          ZP directly; not history.back) and injects <style id="zp-back-home-style"> once. Its Home icon opens a shared confirmation dialog;
 *                          Yes uses the same preserved href, and without a working handler the real link still navigates. Idempotent, never throws; no document -> null.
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
const COPY = Object.freeze({ label: 'Back to blakezuniga.com', question: 'Back to blakezuniga.com?', no: 'No, stay here', yes: 'Yes' });
const STYLE_ID = 'zp-back-home-style';
const CLASS = 'zp-back-home';
const DIALOG_CLASS = CLASS + '-dialog';
const DIALOG_ID = CLASS + '-dialog';
const TITLE_ID = DIALOG_ID + '-title';
const TOP = 'max(16px, env(safe-area-inset-top))';
const LEFT = 'max(16px, env(safe-area-inset-left))';
const CLEAR = 'calc(16px + 44px + 4px)';   // the button's right edge + 4px: the width the nudges below keep clear

function css() {
  return `.${CLASS}{position:fixed;top:${TOP};left:${LEFT};z-index:6;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:999px;background:transparent;color:var(--zp-ink-muted);text-decoration:none;-webkit-tap-highlight-color:transparent;}
.${CLASS}:hover{color:var(--zp-ink-strong);}
.${CLASS}:focus-visible{outline:2px solid var(--zp-ink-strong);outline-offset:2px;}
.${CLASS} svg{display:block;width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;}
dialog.${DIALOG_CLASS}{position:fixed;inset:0;box-sizing:border-box;width:min(360px,calc(100% - 32px));max-width:100%;max-height:calc(100% - 32px);max-height:calc(100dvh - 32px);margin:auto;padding:0;overflow:auto;border:1px solid var(--zp-rule);border-radius:16px;background:var(--zp-paper-raised);color:var(--zp-ink);font:16px/1.4 var(--zp-font-body);box-shadow:var(--zp-sheet-shadow);}
dialog.${DIALOG_CLASS}::backdrop{background:var(--zp-backdrop);-webkit-backdrop-filter:var(--zp-backdrop-blur);backdrop-filter:var(--zp-backdrop-blur);}
.${DIALOG_CLASS}-sheet{box-sizing:border-box;padding:24px;}
.${DIALOG_CLASS} h2{margin:0 0 20px;text-align:center;font:400 22px/1.25 var(--zp-font-title);color:var(--zp-ink-strong);}
.${DIALOG_CLASS}-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px;}
.${DIALOG_CLASS}-actions button{min-height:44px;padding:10px 16px;border-radius:999px;font:16px/1.2 var(--zp-font-body);cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;}
.${DIALOG_CLASS}-no{border:1px solid var(--zp-rule);background:transparent;color:var(--zp-ink);}
.${DIALOG_CLASS}-yes{border:1px solid var(--zp-submit-border);background:var(--zp-submit-bg);color:var(--zp-on-button);}
.${DIALOG_CLASS}-actions button:focus-visible{outline:2px solid var(--zp-ink-strong);outline-offset:2px;}
body[data-page="notes"] .zp-head{padding-left:max(18px, calc(env(safe-area-inset-left) + ${CLEAR}));}
@media (max-width:700px){body[data-page="success"] main{padding-top:calc(max(16px, env(safe-area-inset-top)) + 48px);}}
@media (max-width:520px){body[data-page="notes"] .zp-head{padding-left:64px;padding-right:64px;}.${DIALOG_CLASS}-sheet{padding:22px 18px;}.${DIALOG_CLASS}-actions{display:grid;grid-template-columns:1fr;}.${DIALOG_CLASS}-actions button{width:100%;}}`;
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
    a.setAttribute('aria-haspopup', 'dialog');
    const NS = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('data-icon', 'home');
    const p = doc.createElementNS(NS, 'path');
    p.setAttribute('d', 'M3 10.5 12 3l9 7.5M5.5 9.5V21h13V9.5M9 21v-7h6v7');
    svg.appendChild(p);
    a.appendChild(svg);
    doc.body.appendChild(a);

    let dlg = null, no = null;
    const restoreFocus = () => { try { a.focus(); } catch (_) { /* the page may be navigating */ } };
    const close = () => {
      if (!dlg) return;
      if (typeof dlg.close === 'function' && dlg.open) dlg.close();
      else if (dlg.hasAttribute('open')) { dlg.removeAttribute('open'); restoreFocus(); }
    };
    const build = () => {
      dlg = doc.createElement('dialog');
      dlg.className = DIALOG_CLASS;
      dlg.id = DIALOG_ID;
      dlg.setAttribute('aria-labelledby', TITLE_ID);
      const sheet = doc.createElement('div');
      sheet.className = DIALOG_CLASS + '-sheet';
      const title = doc.createElement('h2');
      title.id = TITLE_ID;
      title.textContent = COPY.question;
      const actions = doc.createElement('div');
      actions.className = DIALOG_CLASS + '-actions';
      no = doc.createElement('button');
      no.type = 'button';
      no.className = DIALOG_CLASS + '-no';
      no.textContent = COPY.no;
      const yes = doc.createElement('button');
      yes.type = 'button';
      yes.className = DIALOG_CLASS + '-yes';
      yes.textContent = COPY.yes;
      actions.appendChild(no);
      actions.appendChild(yes);
      sheet.appendChild(title);
      sheet.appendChild(actions);
      dlg.appendChild(sheet);
      no.addEventListener('click', close);
      yes.addEventListener('click', () => {
        const target = a.getAttribute('href');
        close();
        if (doc.location && typeof doc.location.assign === 'function') doc.location.assign(target);
        else if (doc.defaultView && doc.defaultView.location) doc.defaultView.location.href = target;
      });
      dlg.addEventListener('click', (event) => { if (event.target === dlg) close(); });
      dlg.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.preventDefault(); close(); } });
      dlg.addEventListener('close', restoreFocus);
      doc.body.appendChild(dlg);
      a.setAttribute('aria-controls', DIALOG_ID);
    };
    const open = (event) => {
      try {
        if (!dlg) build();
        if (!dlg.open) {
          if (typeof dlg.showModal === 'function') dlg.showModal();
          else dlg.setAttribute('open', '');
        }
        no.focus();
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
      } catch (e) {
        // Do not preventDefault: the preserved real href remains the failure fallback.
        try { console.warn('[zp] home confirmation unavailable:', e && e.message ? e.message : e); } catch (_) { /* nothing more to do */ }
      }
    };
    if (typeof a.addEventListener === 'function') a.addEventListener('click', open);
    return a;
  } catch (e) {
    try { console.warn('[zp] back button unavailable:', e && e.message ? e.message : e); } catch (_) { /* nothing more to do */ }
    return null;
  }
}
