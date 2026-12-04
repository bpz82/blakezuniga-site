#!/usr/bin/env node
// tools/zp-pay-browser-pass.mjs (WB-38; a local test tool, NOT deployed). One short browser pass over the mock pay flow:
// Playwright chromium (software GL: swiftshader, the same launch setup as checks/t640u-zp-adopts-shared.mjs), viewports phone 390x844
// (dpr 3, touch) and desktop 1280x800, the local tools/zp-pay-dev-server.mjs (static files + the REAL functions/api handlers, mock
// mode). Network: only localhost and the page's own three.js CDN (cdn.jsdelivr.net, from the landing's importmap) are let through;
// every other request is aborted and FAILS the pass (api.stripe.com included). Closes every server / browser it started.
// Measures the landing (one screen, Join row on one line, hero >= 38% of h) and walks: Join Monthly -> mock checkout -> Pay (mock)
// -> success (cookie set) -> notes (the library, t787u); then a fresh context (no cookie) -> notes = members-only message.
// Usage: node tools/zp-pay-browser-pass.mjs [out dir]   (default /workspace/website/module-system-notes/build-t640u). Exit 0 = all ok.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launchBrowser, loadPlaywright } from './zp-pw-launch.mjs';
import { fileURLToPath } from 'node:url';
import { start } from './zp-pay-dev-server.mjs';
import { PATHS, joinLabel, priceLabel } from '../shared/zp-pay-config.js'; // combined preview: the price words come from the one owner, not typed here
// COMBINED PREVIEW NOTE: the cover no longer carries the Join row (Blake t728u / Job 4), so the landing half of this tool (.zp-join) does
// not apply to the cover any more; the mock-checkout / success / notes half is reached by direct URL until Step 2 gates /zp-member/*.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(process.argv[2] || '/workspace/website/module-system-notes/build-t640u');
let fails = 0;
const ok = (name, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); return cond; };

const PW = loadPlaywright(); // the one loader: tools/zp-pw-launch.mjs
if (!ok('Playwright available', !!PW)) process.exit(1);
// t787u: a staged-like layout (functions/ + shared/ + emails/ + zp-chat-data/notes-library.json = the INVENTED fixture) so GET /api/zp-library works here
const LAYOUT = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-pay-pass-'));
for (const d of ['functions', 'shared', 'emails']) fs.cpSync(path.join(HERE, '..', d), path.join(LAYOUT, d), { recursive: true });
fs.mkdirSync(path.join(LAYOUT, 'zp-chat-data'), { recursive: true });
fs.copyFileSync(path.join(HERE, '..', 'checks', 'fixtures', 'zp-library.fixture.json'), path.join(LAYOUT, 'zp-chat-data', 'notes-library.json'));
const srv = await start(0, { layout: LAYOUT });
const base = `http://localhost:${srv.port}`;
const browser = await launchBrowser(PW);
const blocked = [];
const VPS = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
};
async function newPage(vp) {
  const ctx = await browser.newContext({ ...VPS[vp], reducedMotion: 'no-preference' });
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === 'cdn.jsdelivr.net') return route.continue();
    blocked.push(u.href); return route.abort();
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message)));
  return { ctx, page, errs };
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name) });

