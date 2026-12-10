/*
 * shared/zp-accept-gate.js (Job 4, Step 2: "payment shows only after acceptance"). THE ONE acceptance-gate module. Pure: Workers and
 * Node 20+ (no env read at import, no storage, no network). OWNS: which paths are gated, the acceptance cookie (name + attributes),
 * the polite 'by invitation' page, and the ONE verify call (verifyAccessToken of shared/zp-access-token.js). The Pages middleware
 * files and the checkout API are thin calls into this file; nothing here is re-typed there.
 *
 * HOW IT WORKS: an accepted applicant gets an email link <ZP_MAIL.memberHomePath>?t=<signed token> (the notes page, /zp-member/notes/; shared/zp-access-token.js).
 *   - GATED paths (ACCEPT_GATE.gatedPrefixes): everything under /zp-member/ (checkout, success, notes, assets). t787u: the separate welcome page is gone.
 *   - GET /api/zp-library (the notes page's data) is not under /zp-member/; it asks the same question itself: acceptanceOf() or a membership session (functions/api/zp-library.js).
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
 * t789u/t792u SIGN-IN: GET <member landing>?s=<signin token> (an emailed "set / forgot password" link, kind 'signin', NOT an acceptance kind) is redeemed HERE
 *   (step 0 of gateRequest): verified, not used before, the member still entitled -> member session + the short password-marker cookie, 302 to the clean URL.
 *   Failed / used / expired -> this same 403 page with one extra line (shared/zp-signin.js COPY.linkUsed). This file owns every cookie header
 *   (sessionCookies turns the flow's session descriptors into Set-Cookie) and the invitation page also holds the inline sign-in form (shared/zp-signin-form.js).
 * LIMIT, STATED HONESTLY: the acceptance token is stateless, so it is reusable until it expires (24 h). The signin link is single-use-ish: used:<jti> is
 *   kept in the member store, which is a PER-ISOLATE memory Map (not durable) until the ZP_MEMBERS KV is bound.
 */
import { ZP_MAIL } from './zp-mail.js';
import { ZP_TOKEN, secretOk, verifyAccessToken } from './zp-access-token.js';
import { checkAccess, cookieHeader as memberCookieHeader } from './zp-membership.js';
import { COPY as SIGNIN_COPY, SIGNIN, redeemLink } from './zp-signin.js';   // t789u: the sign-in flow owner (it never imports this file)
import { PATHS, TTL } from './zp-pay-config.js';
import * as stripeSessions from './zp-pay-provider-stripe.js';
import * as mockSessions from './zp-pay-provider-mock.js';
import { ZP_FONT, themeCss } from './zp-theme.js';

