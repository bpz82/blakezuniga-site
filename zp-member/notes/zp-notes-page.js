/*
 * zp-member/zp-notes-page.js (t787u, preview only). The notes page (zp-member/notes/index.html), loaded by zp-member.js when body data-page is
 * 'notes'. THE MEMBER LANDING PAGE: an approved (24 h link) or paying member lands here (ZP_MAIL.memberHomePath).
 *   top      the gold title (poster first, the live scene when WebGL works), the price offer and the ONE Join pop-in (shared/zp-join.js) for
 *            visitors on the 24 h link. A PAYING member (GET /api/zp-session -> {member:true, kind:'member'}) sees neither the offer nor Join.
 *            (The welcome page this replaces had no ?checkout=cancelled message; none is shown here either.)
 *   library  the count line (zuniga-philosophy/zp-fit.js COPY_LINES[2], the one owner), a search box, the books list. Data: GET /api/zp-library
 *            (the same gate as this page). 403 -> the by-invitation block; any other failure / an empty library -> "Couldn't load the notes."
 *            Every note is rendered with text nodes / <mark> built from DOM nodes (shared/zp-library-ui.js), never innerHTML.
 *   chat     shared/zp-chat-ui.js mount (unchanged behaviour, same API) in #zpn-chat. >= 1024px two columns (library left, chat right, sticky);
 *            phones a Notes | Ask switcher (tablist) with Notes first.
 * No window globals. Every failure is caught: the page keeps whatever it already shows.
 */
import { COPY_LINES } from '../../zuniga-philosophy/zp-fit.js';
import { UI, prepare, searchLibrary, parseQuery, summaryLine, debounce, buildBookNode } from '../../shared/zp-library-ui.js';
import { SIGNIN_PATHS } from '../../shared/zp-signin-paths.js';
import { ZP_PASSWORD } from '../../shared/zp-password.js';

const $ = (id) => document.getElementById(id);
const show = (id, on = true) => { const el = $(id); if (el) el.hidden = !on; };
const COUNT_LINE = COPY_LINES[2];

// ---- top: gold title, offer, Join ----
async function top() {
  const [{ ZP_HERO }, { priceOfferLine }, { mount: mountJoin }] = await Promise.all([
    import('../../shared/zp-hero.js'), import('../../shared/zp-access-prices.js'), import('../../shared/zp-join.js'),
  ]);
  const poster = $('zpn-poster');
  const stage = $('zpn-stage');
  poster.src = '/' + ZP_HERO.poster;                                   // the GIF's first frame (the still fallback)
  stage.style.aspectRatio = ZP_HERO.width + ' / ' + ZP_HERO.height;    // the hero's shape, from zp-hero.js
  document.querySelector('main').style.setProperty('--zpn-hero-w', ZP_HERO.width + 'px');

  let paid = false;
  try {
    const r = await fetch('/api/zp-session', { cache: 'no-store', credentials: 'same-origin' });
    const j = r.status === 200 ? await r.json() : null;
    paid = !!(j && j.member === true && j.kind === 'member');
  } catch (_) { paid = false; }                                        // cannot tell: keep the offer and Join (the 24 h visitor's view)
  if (!paid) {
    const offer = $('zpn-offer');
    offer.textContent = priceOfferLine();
    offer.hidden = false;
    try { mountJoin(document.querySelector('main'), { after: offer }); } catch (_) { /* no Join */ }
    fetch('/api/zp-access', { cache: 'no-store', credentials: 'same-origin' }).then(async (r) => {
      const line = $('zpn-token');
      if (r.status === 200) {
        const j = await r.json();
        if (j && j.ok && j.expiresAt) line.textContent = 'Your access link is valid until ' + new Date(j.expiresAt).toLocaleString();
      } else if (r.status === 401) {
        line.textContent = 'This link is not valid or has expired.';
      }
    }).catch(() => { /* no API here (static preview): no token line */ });
  }
  goldTitle(poster).catch(() => { /* the poster stays */ });
}

// the live gold title. Any failure (no WebGL, font, scene off, no three) leaves the poster image in place.
async function goldTitle(poster) {
  const [THREE, { createGoldScene }, { PAD_TITLE }, { padSpec }] = await Promise.all([
    import('three'), import('../../shared/gold-title-scene.js'), import('../../zuniga-philosophy/zp-fit.js'), import('../../zuniga-philosophy/zp-entrance.js'),
  ]);
  const canvas = $('zpn-gold');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = await createGoldScene(THREE, canvas, { layout: PAD_TITLE, sheet: padSpec(), reduced, pixelRatio: Math.min(window.devicePixelRatio || 1, 2) });
  if (!scene) return;                                                  // GOLD_SCENE.enabled = false: poster only
  canvas.hidden = false;
  poster.hidden = true;
  scene.start();
}

// ---- library ----
function library(lib) {
  const prep = prepare(lib);
  const books = $('zpn-books');
  const summary = $('zpn-summary');
  const input = $('zpn-search');
  $('zpn-count').textContent = COUNT_LINE;
  const render = () => {
    const terms = parseQuery(input.value);
    const res = searchLibrary(prep, terms);
    const open = terms.length > 0 && res.quotes <= UI.autoOpenMax;
    const frag = document.createDocumentFragment();
    for (const g of res.groups) frag.appendChild(buildBookNode(document, g, terms, open));
    books.replaceChildren(frag);
    summary.textContent = terms.length ? (res.quotes ? summaryLine(res.quotes, res.books) : 'No highlights match.') : '';
  };
  input.addEventListener('input', debounce(render, UI.debounceMs));
  render();
  show('zpn-lib');
}

async function loadLibrary() {
  try {
    const res = await fetch('/api/zp-library', { credentials: 'same-origin', cache: 'no-store' });
    if (res.status === 403) { show('zpn-locked'); return false; }
    const lib = res.status === 200 ? await res.json() : null;
    if (!lib || !Array.isArray(lib.books) || !Array.isArray(lib.quotes) || lib.books.length === 0) throw new Error('empty');
    library(lib);
    return true;
  } catch (_) {
    show('zpn-failed');
    return false;
  }
}

// ---- chat + the phone tabs ----
async function chat() {
  try {
    const { mount } = await import('../../shared/zp-chat-ui.js');
    mount($('zpn-chat'), { header: false });
  } catch (_) { /* the library still works without the chat */ }
}

function tabs() {
  const cols = $('zpn-cols');
  const bar = $('zpn-tabs');
  bar.hidden = false;      // visible below 1024px only (zp-member.css)
  const els = [...bar.querySelectorAll('[role=tab]')];
  const pick = (name, focus) => {
    cols.dataset.tab = name;
    for (const t of els) {
      const on = t.dataset.tab === name;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    }
  };
  for (const t of els) t.addEventListener('click', () => pick(t.dataset.tab, false));
  bar.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const i = els.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    pick(els[(i + (e.key === 'ArrowRight' ? 1 : els.length - 1)) % els.length].dataset.tab, true);
    e.preventDefault();
  });
}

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

export async function run() {
  tabs();
  top().catch(() => { /* the poster / offer are optional */ });
  const st = await passwordState();
  if (st.state !== 'none') { $('zpn-cols').hidden = true; $('zpn-tabs').hidden = true; passwordStep(st); return; }   // no library, no chat until the password exists
  loadLibrary();
  chat();
}
