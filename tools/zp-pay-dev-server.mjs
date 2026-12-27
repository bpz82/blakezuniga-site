#!/usr/bin/env node
// tools/zp-pay-dev-server.mjs (WB-38; a local dev / test tool, NOT deployed code). A tiny Node server: GET/POST /api/<name> is routed to
// the REAL Pages Function handler functions/api/<name>.js (onRequestGet / onRequestPost / onRequest) with a real Request; every other
// path is a static file from the repo root (directory -> index.html). Mock pay mode only: opts.env may inject a local KV / throwaway secret;
// globalThis.fetch is replaced by a blocker so no handler can reach the network. opts.root serves an archived tree for fail-before proofs.
// Usage: node tools/zp-pay-dev-server.mjs [port]   (default 8788; listens on 127.0.0.1; open http://localhost:<port>/zuniga-philosophy/)
// Import { start } to run it in-process: const s = await start(0); s.port; await s.close();
// t787u: start(port, { layout }) routes /api/* to <layout>/functions/api/<name>.js instead of the repo's own functions/ (a staged-like layout: functions/,
// shared/, zp-chat-data/ beside each other, e.g. one holding an INVENTED notes-library.json fixture, so GET /api/zp-library works without the private file).
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary' };
const ROUTES = new Set(['zp-checkout', 'zp-webhook', 'zp-claim', 'zp-mock-pay', 'zp-notes', 'zp-session', 'zp-library', 'zp-library-edit', 'zp-library-private', 'zp-notebooks', 'zp-signin', 'zp-signin-link', 'zp-password']);   // t792u: the sign-in functions

export async function start(port = 8788, opts = {}) {
  const siteRoot = opts.root ? path.resolve(opts.root) : ROOT;
  const fnRoot = opts.layout ? path.resolve(opts.layout) : siteRoot;
  globalThis.fetch = async (u) => { throw new Error('zp-pay-dev-server: network blocked (' + String(u).slice(0, 80) + ')'); };
  const env = { ...(opts.env || {}) };
  const mods = {};
  const log = [];
  const srv = http.createServer(async (q, r) => {
    try {
      const url = new URL(q.url, `http://localhost:${srv.address().port}`);
      const m = /^\/api\/([a-z-]+)$/.exec(url.pathname);
      if (m) {
        if (!ROUTES.has(m[1])) { r.writeHead(404); return r.end(); }
        mods[m[1]] = mods[m[1]] || await import(pathToFileURL(path.join(fnRoot, 'functions/api', m[1] + '.js')).href);
        const fn = mods[m[1]]['onRequest' + q.method[0] + q.method.slice(1).toLowerCase()] || mods[m[1]].onRequest;
        if (!fn) { r.writeHead(405); return r.end(); }
        const chunks = [];
        for await (const c of q) chunks.push(c);
        const headers = new Headers();
        for (const [k, v] of Object.entries(q.headers)) if (typeof v === 'string') headers.set(k, v);
        const body = q.method === 'GET' || q.method === 'HEAD' ? undefined : Buffer.concat(chunks);
        const res = await fn({ request: new Request(url, { method: q.method, headers, body }), env, params: {}, data: {}, waitUntil() {} });
        const out = Buffer.from(await res.arrayBuffer());
        const h = {};
        res.headers.forEach((v, k) => { h[k] = v; });
        const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
        if (sc.length) h['set-cookie'] = sc;
        log.push(`${q.method} ${url.pathname} ${res.status}`);
        r.writeHead(res.status, h);
        return r.end(out);
      }
      let f = path.join(siteRoot, decodeURIComponent(url.pathname));
      if (!f.startsWith(siteRoot) || /(^|\/)(functions|\.git)(\/|$)/.test(path.relative(siteRoot, f))) { r.writeHead(404); return r.end(); }
      try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (_) { }
      // t792u: with { gate: true } /zp-member/* goes through the REAL Pages middleware (functions/zp-member/_middleware.js: the acceptance gate), so a
      // visitor with no cookie gets the by-invitation page (with the sign-in form) exactly as in production. Off by default (the older tools do not need it).
      if (opts.gate && url.pathname.startsWith('/zp-member/')) {
        const mw = mods.__gate = mods.__gate || await import(pathToFileURL(path.join(fnRoot, 'functions/zp-member/_middleware.js')).href);
        const headers = new Headers();
        for (const [k, v] of Object.entries(q.headers)) if (typeof v === 'string') headers.set(k, v);
        const next = async () => { try { return new Response(fs.readFileSync(f), { status: 200, headers: { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' } }); } catch (_) { return new Response(null, { status: 404 }); } };
        const res = await mw.onRequest({ request: new Request(url, { method: q.method, headers }), env, params: {}, data: {}, waitUntil() {}, next });
        const out = Buffer.from(await res.arrayBuffer());
        const h = {};
        res.headers.forEach((v, k) => { h[k] = v; });
        const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
        if (sc.length) h['set-cookie'] = sc;
        log.push(`${q.method} ${url.pathname} ${res.status}`);
        r.writeHead(res.status, h);
        return r.end(out);
      }
      fs.readFile(f, (e, b) => {
        if (e) { r.writeHead(404); return r.end(); }
        r.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
        r.end(b);
      });
    } catch (e) {
      r.writeHead(500); r.end(String(e && e.message || e));
    }
  });
  await new Promise((res) => srv.listen(port, '127.0.0.1', res));
  return { port: srv.address().port, log, close: () => new Promise((res) => srv.close(res)) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = await start(Number(process.argv[2] || 8788));
  console.log(`zp-pay dev server (mock mode): http://localhost:${s.port}/zuniga-philosophy/`);
}
