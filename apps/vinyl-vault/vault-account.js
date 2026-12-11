/**
 * Vinyl Vault sign-in sheet (t921u, community phase 1 piece 1). A LAZY module: vinyl-vault.js import()s it only when the user taps the sign-in control,
 * so the first load of Vinyl Vault is unchanged in bytes and requests until then.
 *
 * CONTRACT
 *   import { openSignIn } from './vault-account.js';
 *   const h = openSignIn(hostEl, { title, start?, onSignedIn?, onClose? });   // -> { close() }
 *     title                      the first step's heading (the caller's SIGN_IN_LABEL: one copy of the words, in vinyl-vault.js)
 *     start                      'username' opens straight on the pick-a-username step (a signed-in account with no name yet); default 'email'
 *     onSignedIn({ username })   called once the email code is proven (and the username, if the account had none, is saved)
 *     onClose()                  called once when the sheet goes away (any reason)
 * Never throws; no window globals are created (Cloudflare's own `turnstile` object is only read); no secrets (the public Turnstile site key comes from
 * GET /api/vault/me). The sheet is built from the EXISTING Vinyl Vault look only (.vv-pop / .vv-card / .vv-x / .vv-t / .vv-y / .vv-fb / .vv-btn / .vv-spin
 * from vinyl-vault.js's CSS, which lives next to hostEl); t936u: plus its own ONE <style id="vv-sh-style"> (the H10 look of the fields and buttons, injectStyle in vault-api.js). Steps: email (+ optional username, + Turnstile) -> 6-digit code -> username
 * (only when the account has none). The server is shared/vault-account.js behind functions/api/vault/*.
 */
import { call, el, failText, injectStyle } from './vault-api.js';   // the helpers both lazy modules share (one copy)

// H10 "Reel to Reel" look for the sheet (t936u). This module owns its CSS: ONE <style id="vv-sh-style"> in the popup's shadow root, the colours named once on .vv-sheet.
// Higher specificity than the popup's own .vv-btn / .vv-fb / .vv-t rules, so the sheet never depends on rule order.
const CSS = `
.vv-sheet{--sh-coral:#ff6b5a;--sh-ink:#241516;--sh-text:#f4ecea;--sh-field:#2a1d21;--sh-field-edge:#82625e}
.vv-sheet .vv-sh-title{margin:12px 2px 0;font:400 34px/1.05 "Zuniga Mission",system-ui,sans-serif;text-transform:uppercase;letter-spacing:.04em;color:var(--sh-text)}
.vv-sheet .vv-sh-field{min-height:46px;padding:9px 12px;border:1px solid var(--sh-field-edge);border-radius:18px 5px;background:var(--sh-field);color:var(--sh-text);font:16px/1.3 system-ui,sans-serif}
.vv-sheet .vv-sh-field::placeholder{color:#c7b3af;opacity:1}
.vv-sheet .vv-sh-field:focus-visible,.vv-sheet .vv-sh-btn:focus-visible{outline:2px solid var(--sh-coral);outline-offset:2px}
.vv-sheet .vv-sh-btn{border:1px solid transparent;font:14px/1.15 "Zuniga Mission",system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase}
.vv-sheet .vv-sh-btn:hover{box-shadow:inset 0 0 0 1px var(--sh-coral)}
.vv-sheet .vv-sh-primary{border-radius:10px;background:var(--sh-coral);color:var(--sh-ink)}
.vv-sheet .vv-sh-primary:hover{background:var(--sh-coral)}
.vv-sheet .vv-sh-ghost{border-radius:6px;background:transparent;color:var(--sh-text)}
.vv-sheet .vv-sh-ghost:hover{background:transparent}
`;

const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

// the one lazy script load of the Cloudflare widget (only when a sheet opens)
function loadTurnstile() {
  if (typeof window !== 'undefined' && window.turnstile) return Promise.resolve(window.turnstile);
  return new Promise((resolve) => {
    try {
      const s = document.createElement('script');
      s.src = TURNSTILE_SRC;
      s.async = true;
      s.onload = () => resolve(window.turnstile || null);
      s.onerror = () => resolve(null);
      document.head.append(s);
    } catch (_) { resolve(null); }
  });
}

