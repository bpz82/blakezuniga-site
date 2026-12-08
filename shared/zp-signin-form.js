/*
 * shared/zp-signin-form.js (t791u/t792u, Blake: a "Sign in" button on the cover; email + password; "Forgot password?"). THE ONE sign-in form, mounted in
 * TWO places from this one module (no copied markup):
 *   mountCover(document)     a small quiet "Sign in" button fixed in the TOP-RIGHT corner of the public cover (zuniga-philosophy/zp-landing.js, one caught
 *                            dynamic-import line). Tapping it opens the form as a pop-in sheet (<dialog>: focus trap, Esc, backdrop tap closes, focus returns
 *                            to the button). position: fixed, so no existing cover element moves. No price and no Join anywhere on the cover.
 *   mountInline(container)   the same form inline, under "Already a member?" on the by-invitation 403 page (shared/zp-accept-gate.js invitationHtml).
 * The form: email, password, "Sign in", and a "Forgot password?" link that switches the SAME form to email-only "Email me a reset link" (and back).
 * POST SIGNIN_PATHS.signin {email,password}: 200 -> go to the returned same-origin path (a session cookie was set by the server). 401 / 429 / 400 -> the server's
 * own neutral line is shown (nothing about which part was wrong). 403 {join:true, pay:[{label,href}]} (a correct password after the free window ended) -> the line, then one link
 * per plan built from the SERVER's list (the signed pay links of Email 2: checkout works without the expired cookie; the labels come from the server, so no price text lives here). POST SIGNIN_PATHS.link {email} -> the neutral reply.
 * NEVER: the password is not stored (no localStorage / sessionStorage / cookie / URL / console), is cleared from its field after every submit, and no secret
 * lives in this file. Text is set with textContent (no innerHTML). Look: only var(--zp-*) tokens (shared/zp-theme.js); the cover's sheet scopes the 'apply'
 * set on its own <dialog> exactly like shared/zp-apply-form.js, the invitation page inherits its own tokens. Styles are injected once (id zps-style).
 */
import { SIGNIN_PATHS } from './zp-signin-paths.js';
import { themeBlock } from './zp-theme.js';
import { attachPasswordToggle, ZP_PWTOGGLE_CSS } from './zp-password-toggle.js';   // t837u: the one show/hide-password eye (cover sheet + invitation page)

export const ZP_SIGNIN_FORM = Object.freeze({ enabled: true, requestTimeoutMs: 15000, coverButtonLabel: 'Sign in' });

const COPY = Object.freeze({
  title: 'Sign in',
  resetTitle: 'Reset your password',
  email: 'Email',
  password: 'Password',
  submit: 'Sign in',
  forgot: 'Forgot password?',
  resetSubmit: 'Email me a reset link',
  back: 'Back to sign in',
  close: 'Close',
  sending: 'One moment…',
  failure: "Couldn't reach the server. Please try again.",
});

