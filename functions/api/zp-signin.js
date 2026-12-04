/*
 * POST /api/zp-signin {email, password} (t792u, preview only). Thin wiring: the decision is shared/zp-signin.js signIn. Success -> 200 {ok:true, next} +
 * the session cookie(s); every failure -> the ONE neutral 401 {"ok":false,"message":"That email and password don't match. ..."}; a correct password
 * after the 24 h ended -> 403 {ok:false, message, join:true}; too many failures -> 429; bad shape -> 400. Never echoes the email or the password.
 */
import { signIn } from '../../shared/zp-signin.js';
import { answer, clientIp, generic, hostOf, methodNotAllowed, readPost } from '../_lib/zp-signin-wire.js';

export async function onRequestPost({ request, env }) {
  try {
    const p = await readPost(request);
    if (p.response) return p.response;
    return answer(await signIn({ body: p.body, ip: clientIp(request), env, host: hostOf(request) }));
  } catch (_) {
    return generic(500);
  }
}
export async function onRequest() { return methodNotAllowed('POST'); }