try {
  for (const vp of ['phone', 'desktop']) {
    const { ctx, page, errs } = await newPage(vp);
    await page.goto(base + '/zuniga-philosophy/', { waitUntil: 'load', timeout: 60000 });
    await page.waitForSelector('.zp-join .zp-join-btn', { timeout: 30000 });
    await page.waitForFunction(() => document.documentElement.dataset.zpReady === '1' || !!document.querySelector('.zp-fallback'), null, { timeout: 60000, polling: 200 });
    await page.waitForTimeout(3500); // entrance done
    const m = await page.evaluate(() => {
      const r = (el) => { const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, h: b.height, w: b.width }; };
      const btns = [...document.querySelectorAll('.zp-join-btn')];
      return {
        vh: innerHeight, vw: innerWidth, scrollH: document.documentElement.scrollHeight, bodyScrollH: document.body.scrollHeight,
        labels: btns.map((b) => b.textContent), btns: btns.map(r), apply: r(document.querySelector('.zp-apply')), hero: r(document.getElementById('zp-hero')),
        row: r(document.querySelector('.zp-join')), copy: r(document.getElementById('zp-copy')), applyCount: document.querySelectorAll('.zp-apply').length,
        fontJoin: getComputedStyle(btns[0]).fontSize, fontApply: getComputedStyle(document.querySelector('.zp-apply')).fontSize, fam: getComputedStyle(btns[0]).fontFamily,
      };
    });
    console.log(`     ${vp} landing: ${JSON.stringify(m)}`);
    ok(`${vp}: labels ${joinLabel('monthly')} / ${joinLabel('lifetime')} (from shared/zp-pay-config.js)`, JSON.stringify(m.labels) === JSON.stringify([joinLabel('monthly'), joinLabel('lifetime')]));
    ok(`${vp}: one screen, no vertical scroll (scrollHeight ${m.scrollH} <= innerHeight ${m.vh})`, m.scrollH <= m.vh && m.bodyScrollH <= m.vh);
    ok(`${vp}: Join row fully visible and on ONE line (both buttons same top, inside the viewport width)`, m.row.bottom <= m.vh && Math.abs(m.btns[0].top - m.btns[1].top) < 0.5 && m.btns[0].left >= 0 && m.btns[1].right <= m.vw && m.btns.every((b) => b.h >= 44));
    const sep = (a, b) => a.right + 4 <= b.left || b.right + 4 <= a.left || a.bottom + 4 <= b.top || b.bottom + 4 <= a.top; // >= 4 px clear on some axis
    const inVp = (b) => b.left >= 0 && b.top >= 0 && b.right <= m.vw && b.bottom <= m.vh;
    ok(`${vp}: Join buttons overlap neither Apply nor the copy nor each other (>= 4 px) and are fully inside the viewport; exactly one .zp-apply`, m.applyCount === 1 && [...m.btns, m.apply].every(inVp) && m.btns.every((b) => sep(b, m.apply) && sep(b, m.copy)) && sep(m.btns[0], m.btns[1]));
    ok(`${vp}: hero ${m.hero.h.toFixed(0)} px >= 38% of h`, m.hero.h >= Math.round(m.vh * 0.38));
    // t727u MC (tight; Blake t727u: buttons are Times New Roman, only titles in the Mission font): was /Zuniga Mission/ on the Join label.
    // Now the computed family must be exactly the theme body stack (first family Times New Roman, no Mission anywhere in it).
    ok(`${vp}: Join label not larger than the Apply label (${m.fontJoin} <= ${m.fontApply}), t727u MC: Times New Roman (${m.fam})`, parseFloat(m.fontJoin) <= parseFloat(m.fontApply) && /^"?Times New Roman"?,\s*Times,\s*serif$/.test(m.fam) && !/Zuniga Mission/.test(m.fam));
    await shot(page, vp === 'phone' ? 'zp-pay-landing-phone.png' : 'zp-pay-landing-desktop.png');

    // the flow
    await Promise.all([page.waitForURL(/\/zp-member\/mock-checkout\//, { timeout: 20000 }), page.locator('.zp-join-btn').first().click()]);
    await page.waitForSelector('#zpm-checkout:not([hidden])', { timeout: 15000 });
    const co = await page.evaluate(() => ({ banner: document.querySelector('.zpm-banner').textContent, plan: document.getElementById('zpm-plan').textContent, price: document.getElementById('zpm-price').textContent, robots: document.querySelector('meta[name=robots]').content }));
    ok(`${vp}: mock checkout shows the banner, plan and price, noindex`, co.banner === 'TEST MODE - MOCK CHECKOUT - no card, no money' && co.plan === 'Zuniga Philosophy - Monthly' && co.price === priceLabel('monthly') && /noindex/.test(co.robots), JSON.stringify(co));
    if (vp === 'phone') await shot(page, 'zp-pay-mock-checkout-phone.png');
    await Promise.all([page.waitForURL(/\/zp-member\/success\//, { timeout: 20000 }), page.click('#zpm-pay')]);
    await page.waitForSelector('#zpm-in:not([hidden]), #zpm-failed:not([hidden])', { timeout: 15000 });
    const su = await page.evaluate(() => ({ inVisible: !document.getElementById('zpm-in').hidden, h1: document.querySelector('#zpm-in h1').textContent, plan: document.getElementById('zpm-plan').textContent }));
    const cookies = await ctx.cookies();
    const ck = cookies.find((c) => c.name === 'zp_access');
    ok(`${vp}: success page says "You’re in." and the zp_access cookie is HttpOnly, SameSite Lax`, su.inVisible && su.h1 === 'You’re in.' && !!ck && ck.httpOnly && ck.sameSite === 'Lax', JSON.stringify(su));
    const jsCookie = await page.evaluate(() => document.cookie);
    ok(`${vp}: the access cookie is not readable from page JS`, !/zp_access/.test(jsCookie));
    if (vp === 'phone') await shot(page, 'zp-pay-success-phone.png');
    await Promise.all([page.waitForURL(/\/zp-member\/notes\//, { timeout: 20000 }), page.click('text=Open the notes')]);
    // t803u RE-TARGET: the notes page is the 58fa965 notebook (Ask | Feed | Books); the library is on the Books tab (an INVENTED fixture library via the layout below)
    await page.waitForSelector('.zp-nav', { timeout: 15000 });
    await page.click('.zp-nav button[data-view="books"]');
    await page.waitForSelector('.zp-grid .zp-card, .zp-msg', { timeout: 15000 });
    await page.waitForFunction(() => document.querySelector('.zp-grid .zp-card') || /Members only|could not be opened/.test((document.querySelector('.zp-msg') || {}).textContent || ''), null, { timeout: 15000 });
    const no = await page.evaluate(() => ({ books: document.querySelectorAll('.zp-grid .zp-card').length, locked: /Members only/.test((document.querySelector('.zp-msg') || {}).textContent || '') }));
    ok(`${vp}: notes page (member) lists the fixture library's books`, no.books >= 1 && !no.locked, JSON.stringify(no));
    if (vp === 'phone') await shot(page, 'zp-pay-notes-member-phone.png');
    ok(`${vp}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();

    const fresh = await newPage(vp);
    await fresh.page.goto(base + PATHS.notes, { waitUntil: 'load' });
    await fresh.page.waitForFunction(() => /Members only/.test((document.querySelector('.zp-msg') || {}).textContent || '') || document.querySelector('.zp-ask .zpc'), null, { timeout: 15000 });
    await fresh.page.waitForFunction(() => /Members only/.test((document.querySelector('.zp-msg') || {}).textContent || ''), null, { timeout: 15000 });
    const nm = await fresh.page.evaluate(() => ({ locked: /Members only/.test((document.querySelector('.zp-msg') || {}).textContent || ''), text: document.querySelector('.zp-msg').textContent, books: document.querySelectorAll('.zp-grid .zp-card').length, html: document.documentElement.outerHTML }));
    ok(`${vp}: notes page (no cookie) shows "Members only. Apply for access." and no books`, nm.locked && nm.text === 'Members only. Apply for access.' && nm.books === 0 && !/bridge/i.test(nm.html));
    if (vp === 'phone') await shot(fresh.page, 'zp-pay-notes-nonmember-phone.png');
    await fresh.ctx.close();
  }
} catch (e) {
  ok('browser pass ran to the end', false, String(e && e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  await srv.close();
}
ok('no request left the machine except the three.js CDN (blocked list empty)', blocked.length === 0, blocked.slice(0, 5).join(' '));
console.log(`     api calls: ${srv.log.join(', ')}`);
console.log(fails ? `FAIL zp-pay browser pass (${fails})` : 'PASS zp-pay browser pass');
process.exit(fails ? 1 : 0);
