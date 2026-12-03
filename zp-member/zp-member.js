/*
 * zp-member/zp-member.js (WB-38, preview only). One small module for the three member page shells (body data-page):
 *   mock-checkout  shows the plan + price (shared/zp-pay-config.js), 'Pay (mock)' POSTs /api/zp-mock-pay then goes to the success url;
 *                  'Cancel' goes back to the payer's own pay link when the page url carries the PAY_CANCEL_PARAM param and it passes
 *                  safeCancelPath (shared/zp-pay-config.js: only PATHS.payLink?p=<token>; t776u, like Stripe's cancel_url), else to
 *                  PATHS.cancel (the welcome page). Anything else (other site, //host, javascript:, a second query) -> PATHS.cancel.
 *                  The page carries the TEST MODE banner in its HTML.
 *   success        GET /api/zp-claim?session_id=... (sets the HttpOnly access cookie) -> "You're in." + a link to the notes.
 *                  After the claim attempt (success or failure) ?session_id= is stripped from the address bar / history with
 *                  history.replaceState (zp-pay5 F2), other params and the hash kept.
 *   notes          GET /api/zp-notes with credentials -> the notes, or the members-only message on 401 / 403.
 * The pages are shells: no note text ships in any static file (the notes come only from the gated API). Text is set with
 * textContent only. No globals. The title face is loaded through shared/assets.js loadFont (its one owner); its family name is
 * ZP_FONT.titleFamily (shared/zp-theme.js), not typed here.
 * t727u/t728u (Blake: light mode, only titles in the Mission font): installTheme(document, { surface: 'pay' }) (shared/zp-theme.js, the
 * one owner of the ZP fonts + colours) runs first; it reuses the page's static <style id="zp-theme-tokens"> (same text, no rewrite) and
 * sets theme-color to the light paper. Caught: a failure never stops the page logic below.
 */
import { PATHS, PAY_CANCEL_PARAM, PRODUCT_NAME, planById, priceLabel, safeCancelPath } from '../shared/zp-pay-config.js';
import { loadFont } from '../shared/assets.js';
import { installTheme, ZP_FONT } from '../shared/zp-theme.js';

try { installTheme(document, { surface: 'pay' }); } catch (_) { /* the static token node already paints the light theme */ }
try { loadFont({ family: ZP_FONT.titleFamily, css: false, format: 'woff2' }); } catch (_) { /* Times fallback (the title stack) */ }

const $ = (id) => document.getElementById(id);
const show = (id, on = true) => { const el = $(id); if (el) el.hidden = !on; };
const params = new URLSearchParams(location.search);

async function mockCheckout() {
  const session = params.get('session') || '';
  const plan = planById(params.get('plan'));
  if (!plan || !/^cs_mock_/.test(session)) { show('zpm-invalid'); return; }
  $('zpm-plan').textContent = PRODUCT_NAME + ' - ' + plan.label;
  $('zpm-price').textContent = priceLabel(plan.id);
  show('zpm-checkout');
  const pay = $('zpm-pay'), err = $('zpm-error');
  $('zpm-cancel').addEventListener('click', () => location.assign(safeCancelPath(params.get(PAY_CANCEL_PARAM)))); // a valid own pay link, else PATHS.cancel
  pay.addEventListener('click', async () => {
    pay.disabled = true;
    err.textContent = '';
    try {
      const res = await fetch('/api/zp-mock-pay', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session }) });
      const j = res.ok ? await res.json() : null;
      if (!j || typeof j.url !== 'string' || !j.url.startsWith(PATHS.success)) throw new Error('mock pay failed');
      location.assign(j.url);
    } catch (_) {
      err.textContent = 'The mock payment did not go through. Start again from the landing page.';
      pay.disabled = false;
    }
  });
}

async function success() {
  const id = params.get('session_id') || '';
  try {
    const res = await fetch('/api/zp-claim?session_id=' + encodeURIComponent(id), { credentials: 'same-origin' });
    const j = res.ok ? await res.json() : null;
    if (j && j.member === true) {
      const plan = planById(j.plan);
      $('zpm-plan').textContent = plan ? PRODUCT_NAME + ' - ' + plan.label + ', ' + priceLabel(plan.id) + '.' : '';
      show('zpm-in');
      return;
    }
  } catch (_) { /* falls through */ } finally {
    try { // strip ?session_id= from the address bar / history after the claim attempt (other params + hash kept)
      const u = new URL(location.href);
      u.searchParams.delete('session_id');
      history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    } catch (_) { /* old browser: the id stays in the address bar */ }
  }
  show('zpm-failed');
}

async function notes() {
  try {
    const res = await fetch('/api/zp-notes', { credentials: 'same-origin' });
    if (res.status === 200) {
      const j = await res.json();
      const list = $('zpm-list');
      for (const n of (j && Array.isArray(j.notes) ? j.notes : [])) {
        const li = document.createElement('li');
        const book = document.createElement('p');
        book.className = 'zpm-book';
        book.textContent = String(n.book || '');
        const text = document.createElement('p');
        text.textContent = String(n.text || '');
        li.append(book, text);
        list.append(li);
      }
      show('zpm-sample', !!(j && j.sample));
      show('zpm-member');
      return;
    }
  } catch (_) { /* falls through */ }
  show('zpm-locked');
}

const run = { 'mock-checkout': mockCheckout, success, notes }[document.body.dataset.page];
if (run) run();
