#!/usr/bin/env node
/*
 * checks/proof-zp-return-t970u.mjs (t970u; Blake Dec 10 2026 1:35 PM ET: from the main-site test link the ZP back arrow "goes to the old site").
 * Goal as behaviour: the ZP back arrow returns to the origin the visitor came from (?return=<origin>) when that origin is on a strict allowlist
 * (blakezuniga.com, www., *.bz-zp-test.pages.dev, *.bz-zp-preview.pages.dev, https only); else exactly https://blakezuniga.com/. Node only, no browser.
 * Usage: node checks/proof-zp-return-t970u.mjs [root]   (root defaults to this checkout)
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const imp = async (f) => { try { return await import(pathToFileURL(path.join(root, f)).href + '?t=' + Date.now()); } catch (e) { return { __err: e }; } };
let pass = 0; const fails = [];
const ok = (name, cond, detail = '') => { if (cond) pass++; else { fails.push(name); console.log('FAIL ' + name + (detail ? '  [' + detail + ']' : '')); } };

const mo = await imp('shared/zp-main-origin.js');
const bh = await imp('shared/zp-back-home.js');
const fn = mo.returnOriginFrom;
const LIVE = 'https://blakezuniga.com/';
const T = 'https://morning-t969u.bz-zp-test.pages.dev';

ok('MAIN_ORIGIN kept', mo.MAIN_ORIGIN === 'https://blakezuniga.com');
ok('returnOriginFrom exported', typeof fn === 'function');
const f = typeof fn === 'function' ? fn : () => 'MISSING';
// accepts
for (const [raw, want] of [
  ['https://blakezuniga.com', 'https://blakezuniga.com'], ['https://www.blakezuniga.com', 'https://www.blakezuniga.com'],
  [T, T], ['https://bz-zp-test.pages.dev', 'https://bz-zp-test.pages.dev'], ['https://a.b.bz-zp-test.pages.dev', 'https://a.b.bz-zp-test.pages.dev'],
  ['https://x.bz-zp-preview.pages.dev', 'https://x.bz-zp-preview.pages.dev'], ['https://bz-zp-preview.pages.dev', 'https://bz-zp-preview.pages.dev'],
  [T + '/a/b?x=1#h', T],   // only the origin survives
  ['HTTPS://BlakeZuniga.COM/', 'https://blakezuniga.com'],
]) ok('accepts ' + raw, f(raw) === want, String(f(raw)));
// rejects
for (const raw of ['https://blakezuniga.com.evil.com', 'https://evilbz-zp-test.pages.dev', 'https://evil.com', 'https://evil.com/https://blakezuniga.com', 'http://blakezuniga.com', 'http://x.bz-zp-test.pages.dev',
  'javascript:alert(1)', '//evil.com', 'data:text/html,hi', 'https://user:pw@blakezuniga.com', 'https://blakezuniga.com@evil.com', 'https://blakezuniga.com:8443', 'https://x.bz-zp-test.pages.dev:444',
  'https://bz-zp-test.pages.dev.evil.com', 'https://notblakezuniga.com', 'https://sub.blakezuniga.com', ' https://blakezuniga.com', '', 'blakezuniga.com', null, undefined, 42, ['https://blakezuniga.com']])
  ok('rejects ' + JSON.stringify(raw), f(raw) === null, String(f(raw)));

ok('backslash trick resolves to the allowed origin only, never evil.com', f('https://blakezuniga.com\\@evil.com') === 'https://blakezuniga.com');

// mountBackHome on a fake document
const mk = (tag) => ({ tag, children: [], attrs: {}, id: '', className: '', textContent: '', setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; }, appendChild(c) { this.children.push(c); return c; } });
const fake = (search, store) => { const doc = { head: mk('head'), body: mk('body'), location: { search }, defaultView: store === undefined ? undefined : { sessionStorage: store }, createElement: (t) => mk(t), createElementNS: (_n, t) => mk(t), getElementById(id) { return [...doc.head.children, ...doc.body.children].find((c) => c.id === id) || null; }, querySelector(sel) { const m = /^a\.(.+)$/.exec(sel); return m ? doc.body.children.find((c) => c.tag === 'a' && c.className === m[1]) || null : null; } }; return doc; };
const memStore = () => { const m = {}; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
const href = (doc) => { const a = typeof bh.mountBackHome === 'function' ? bh.mountBackHome(doc) : null; return a ? a.getAttribute('href') : null; };

const st = memStore();
ok('landing ?return=test origin -> that href', href(fake('?return=' + encodeURIComponent(T), st)) === T + '/');
ok('origin stored in sessionStorage (one key)', Object.values(st.m).includes(T) && Object.keys(st.m).length === 1, JSON.stringify(st.m));
ok('notes page, no param, same storage -> that href', href(fake('', st)) === T + '/');
ok('success page, other params, same storage -> that href', href(fake('?session_id=cs_1', st)) === T + '/');
ok('no param, no storage entry -> live', href(fake('', memStore())) === LIVE);
ok('no param, no storage object -> live', href(fake('', undefined)) === LIVE);
ok('no search at all -> live', href({ ...fake('', undefined), location: undefined }) === LIVE);
const thrower = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
ok('storage throws on set: param alone still works', href(fake('?return=' + encodeURIComponent(T), thrower)) === T + '/');
ok('storage throws on get: live', href(fake('', thrower)) === LIVE);
const badWin = fake('?return=' + encodeURIComponent(T)); Object.defineProperty(badWin, 'defaultView', { get() { throw new Error('blocked'); } });
ok('storage access itself throws: param still works', href(badWin) === T + '/');
const st2 = memStore();
ok('hostile ?return=https://evil.com -> live', href(fake('?return=https://evil.com', st2)) === LIVE);
ok('hostile param stores nothing', Object.keys(st2.m).length === 0);
const st3 = memStore(); st3.setItem('zp-return-origin', 'https://evil.com');
ok('hostile stored value ignored -> live', href(fake('', st3)) === LIVE);
const st4 = memStore(); st4.setItem('zp-return-origin', T);
ok('hostile param with a valid stored origin -> the stored origin', href(fake('?return=https://evil.com', st4)) === T + '/');
const h = href(fake('?return=' + encodeURIComponent(T + '/x/y?q=1#z'), memStore()));
ok('href never carries path/query from the param', h === T + '/', String(h));
ok('stored value is origin only', (() => { const s = memStore(); href(fake('?return=' + encodeURIComponent(T + '/x?q=1'), s)); return Object.values(s.m)[0] === T; })());
ok('www.blakezuniga.com return works', href(fake('?return=https://www.blakezuniga.com', memStore())) === 'https://www.blakezuniga.com/');
ok('idempotent: second mount on same doc keeps one link', (() => { const d = fake('?return=' + encodeURIComponent(T), memStore()); const a = bh.mountBackHome(d); const b = bh.mountBackHome(d); return a && a === b && d.body.children.length === 1; })());

console.log((fails.length ? 'FAIL ' : 'PASS ') + pass + '/' + (pass + fails.length) + ' rows' + (fails.length ? ' (' + fails.length + ' failed)' : ''));
process.exit(fails.length ? 1 : 0);