export const ACCEPT_GATE = Object.freeze({
  gatedPrefixes: Object.freeze(['/zp-member/']),                       // folders (a trailing slash is added to a bare path)
  memberPaths: Object.freeze([PATHS.success, PATHS.notes]),                              // also open to a valid membership session (PATHS.notes = ZP_MAIL.memberHomePath)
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
    memberHeading: 'Already a member?',   // t791u: the by-invitation page also holds the email + password sign-in form (shared/zp-signin-form.js)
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

// t789u/t792u: the sign-in flow returns session DESCRIPTORS (shared/zp-signin.js); this gate owns every cookie header, so it turns them into Set-Cookie
// values: 'member' = the membership session (zp_access), 'accept' = the acceptance cookie (original expiry), 'allow' / 'clear-allow' = the password marker.
export function allowCookieHeader(token, maxAgeS) {
  const age = token ? Math.max(0, Math.floor(maxAgeS)) : 0;
  return `${SIGNIN.allowCookie}=${token || ''}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${age}`;
}
export function readAllowCookie(request) {
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === SIGNIN.allowCookie) return part.slice(i + 1).trim() || null;
  }
  return null;
}
export function sessionCookies(sessions) {
  const out = [];
  for (const x of sessions || []) {
    if (x.type === 'member') out.push(memberCookieHeader(x.token, x.maxAgeS));
    else if (x.type === 'accept') out.push(acceptCookieHeader(x.token, x.maxAgeS));
    else if (x.type === 'allow') out.push(allowCookieHeader(x.token, x.maxAgeS));
    else if (x.type === 'clear-allow') out.push(allowCookieHeader('', 0));
  }
  return out;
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

export function invitationHtml(opts = {}) {
  const C = ACCEPT_GATE.copy;
  const note = typeof opts.note === 'string' && opts.note ? `<p>${esc(opts.note)}</p>\n` : '';   // t789u: the failed sign-in link line, shown ABOVE the standard sentence
  const css = themeCss({ surface: 'welcome'   /* the light member surface (t787u: the surface key keeps its name; shared/zp-theme.js is pinned to the landing copy) */, fontUrl: '/' + ZP_FONT.titleFile });
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${esc(C.title)}</title>
<style>${css}
html,body{margin:0;min-height:100%;background:var(--zp-paper);color:var(--zp-ink)}
body{display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;box-sizing:border-box;font-family:var(--zp-font-body);text-align:center}
h1{margin:0 0 14px;font-family:var(--zp-font-title);font-weight:400;font-size:34px;color:var(--zp-ink-strong)}
p{margin:0 auto 14px;max-width:30em;line-height:1.5;color:var(--zp-ink-soft)}
a{color:var(--zp-gold-ink)}
.zps-already{margin:28px auto 0;max-width:22em;text-align:left}
.zps-already h2{margin:0 0 12px;font-weight:400;font-size:20px;text-align:center;color:var(--zp-ink-strong)}
</style></head>
<body><main><h1>${esc(C.title)}</h1>
${note}<p>${esc(C.line)}</p>
<p><a href="${esc(PATHS.landing)}">${esc(C.link)}</a></p>
<section class="zps-already" aria-label="${esc(C.memberHeading)}"><h2>${esc(C.memberHeading)}</h2><div id="zp-signin-slot"></div></section>
</main><script type="module" src="/shared/zp-signin-form.js"></script>
<script type="module">import('/shared/zp-back-home.js').then((B) => B.mountBackHome(document)).catch(() => {});</script></body></html>
`;
}

function secureHeaders(extra = {}) {
  return { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', ...extra };
}

export function invitationResponse(opts) {
  return new Response(invitationHtml(opts), { status: ACCEPT_GATE.status, headers: secureHeaders({ 'Content-Type': 'text/html; charset=utf-8' }) });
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

  // 0. t789u/t792u: a SIGN-IN link <member landing>?s=<token> (set / forgot password). Verified, not used, member still entitled -> the session + the
  //    password marker cookie, 302 to the clean URL. Anything wrong (forged, expired, another kind, used, no longer a member) -> the by-invitation 403
  //    with the "already used or expired" line. The token is never echoed. (A ?t= on that URL is not looked at: the s= link answers.)
  if (url.searchParams.has(ZP_TOKEN.signinParam) && withSlash(normalPath(url.pathname) || '') === ZP_MAIL.memberHomePath) {
    // GET only: a HEAD (a mail scanner's / link preview's probe) must not spend the single-use link. (A scanner's GET still can: see the report.)
    const r = request.method === 'GET' ? await redeemLink({ token: url.searchParams.get(ZP_TOKEN.signinParam), env, host: url.hostname, now }) : { ok: false };
    if (!r.ok) return invitationResponse({ note: SIGNIN_COPY.linkUsed });
    url.searchParams.delete(ZP_TOKEN.signinParam);
    const headers = new Headers(secureHeaders({ Location: url.pathname.replace(/^[/\\]+/, '/') + url.search }));
    for (const c of sessionCookies(r.sessions)) headers.append('Set-Cookie', c);
    return new Response(null, { status: 302, headers });
  }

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
