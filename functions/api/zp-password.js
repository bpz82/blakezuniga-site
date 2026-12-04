/*
 * /api/zp-password (t792u/t793u, preview only). Thin wiring over shared/zp-signin.js.
 *   GET  -> {state:'none'} | {state:'email'} | {state:'create', mode:'set'|'reset'}: what the notes page must show before the library.
 *   POST {email?, password, confirm} -> store the PBKDF2 record. Allowed ONLY with a valid acceptance cookie whose email has no password yet
 *        (the typed email must equal the invitation's), or the short 'allow' cookie of a fresh sign-in-link redeem / a payment. Else 403.
 * The password is never echoed, logged or stored in plain text.
 */
import { acceptanceOf, readAllowCookie } from '../../shared/zp-accept-gate.js';
import { allowOf, passwordState, setPassword } from '../../shared/zp-signin.js';
import { answer, generic, hostOf, methodNotAllowed, readPost } from '../_lib/zp-signin-wire.js';

async function authorityOf(request, env) {
  const a = await acceptanceOf(request, env);
  return { accept: a.ok ? a.payload : null, allow: await allowOf(readAllowCookie(request), env) };
}

export async function onRequestGet({ request, env }) {
  try {
    return answer({ status: 200, body: await passwordState({ authority: await authorityOf(request, env), env }) });
  } catch (_) {
    return generic(500);
  }
}
export async function onRequestPost({ request, env }) {
  try {
    const p = await readPost(request);
    if (p.response) return p.response;
    return answer(await setPassword({ body: p.body, authority: await authorityOf(request, env), env, host: hostOf(request) }));
  } catch (_) {
    return generic(500);
  }
}
export async function onRequest() { return methodNotAllowed('GET, POST'); }
