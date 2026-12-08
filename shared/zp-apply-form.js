/*
 * shared/zp-apply-form.js (t715u, Blake t715u: "make it so people can't mess up", apply form shell, preview only).
 * OWNS: the Apply for Access modal (look, fields, copy, typo guard, submit, sending / success / failure states) and its mount.
 * READS (never re-types): every
 * colour + font from the APPLY token set of shared/zp-theme.js (t728u: the dark sheet of the 425fad4 look, scoped on the modal by themeBlock;
 * Zuniga Mission ONLY on the title / success heading, everything else 'Times New Roman'), the typo + TLD check from
 * shared/zp-email-check.js, the field rules and limits (name required, paragraph minimum) from shared/zp-apply-validate.js. The modal title is the page's own button
 * text; the gold submit button says COPY.submit (t733u: Submit Application, no longer the cover button's text). t733u: NO offer or price
 * line anywhere in this form. pt880u (Blake Dec 8, REVERSES that): ONE small price line sits directly under the consent line (COPY.priceLine, numbers
 * read from shared/zp-access-prices.js ZP_PRICE and shared/zp-access-offer.js ZP_OFFER), in the same .zpa-consent style.
 *
 * POP IN / OUT: ZP_APPLY.enabled (below). false => mount() adds NO listener and returns null, so the button does nothing, exactly as
 * before t715u. zuniga-philosophy/zp-landing.js has ONE mount line (import + mount(document)), caught like the gold-title mount.
 *
 * Behaviour: <dialog> (native focus trap, Esc, backdrop tap closes, focus returns to the button), body scroll locked while open,
 * safe-area insets, 16px+ inputs (no iOS zoom), 44px+ targets. Email: checked on blur; a known typo shows "Did you mean ...?" with a
 * one-tap fix and blocks submit (there is no skip option for a typo or a bad ending). Submit is blocked client-side and the server
 * refuses the same typos (functions/api/zp-apply.js). Nothing is stored (no localStorage), nothing is logged (no console output
 * of values). Reduced motion: no animation. Styles are injected once by this module (id zpa-style, classes prefixed zpa-).
 */
import { checkEmail } from './zp-email-check.js';
import { validateSubmission, VALIDATION_MESSAGES, HONEYPOT_FIELD, ZP_APPLY_LIMITS } from './zp-apply-validate.js';
import { themeBlock } from './zp-theme.js';
import { firstName, PERSONALIZE } from './zp-email-personalize.js';
import { ZP_PRICE } from './zp-access-prices.js';   // pt880u: the numbers come from the owners, never retyped here
import { ZP_OFFER } from './zp-access-offer.js';

// THE pop-in flag and the wiring. enabled=false: the page's Apply button does nothing (no listener is added).
export const ZP_APPLY = Object.freeze({
  enabled: true,
  endpoint: '/api/zp-apply',       // the Pages Function (functions/api/zp-apply.js)
  buttonSelector: '.zp-apply',     // the existing Apply for Access button on the page; its text is the modal title
  requestTimeoutMs: 15000,
});

