/*
 * functions/api/zp-approve.js (Blake Dec 6 2026, "finish and launch ZP"). Cloudflare Pages Function at /api/zp-approve: the owner's Approve link. Thin wiring.
 *   GET  ?t=<signed approve token>  NEVER changes anything (mail scanners prefetch links). Shows the applicant's fields and ONE post form.
 *   POST t=<token> (form-encoded, same origin) -> verify, take the 60 s lock, status must be 'pending', send Email 2 to the applicant, mark 'approved'.
 * Tokens: shared/zp-approve-token.js. The record: shared/zp-applications.js. The send: shared/zp-deliver.js deliverApproved. The words and the page: shared/zp-owner.js.
 * No ZP_APPROVE_SECRET (or too short) = 503, closed. A bad / expired / unknown link = one line, 404, no detail. The token is never logged.
 * HONEST LIMIT: KV is eventually consistent; single use is the 'pending' status plus a 60 s lock, not a transaction (shared/zp-applications.js).
 */
import { APPROVE, approveSecretOk, verifyApprove } from '../../shared/zp-approve-token.js';
import { getApplication, markApproved, takeApproveLock, freeApproveLock, APPLICATIONS } from '../../shared/zp-applications.js';
import { sendReady, loadTemplateFromAssets, deliverApproved } from '../../shared/zp-deliver.js';
import { TEMPLATE_PATH } from '../../emails/zp-approved.render.mjs';
import { TEMPLATE_PATH as TRIAL_ENDING_PATH } from '../../emails/zp-trial-ending.render.mjs';
import { scheduleTrialReminder } from '../../shared/zp-trial-reminder.js';
import { PAGE, messagePage, approvePage } from '../../shared/zp-owner.js';
import { readCapped } from './zp-apply.js';

const BODY_MAX = 2048;
const HEADERS = Object.freeze({
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',   // NOT no-referrer: that makes browsers send `Origin: null` on the form POST and sameOrigin() refuses the owner's own tap (live bug Dec 6 2026). same-origin never sends the ?t= URL cross-site.
  'X-Robots-Tag': 'noindex',
  'Content-Security-Policy': PAGE.csp,
});
const page = (status, html) => new Response(html, { status, headers: HEADERS });
const say = (status, line) => page(status, messagePage(line));
const nowS = () => Math.floor(Date.now() / 1000);

// token -> the pending record, or a ready answer. -> { app, id } | { res }
async function open(token, env) {
  if (!approveSecretOk(env && env[APPROVE.secretName])) return { res: say(503, PAGE.notConfigured) };
  const v = await verifyApprove(token, env[APPROVE.secretName], nowS());
  const app = v.ok ? await getApplication(env, v.id) : null;
  return app ? { app, id: v.id } : { res: say(404, PAGE.invalid) };
}

export async function onRequestGet({ request, env }) {
  try {
    const token = new URL(request.url).searchParams.get(APPROVE.param) || '';
    const o = await open(token, env);
    if (o.res) return o.res;
    if (o.app.status === APPLICATIONS.statuses.approved) return say(200, PAGE.already(o.app.approvedAt));
    return page(200, approvePage(o.app, token));
  } catch (_) {
    return say(500, PAGE.badRequest);
  }
}

// same-origin: Origin must equal the request origin; with no Origin only a same-origin form post (Sec-Fetch-Site) passes
function sameOrigin(request) {
  const o = request.headers.get('Origin');
  if (o !== null) return o === new URL(request.url).origin;
  return request.headers.get('Sec-Fetch-Site') === 'same-origin';
}

export async function onRequestPost({ request, env, waitUntil }) {
  try {
    if (!sameOrigin(request)) return say(403, PAGE.badRequest);
    if (!/^application\/x-www-form-urlencoded(\s*;|$)/i.test(request.headers.get('Content-Type') || '')) return say(415, PAGE.badRequest);
    const raw = await readCapped(request, BODY_MAX);
    if (raw === null) return say(413, PAGE.badRequest);
    const token = new URLSearchParams(raw).get(APPROVE.param) || '';
    const o = await open(token, env);
    if (o.res) return o.res;
    if (o.app.status === APPLICATIONS.statuses.approved) return say(200, PAGE.already(o.app.approvedAt));
    if (!sendReady(env)) return say(503, PAGE.failed);
    if (!(await takeApproveLock(env, o.id, nowS()))) return say(409, PAGE.busy);
    const url = new URL(request.url);
    const template = await loadTemplateFromAssets(env, url.origin, TEMPLATE_PATH);
    const sent = template ? await deliverApproved({ application: o.app, env, origin: url.origin, template, now: nowS() }) : { ok: false };
    if (!sent.ok) {
      await freeApproveLock(env, o.id);   // nothing went out: the owner may tap again at once; the status stays 'pending'
      return say(502, PAGE.failed);
    }
    const marked = await markApproved(env, o.id, nowS());
    if (!marked.ok) console.warn('zp-approve: Email 2 sent, status not updated (1)');
    // pt880u: the hour-20 trial-ending email, scheduled with the provider AFTER the approval is recorded (best effort: a slow or failing provider never
    // changes the answer; with a Pages waitUntil it also never delays it; a re-approve or a paid person is skipped inside)
    const schedule = (async () => {
      try {
        const trialTpl = await loadTemplateFromAssets(env, url.origin, TRIAL_ENDING_PATH);
        const rem = trialTpl ? await scheduleTrialReminder({ application: o.app, env, origin: url.origin, template: trialTpl, now: nowS() }) : { ok: false };
        if (!rem.ok) console.warn('zp-approve: trial-ending email not scheduled (1)');
      } catch (_) { console.warn('zp-approve: trial-ending email not scheduled (2)'); }
    })();
    if (waitUntil) waitUntil(schedule); else await schedule;
    return say(200, PAGE.approved(o.app.email));
  } catch (_) {
    return say(500, PAGE.badRequest);
  }
}

export async function onRequest() {
  return new Response(messagePage(PAGE.badRequest), { status: 405, headers: { ...HEADERS, Allow: 'GET, POST' } });
}
