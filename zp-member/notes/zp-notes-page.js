/*
 * zp-member/notes/zp-notes-page.js (t787u; t803u: the 58fa965 notebook put back, preview only). The notes page's glue (zp-member/notes/index.html), loaded by
 * zp-member.js when body data-page is 'notes'. THE MEMBER LANDING PAGE: an approved (24 h link) or paying member lands here (ZP_MAIL.memberHomePath).
 *   1. the password step (t793u, below, unchanged): until the password exists the page shows only "Enter your email" / "Create your password".
 *   2. then the notebook: app/zuniga-philosophy.js (the 58fa965 UI, small edits: see its header) with THREE tabs: Feed first (the default), then Ask, then Books (t807u).
 *        data  GET PATHS.library (/api/zp-library, the same gate as this page): 403 -> the notebook's members-only line, any other failure -> its short
 *              error line. No sample, no second source. The count lines ("87 notes") come from the payload.
 *        Ask   shared/zp-chat-ui.js mounted into the Ask view with layout 'bar' (t807u: one central ask bar + a swipe row of curated chips; same request path, same privacy line): mountAsk below.
 *        Join  Blake t801u: three tabs, nothing else. The ONE Join pop-in (shared/zp-join.js, with the price line inside it) opens from one small quiet
 *              "Join" button in the notebook header, shown to visitors on the 24 h link only (GET /api/zp-session -> {member:true, kind:'member'} = paid
 *              = no button, no offer, no Join). Not a tab.
 * Gone with the gold hero page: the poster / live gold scene, the page-level price line, the "access link is valid until" line.
 * No window globals. Every failure is caught: the page keeps whatever it already shows.
 */
import { SIGNIN_PATHS } from '../../shared/zp-signin-paths.js';
import { ZP_PASSWORD } from '../../shared/zp-password.js';
import { PATHS } from '../../shared/zp-pay-config.js';
import { watchPasswordInputs } from '../../shared/zp-password-toggle.js';   // t837u: the one show/hide-password eye (both fields below)

const $ = (id) => document.getElementById(id);

// ---- t793u: the password step (before the library and the chat) ----
// GET SIGNIN_PATHS.password -> {state:'none'} | {state:'email'} | {state:'create', mode:'set'|'reset'}.
//   email   first visit from the approval link: step 1 "Enter your email" (the server checks it against the invitation), then step 2 "Create your password".
//   create  a fresh sign-in link or a payment: step 2 only ("Set your password" / "Reset your password"; the server knows the email).
// The library and the chat are not loaded until the password exists (the library API is still behind the same gate). The password lives only in the
// two fields and one POST body: it is cleared after every submit, never stored, never put in a URL, never logged.
const PW_COPY = Object.freeze({
  emailTitle: 'Enter your email', emailNext: 'Continue', emailLabel: 'Email',
  createTitle: 'Create your password', setTitle: 'Set your password', resetTitle: 'Reset your password',
  newLabel: 'Password', confirmLabel: 'Confirm password', save: 'Save password',
  hint: 'At least ' + ZP_PASSWORD.minChars + ' characters.', failure: "Couldn't save that right now. Please try again.",
});

async function postJson(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin', cache: 'no-store' });
  let j = null;
  try { j = await r.json(); } catch (_) { j = null; }
  return { status: r.status, json: j };
}

function passwordStep(state) {
  const box = $('zpn-pw');
  const title = $('zpn-pw-title');
  const f = {
    form: $('zpn-pw-form'), s1: $('zpn-pw-s1'), s2: $('zpn-pw-s2'), email: $('zpn-pw-email'), pw: $('zpn-pw-new'), conf: $('zpn-pw-confirm'),
    go: $('zpn-pw-go'), msg: $('zpn-pw-msg'),
  };
  $('zpn-pw-hint').textContent = PW_COPY.hint;
  let step = state.state === 'email' ? 1 : 2;
  const paint = () => {
    f.s1.hidden = step !== 1;
    f.s2.hidden = step !== 2;
    title.textContent = step === 1 ? PW_COPY.emailTitle : state.state === 'email' ? PW_COPY.createTitle : state.mode === 'reset' ? PW_COPY.resetTitle : PW_COPY.setTitle;
    f.go.textContent = step === 1 ? PW_COPY.emailNext : PW_COPY.save;
    f.email.required = step === 1;
    f.pw.required = step === 2;
    f.conf.required = step === 2;
  };
  paint();
  box.hidden = false;
  f.form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    f.msg.textContent = '';
    f.go.disabled = true;
    try {
      const body = step === 1 ? { email: f.email.value.trim() } : { password: f.pw.value, confirm: f.conf.value, ...(state.state === 'email' ? { email: f.email.value.trim() } : {}) };
      f.pw.value = ''; f.conf.value = '';                                // never left in the fields
      const { status, json } = await postJson(SIGNIN_PATHS.password, body);
      const text = json && typeof json.message === 'string' ? json.message : '';
      if (status === 200 && json && json.ok && step === 1) { step = 2; paint(); f.pw.focus(); return; }
      if (status === 200 && json && json.ok) { window.location.assign(window.location.pathname); return; }
      f.msg.textContent = text || PW_COPY.failure;
      if (status === 403 && step === 2 && state.state === 'email') { step = 1; paint(); }   // the email did not match: back to step 1
    } catch (_) {
      f.msg.textContent = PW_COPY.failure;
    } finally {
      f.go.disabled = false;
    }
  });
}

