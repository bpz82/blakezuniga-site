// checks/proof-zp-route-img-t888u.mjs (Blake Dec 8 2026, t888u): the zp host must serve the Email 1 highlight image
// (emails/img/zp-highlight-rockefeller@2x.png) instead of 302-ing it to the main site (404 there, broken box in iOS Gmail).
// Node, browser-free. ZP_ROUTES_FILE=<copy of an older shared/zp-routes.js> runs the same rows against that copy (fail-before).
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = process.env.ZP_ROUTES_FILE ? path.resolve(process.env.ZP_ROUTES_FILE) : path.join(root, 'shared/zp-routes.js');
let mod;
if (!process.env.ZP_ROUTES_FILE) mod = await import(pathToFileURL(target).href);
else { // a copy elsewhere: point its one relative import at the worktree's zp-home.js
  const src = readFileSync(target, 'utf8').replace("'./zp-home.js'", JSON.stringify(pathToFileURL(path.join(root, 'shared/zp-home.js')).href));
  mod = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
}
const { routeFor, ZP_ROUTES } = mod;

let pass = 0, fail = 0;
const row = (name, ok, extra = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + extra)); };
const ZP = 'https://zp.blakezuniga.com';
const IMG = '/emails/img/zp-highlight-rockefeller@2x.png';
const j = (r) => JSON.stringify(r);
const next = (u, m) => routeFor(ZP + u, m).action === 'next';
const redir = (u, m = 'GET') => { const r = routeFor(ZP + u, m); return r.action === 'redirect' && r.status === 302 && r.location === 'https://blakezuniga.com' + u; };

console.log('target: ' + target);
// (a) the image itself
row('a1 GET highlight png -> next', next(IMG, 'GET'), j(routeFor(ZP + IMG, 'GET')));
row('a2 HEAD highlight png -> next', next(IMG, 'HEAD'), j(routeFor(ZP + IMG, 'HEAD')));
row('a3 GET highlight png is not a redirect', routeFor(ZP + IMG).action !== 'redirect', j(routeFor(ZP + IMG)));
// (b) exact prefix, once
const hits = ZP_ROUTES.prefixes.filter((x) => x === '/emails/img/zp-').length;
row("b1 prefix '/emails/img/zp-' appears exactly once", hits === 1, 'count=' + hits);
row("b2 no wider '/emails/img/' or '/emails/' entry", !ZP_ROUTES.prefixes.some((x) => x === '/emails/img/' || x === '/emails/' || x === '/emails/img'), j(ZP_ROUTES.prefixes));
// (c) neighbours unchanged
row('c1 /emails/zp-approved -> next', next('/emails/zp-approved', 'GET'));
row('c2 /assets/email/x.gif -> next', next('/assets/email/x.gif', 'GET'));
row('c3 /emails/other.png -> 302 main', redir('/emails/other.png'), j(routeFor(ZP + '/emails/other.png')));
row('c4 /emails/img/secret.txt -> 302 main', redir('/emails/img/secret.txt'), j(routeFor(ZP + '/emails/img/secret.txt')));
row('c5 /emails/img/ZP-x.png (case) -> 302 main', redir('/emails/img/ZP-x.png'));
row('c6 /emails/img/zp (no dash) -> 302 main', redir('/emails/img/zp'));
// (d) other hosts untouched
for (const h of ['https://blakezuniga.com', 'https://bz-zp-test.pages.dev'])
  row('d ' + h + ' highlight png -> next', routeFor(h + IMG).action === 'next' && routeFor(h + '/emails/other.png').action === 'next');

console.log(`proof-zp-route-img-t888u: ${pass}/${pass + fail}` + (fail ? ' FAIL' : ' PASS'));
process.exit(fail ? 1 : 0);