export function openSignIn(hostEl, opts) {
  const o = opts || {};
  let closed = false;
  let pop = null;
  const cleanups = [];
  const close = () => {
    if (closed) return;
    closed = true;
    for (const fn of cleanups) { try { fn(); } catch (_) { /* ignore */ } }
    try { if (pop) pop.remove(); } catch (_) { /* ignore */ }
    try { if (typeof o.onClose === 'function') o.onClose(); } catch (_) { /* ignore */ }
  };
  try {
    pop = el('div', 'vv-pop vv-sheet');
    injectStyle(hostEl, 'vv-sh-style', CSS);
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-modal', 'true');
    pop.setAttribute('aria-label', 'Sign in to Vinyl Vault');
    const card = el('div', 'vv-card');
    const x = el('button', 'vv-x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', close);
    const title = el('h3', 'vv-t vv-sh-title');
    const msg = el('p', 'vv-y');
    msg.setAttribute('role', 'status');
    const field = el('input', 'vv-fb vv-sh-field');
    const field2 = el('input', 'vv-fb vv-sh-field');
    const widget = el('div');
    const umsg = el('p', 'vv-y vv-sh-umsg');   // t984u: the username message, right under the username field, in the sheet's existing message style
    umsg.setAttribute('role', 'status');
    umsg.hidden = true;
    const go = el('button', 'vv-btn vv-spin vv-sh-btn vv-sh-primary');
    go.type = 'button';
    const back = el('button', 'vv-btn vv-spin vv-sh-btn vv-sh-ghost');
    back.type = 'button';
    card.append(x, title, msg, field, field2, umsg, widget, go, back);
    pop.append(card);
    pop.addEventListener('click', (e) => { if (e.target === pop) close(); });
    pop.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
    hostEl.append(pop);

    let step = 'email', email = '', token = '', widgetId = null, busy = false, sitekey = '', meAnswered = false, meFailed = false;   // t981u: meAnswered = the /api/vault/me answer (sitekey or none) is known
    let meDone; const meReady = new Promise((r) => { meDone = r; });   // t981u r2: a press before me answers waits for that answer instead of guessing
    const ME_WAIT_MS = 4000;   // t981u r3: a press waits at most this long for /api/vault/me, then shows the guard message
    const say = (text) => { msg.textContent = text || ''; msg.hidden = !text; };
    const sayU = (text) => { umsg.textContent = text || ''; umsg.hidden = !text; };   // t984u
    // t984u: put the username message straight under whichever field is the username field on this step
    const placeU = (after) => { const parent = after.parentNode || after.parent; if (!parent) return; const kids = Array.from(parent.children); const i = kids.indexOf(after); const next = kids[i + 1] || null; if (next !== umsg) parent.insertBefore(umsg, next); };
    const usernameProblemText = (r) => (r.body && r.body.field === 'username' && r.body.message) ? r.body.message : '';
    field2.addEventListener('input', () => sayU(''));
    field.addEventListener('input', () => { if (step === 'username') sayU(''); });
    const setBusy = (b) => { busy = b; go.disabled = b; };
    const resetWidget = () => { token = ''; try { if (widgetId !== null && window.turnstile) window.turnstile.reset(widgetId); } catch (_) { /* ignore */ } };
    const fin = (username) => { try { if (typeof o.onSignedIn === 'function') o.onSignedIn({ username: username || null }); } catch (_) { /* ignore */ } close(); };

    function show(next) {
      step = next;
      say('');
      sayU('');
      field.value = '';
      field2.hidden = true;
      widget.hidden = true;
      back.hidden = false;
      back.textContent = 'Back';
      if (next === 'email') {
        title.textContent = o.title || '';   // the words come from the caller (vinyl-vault.js SIGN_IN_LABEL), so they live in one file
        field.type = 'email'; field.autocomplete = 'email'; field.inputMode = 'email'; field.removeAttribute('maxlength');
        field.placeholder = 'Email'; field.setAttribute('aria-label', 'Email');
        field2.hidden = false; field2.type = 'text'; field2.autocomplete = 'username'; field2.inputMode = 'text'; field2.value = '';
        field2.placeholder = 'New here? Pick a username'; field2.setAttribute('aria-label', 'Username (new accounts)'); field2.maxLength = 20;
        widget.hidden = false;
        placeU(field2);
        go.textContent = 'Email me a code';
        back.hidden = true;
        field.value = email;
      } else if (next === 'code') {
        title.textContent = 'Enter your code';
        field.type = 'text'; field.autocomplete = 'one-time-code'; field.inputMode = 'numeric'; field.maxLength = 6; field.pattern = '[0-9]*';
        field.placeholder = '6-digit code'; field.setAttribute('aria-label', '6-digit code from your email');
        go.textContent = 'Sign in';
        back.textContent = 'Use a different email';
        placeU(field2);
        say('We sent a code to ' + email + '.');
      } else {
        title.textContent = 'Pick a username';
        field.type = 'text'; field.autocomplete = 'username'; field.inputMode = 'text'; field.maxLength = 20; field.removeAttribute('pattern');
        field.placeholder = 'Username'; field.setAttribute('aria-label', 'Username');
        go.textContent = 'Save name';
        back.textContent = 'Not now';
        placeU(field);
        say('3 to 20 letters, numbers, dots or underscores.');
      }
      try { field.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
    }

    async function submit() {
      if (busy || closed) return;
      setBusy(true);
      try {
        if (step === 'email') {
          const addr = field.value.trim();
          if (!addr) { say('Enter your email.'); return; }
          if (!meAnswered) {   // t981u r2/r3: wait for the me answer, but not longer than ME_WAIT_MS
            let timer = 0;
            await Promise.race([meReady, new Promise((r) => { timer = setTimeout(r, ME_WAIT_MS); })]);
            clearTimeout(timer);
            if (closed) return;
          }
          if (!meAnswered || meFailed) { say('Tick the box first'); return; }   // t981u r3: me never answered, or failed: send nothing, say so
          if (sitekey && !token) { say('Tick the box first'); return; }   // t981u (Blake 7:15 PM Dec 10): no code request until the human check passed; the button stays usable
          const r = await call('code', { email: addr, username: field2.value.trim() || undefined, turnstileToken: token });
          const up = usernameProblemText(r);
          if (up) { sayU(up); try { field2.focus({ preventScroll: true }); } catch (_) { /* ignore */ } return; }   // t984u: refused before the human check, so the tick stays valid
          resetWidget();
          if (r.status === 200) { email = addr; show('code'); return; }
          say(r.status !== 0 && r.body.suggestion ? 'Did you mean ' + r.body.suggestion + '?' : failText(r));
        } else if (step === 'code') {
          const r = await call('verify', { email, code: field.value.trim() });
          if (r.status === 200 && r.body.signedIn) {
            if (r.body.needsUsername) { const why = typeof r.body.usernameMessage === 'string' ? r.body.usernameMessage : ''; show('username'); if (why) sayU(why); }   // t984u
            else fin(r.body.username);
            return;
          }
          say(failText(r));
        } else {
          const r = await call('username', { username: field.value.trim() });
          if (r.status === 200) { fin(r.body.username); return; }
          const up = usernameProblemText(r);
          if (up) { sayU(up); return; }   // t984u: next to the username field
          say(failText(r));
        }
      } catch (_) {
        if (!closed) say("Couldn't reach Vinyl Vault. Try again.");   // t981u r3: a send that fails unexpectedly still says so
      } finally {
        setBusy(false);
      }
    }
    go.addEventListener('click', submit);
    field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    field2.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    back.addEventListener('click', () => { if (step === 'username') fin(null); else show('email'); });
    cleanups.push(() => { try { if (widgetId !== null && window.turnstile) window.turnstile.remove(widgetId); } catch (_) { /* ignore */ } });
    show(o.start === 'username' ? 'username' : 'email');

    // the Turnstile widget: only now (the sheet is open), key from the API
    (async () => {
      let m = { status: 0, body: {} };
      try { m = await call('me'); } catch (_) { /* treated as a failed lookup */ }
      if (closed) { meDone(); return; }
      meFailed = !(m && m.status === 200 && m.body && m.body.ok === true);   // t981u r3
      sitekey = m.body && typeof m.body.sitekey === 'string' ? m.body.sitekey : '';
      meAnswered = true;
      meDone();
      if (!sitekey) return;
      const ts = await loadTurnstile();
      if (closed || !ts) { if (!closed) say("Couldn't load the human check. Reload and try again."); return; }
      try {
        widgetId = ts.render(widget, { sitekey, callback: (t) => { token = t; }, 'expired-callback': () => { token = ''; }, 'error-callback': () => { token = ''; } });
      } catch (_) { say("Couldn't load the human check. Reload and try again."); }
    })();
  } catch (_) {
    close();
  }
  return { close };
}
