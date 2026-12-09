/*
 * shared/zp-mail.js (t717u, Blake t717u: "make real sending work for the apply form and the admin invite-by-email").
 * SERVER-SIDE ONLY. Pure ESM for Cloudflare Pages Functions (Workers) and Node 20: no DOM, no node: imports, no top-level side
 * effects, no console. The ONE owner of: the mail config (ZP_MAIL), the recipient and header guard (sendMail), and the ONE fetch()
 * to the mail provider in the repo. Nothing else in the repo calls fetch() for mail.
 *
 * THE ONE SWITCH: ZP_MAIL.sending (below). false = no outbound call is EVER made; the endpoints keep their mocked answers.
 * SHIPPED STATE (t640u): sending true, live true, fromLive set to the verified updates.blakezuniga.com sender.
 *
 * SENDING WITH AND WITHOUT A VERIFIED DOMAIN (Resend docs, checked Dec 2026; re-check before any change):
 *   - Sender: without a verified domain only onboarding@resend.dev may send (fromSandbox). The domain updates.blakezuniga.com IS now
 *     verified in the provider (t640u), so fromLive is set and live is true. This repo never changes DNS. Setting fromLive back to
 *     null (or live to false) is the way back to test mode / fail closed.
 *   - Recipients (SANDBOX / test mode only; a verified domain lifts this): only the Resend account owner's OWN address. Any other recipient gets 403 validation_error ("You can only send
 *     testing emails to your own email address"). This build does NOT verify that testRecipients[0] is the account owner's
 *     address. If it is not, test sends are refused with 'sandbox_recipient'.
 *   - Limits (free plan): 100 emails per day, 3000 per month, 10 requests per second by default.
 *   Sources: https://resend.com/docs/knowledge-base/account-quotas-and-limits and https://resend.com/docs/api-reference/errors
 *
 * MODES:
 *   sending false                -> nothing is sent (not even when the key is present).
 *   sending true,  live false    -> TEST MODE. deliver planMessage() sends every message to testRecipients[0] only, with the
 *                                   subject prefix and the test banner. sendMail itself REFUSES any other recipient (the lowest
 *                                   layer, so no caller can email anyone else).
 *   sending true,  live true     -> LIVE. Allowed only when fromLive is set. fromLive null = refused (fail closed).
 *   sending false, live true     -> refused.
 *
 * sendMail(msg, env, { fetchImpl?, sender?, transport? }) ->{ ok:true, status, id? } | { ok:false, status?, error }
 *   msg   { to: [one address], subject, html, text?, idempotencyKey, replyTo?, scheduledAt? }
 *         replyTo (pt880u)     ONE address (a string), checkEmail + CRLF guard, sent as the provider's "reply_to". Absent = no reply_to key.
 *         scheduledAt (pt880u) ISO-8601 time (a string or a Date) at most ZP_MAIL.maxScheduleDays ahead; sent as "scheduled_at" (Resend scheduled send,
 *                              free plan). The returned id can be cancelled with cancelScheduled() below.
 *         t921u opts.sender   a key of ZP_MAIL.senders (live mode only; unknown = 'sender'); opts.transport  async ({from,to,subject,html,text}) -> {ok}
 *                             used INSTEAD of the provider fetch (and without the provider key) after every check above; only the Vault preview outbox passes it.
 *   error is a short generic code, never the key, the body or an address: not_sending, sender, live_not_ready, key_missing, recipients,
 *         address, recipient_not_allowed, header, subject, body, schedule, sandbox_recipient, domain_unverified, rate_limited,
 *         provider_error, timeout, network_error.
 *   The key is read from env at call time. It is never stored in a module variable and never logged. No retries.
 */
import { checkEmail } from './zp-email-check.js';
import { ZP_ORIGIN } from './zp-origin.js';

