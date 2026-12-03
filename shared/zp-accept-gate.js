/*
 * shared/zp-accept-gate.js (Job 4, Step 2: "payment shows only after acceptance"). THE ONE acceptance-gate module. Pure: Workers and
 * Node 20+ (no env read at import, no storage, no network). OWNS: which paths are gated, the acceptance cookie (name + attributes),
 * the polite 'by invitation' page, and the ONE verify call (verifyAccessToken of shared/zp-access-token.js). The Pages middleware
 * files and the checkout API are thin calls into this file; nothing here is re-typed there.
 *
 * HOW IT WORKS: an accepted applicant gets an email link /zuniga-philosophy/welcome/?t=<signed token> (shared/zp-access-token.js).
 *   - GATED paths (ACCEPT_GATE.gatedPrefixes): the welcome page and everything under /zp-member/ (checkout, success, notes, assets).
 *   - A valid ?t= (kind 'access' or 'invite', right signature, not expired): set the acceptance cookie (the same signed token,
 *     HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age = the token's REMAINING life, never longer) and 302 to the same URL WITHOUT t,
 *     so the token is not left in the address bar or in a Referer header.
 *   - A valid acceptance cookie: the static page is served (the token is re-verified on every request; the cookie is just a carrier).
 *   - On /zp-member/success/ and /zp-member/notes/ a valid membership session (shared/zp-membership.js checkAccess) also counts, so a
 *     paying member can come back without the invitation cookie.
 *   - A payer from a PAY LINK (shared/zp-access-token.js verifyPayToken, functions/api/zp-pay.js) has no cookie: openForPayer lets only the
 *     success page (with a well-formed session_id), the mock checkout page (with a signed mock session) and two assets through. A pay token
 *     itself is never accepted here (kind 'pay' is not in ZP_TOKEN.kinds).
 *   - Anything else (no token, bad, forged, expired, wrong kind, secret missing or short): the by-invitation page, status 403,
 *     Cache-Control: no-store, noindex. The token is never echoed.
 *   - /api/zp-checkout asks the same question (acceptanceOf) and answers 403 without a valid acceptance cookie.
 * SECRET: env[ZP_MAIL.envTokenSecretName] only (>= ZP_TOKEN.minSecretChars). Missing or short = nobody is accepted (fail closed).
 * LIMIT, STATED HONESTLY: the token is stateless, so it is reusable until it expires (24 h). Single-use needs a store (not built).
 */
import { ZP_MAIL } from './zp-mail.js';
import { ZP_TOKEN, secretOk, verifyAccessToken } from './zp-access-token.js';
import { checkAccess } from './zp-membership.js';
import { PATHS, TTL } from './zp-pay-config.js';
import * as stripeSessions from './zp-pay-provider-stripe.js';
import * as mockSessions from './zp-pay-provider-mock.js';
import { ZP_FONT, themeCss } from './zp-theme.js';

export const ACCEPT_GATE = Object.freeze({
  gatedPrefixes: Object.freeze([ZP_MAIL.welcomePath, '/zp-member/']),                   // folders (a trailing slash is added to a bare path)
  memberPaths: Object.freeze(['/zp-member/success/', '/zp-member/notes/']),             // also open to a valid membership session
  // t775u: a payer who came through a PAY LINK has no acceptance cookie (the link can outlive the 24 h one). Their return pages open WITHOUT it:
  //   success page     only with a session_id of the shape a provider's isSessionId accepts (the page holds no price; /api/zp-claim verifies the session)
  //   mock checkout    only with a SIGNED mock session of the last claimWindowS (a mock session exists only after checkout, which needs acceptance or a pay token)
  //   two assets       the return pages' own css / js, by exact path (a script request cannot carry a session id; neither file holds a price)
  returnPages: Object.freeze({ success: PATHS.success, mockCheckout: PATHS.mockCheckout }),
  sessionParams: Object.freeze({ success: 'session_id', mockCheckout: 'session' }),
  openAssets: Object.freeze(['/zp-member/zp-member.css', '/zp-member/zp-member.js']),
  cookieName: 'zp_accepted',                                                           // NOT zp_access (that one is the membership cookie)
  status: 403,
  copy: Object.freeze({
    title: 'Zuniga Philosophy',
    line: 'Zuniga Philosophy is by invitation. Membership opens after Blake reviews your application.',
    link: 'Apply for access',
  }),
});

// the path as the platform would route it: percent-decoded once, lower case, no backslashes, one leading slash, a trailing slash for
// a bare folder or index.html. Anything that cannot be decoded is treated as gated (fail closed).
function normalPath(pathname) {
  let p = String(pathname || '/');
  try { p = decodeURIComponent(p); } catch (_) { return null; }
  p = p.toLowerCase().replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  if (!p.startsWith('/')) p = '/' + p;
  return p.replace(/\/index\.html$/, '/');
}
const withSlash = (p) => (p.endsWith('/') ? p : p + '/');

export function isGatedPath(pathname) {
  const p = normalPath(pathname);
  if (p === null) return true;
  const q = withSlash(p);
  return ACCEPT_GATE.gatedPrefixes.some((g) => q.startsWith(g));
}
export function isMemberPath(pathname) {
  const p = normalPath(pathname);
  if (p === null) return false;
  const q = withSlash(p);
  return ACCEPT_GATE.memberPaths.some((m) => q === m || q.startsWith(m));
}

