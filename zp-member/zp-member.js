/*
 * zp-member/zp-member.js (WB-38, preview only). One small module for the three member page shells (body data-page):
 *   mock-checkout  shows the plan + price (shared/zp-pay-config.js), 'Pay (mock)' POSTs /api/zp-mock-pay then goes to the success url;
 *                  'Cancel' goes back to the payer's own pay link when the page url carries the PAY_CANCEL_PARAM param and it passes
 *                  safeCancelPath (shared/zp-pay-config.js: only PATHS.payLink?p=<token>; t776u, like Stripe's cancel_url), else to
 *                  PATHS.cancel (the notes page). Anything else (other site, //host, javascript:, a second query) -> PATHS.cancel.
 *                  The page carries the TEST MODE banner in its HTML.
 *   success        GET /api/zp-claim?session_id=... (sets the HttpOnly access cookie) -> "You're in." + a link to the notes.
 *                  t925u (H2): the claim logic (retry with backoff on 402 / 5xx / network, which answer is which state, the new copy) is
 *                  shared/zp-claim-flow.js. ?session_id= is stripped from the address bar / history with history.replaceState (zp-pay5 F2,
 *                  other params and the hash kept) ONLY after success; on 'confirming' / 'cannot' it stays so Retry or a refresh can claim again.
 *   notes          t787u: the member landing page; t803u: the 58fa965 notebook (Ask, Feed, Books): zp-notes-page.js. The library comes from GET PATHS.library.
 * The pages are shells: no note text ships in any static file (the notes come only from the gated API). Text is set with
 * textContent / text nodes only. No globals. The title face is loaded through shared/assets.js loadFont (its one owner); its family name is
 * ZP_FONT.titleFamily (shared/zp-theme.js), not typed here.
 * t727u/t728u (Blake: light mode, only titles in the Mission font): installTheme(document, { surface: 'pay' }) (shared/zp-theme.js, the
 * one owner of the ZP fonts + colours) runs first; it reuses the page's static <style id="zp-theme-tokens"> (same text, no rewrite) and
 * sets theme-color to the light paper. Caught: a failure never stops the page logic below.
 */
import { PATHS, PAY_CANCEL_PARAM, PRODUCT_NAME, planById, priceLabel, safeCancelPath } from '../shared/zp-pay-config.js';
import { loadFont } from '../shared/assets.js';
import { CLAIM_FLOW, claimWithRetry } from '../shared/zp-claim-flow.js';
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
  const text = $('zpm-failed-text'), more = $('zpm-failed-more'), retry = $('zpm-retry');
  const cannotText = text.textContent;   // the page's own sentence, "This payment could not be confirmed."
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const paint = (state) => {   // 'confirming' (payment likely received) or 'cannot' (the original sentence + don't pay again); both keep the session id
    show('zpm-failed');
    const C = CLAIM_FLOW.copy;
    if (state === 'confirming') { text.textContent = C.confirming; more.textContent = C.confirmingMore; retry.textContent = C.retry; }
    else { text.textContent = cannotText; more.textContent = C.cannotMore; }
    more.hidden = false;
    retry.hidden = state !== 'confirming';
    retry.disabled = false;
  };
  const attempt = async () => {
    retry.disabled = true;
    const r = await claimWithRetry({ id, fetchImpl: (u, o) => fetch(u, o), sleep, onWait: () => { paint('confirming'); retry.disabled = true; } });
    if (r.state === 'in') {
      show('zpm-failed', false);
      const plan = planById(r.body.plan);
      $('zpm-plan').textContent = plan ? PRODUCT_NAME + ' - ' + plan.label + ', ' + priceLabel(plan.id) + '.' : '';
      show('zpm-in');
      try { // strip ?session_id= from the address bar / history only after a successful claim (other params + hash kept)
        const u = new URL(location.href);
        u.searchParams.delete('session_id');
        history.replaceState(history.state, '', u.pathname + u.search + u.hash);
      } catch (_) { /* old browser: the id stays in the address bar */ }
      return;
    }
    paint(r.state);
  };
  retry.addEventListener('click', attempt);
  await attempt();
}

async function notes() {
  // t787u: the notes page is the member landing page (t803u: the notebook with its three tabs): its logic is zp-notes-page.js (imported only on this page)
  try { (await import('./notes/zp-notes-page.js')).run(); } catch (_) { show('zpn-failed'); }
}

const run = { 'mock-checkout': mockCheckout, success, notes }[document.body.dataset.page];
if (run) run();
// t952u (Blake: a small back button top-left): the one mount line (shared/zp-back-home.js) for the success and notes pages; the mock checkout stands in for Stripe and gets none. A failed import just means no button.
if (run && document.body.dataset.page !== 'mock-checkout') import('../shared/zp-back-home.js').then((B) => B.mount(document)).catch((e) => console.warn('[zp] back button unavailable:', e && e.message ? e.message : e));