export const ZP_MAIL = Object.freeze({
  sending: true,                               // THE SWITCH. false = no outbound call ever. ON since t640u (the Pages secret holds the provider key; without it every path fails closed).
  live: true,                                  // true = LIVE: the intended address, from fromLive (needs fromLive set, else live_not_ready). false = test mode (every message goes to testRecipients[0], sandbox sender).
  provider: 'resend',
  apiUrl: 'https://api.resend.com/emails',     // the ONE provider URL in the repo
  fromSandbox: 'ZP <onboarding@resend.dev>',   // the ONE sender display name. The only sender allowed without a verified domain.
  fromLive: 'Zuniga Philosophy <notes@updates.blakezuniga.com>',   // the ONE live sender: the verified updates.blakezuniga.com domain (t640u). null = live refused.
  senders: Object.freeze({ vault: 'Vinyl Vault <vault@updates.blakezuniga.com>' }),   // t921u: NAMED live senders (same verified domain). A caller passes opts.sender = a key here; no opts.sender = fromLive exactly as before.
  testRecipients: Object.freeze(['bpz82bear@gmail.com']),   // test mode: the ONLY address that ever receives mail
  testSubjectPrefix: '[TEST for {to}] ',       // {to} = the intended address (test mode only)
  envKeyName: 'RESEND_API_KEY',                // the Pages secret that holds the provider key (never in code)
  envTokenSecretName: 'ZP_TOKEN_SECRET',       // the Pages secret that signs access tokens (never in code)
  assetsBindingName: 'ASSETS',                 // the Pages binding that serves the static email template (same site, no outside call)
  templatePath: '/emails/zp-24h-access',       // the clean URL of emails/zp-24h-access.html on the site
  linkOrigin: 'https://zp.bz-zp-preview.pages.dev',   // the ONE link origin: the PREVIEW origin (zp alias), still preview-only (t776u). The real domain is decided at launch.
  linkOriginLive: ZP_ORIGIN,   // go-live (b): the production link origin, READ from shared/zp-origin.js (its ONE typist; also the pay return origin: shared/zp-pay-config.js ORIGINS.exact reads it from here). Used only through linkOriginFor(env).
  linkOriginEnvFlag: 'ZP_LINK_LIVE',           // go-live (b): the NAME of a plain (non-secret) Pages var; exactly the string '1' switches the email links to linkOriginLive (set at the top level of the staged wrangler.jsonc = production only)
  memberHomePath: '/zp-member/notes/',         // the member landing page (the notes page) the email links to and a paying member lands on (the ONE copy; t787u: the separate welcome page is gone)
  tokenParam: 't',                             // the query parameter that carries the signed token on the member landing page
  maxSendsPerCall: 40,                         // Workers Free allows 50 subrequests per request: 40 sends + the template fetch, with room to spare
  templateMaxChars: 200 * 1024,                // the email template read from ASSETS is refused above this
  timeoutMs: 8000,                             // one provider call gives up after this
  minGapMs: 600,                               // pause between invite sends (about 1.6 per second; the provider allows 10 per second)
  maxSubjectChars: 200,
  maxHtmlBytes: 100 * 1024,
  maxTextBytes: 20 * 1024,
  maxScheduleDays: 30,                         // pt880u: a scheduled send is refused beyond this (the free plan's scheduling window)
  maxErrorReadChars: 2048,                     // the provider's error body is read to classify it, never echoed
});

const CRLF_RE = /[\r\n\u0000]/;
const IDEM_RE = /^[A-Za-z0-9_.:-]{8,200}$/;

// Shape check only (no key is hardcoded anywhere): 're_' plus at least 13 more characters, no whitespace.
export function keyLooksOk(k) {
  return typeof k === 'string' && k.length >= 16 && k.startsWith('re_') && !/\s/.test(k);
}

// go-live (b): the origin every email link is built on for THIS deployment. Pure. The live origin only when env is an object and the flag var is exactly '1';
// anything else (no env, '0', 'true', ' 1', a number) = the preview origin, so a mistake fails to preview, never to live.
export function linkOriginFor(env) {
  return env !== null && typeof env === 'object' && env[ZP_MAIL.linkOriginEnvFlag] === '1' ? ZP_MAIL.linkOriginLive : ZP_MAIL.linkOrigin;
}

const fail = (error, status) => (status === undefined ? { ok: false, error } : { ok: false, status, error });

// The recipient for a message in the current mode. Test mode: the one test address, with the subject prefix naming the intended one.
// Live: the intended address as given. Used by deliver (shared/zp-deliver.js); sendMail still checks whatever it is given.
export function planMessage(intendedTo, subject) {
  if (ZP_MAIL.live) return { to: [intendedTo], subject };
  return { to: [ZP_MAIL.testRecipients[0]], subject: ZP_MAIL.testSubjectPrefix.split('{to}').join(intendedTo) + subject };
}