function css() {
  return `
${themeBlock('dialog.zps-dialog', 'apply')}
.zps-cover-btn{position:fixed;top:max(10px,env(safe-area-inset-top));right:max(10px,env(safe-area-inset-right));z-index:5;box-sizing:border-box;min-width:44px;min-height:44px;margin:0;padding:0 14px;border:0;border-radius:999px;background:transparent;color:var(--zp-ink-muted);font:16px/1 var(--zp-font-body);cursor:pointer;-webkit-appearance:none;appearance:none;-webkit-tap-highlight-color:transparent;}
.zps-cover-btn:hover{color:var(--zp-ink-strong);}
.zps-cover-btn:focus-visible{outline:2px solid var(--zp-ink-strong);outline-offset:2px;}
dialog.zps-dialog{position:fixed;inset:0;box-sizing:border-box;width:100%;height:100%;max-width:100%;max-height:100%;margin:0;border:0;padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));background:transparent;color:var(--zp-form-ink);}
dialog.zps-dialog[open]{display:flex;align-items:center;justify-content:center;}
dialog.zps-dialog::backdrop{background:var(--zp-backdrop);-webkit-backdrop-filter:var(--zp-backdrop-blur);backdrop-filter:var(--zp-backdrop-blur);}
.zps-sheet{position:relative;box-sizing:border-box;width:min(100%,420px);max-height:100%;overflow:auto;overscroll-behavior:contain;padding:26px 22px 22px;border-radius:22px;background:var(--zp-sheet);box-shadow:inset 0 0 0 1px var(--zp-sheet-ring),var(--zp-sheet-shadow);}
.zps-close{position:absolute;top:6px;right:6px;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:var(--zp-form-ink);font-size:28px;line-height:1;cursor:pointer;}
.zps-title{margin:0 0 16px;padding:0 44px;text-align:center;font-family:var(--zp-font-title);font-weight:400;font-size:28px;line-height:1.1;color:var(--zp-form-ink);outline:none;}
.zps-form{display:block;font-family:var(--zp-font-body);}
.zps-form [hidden]{display:none !important;}
.zps-field{margin:0 0 12px;text-align:left;}
.zps-field>label{display:block;margin:0 0 6px;font-size:15px;color:var(--zp-gold-ink);}
.zps-input{display:block;box-sizing:border-box;width:100%;min-height:48px;margin:0;padding:12px 14px;border-radius:12px;border:1px solid var(--zp-input-border);background:var(--zp-input-bg);color:var(--zp-form-ink);font:16px/1.3 var(--zp-font-body);-webkit-appearance:none;appearance:none;}
.zps-input:focus{outline:none;border-color:var(--zp-gold-fill);box-shadow:0 0 0 3px var(--zp-focus-ring);}
.zps-submit{display:block;width:100%;min-height:50px;margin:6px 0 0;padding:0 18px;border:0;border-radius:999px;background:var(--zp-submit-bg);color:var(--zp-on-button);font:18px var(--zp-font-body);cursor:pointer;box-shadow:var(--zp-submit-shadow);}
.zps-submit:disabled{opacity:.8;cursor:default;}
.zps-link{display:block;min-height:44px;margin:4px auto 0;padding:0 12px;border:0;background:transparent;color:var(--zp-gold-ink);font:15px var(--zp-font-body);text-decoration:underline;cursor:pointer;}
.zps-msg{margin:10px 2px 0;font-size:15px;line-height:1.4;text-align:center;color:var(--zp-hint);}
.zps-msg:empty{display:none;}
.zps-msg[data-kind="error"]{color:var(--zp-error);}
.zps-join{margin-top:10px;}
.zps-pay{display:flex;align-items:center;justify-content:center;margin:8px 0 0;text-decoration:none;box-sizing:border-box;}
${ZP_PWTOGGLE_CSS}`;
}

function el(doc, tag, props, kids) {
  const n = doc.createElement(tag);
  for (const k of Object.keys(props || {})) {
    const v = props[k];
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v !== null && v !== undefined) n.setAttribute(k, String(v));
  }
  for (const c of kids || []) n.appendChild(c);
  return n;
}

function injectStyle(doc) {
  if (doc.getElementById('zps-style')) return;
  const s = doc.createElement('style');
  s.id = 'zps-style';
  s.textContent = css();
  doc.head.appendChild(s);
}

// a same-origin absolute path only (the server's `next`); anything else is ignored
const safeNext = (n) => typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') && !n.includes('\\');

async function post(url, body, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin', cache: 'no-store', signal: ctrl.signal });
    let j = null;
    try { j = await r.json(); } catch (_) { j = null; }
    return { status: r.status, json: j };
  } finally { clearTimeout(timer); }
}

