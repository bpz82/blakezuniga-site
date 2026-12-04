/*
 * POST /api/zp-signin-link {email} (t792u, preview only). "Email me a link" for FIRST-TIME or FORGOTTEN password. ALWAYS the same 200
 * {"ok":true,"message":"If that email has a membership, a sign-in link is on its way."} for a member, a non-member, an inactive member or an unknown
 * address (no account enumeration). Thin wiring: shared/zp-signin.js requestLink decides; a planned message goes to shared/zp-deliver.js deliverSignin
 * (planned only unless ZP_MAIL.sending is on AND the provider key and token secret are in env; then one send through sendMail, live mode: to the member from ZP_MAIL.fromLive). No HTTP route exposes the planned link. Rate limited per email and per IP (429).
 */
import { requestLink, SIGNIN } from '../../shared/zp-signin.js';
import { deliverSignin, loadTemplateFromAssets } from '../../shared/zp-deliver.js';
import { answer, clientIp, generic, methodNotAllowed, readPost } from '../_lib/zp-signin-wire.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    const p = await readPost(request);
    if (p.response) return p.response;
    const r = await requestLink({ body: p.body, ip: clientIp(request), env });
    if (r.plan) {
      // the template fetch + the (later) mail call run AFTER the reply (waitUntil), so a member and a non-member are answered in the same time
      const send = (async () => {
        const template = await loadTemplateFromAssets(env, new URL(request.url).origin, SIGNIN.templatePath);
        try { await deliverSignin({ plan: r.plan, env, template }); } catch (_) { /* the reply must not depend on the mail */ }
      })();
      if (typeof context.waitUntil === 'function') context.waitUntil(send); else await send;   // context.waitUntil keeps its `this`
    }
    return answer({ status: r.status, body: r.body, retryAfterS: r.retryAfterS });
  } catch (_) {
    return generic(500);
  }
}
export async function onRequest() { return methodNotAllowed('POST'); }
