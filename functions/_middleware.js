// functions/_middleware.js (operator ask 'ZP button -> zp host', Blake pt832u; routing scope t833u/t834u). The Pages root middleware: runs for every
// request, then functions/zp-member/_middleware.js (the acceptance gate) runs for /zp-member/* as before. It decides nothing itself:
// shared/zp-routes.js routeFor() owns the host, the route table and the redirect policy. Other hosts: context.next() at once.
// Replaces functions/index.js (root '/' -> 302 landing is now one row of the route table).
import { routeFor } from '../shared/zp-routes.js';

export async function onRequest(context) {
  const { request } = context;
  const r = routeFor(request.url, request.method);
  if (r.action === 'redirect') return Response.redirect(r.location, r.status);
  return context.next();
}