async function passwordState() {
  try {
    const r = await fetch(SIGNIN_PATHS.password, { credentials: 'same-origin', cache: 'no-store' });
    const j = r.status === 200 ? await r.json() : null;
    return j && (j.state === 'email' || j.state === 'create') ? j : { state: 'none' };
  } catch (_) { return { state: 'none' }; }                             // cannot tell (static preview): show the notes as before
}


// ---- t803u: the notebook (three tabs) ----
async function startNotebook() {
  let paid = false;
  let master = false;
  let trialEndsAt = null;                                              // pt880u: ms, the SERVER's trial expiry (never computed here)
  try {
    const r = await fetch('/api/zp-session', { cache: 'no-store', credentials: 'same-origin' });
    const j = r.status === 200 ? await r.json() : null;
    paid = !!(j && j.member === true && j.kind === 'member');
    master = paid && j.master === true;
    if (j && j.member === true && j.kind === 'trial' && Number.isFinite(j.expiresAt)) trialEndsAt = j.expiresAt;
  } catch (_) { paid = false; }                                        // cannot tell: keep Join (the 24 h visitor's view)
  if (!paid && trialEndsAt === null) {
    // the 24 h trial lives in the acceptance cookie, which /api/zp-session does not read; /api/zp-access verifies it and returns its real expiry (the token's exp)
    try {
      const r = await fetch('/api/zp-access', { cache: 'no-store', credentials: 'same-origin' });
      const j = r.status === 200 ? await r.json() : null;
      const t = j && j.ok === true && typeof j.expiresAt === 'string' ? Date.parse(j.expiresAt) : NaN;
      if (Number.isFinite(t)) trialEndsAt = t;
    } catch (_) { trialEndsAt = null; }                                // unknown: the plain Join, never a made-up countdown
  }
  const app = $('zp-app');
  app.hidden = false;
  const opts = {
    fullUrl: PATHS.library,
    hash: true,
    mountAsk: (host) => import('../../shared/zp-chat-ui.js').then(({ mount }) => mount(host, { header: false, layout: 'bar' })).catch(() => { /* the notebook still works without the chat */ }),
  };
  try {
    const { mountNotebooks } = await import('./zp-notebooks-view.js');
    opts.mountNotebooks = (host, navigate) => mountNotebooks(host, { api: PATHS.notebooks, navigate });
  } catch (_) { /* a notebooks failure hides only that tab */ }
  if (!paid) { opts.onJoin = openJoin; if (trialEndsAt !== null) opts.trialEndsAt = trialEndsAt; }
  if (master) {
    try { opts.mountEditor = (await import('./zp-master-editor.js')).mountMasterEditor; } catch (_) { /* an editor failure never blocks the notebook */ }
  }
  try {
    const r = await fetch(new URL('./app/data/notebook-anchors.json', import.meta.url), { credentials: 'same-origin' });
    const j = r.ok ? await r.json() : null;
    if (j && j.anchors && typeof j.anchors === 'object' && !Array.isArray(j.anchors)) opts.notebookAnchors = j.anchors;
  } catch (_) { /* no anchors: the notebook still works */ }
  opts.onOpenNotebookAnchor = (anchor) => import('./zp-notebooks-view.js').then(({ openNotebookAnchor }) => openNotebookAnchor(anchor, { api: PATHS.notebooks })).catch(() => {});
  try {
    const { mountZunigaPhilosophy } = await import('./app/zuniga-philosophy.js');
    mountZunigaPhilosophy(app, opts);
  } catch (_) {
    $('zpn-failed').hidden = false;
  }
}

// the ONE Join pop-in (shared/zp-join.js) with the price line inside it: opened only by the header "Join" button (24 h visitors)
async function openJoin() {
  if (document.querySelector('.zpa-pop')) return;
  const [{ priceOfferLine }, { mount: mountJoin }] = await Promise.all([import('../../shared/zp-access-prices.js'), import('../../shared/zp-join.js')]);
  const pop = document.createElement('div');
  pop.className = 'zpa-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-modal', 'true');
  pop.setAttribute('aria-label', 'Join');
  const card = document.createElement('div');
  card.className = 'zpa-pop-card';
  const offer = document.createElement('p');
  offer.textContent = priceOfferLine();
  card.append(offer);
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'zpa-pop-close';
  close.textContent = 'Close';
  pop.append(card);
  document.body.append(pop);
  try { mountJoin(card, { after: offer }); } catch (_) { /* no Join row */ }
  card.append(close);
  const shut = () => { pop.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') shut(); };
  close.addEventListener('click', shut);
  pop.addEventListener('click', (e) => { if (e.target === pop) shut(); });
  document.addEventListener('keydown', onKey);
  close.focus();
}

export async function run() {
  try { watchPasswordInputs($('zpn-pw-form')); } catch (_) { /* t837u: the eye on #zpn-pw-new and #zpn-pw-confirm (kept out of passwordStep: that code is pinned byte-identical); a failure leaves plain password fields */ }
  const st = await passwordState();
  if (st.state !== 'none') { passwordStep(st); return; }              // no notebook, no chat until the password exists
  startNotebook();
}
