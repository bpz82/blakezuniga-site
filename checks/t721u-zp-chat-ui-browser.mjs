#!/usr/bin/env node
// t721u-zp-chat-ui-browser: ONE short real-browser pass over /zp-chat/ (Playwright chromium, no WebGL needed). NO network:
// the worktree is served on 127.0.0.1 by this check, POST /api/zp-chat is intercepted with canned JSON, and any request to
// another origin FAILS the run (and is aborted). Proves by computed values, at 390x844, 375x667 and 1280x800:
//   input font-size >= 16px, send button / suggestion / Back / tab / contact link >= 44px, no horizontal overflow, the
//   message list scrolls inside while the page does not, the mailto link is visible + in the viewport after an off-topic
//   answer, the page title computes 'Zuniga Mission' (and the face is loaded), every other text computes 'Times New Roman' (t727u),
//   429 shows the retry line and honours Retry-After, 500 / network abort show the calm line + contact, an HTML-looking
//   reply makes no element, prefers-reduced-motion stops the grain.
// Screenshots: <out>/zpchat-ui-390.png, zpchat-ui-contact-390.png, zpchat-ui-1280.png (out = T721U_SHOTS or
// /workspace/website/module-system-notes/build-t640u). Closes the browser and the server it starts.
// Usage: node checks/t721u-zp-chat-ui-browser.mjs [root]    (exit 0 = PASS, 1 = FAIL, 2 = no browser)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.T721U_ROOT || path.resolve(HERE, '..'));
const SHOTS = process.env.T721U_SHOTS || '/workspace/website/module-system-notes/build-t640u';

let pass = 0;
const failures = [];
function expect(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); }
  else { failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`); }
}

// modules first: the canned answers use the real contract + persona values (nothing retyped here)
let CHAT_API, SUGGEST_API, PERSONA, ZP_CHAT_UI;
try {
  ({ CHAT_API, SUGGEST_API } = await import(pathToFileURL(path.join(root, 'shared/zp-chat-contract.js')).href));
  ({ PERSONA } = await import(pathToFileURL(path.join(root, 'shared/zp-chat-persona.js')).href));
  ({ ZP_CHAT_UI } = await import(pathToFileURL(path.join(root, 'shared/zp-chat-ui.js')).href));
  if (!fs.existsSync(path.join(root, 'zp-chat/index.html'))) throw new Error('zp-chat/index.html missing');
} catch (e) {
  expect('modules present (shared/zp-chat-ui.js, zp-chat/index.html)', false, String(e.message).split('\n')[0]);
  console.log(`\nFAIL t721u-zp-chat-ui-browser: ${pass} passed, ${failures.length} failed`);
  process.exit(1);
}
const EMAIL = PERSONA.contactEmail;

// browser: found the way checks/t640u-device-one-source.mjs does
const loadPlaywright = () => {
  for (const base of ['/workspace/website/shared-tools/node-checks/', root + '/', process.cwd() + '/']) {
    const req = createRequire(base + 'x.js');
    for (const n of ['playwright', 'playwright-core']) { try { return req(n); } catch (_) { } }
  }
  return null;
};
const browserCandidates = () => {
  const out = [];
  const pw = path.join(os.homedir(), '.cache', 'ms-playwright');
  try {
    const dirs = fs.readdirSync(pw).sort((a, b) => (+b.split('-').pop() || 0) - (+a.split('-').pop() || 0));
    for (const d of dirs) if (/^chromium-\d+$/.test(d)) out.push(path.join(pw, d, 'chrome-linux64', 'chrome'));
    for (const d of dirs) if (/^chromium_headless_shell-\d+$/.test(d)) out.push(path.join(pw, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
  } catch (_) { }
  out.unshift('/usr/bin/google-chrome', '/usr/bin/chromium');
  return out.filter((p) => fs.existsSync(p));
};
const pwLib = loadPlaywright();
const exe = browserCandidates()[0];
if (!pwLib || !exe) { console.log('SKIP-FAIL no playwright / chromium found'); process.exit(2); }

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((res) => srv.listen(0, '127.0.0.1', res));
const origin = `http://127.0.0.1:${srv.address().port}`;

const resp = (kind, reply, extra = {}) => ({ ok: ['set', 'notes', 'none'].includes(kind), kind, reply, sources: [], contact: null, ...extra });
const NOTES_REPLY = 'Small habits compound over time. The notes describe making the cue obvious and the reward immediate, so the habit is easy to repeat.';
const SOURCES = [{ id: 'ah-1', book: 'Atomic Habits', author: 'James Clear' }, { id: 'med-2', book: 'Meditations', author: 'Marcus Aurelius' }];
const XSS = '<img src=x onerror="document.title=\'pwned\'"><b>bold</b>';
// canned answers, chosen by the question text
async function route(r) {
  const req = r.request();
  if (req.method() !== CHAT_API.method) return r.fulfill({ status: 405, body: '' });
  let q = '';
  try { q = JSON.parse(req.postData() || '{}').message || ''; } catch (_) { }
  const json = (status, body, headers = {}) => r.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });
  if (/weather/i.test(q)) return json(200, resp('none', `${PERSONA.copy.notCovered} You can reach Blake directly at ${EMAIL}.`, { contact: EMAIL }));
  if (/slow down/i.test(q)) return json(429, resp('rate', PERSONA.copy.rate), { 'retry-after': '2' });
  if (/server/i.test(q)) return r.fulfill({ status: 500, contentType: 'text/html', body: '<h1>Internal Server Error</h1><pre>TypeError: x at handle (functions/api/zp-chat.js:42)</pre>' });
  if (/offline/i.test(q)) return r.abort('failed');
  if (/markup/i.test(q)) return json(200, resp('notes', XSS));
  await new Promise((res) => setTimeout(res, 250));   // so the typing line can be measured
  return json(200, resp('notes', NOTES_REPLY, { sources: SOURCES }));
}