// buildForm(doc, { idPrefix }) -> { root, focus() }: the form markup + behaviour (the ONLY copy)
export function buildForm(doc, { idPrefix = 'zps' } = {}) {
  let mode = 'signin';
  let busy = false;
  const emailId = idPrefix + '-email', pwId = idPrefix + '-pw';
  const email = el(doc, 'input', { class: 'zps-input', id: emailId, name: 'email', type: 'email', autocomplete: 'email', inputmode: 'email', autocapitalize: 'off', spellcheck: 'false', required: true });
  const pw = el(doc, 'input', { class: 'zps-input', id: pwId, name: 'password', type: 'password', autocomplete: 'current-password', required: true });
  const pwField = el(doc, 'div', { class: 'zps-field' }, [el(doc, 'label', { for: pwId, text: COPY.password }), pw]);
  const eye = attachPasswordToggle(pw);   // t837u: the eye (caught inside; on failure it is null and the field stays a plain password input)
  const submit = el(doc, 'button', { class: 'zps-submit', type: 'submit', text: COPY.submit });
  const toggle = el(doc, 'button', { class: 'zps-link', type: 'button', text: COPY.forgot });
  const msg = el(doc, 'p', { class: 'zps-msg', role: 'status', 'aria-live': 'polite' });
  const joinSlot = el(doc, 'div', { class: 'zps-join' });
  const heading = el(doc, 'span', { hidden: true, text: COPY.title });   // read by the sheet for its title
  const form = el(doc, 'form', { class: 'zps-form', novalidate: true }, [
    el(doc, 'div', { class: 'zps-field' }, [el(doc, 'label', { for: emailId, text: COPY.email }), email]),
    pwField, submit, toggle, msg, joinSlot,
  ]);
  const say = (text, kind) => { msg.textContent = text || ''; if (kind) msg.dataset.kind = kind; else delete msg.dataset.kind; };
  const setMode = (m) => {
    mode = m;
    pwField.hidden = m === 'reset';
    pw.required = m !== 'reset';
    submit.textContent = m === 'reset' ? COPY.resetSubmit : COPY.submit;
    toggle.textContent = m === 'reset' ? COPY.back : COPY.forgot;
    heading.textContent = m === 'reset' ? COPY.resetTitle : COPY.title;
    say('');
    joinSlot.replaceChildren();
    form.dispatchEvent(new CustomEvent('zps-mode', { detail: heading.textContent }));
  };
  toggle.addEventListener('click', () => setMode(mode === 'reset' ? 'signin' : 'reset'));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (busy) return;
    const addr = email.value.trim();
    if (!addr || (mode === 'signin' && !pw.value)) { say(mode === 'signin' ? 'Enter your email and password.' : 'Enter your email.', 'error'); return; }
    busy = true; submit.disabled = true; say(COPY.sending);
    const body = mode === 'reset' ? { email: addr } : { email: addr, password: pw.value };
    try {
      const { status, json } = await post(mode === 'reset' ? SIGNIN_PATHS.link : SIGNIN_PATHS.signin, body, ZP_SIGNIN_FORM.requestTimeoutMs);
      pw.value = ''; if (eye) eye.hide();                   // an answer came back: the password never stays in the field (a network failure keeps it so a retry does not mean retyping)
      const text = json && typeof json.message === 'string' ? json.message : '';
      if (status === 200 && mode === 'signin' && json && json.ok && safeNext(json.next)) { doc.defaultView.location.assign(json.next); return; }
      if (status === 200 && mode === 'reset') { say(text); return; }
      say(text || COPY.failure, 'error');
      if (status === 403 && json && json.join === true && Array.isArray(json.pay)) {   // correct password, the free window ended: the server's pay links, one per plan
        joinSlot.replaceChildren();                         // never stacked: one set of links, whatever the number of attempts
        for (const p of json.pay) if (p && typeof p.label === 'string' && safeNext(p.href)) joinSlot.appendChild(el(doc, 'a', { class: 'zps-submit zps-pay', href: p.href, text: p.label }));
      }
    } catch (_) {
      say(COPY.failure, 'error');
    } finally {
      busy = false; submit.disabled = false;
    }
  });
  return { root: form, heading, focus: () => email.focus() };
}

// ---- the invitation page: inline ----
// The by-invitation page holds ONE external module script (this file) and no inline script: when this module loads and finds the slot, it mounts itself.
export function mountInline(container, doc = container && container.ownerDocument) {
  if (!ZP_SIGNIN_FORM.enabled || !container || !doc) return null;
  try {
    injectStyle(doc);
    const f = buildForm(doc, { idPrefix: 'zps-inline' });
    container.appendChild(f.root);
    return f;
  } catch (_) { return null; }
}

// ---- the cover: the corner button + the sheet ----
export function mountCover(doc = globalThis.document) {
  if (!ZP_SIGNIN_FORM.enabled || !doc || !doc.body) return null;
  try {
    injectStyle(doc);
    const btn = el(doc, 'button', { class: 'zps-cover-btn', type: 'button', 'aria-haspopup': 'dialog', text: ZP_SIGNIN_FORM.coverButtonLabel });
    let dlg = null;
    const open = () => {
      if (!dlg) {
        const f = buildForm(doc, { idPrefix: 'zps-sheet' });
        const title = el(doc, 'h2', { class: 'zps-title', tabindex: '-1', text: f.heading.textContent });
        f.root.addEventListener('zps-mode', (e) => { title.textContent = e.detail; });
        const close = el(doc, 'button', { class: 'zps-close', type: 'button', 'aria-label': COPY.close, text: '×', onclick: () => dlg.close() });
        const sheet = el(doc, 'div', { class: 'zps-sheet' }, [close, title, f.root]);
        dlg = el(doc, 'dialog', { class: 'zps-dialog', 'aria-label': COPY.title }, [sheet]);
        dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });   // a tap on the backdrop closes
        dlg.addEventListener('close', () => { doc.documentElement.style.overflow = dlg._prev || ''; btn.focus(); });
        doc.body.appendChild(dlg);
        dlg._focus = f.focus;
      }
      dlg._prev = doc.documentElement.style.overflow;
      doc.documentElement.style.overflow = 'hidden';
      dlg.showModal();
      dlg._focus();
    };
    btn.addEventListener('click', open);
    doc.body.appendChild(btn);
    return btn;
  } catch (_) { return null; }
}

// auto-mount for the by-invitation page (its static HTML has the slot and this module's <script src>, nothing inline)
if (typeof document !== 'undefined' && document.getElementById('zp-signin-slot') && !document.getElementById('zps-inline-email')) mountInline(document.getElementById('zp-signin-slot'));