// Every label and message the modal shows, in one frozen object (the email and the function have their own copy).
const COPY = Object.freeze({
  phoneLabel: 'Phone',
  // t733u (Blake 6:54 AM ET, final wording): covers phone AND email, sits under the gold submit button, small. NOTE: the first text we ever
  // send MUST itself include STOP opt-out wording (e.g. "Reply STOP to opt out"); that belongs to the send path, not to this form.
  consent: 'By entering your number and email you agree to receive occasional texts and emails from blakezuniga.com. Msg & data rates may apply.',
  // pt880u (Blake Dec 8): the price line under the consent line. Numbers from the owners: ZP_PRICE.monthlyUsd / lifetimeUsd, ZP_OFFER.trialHours.
  priceLine: `$${ZP_PRICE.monthlyUsd} a month or $${ZP_PRICE.lifetimeUsd} for life. Approved applicants get ${ZP_OFFER.trialHours} hours free first.`,
  emailLabel: 'Email',
  nameLabel: 'Name',
  paragraphLabel: 'In a paragraph or so, describe why you think this would be useful to you.',
  didYouMean: (s) => `Did you mean ${s}?`,
  useSuggestion: (s) => `Use ${s}`,
  submit: 'Submit Application',   // t733u: the ONE owner of the gold button label (the cover button keeps its own label in zp-fit.js)
  count: (n, min) => `${n} / ${min} minimum`,   // live paragraph counter (the minimum comes from ZP_APPLY_LIMITS.paragraphMin)
  close: 'Close',
  sending: 'Sending…',
  invalid: 'Please fix the highlighted fields.',
  failure: "Couldn't send that right now, please try again.",
  // pt836u (Blake, live test): the success state reads "<first name>, thank you." then the body. The first name comes from the Name field
  // through firstName() (shared/zp-email-personalize.js); no usable name -> thankBlank. Both frames live here once.
  thankName: (n) => `${n}, thank you.`,
  thankBlank: 'Thank you.',
  successBody: 'We got your request and will reach out soon.',
  done: 'Close',
});

// Colours + fonts (t728u): the APPLY surface of shared/zp-theme.js (the dark token set: black sheet, gold accents, cream text, Times for
// everything except the titles). themeBlock() scopes those variables on the modal's own <dialog>, so the sheet never depends on the page's
// tokens. The CSS below says only var(--zp-*): no colour or font literal lives in this file.
function css() {
  return `
${themeBlock('dialog.zpa-dialog', 'apply')}
dialog.zpa-dialog{position:fixed;inset:0;box-sizing:border-box;width:100%;height:100%;max-width:100%;max-height:100%;margin:0;border:0;padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));background:transparent;color:var(--zp-form-ink);font-family:var(--zp-font-body);}
dialog.zpa-dialog[open]{display:flex;align-items:center;justify-content:center;}
dialog.zpa-dialog::backdrop{background:var(--zp-backdrop);-webkit-backdrop-filter:var(--zp-backdrop-blur);backdrop-filter:var(--zp-backdrop-blur);}
.zpa-sheet{position:relative;box-sizing:border-box;width:min(100%,480px);max-height:100%;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:26px 22px 22px;border-radius:22px;background:var(--zp-sheet);box-shadow:inset 0 0 0 1px var(--zp-sheet-ring),var(--zp-sheet-shadow);font-family:var(--zp-font-body);color:var(--zp-form-ink);}
.zpa-sheet::before{content:"";position:absolute;left:12%;right:12%;top:0;height:1px;background:var(--zp-sheet-glow);}
.zpa-sheet [hidden]{display:none !important;}
.zpa-sheet button{font-family:var(--zp-font-body);}
.zpa-title{margin:0 0 18px;padding:0 44px;text-align:center;font-family:var(--zp-font-title);font-weight:400;font-size:30px;line-height:1.1;color:var(--zp-form-ink);outline:none;}
.zpa-close{position:absolute;top:6px;right:6px;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:var(--zp-form-ink);font-size:28px;line-height:1;cursor:pointer;}
.zpa-field{margin:0 0 14px;}
.zpa-field>label{display:block;margin:0 0 6px;font-size:15px;color:var(--zp-gold-ink);}
.zpa-input{display:block;box-sizing:border-box;width:100%;min-height:48px;margin:0;padding:12px 14px;border-radius:12px;border:1px solid var(--zp-input-border);background:var(--zp-input-bg);color:var(--zp-form-ink);font:16px/1.3 var(--zp-font-body);-webkit-appearance:none;appearance:none;}
.zpa-input::placeholder{color:var(--zp-ink-muted);font-family:var(--zp-font-body);}
.zpa-input:focus{outline:none;border-color:var(--zp-gold-fill);box-shadow:0 0 0 3px var(--zp-focus-ring);}
.zpa-input[aria-invalid="true"]{border-color:var(--zp-error);}
textarea.zpa-input{min-height:112px;resize:vertical;}
.zpa-consent{margin:12px 2px 0;font-size:12px;line-height:1.4;text-align:center;color:var(--zp-ink-muted);}
.zpa-count{margin:6px 2px 0;font-size:12px;line-height:1.3;text-align:right;color:var(--zp-ink-muted);}
.zpa-err{margin:6px 2px 0;font-size:14px;line-height:1.35;color:var(--zp-error);}
.zpa-err:empty,.zpa-form-err:empty{display:none;}
.zpa-typo{margin:8px 2px 0;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;font-size:15px;color:var(--zp-hint);}
.zpa-use{min-height:44px;padding:8px 16px;border-radius:999px;border:1px solid var(--zp-gold-fill);background:var(--zp-chip-bg);color:var(--zp-gold-ink);font:15px var(--zp-font-body);cursor:pointer;}
.zpa-hp{position:absolute !important;left:-10000px !important;width:1px;height:1px;overflow:hidden;opacity:0;}
.zpa-submit{display:block;width:100%;min-height:52px;margin:8px 0 0;padding:0 18px;border:0;border-radius:999px;position:relative;overflow:hidden;background:var(--zp-submit-bg);color:var(--zp-on-gold);font-family:var(--zp-font-body);font-size:18px;letter-spacing:.02em;cursor:pointer;box-shadow:var(--zp-submit-shadow);}
.zpa-submit:disabled{opacity:.8;cursor:default;}
.zpa-submit::after{content:"";position:absolute;top:0;bottom:0;left:-60%;width:40%;background:linear-gradient(100deg,transparent,var(--zp-submit-sheen),transparent);transform:skewX(-18deg);pointer-events:none;}
.zpa-form-err{margin:10px 2px 0;font-size:15px;line-height:1.35;color:var(--zp-error);}
.zpa-done h3{margin:0 0 10px;font-family:var(--zp-font-title);font-weight:400;font-size:26px;color:var(--zp-gold-ink);outline:none;}
.zpa-done p{margin:0 0 18px;font-size:17px;line-height:1.5;color:var(--zp-ink-soft);}
.zpa-done .zpa-submit{display:block;width:50%;margin-left:auto;margin-right:auto;}
@media (prefers-reduced-motion: no-preference){
  .zpa-sheet{animation:zpa-in .28s ease-out both;}
  .zpa-submit::after{animation:zpa-sheen 3.6s ease-in-out infinite;}
}
@keyframes zpa-in{from{opacity:0;transform:translateY(14px) scale(.985);}to{opacity:1;transform:none;}}
@keyframes zpa-sheen{0%{left:-60%;}55%,100%{left:120%;}}
`;
}