// t737u TIGHT MC: the suggested questions are fetched (GET SUGGEST_API.path) on every visit; the canned answer is invented.
const CANNED_SUGGESTIONS = ['What do the notes say about lanterns and long rivers?', 'What does Ada Fenwick say about tides?', 'What do the notes say about The Glass River?'];
const suggestRoute = (r) => (r.request().method() === SUGGEST_API.method
  ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify({ ok: true, suggestions: CANNED_SUGGESTIONS.map((q) => ({ q })) }) })
  : r.fulfill({ status: 405, body: '' }));

const browser = await pwLib.chromium.launch({ executablePath: exe, headless: true });
const VIEWS = [
  { name: '390x844', w: 390, h: 844, phone: true, shot: 'zpchat-ui-390.png', contactShot: 'zpchat-ui-contact-390.png' },
  { name: '375x667', w: 375, h: 667, phone: true },
  { name: '1280x800', w: 1280, h: 800, phone: false, shot: 'zpchat-ui-1280.png' },
];
const startsWith = (ff, fam) => ff.replace(/^["']/, '').startsWith(fam);
try {
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const v of VIEWS) {
    const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: v.phone ? 3 : 1, isMobile: v.phone, hasTouch: v.phone });
    const page = await ctx.newPage();
    const foreign = [];
    await page.route('**/*', (r) => {
      const u = new URL(r.request().url());
      if (u.origin !== origin) { foreign.push(u.href); return r.abort(); }
      if (u.pathname === CHAT_API.path) return route(r);
      if (u.pathname === SUGGEST_API.path) return suggestRoute(r);
      return r.continue();
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message)));
    await page.goto(origin + '/zp-chat/', { waitUntil: 'load' });
    await page.waitForSelector('.zpc-input');
    await page.waitForSelector('.zpc-suggestion', { timeout: 5000 }).catch(() => null);
    await page.evaluate(() => document.fonts.ready);
    const P = `[${v.name}]`;
    const shownSugg = await page.evaluate(() => [...document.querySelectorAll('.zpc-suggestion')].map((e) => e.textContent));
    expect(`${P} t737u: the suggestions shown are exactly the ones the suggest endpoint returned`, shownSugg.join('|') === CANNED_SUGGESTIONS.join('|'), shownSugg.join(' | '));

    // fonts + sizes before any question
    const m0 = await page.evaluate(() => {
      const cs = (s, pseudo) => { const e = document.querySelector(s); return e ? getComputedStyle(e, pseudo) : null; };
      const box = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { w: b.width, h: b.height }; };
      const ff = {};
      for (const s of ['.zpc-title', '.zpc-tab', '.zpc-back', '.zpc-input', '.zpc-send', '.zpc-suggestion']) ff[s] = cs(s)?.fontFamily || '';
      ff['.zpc-input::placeholder'] = cs('.zpc-input', '::placeholder')?.fontFamily || '';
      ff['.zpc-reply (opening line)'] = cs('.zpc-reply')?.fontFamily || '';
      const faces = [...document.fonts].filter((f) => f.family.replace(/["']/g, '') === 'Zuniga Mission').map((f) => f.status);
      return {
        ff, faces, inputFs: parseFloat(cs('.zpc-input').fontSize), send: box('.zpc-send'), back: box('.zpc-back'), tab: box('.zpc-tab'),
        sugg: [...document.querySelectorAll('.zpc-suggestion')].map((e) => e.getBoundingClientRect().height),
        tabs: [...document.querySelectorAll('[role=tab]')].map((t) => t.textContent + ':' + t.getAttribute('aria-selected')),
        backHref: document.querySelector('.zpc-back').getAttribute('href'), live: document.querySelector('.zpc-list').getAttribute('aria-live'),
        label: document.querySelector(`label[for="${document.querySelector('.zpc-input').id}"]`)?.textContent || '',
        gold: getComputedStyle(document.querySelector('.zpc-title')).color,
      };
    });
    for (const [s, f] of Object.entries(m0.ff)) {
      // t727u: only the page title is the title face; every other text is Times New Roman
      const want = s === '.zpc-title' ? 'Zuniga Mission' : 'Times New Roman';
      expect(`${P} ${s} computes font-family starting with '${want}' (${f})`, startsWith(f, want));
    }
    expect(`${P} the Zuniga Mission face is loaded (${m0.faces.join(',')})`, m0.faces.includes('loaded'));
    expect(`${P} input font-size ${m0.inputFs}px >= 16`, m0.inputFs >= 16);
    expect(`${P} send button ${Math.round(m0.send.w)}x${Math.round(m0.send.h)} >= 44x44`, m0.send.w >= 44 && m0.send.h >= 44);
    expect(`${P} Back, tab, every suggestion >= 44px tall`, m0.back.h >= 44 && m0.back.w >= 44 && m0.tab.h >= 44 && m0.sugg.length === 3 && m0.sugg.every((h) => h >= 44), JSON.stringify([m0.back, m0.tab, m0.sugg]));
    expect(`${P} one tab "Ask the Notes" selected; Back -> ../zuniga-philosophy/; list aria-live polite; input labelled`,
      m0.tabs.join() === `${ZP_CHAT_UI.tabs[0].label}:true` && m0.backHref === '../zuniga-philosophy/' && m0.live === 'polite' && m0.label === ZP_CHAT_UI.inputLabel);

    // t779u (appended): the privacy line sits under the input, is visible, small and light, and stays after an answer.
    const privBox = () => page.evaluate(() => { const p = document.querySelector('.zpc-privacy'); const i = document.querySelector('.zpc-input'); if (!p || !i) return null; const pb = p.getBoundingClientRect(), ib = i.getBoundingClientRect(), cs = getComputedStyle(p);
      return { text: p.textContent, tag: p.tagName, top: pb.top, bottom: pb.bottom, inputBottom: ib.bottom, vh: innerHeight, fs: parseFloat(cs.fontSize), vis: cs.visibility !== 'hidden' && cs.display !== 'none' && pb.height > 0, color: cs.color }; });
    const pv0 = await privBox();
    expect(`${P} t779u: the privacy line "${ZP_CHAT_UI.privacyLine}" is a visible paragraph under the input, inside the viewport, small (${pv0 && pv0.fs}px)`,
      !!pv0 && pv0.text === ZP_CHAT_UI.privacyLine && pv0.tag === 'P' && pv0.vis && pv0.top >= pv0.inputBottom && pv0.bottom <= pv0.vh && pv0.fs <= 14 && pv0.fs >= 11, JSON.stringify(pv0));
    // 1. a notes answer with sources (send with Enter); typing line + disabled input while waiting
    await page.fill('.zpc-input', 'How do I build good habits?');
    await page.press('.zpc-input', 'Enter');
    await page.waitForSelector('.zpc-typing');
    const waiting = await page.evaluate(() => ({ dis: document.querySelector('.zpc-input').disabled && document.querySelector('.zpc-send').disabled, ff: getComputedStyle(document.querySelector('.zpc-typing')).fontFamily, user: getComputedStyle(document.querySelector('.zpc-msg--user')).fontFamily }));
    expect(`${P} while waiting: input + send disabled, typing line in Times New Roman (t727u)`, waiting.dis && startsWith(waiting.ff, 'Times New Roman'), JSON.stringify(waiting));
    await page.waitForSelector('.zpc-msg--lib[data-kind="notes"] .zpc-sources');
    const m1 = await page.evaluate(() => {
      const lib = [...document.querySelectorAll('.zpc-msg--lib')].at(-1);
      return { reply: lib.querySelector('.zpc-reply').textContent, src: lib.querySelector('.zpc-sources').textContent, contact: !!lib.querySelector('.zpc-contact-link'),
        ffR: getComputedStyle(lib.querySelector('.zpc-reply')).fontFamily, ffS: getComputedStyle(lib.querySelector('.zpc-sources')).fontFamily,
        enabled: !document.querySelector('.zpc-input').disabled };
    });
    expect(`${P} notes answer: reply + "From: Atomic Habits, James Clear; Meditations, Marcus Aurelius", no contact link`, m1.reply === NOTES_REPLY && m1.src === `${ZP_CHAT_UI.sourcesPrefix}Atomic Habits, James Clear; Meditations, Marcus Aurelius` && !m1.contact && m1.enabled);
    const pv1 = await privBox();
    expect(`${P} t779u: the privacy line is still visible under the input after an answer`, !!pv1 && pv1.text === ZP_CHAT_UI.privacyLine && pv1.vis && pv1.top >= pv1.inputBottom && pv1.bottom <= pv1.vh, JSON.stringify(pv1));
    expect(`${P} reply + sources compute 'Times New Roman' (${m1.ffR} | ${m1.ffS})`, startsWith(m1.ffR, 'Times New Roman') && startsWith(m1.ffS, 'Times New Roman'));
    if (v.shot && v.phone) await page.screenshot({ path: path.join(SHOTS, v.shot) });

    // 2. more answers so the list overflows; then the page must not scroll, the list must
    for (let i = 0; i < 4; i++) {
      const n = await page.locator('.zpc-msg--lib').count();
      await page.click('.zpc-input');
      await page.fill('.zpc-input', `What about habits, part ${i + 2}?`);
      await page.click('.zpc-send');
      await page.waitForFunction((k) => document.querySelectorAll('.zpc-msg--lib').length > k && !document.querySelector('.zpc-input').disabled, n);
    }
    // 3. off-topic -> contact line
    await page.fill('.zpc-input', 'What is the weather in Paris?');
    await page.click('.zpc-send');
    await page.waitForSelector('.zpc-msg--lib[data-kind="none"] .zpc-contact-link');
    await page.waitForTimeout(450);   // smooth scroll to the end
    const m2 = await page.evaluate(() => {
      const list = document.querySelector('.zpc-list');
      const a = [...document.querySelectorAll('.zpc-msg--lib[data-kind="none"] .zpc-contact-link')].at(-1);
      const b = a.getBoundingClientRect();
      const se = document.scrollingElement;
      window.scrollTo(0, 400);
      const after = window.scrollY;
      return {
        href: a.getAttribute('href'), text: a.textContent, visible: a.checkVisibility(), ff: getComputedStyle(a).fontFamily,
        box: { top: b.top, bottom: b.bottom, left: b.left, right: b.right, h: b.height }, vw: innerWidth, vh: innerHeight,
        listOverflow: getComputedStyle(list).overflowY, listSH: list.scrollHeight, listCH: list.clientHeight, listTop: list.scrollTop,
        pageSH: se.scrollHeight, pageSW: se.scrollWidth, bodySW: document.body.scrollWidth, scrollAfter: after,
      };
    });
    expect(`${P} off-topic: mailto link to the contact`, m2.href === 'mailto:' + EMAIL && m2.text === `${ZP_CHAT_UI.contactLabel}: ${EMAIL}`);
    expect(`${P} mailto link visible and inside the viewport (${Math.round(m2.box.top)}..${Math.round(m2.box.bottom)} of ${m2.vh}), >= 44px tall`, m2.visible && m2.box.top >= 0 && m2.box.bottom <= m2.vh && m2.box.left >= 0 && m2.box.right <= m2.vw && m2.box.h >= 44);
    expect(`${P} contact link computes 'Times New Roman' (t727u)`, startsWith(m2.ff, 'Times New Roman'));
    expect(`${P} the list scrolls inside (overflow-y ${m2.listOverflow}, ${m2.listSH} > ${m2.listCH}, scrolled to ${m2.listTop})`, m2.listOverflow === 'auto' && m2.listSH > m2.listCH && m2.listTop > 0);
    expect(`${P} the page does not scroll (scrollHeight ${m2.pageSH} <= ${m2.vh}, scrollTo -> scrollY ${m2.scrollAfter})`, m2.pageSH <= m2.vh && m2.scrollAfter === 0);
    expect(`${P} no horizontal overflow (scrollWidth ${m2.pageSW} / body ${m2.bodySW} <= ${m2.vw})`, m2.pageSW <= m2.vw && m2.bodySW <= m2.vw);
    if (v.contactShot) await page.screenshot({ path: path.join(SHOTS, v.contactShot) });
    if (v.shot && !v.phone) await page.screenshot({ path: path.join(SHOTS, v.shot) });

    // 4. 429 -> retry line, Retry-After honoured; 5. 500 non-JSON; 6. network abort; 7. markup reply
    await page.fill('.zpc-input', 'slow down please');
    await page.click('.zpc-send');
    await page.waitForSelector('.zpc-msg--lib[data-kind="rate"]');
    const r1 = await page.evaluate(() => ({ dis: document.querySelector('.zpc-input').disabled, st: [...document.querySelectorAll('.zpc-status')].at(-1)?.textContent || '' }));
    expect(`${P} 429: the rate reply + "${ZP_CHAT_UI.retryIn.replace('{s}', '2')}", input disabled during Retry-After`, r1.dis && r1.st === ZP_CHAT_UI.retryIn.replace('{s}', '2'), JSON.stringify(r1));
    await page.waitForFunction(() => !document.querySelector('.zpc-input').disabled, null, { timeout: 4000 });
    expect(`${P} 429: input enabled again after the 2 s Retry-After`, true);
    for (const [q, label] of [['server error now', '500 with an HTML stack'], ['offline now', 'network abort']]) {
      const n = await page.locator('.zpc-msg--lib[data-kind="unavailable"]').count();
      await page.fill('.zpc-input', q);
      await page.click('.zpc-send');
      await page.waitForFunction((k) => document.querySelectorAll('.zpc-msg--lib[data-kind="unavailable"]').length > k, n);
      const f = await page.evaluate(() => {
        const lib = [...document.querySelectorAll('.zpc-msg--lib')].at(-1);
        return { reply: lib.querySelector('.zpc-reply').textContent, href: lib.querySelector('.zpc-contact-link')?.getAttribute('href'), body: document.body.innerText, enabled: !document.querySelector('.zpc-input').disabled };
      });
      expect(`${P} ${label}: calm line + mailto, no raw error text on the page, input back on`, f.reply === PERSONA.copy.unavailable && f.href === 'mailto:' + EMAIL && !/Internal Server Error|TypeError|zp-chat\.js|Failed to fetch/.test(f.body) && f.enabled, JSON.stringify(f).slice(0, 200));
    }
    await page.fill('.zpc-input', 'show me markup');
    await page.click('.zpc-send');
    await page.waitForFunction(() => [...document.querySelectorAll('.zpc-reply')].some((p) => p.textContent.includes('onerror')));
    await page.waitForTimeout(100);
    const x = await page.evaluate(() => ({ imgs: document.querySelectorAll('.zpc img, .zpc b').length, title: document.title, text: [...document.querySelectorAll('.zpc-reply')].at(-1).textContent }));
    expect(`${P} an HTML-looking reply renders as text: no <img>/<b> element, onerror never ran`, x.imgs === 0 && x.title !== 'pwned' && x.text === XSS);

    expect(`${P} no request left the origin (${foreign.length})`, foreign.length === 0, foreign.join(' '));
    expect(`${P} no page errors`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // reduced motion: the grain stops
  const rctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const rp = await rctx.newPage();
  await rp.route('**/*', (r) => (new URL(r.request().url()).origin === origin ? r.continue() : r.abort()));
  await rp.goto(origin + '/zp-chat/');
  await rp.waitForSelector('.zpc');
  const an = await rp.evaluate(() => [getComputedStyle(document.querySelector('.zpc'), '::after').animationName, getComputedStyle(document.querySelector('.zpc-list')).scrollBehavior]);
  expect(`[reduced motion] grain animation none, list scroll-behavior auto (${an.join(', ')})`, an[0] === 'none' && an[1] === 'auto');
  const fctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const fp = await fctx.newPage();
  await fp.route('**/*', (r) => (new URL(r.request().url()).origin === origin ? r.continue() : r.abort()));
  await fp.goto(origin + '/zp-chat/');
  await fp.waitForSelector('.zpc');
  const an2 = await fp.evaluate(() => getComputedStyle(document.querySelector('.zpc'), '::after').animationName);
  expect(`[motion allowed] grain animation runs (${an2})`, an2 === 'zpc-grain');
  await rctx.close();
  await fctx.close();

  // ---- (t754u) BETA label + "Report a problem" link: 390x844 phone, one real notes answer with its "From:" line ----------
  // Same route / origin guard as above (canned answers, no network). Screenshot: zpchat-beta-390.png (the t754u proof image).
  {
    const bctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const bp = await bctx.newPage();
    const bforeign = [];
    const berrors = [];
    try {
      await bp.route('**/*', (r) => {
        const u = new URL(r.request().url());
        if (u.origin !== origin) { bforeign.push(u.href); return r.abort(); }
        if (u.pathname === CHAT_API.path) return route(r);
        if (u.pathname === SUGGEST_API.path) return suggestRoute(r);
        return r.continue();
      });
      bp.on('pageerror', (e) => berrors.push(String(e.message)));
      await bp.goto(origin + '/zp-chat/', { waitUntil: 'load' });
      await bp.waitForSelector('.zpc-input');
      await bp.fill('.zpc-input', 'How do I build good habits?');
      await bp.press('.zpc-input', 'Enter');
      await bp.waitForSelector('.zpc-msg--lib[data-kind="notes"] .zpc-report', { timeout: 5000 });
      await bp.waitForTimeout(450);   // the list scrolls to the newest answer
      const b = await bp.evaluate(() => {
        const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
        const cs = (e) => (e ? getComputedStyle(e) : null);
        const beta = document.querySelector('.zpc-beta');
        const link = [...document.querySelectorAll('.zpc-msg--lib[data-kind="notes"] .zpc-report')].at(-1);
        const sources = link ? link.parentNode.querySelector('.zpc-sources') : null;
        return {
          beta: box(beta), tabs: box(document.querySelector('.zpc-tabs')), list: box(document.querySelector('.zpc-list')),
          link: box(link), input: box(document.querySelector('.zpc-input')), send: box(document.querySelector('.zpc-send')),
          sources: box(sources), linkVisible: !!link && link.checkVisibility(), betaVisible: !!beta && beta.checkVisibility(),
          linkText: link ? link.textContent : '', href: link ? link.getAttribute('href') : '',
          betaFf: cs(beta) ? cs(beta).fontFamily : '', tagFf: cs(document.querySelector('.zpc-beta-tag')) ? cs(document.querySelector('.zpc-beta-tag')).fontFamily : '',
          linkFf: cs(link) ? cs(link).fontFamily : '', linkColour: cs(link) ? cs(link).color : '',
          tagText: document.querySelector('.zpc-beta-tag') ? document.querySelector('.zpc-beta-tag').textContent : '',
          lineText: document.querySelector('.zpc-beta-line') ? document.querySelector('.zpc-beta-line').textContent : '',
          vw: innerWidth, vh: innerHeight,
        };
      });
      const ov = (p, q) => !!p && !!q && p.x < q.r && q.x < p.r && p.y < q.b && q.y < p.b;
      const inside = (p, q) => !!p && !!q && p.x >= q.x - 0.5 && p.y >= q.y - 0.5 && p.r <= q.r + 0.5 && p.b <= q.b + 0.5;
      expect(`[390x844 t754u] the BETA label and its line are visible, in the viewport, and read "${ZP_CHAT_UI.betaLabel}" / "${ZP_CHAT_UI.betaLine}"`,
        b.betaVisible && b.beta.y >= 0 && b.beta.b <= b.vh && b.tagText === ZP_CHAT_UI.betaLabel && b.lineText === ZP_CHAT_UI.betaLine, JSON.stringify([b.tagText, b.lineText]));
      expect('[390x844 t754u] the BETA label sits below the Ask the Notes tab and above the message list (no overlap)',
        b.beta.y >= b.tabs.b - 0.5 && b.beta.b <= b.list.y + 0.5, JSON.stringify([b.tabs, b.beta, b.list]));
      expect('[390x844 t754u] the BETA label and its line are Times New Roman, not the title face (t727u)',
        startsWith(b.betaFf, 'Times New Roman') && startsWith(b.tagFf, 'Times New Roman'), `${b.betaFf} | ${b.tagFf}`);
      expect('[390x844 t754u] "Report a problem" is visible, inside the message list, under the From: line',
        b.linkVisible && b.linkText === ZP_CHAT_UI.report.label && inside(b.link, b.list) && b.link.y >= b.sources.y + b.sources.h - 0.5,
        JSON.stringify([b.linkText, b.link, b.sources]));
      expect(`[390x844 t754u] the link is a >= 44 x 44 px touch target (${Math.round(b.link.w)} x ${Math.round(b.link.h)})`, b.link.w >= 44 && b.link.h >= 44);
      expect('[390x844 t754u] the link does not overlap the input or the Ask button', !ov(b.link, b.input) && !ov(b.link, b.send));
      expect('[390x844 t754u] the link is Times New Roman (reading face), muted (computed colour set)', startsWith(b.linkFf, 'Times New Roman') && b.linkColour !== '', `${b.linkFf} ${b.linkColour}`);
      expect('[390x844 t754u] the link mailto: is to the persona address, subject exact, body starts with the question',
        b.href.startsWith(`mailto:${EMAIL}?subject=`) && decodeURIComponent(b.href.match(/subject=([^&]*)/)[1]) === ZP_CHAT_UI.report.subject
        && decodeURIComponent(b.href.match(/body=(.*)$/)[1]).startsWith('How do I build good habits?\nSmall habits compound over time.'));
      // keyboard: shift+Tab from the input lands on the newest answer's link, with a visible focus ring
      await bp.focus('.zpc-input');
      await bp.keyboard.press('Shift+Tab');
      const f = await bp.evaluate(() => {
        const a = document.activeElement;
        const s = getComputedStyle(a);
        return { cls: a.className, fv: a.matches(':focus-visible'), outline: s.outlineStyle, ow: parseFloat(s.outlineWidth) };
      });
      expect('[390x844 t754u] keyboard focus reaches the link with a visible focus ring (outline >= 2 px)', f.cls.includes('zpc-report') && f.fv && f.outline !== 'none' && f.ow >= 2, JSON.stringify(f));
      await bp.screenshot({ path: path.join(SHOTS, 'zpchat-beta-390.png') });
      expect('[390x844 t754u] screenshot zpchat-beta-390.png written', fs.existsSync(path.join(SHOTS, 'zpchat-beta-390.png')));
      expect('[390x844 t754u] no request left the origin, no page errors', bforeign.length === 0 && berrors.length === 0, bforeign.concat(berrors).join(' | '));
    } catch (e) {
      expect('[390x844 t754u] beta pass ran to the end', false, String(e && e.message || e).split('\n')[0]);
    } finally {
      await bctx.close();
    }
  }
} catch (e) {
  expect('browser pass ran to the end', false, String(e && e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  await new Promise((res) => srv.close(res));
}
for (const f of ['zpchat-ui-390.png', 'zpchat-ui-contact-390.png', 'zpchat-ui-1280.png']) {
  const p = path.join(SHOTS, f);
  expect(`screenshot ${p} written`, fs.existsSync(p) && fs.statSync(p).mtimeMs > Date.now() - 10 * 60 * 1000);
}
console.log(`\n${failures.length ? 'FAIL' : 'PASS'} t721u-zp-chat-ui-browser: ${pass} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