const noteSecret = (env) => (env && typeof env === 'object' ? env[ZP_MAIL.envTokenSecretName] : undefined);
const nowSeconds = (now) => Math.floor((typeof now === 'number' ? now : Date.now()) / 1000);

// the Set-Cookie value; maxAgeS is the token's remaining life (whole seconds, never negative)
export function acceptCookieHeader(token, maxAgeS) {
  const age = token ? Math.max(0, Math.floor(maxAgeS)) : 0;
  return `${ACCEPT_GATE.cookieName}=${token || ''}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${age}`;
}

export function readAcceptCookie(request) {
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === ACCEPT_GATE.cookieName) return part.slice(i + 1).trim() || null;
  }
  return null;
}

// THE verify call. token -> { ok:true, payload } | { ok:false, reason }
export function verifyAcceptance(token, env, now) {
  return verifyAccessToken(token, noteSecret(env), nowSeconds(now));
}

// acceptanceOf(request, env, now) -> { ok:true, payload } | { ok:false }: is there a valid acceptance cookie? (the checkout API's question)
export async function acceptanceOf(request, env, now) {
  const token = readAcceptCookie(request);
  if (!token) return { ok: false };
  const v = await verifyAcceptance(token, env, now);
  return v.ok ? { ok: true, payload: v.payload } : { ok: false };
}

// ---- the by-invitation page ----
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function invitationHtml() {
  const C = ACCEPT_GATE.copy;
  const css = themeCss({ surface: 'welcome', fontUrl: '/' + ZP_FONT.titleFile });
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${esc(C.title)}</title>
<style>${css}
html,body{margin:0;min-height:100%;background:var(--zp-paper);color:var(--zp-ink)}
body{display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;box-sizing:border-box;font-family:var(--zp-font-body);text-align:center}
h1{margin:0 0 14px;font-family:var(--zp-font-title);font-weight:400;font-size:34px;color:var(--zp-ink-strong)}
p{margin:0 auto 14px;max-width:30em;line-height:1.5;color:var(--zp-ink-soft)}
a{color:var(--zp-gold-ink)}
</style></head>
<body><main><h1>${esc(C.title)}</h1>
<p>${esc(C.line)}</p>
<p><a href="${esc(PATHS.landing)}">${esc(C.link)}</a></p>
</main></body></html>
`;
}

function secureHeaders(extra = {}) {
  return { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', ...extra };
}

export function invitationResponse() {
  return new Response(invitationHtml(), { status: ACCEPT_GATE.status, headers: secureHeaders({ 'Content-Type': 'text/html; charset=utf-8' }) });
}

// a response that passed the gate must not be stored by a shared cache (copy the headers, keep every other one)
function noStore(res) {
  const headers = new Headers(res.headers);
  headers.set('Cache-Control', 'no-store');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

// t775u: do the payer's return pages open without the cookie? GET / HEAD only. Fails closed on anything unexpected.
async function openForPayer(url, env, now) {
  const p = normalPath(url.pathname);
  if (p === null) return false;
  const R = ACCEPT_GATE.returnPages;
  if (ACCEPT_GATE.openAssets.includes(p)) return true;
  const one = (name) => { const all = url.searchParams.getAll(name); return all.length === 1 ? all[0] : ''; };
  if (withSlash(p) === R.success) {
    const id = one(ACCEPT_GATE.sessionParams.success);
    return stripeSessions.isSessionId(id) || mockSessions.isSessionId(id);
  }
  if (withSlash(p) === R.mockCheckout) {
    try {
      const s = await mockSessions.retrieveSession(env, one(ACCEPT_GATE.sessionParams.mockCheckout), {}, url.hostname);
      return nowSeconds(now) - s.created <= TTL.claimWindowS;
    } catch (_) { return false; }
  }
  return false;
}

// ---- the middleware body: gateRequest({ request, env, next }, now?) -> Response ----
export async function gateRequest(context, now) {
  const { request, env } = context;
  let url;
  try { url = new URL(request.url); } catch (_) { return invitationResponse(); }
  if (!isGatedPath(url.pathname)) return context.next();
  const secret = noteSecret(env);
  const readOnly = request.method === 'GET' || request.method === 'HEAD';

  // 1. a link with ?t=: valid -> cookie + the same URL without t
  const param = ZP_MAIL.tokenParam;
  if (url.searchParams.has(param)) {
    const token = url.searchParams.get(param);
    const v = secretOk(secret) ? await verifyAcceptance(token, env, now) : { ok: false };
    if (v.ok && readOnly) {
      url.searchParams.delete(param);
      const left = Math.min(v.payload.exp - nowSeconds(now), ZP_TOKEN.ttlSeconds);
      return new Response(null, {
        status: 302,
        headers: secureHeaders({ Location: url.pathname.replace(/^[/\\]+/, '/') + url.search, 'Set-Cookie': acceptCookieHeader(token, left) }),
      });
    }
  }

  // 2. a valid acceptance cookie
  if ((await acceptanceOf(request, env, now)).ok) return noStore(await context.next());

  // 3. a paying (or trial) member on the member pages
  if (isMemberPath(url.pathname)) {
    const m = await checkAccess(request, env, typeof now === 'number' ? now : Date.now());
    if (m.ok) return noStore(await context.next());
  }

  // 4. a payer coming back from checkout (t775u; read-only requests)
  if (readOnly && (await openForPayer(url, env, now))) return noStore(await context.next());
  return invitationResponse();
}