// small DOM helper: props { class, text, on<event>, attribute: value (true = boolean attribute, false/null = omitted) }
function h(doc, tag, props, kids) {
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

// The controller: builds the dialog on first open, owns the state. trigger = the page's Apply button.
function createController(doc, trigger) {
  let dlg = null, refs = null, busy = false, prevOverflow = '';
  const label = (trigger.textContent || '').trim();   // the modal TITLE is the page's button text (no second copy); the submit button says COPY.submit

  const setErr = (name, msg) => {
    const f = refs.fields[name];
    if (!f) return;
    f.err.textContent = msg || '';
    if (f.input) f.input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  };
  const clearErrs = () => { for (const k of Object.keys(refs.fields)) setErr(k, ''); refs.formErr.textContent = ''; };
  const clearInvalidNote = () => { if (refs.formErr.textContent === COPY.invalid) refs.formErr.textContent = ''; };   // the form-level note goes once the fix is taken or the field changes
  const hideNotice = () => { refs.typo.hidden = true; refs.typoText.textContent = ''; refs.useBtn.textContent = ''; refs.useBtn.onclick = null; };
  const showNotice = (suggestion) => {
    refs.typoText.textContent = COPY.didYouMean(suggestion);
    refs.useBtn.textContent = COPY.useSuggestion(suggestion);
    refs.useBtn.onclick = () => {           // one tap: the field takes the suggestion, the notice clears
      refs.fields.email.input.value = suggestion;
      hideNotice();
      setErr('email', '');
      clearInvalidNote();
      refs.fields.email.input.focus();
    };
    refs.typo.hidden = false;
  };
  const focusFirst = (names) => {
    const first = names.find((n) => refs.fields[n] && refs.fields[n].err.textContent);
    if (first) refs.fields[first].input.focus();
  };

  // on blur: the email is checked as soon as the person leaves the field
  const checkEmailField = () => {
    const raw = refs.fields.email.input.value;
    if (!raw.trim()) { setErr('email', ''); hideNotice(); return; }
    const c = checkEmail(raw);
    if (c.ok) { setErr('email', ''); hideNotice(); return; }
    if (c.reason === 'typo') { setErr('email', VALIDATION_MESSAGES.emailTypo); showNotice(c.suggestion); return; }
    hideNotice();
    setErr('email', c.reason === 'tld' ? VALIDATION_MESSAGES.emailTld : VALIDATION_MESSAGES.email);
  };

  // live paragraph counter + submit gate: every field is required, so the gold button stays disabled until validateSubmission (the same
  // module the server runs) accepts the whole form (phone, email incl. the typo / TLD gate, name, paragraph minimum).
  const currentBody = () => ({
    phone: refs.fields.phone.input.value, email: refs.fields.email.input.value, name: refs.fields.name.input.value,
    paragraph: refs.fields.paragraph.input.value, [HONEYPOT_FIELD]: refs.hp.value,
  });
  const refreshCount = () => { refs.count.textContent = COPY.count(refs.fields.paragraph.input.value.trim().length, ZP_APPLY_LIMITS.paragraphMin); };
  const refreshSubmit = () => { if (!busy) refs.submit.disabled = !validateSubmission(currentBody()).ok; };

  // the success heading for the name that was submitted (captured BEFORE the form resets). textContent only: a hostile name stays plain text.
  const thanksFor = (rawName) => {
    const n = firstName(rawName, '');
    return n === PERSONALIZE.firstNameFallback ? COPY.thankBlank : COPY.thankName(n);
  };
  const showDone = (submittedName) => {
    refs.doneTitle.textContent = thanksFor(submittedName);
    refs.form.hidden = true;
    refs.done.hidden = false;
    refs.form.reset();
    refreshCount();
    refreshSubmit();
    refs.doneTitle.focus();
  };

  const send = async (body) => {
    busy = true;
    refs.submit.disabled = true;
    refs.submit.textContent = COPY.sending;
    refs.formErr.textContent = '';
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ZP_APPLY.requestTimeoutMs);
    let res = null, data = null;
    try {
      res = await fetch(ZP_APPLY.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        signal: ctl.signal,
      });
      data = await res.json().catch(() => null);
    } catch (_) {
      res = null;                       // network error or timeout: the friendly failure below (no detail is shown or logged)
    } finally {
      clearTimeout(timer);
    }
    busy = false;
    refs.submit.textContent = COPY.submit;
    refreshSubmit();
    if (res && res.ok && data && data.ok === true) { showDone(body.name); return; }
    if (res && res.status === 422 && data && data.errors) {
      for (const k of Object.keys(data.errors)) if (refs.fields[k]) setErr(k, data.errors[k]);
      if (data.field === 'email' && data.suggestion) showNotice(data.suggestion);
      refs.formErr.textContent = COPY.invalid;
      focusFirst(['phone', 'email', 'name', 'paragraph']);
      return;
    }
    refs.formErr.textContent = COPY.failure;   // the typed values stay in the fields
  };

  const onSubmit = (e) => {
    e.preventDefault();
    if (busy) return;
    clearErrs();
    const body = currentBody();
    // a typo or bad ending never reaches the endpoint (checked even when the honeypot is filled)
    if (body.email.trim() && !checkEmail(body.email).ok) {
      checkEmailField();
      refs.formErr.textContent = COPY.invalid;
      refs.fields.email.input.focus();
      return;
    }
    const v = validateSubmission(body);
    if (!v.ok && !v.bot) {
      for (const k of Object.keys(v.errors)) if (refs.fields[k]) setErr(k, v.errors[k]);
      if (v.suggestion) showNotice(v.suggestion.value);
      refs.formErr.textContent = COPY.invalid;
      focusFirst(['phone', 'email', 'name', 'paragraph']);
      return;
    }
    send(body);
  };

  // one labelled field with its own polite error line
  const field = (name, labelText, input) => {
    const err = h(doc, 'p', { class: 'zpa-err', id: 'zpa-' + name + '-err', 'aria-live': 'polite' });
    input.setAttribute('aria-describedby', 'zpa-' + name + '-err');
    return { wrap: h(doc, 'div', { class: 'zpa-field' }, [h(doc, 'label', { for: input.id, text: labelText }), input, err]), input, err };
  };

  function build() {
    if (!doc.getElementById('zpa-style')) doc.head.appendChild(h(doc, 'style', { id: 'zpa-style', text: css() }));

    const phoneIn = h(doc, 'input', { class: 'zpa-input', id: 'zpa-phone', name: 'phone', type: 'tel', autocomplete: 'tel', inputmode: 'tel', required: true, 'aria-required': 'true', spellcheck: 'false' });
    phoneIn.setAttribute('aria-describedby', 'zpa-phone-err');
    const phone = { wrap: null, input: phoneIn, err: h(doc, 'p', { class: 'zpa-err', id: 'zpa-phone-err', 'aria-live': 'polite' }) };
    phone.wrap = h(doc, 'div', { class: 'zpa-field' }, [h(doc, 'label', { for: 'zpa-phone', text: COPY.phoneLabel }), phoneIn, phone.err]);

    const emailIn = h(doc, 'input', { class: 'zpa-input', id: 'zpa-email', name: 'email', type: 'email', autocomplete: 'email', inputmode: 'email', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', required: true, 'aria-required': 'true' });
    const typoText = h(doc, 'span', { class: 'zpa-typo-text' });
    const useBtn = h(doc, 'button', { type: 'button', class: 'zpa-use' });
    const typo = h(doc, 'div', { class: 'zpa-typo', id: 'zpa-typo', 'aria-live': 'polite', hidden: true }, [typoText, useBtn]);
    emailIn.addEventListener('blur', checkEmailField);
    emailIn.addEventListener('input', clearInvalidNote);
    const email = field('email', COPY.emailLabel, emailIn);
    email.input.setAttribute('aria-describedby', 'zpa-email-err zpa-typo');
    email.wrap.insertBefore(typo, email.err);

    const nameIn = h(doc, 'input', { class: 'zpa-input', id: 'zpa-name', name: 'name', type: 'text', autocomplete: 'name', spellcheck: 'false', required: true, 'aria-required': 'true' });
    const name = field('name', COPY.nameLabel, nameIn);
    const paraIn = h(doc, 'textarea', { id: 'zpa-paragraph', name: 'paragraph', rows: 4, class: 'zpa-input', required: true, 'aria-required': 'true' });
    const paragraph = field('paragraph', COPY.paragraphLabel, paraIn);
    const count = h(doc, 'p', { class: 'zpa-count', id: 'zpa-paragraph-count' });
    paragraph.wrap.insertBefore(count, paragraph.err);
    paraIn.setAttribute('aria-describedby', 'zpa-paragraph-count zpa-paragraph-err');

    const hp = h(doc, 'input', { id: 'zpa-hp', class: 'zpa-hp', name: HONEYPOT_FIELD, type: 'text', tabindex: -1, 'aria-hidden': 'true', autocomplete: 'off' });
    const formErr = h(doc, 'p', { class: 'zpa-form-err', 'aria-live': 'polite' });
    const submit = h(doc, 'button', { type: 'submit', class: 'zpa-submit', text: COPY.submit, disabled: true });
    const consent = h(doc, 'p', { class: 'zpa-consent', id: 'zpa-consent', text: COPY.consent });
    const priceLine = h(doc, 'p', { class: 'zpa-consent', id: 'zpa-price', text: COPY.priceLine });   // same class = same font, size, colour, alignment
    const form = h(doc, 'form', { class: 'zpa-form', novalidate: true, autocomplete: 'on' }, [
      phone.wrap, email.wrap, name.wrap, paragraph.wrap, hp, formErr, submit, consent, priceLine,
    ]);
    form.addEventListener('submit', onSubmit);
    form.addEventListener('input', () => { refreshCount(); refreshSubmit(); });

    const doneTitle = h(doc, 'h3', { tabindex: -1, text: COPY.thankBlank });
    const done = h(doc, 'div', { class: 'zpa-done', hidden: true }, [
      doneTitle,
      h(doc, 'p', { text: COPY.successBody }),
      h(doc, 'button', { type: 'button', class: 'zpa-submit', text: COPY.done, onclick: () => close() }),
    ]);

    const titleEl = h(doc, 'h2', { class: 'zpa-title', id: 'zpa-title', tabindex: -1, text: label });
    const sheet = h(doc, 'div', { class: 'zpa-sheet' }, [
      h(doc, 'button', { type: 'button', class: 'zpa-close', 'aria-label': COPY.close, text: '×', onclick: () => close() }),
      titleEl,
      form, done,
    ]);

    dlg = h(doc, 'dialog', { class: 'zpa-dialog', 'aria-labelledby': 'zpa-title' }, [sheet]);
    doc.body.appendChild(dlg);
    refs = {
      dlg, form, done, doneTitle, submit, formErr, count, hp, typo, typoText, useBtn, titleEl,
      fields: { phone, email, name, paragraph },
    };
    refreshCount();
    dlg.addEventListener('close', onClosed);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });   // backdrop tap
    dlg.addEventListener('keydown', trapTab);
  }

  // Tab stays inside the dialog (the native modal does this; this keeps it true on every browser)
  function trapTab(e) {
    if (e.key !== 'Tab') return;
    const items = [...dlg.querySelectorAll('button, input, textarea')].filter((n) => !n.disabled && n.tabIndex !== -1 && !n.closest('[hidden]'));
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    const at = doc.activeElement;
    if (e.shiftKey && (at === first || !dlg.contains(at))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
  }

  function onClosed() {
    doc.body.style.overflow = prevOverflow;
    trigger.focus();
  }

  function open(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (!dlg) build();
    if (dlg.open) return;
    prevOverflow = doc.body.style.overflow;
    doc.body.style.overflow = 'hidden';                // scroll lock while the sheet is up
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');                 // very old browsers: visible, no native modal
    refs.titleEl.focus();                              // focus the heading (not a field: no keyboard pops up on open)
  }

  function close() {
    if (!dlg) return;
    if (typeof dlg.close === 'function' && dlg.open) dlg.close();
    else if (dlg.hasAttribute('open')) { dlg.removeAttribute('open'); onClosed(); }
  }

  return { open, close };
}

// mount(doc) -> { trigger, open, close, unmount } | null. null = disabled (ZP_APPLY.enabled false) or no button on the page.
// Adds ONE click listener to the page's button, and nothing else until the first click.
export function mount(doc = globalThis.document) {
  if (!ZP_APPLY.enabled) return null;
  const trigger = doc && doc.querySelector(ZP_APPLY.buttonSelector);
  if (!trigger) return null;
  const ctl = createController(doc, trigger);
  trigger.addEventListener('click', ctl.open);
  return {
    trigger,
    open: ctl.open,
    close: ctl.close,
    unmount() { trigger.removeEventListener('click', ctl.open); ctl.close(); },
  };
}

// exported for the proof only (copy and theme are read-only; nothing else from this module is a copy)
export const APPLY_COPY = COPY;
export const APPLY_THEME = Object.freeze({ surface: 'apply' });   // the token set this modal reads (shared/zp-theme.js)