// The one send. Every check runs BEFORE fetch; any failed check returns without a network call.
export async function sendMail(msg, env, opts = {}) {
  if (!ZP_MAIL.sending) return fail('not_sending');
  if (ZP_MAIL.live && typeof ZP_MAIL.fromLive !== 'string') return fail('live_not_ready');
  const key = env && typeof env === 'object' ? env[ZP_MAIL.envKeyName] : undefined;
  const transport = typeof opts.transport === 'function' ? opts.transport : null;   // t921u: an injected delivery (the Vault preview outbox); the caller decides when it is allowed. No transport = the provider path, unchanged.
  if (!transport && !keyLooksOk(key)) return fail('key_missing');
  // t921u: opts.sender names a sender in ZP_MAIL.senders (live mode only). Absent = the ZP sender, byte-for-byte as before.
  if (opts.sender !== undefined && (!ZP_MAIL.live || typeof opts.sender !== 'string' || !Object.prototype.hasOwnProperty.call(ZP_MAIL.senders, opts.sender))) return fail('sender');

  if (!msg || typeof msg !== 'object') return fail('header');
  const to = Array.isArray(msg.to) ? msg.to : null;
  if (!to || to.length !== 1 || typeof to[0] !== 'string') return fail('recipients');
  if (CRLF_RE.test(to[0])) return fail('header');
  const c = checkEmail(to[0]);
  if (!c.ok) return fail('address');
  // HARD GUARD (lowest layer): test mode mails only the test recipients, whatever the caller asked for.
  if (!ZP_MAIL.live && !ZP_MAIL.testRecipients.includes(c.email)) return fail('recipient_not_allowed');

  const subject = msg.subject;
  if (typeof subject !== 'string' || !subject.trim() || subject.length > ZP_MAIL.maxSubjectChars || CRLF_RE.test(subject)) return fail('subject');
  const html = msg.html;
  if (typeof html !== 'string' || !html || new TextEncoder().encode(html).length > ZP_MAIL.maxHtmlBytes) return fail('body');
  const text = msg.text === undefined ? '' : msg.text;
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > ZP_MAIL.maxTextBytes) return fail('body');
  if (typeof msg.idempotencyKey !== 'string' || !IDEM_RE.test(msg.idempotencyKey)) return fail('header');

  // pt880u: an optional Reply-To (ONE checked address) and an optional scheduled send. Both are checked BEFORE the fetch like everything above.
  let replyTo;
  if (msg.replyTo !== undefined) {
    if (typeof msg.replyTo !== 'string' || CRLF_RE.test(msg.replyTo)) return fail('header');
    const rc = checkEmail(msg.replyTo);
    if (!rc.ok) return fail('address');
    replyTo = rc.email;
  }
  let scheduledAt;
  if (msg.scheduledAt !== undefined) {
    const d = msg.scheduledAt instanceof Date ? msg.scheduledAt : typeof msg.scheduledAt === 'string' && !CRLF_RE.test(msg.scheduledAt) ? new Date(msg.scheduledAt) : null;
    const ms = d ? d.getTime() : NaN;
    if (!Number.isFinite(ms) || ms <= Date.now() || ms > Date.now() + ZP_MAIL.maxScheduleDays * 86400 * 1000) return fail('schedule');
    scheduledAt = d.toISOString();
  }
  const from = opts.sender !== undefined ? ZP_MAIL.senders[opts.sender] : ZP_MAIL.live ? ZP_MAIL.fromLive : ZP_MAIL.fromSandbox;
  if (transport) {   // t921u: same checks as above, then the injected delivery instead of the provider call (never throws, never echoes)
    try { const r = await transport({ from, to: c.email, subject, html, text }); return r && r.ok === true ? { ok: true, status: 200 } : fail('provider_error'); } catch (_) { return fail('provider_error'); }
  }
  const body = JSON.stringify({ from, to: [c.email], subject, html, ...(text ? { text } : {}), ...(replyTo ? { reply_to: replyTo } : {}), ...(scheduledAt ? { scheduled_at: scheduledAt } : {}) });
  const doFetch = opts.fetchImpl || ((u, i) => fetch(u, i));   // the ONE fetch in the repo for mail
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ZP_MAIL.timeoutMs);
  try {
    const res = await doFetch(ZP_MAIL.apiUrl, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        'Idempotency-Key': msg.idempotencyKey,
      },
      body,
      signal: ctrl.signal,
    });
    const status = res.status;
    if (status >= 200 && status < 300) {
      let id;
      try { const j = await res.json(); id = j && typeof j.id === 'string' ? j.id : undefined; } catch (_) { id = undefined; }
      return id && /^[A-Za-z0-9_-]{1,100}$/.test(id) ? { ok: true, status, id } : { ok: true, status };
    }
    // classify the provider's error by its shape; the text is never echoed
    let errText = '';
    try { errText = (await res.text()).slice(0, ZP_MAIL.maxErrorReadChars); } catch (_) { errText = ''; }
    if (status === 403) return fail(/own email|testing emails/i.test(errText) ? 'sandbox_recipient' : 'domain_unverified', status);
    if (status === 429) return fail('rate_limited', status);
    return fail('provider_error', status);
  } catch (e) {
    return fail(e && e.name === 'AbortError' ? 'timeout' : 'network_error');
  } finally {
    clearTimeout(timer);
  }
}

// pt880u: cancel ONE scheduled send (POST <apiUrl>/<id>/cancel). Same guards as sendMail (the switch, live readiness, key shape); the id must be a
// plain provider id. Best effort by design: never throws, returns { ok:true, status } | { ok:false, status?, error } with a short generic code.
export async function cancelScheduled(id, env, opts = {}) {
  if (!ZP_MAIL.sending) return fail('not_sending');
  if (ZP_MAIL.live && typeof ZP_MAIL.fromLive !== 'string') return fail('live_not_ready');
  const key = env && typeof env === 'object' ? env[ZP_MAIL.envKeyName] : undefined;
  if (!keyLooksOk(key)) return fail('key_missing');
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(id)) return fail('header');
  const doFetch = opts.fetchImpl || ((u, i) => fetch(u, i));   // the same ONE fetch path as sendMail
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ZP_MAIL.timeoutMs);
  try {
    const res = await doFetch(ZP_MAIL.apiUrl + '/' + id + '/cancel', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: '{}', signal: ctrl.signal });
    return res.status >= 200 && res.status < 300 ? { ok: true, status: res.status } : fail(res.status === 429 ? 'rate_limited' : 'provider_error', res.status);
  } catch (e) {
    return fail(e && e.name === 'AbortError' ? 'timeout' : 'network_error');
  } finally {
    clearTimeout(timer);
  }
}
