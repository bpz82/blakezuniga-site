#!/usr/bin/env node
// wb38-zp-join-one-screen (WB-38, Blake 9:18 PM ET Dec 2 2026: Join Monthly / Join Lifetime buttons on the ZP landing, preview only).
// APPEND-ONLY companion of t619u-zp-one-screen (t619u is NOT edited and still models the page without the Join row). This check adds
// the Join row that shared/zp-join.js inserts right after the .zp-apply button and proves the page is STILL ONE SCREEN with it:
//   from the same pure zuniga-philosophy/zp-fit.js fitLayout({w,h}) the page uses, at 390x844, 375x667, 1440x900, 1280x800:
//   copy + Apply + bottom pad + Join row (JOIN.layout.rowMinH) + its bottom pad <= h, and the hero that remains is >= MIN_HERO_FRAC
//   (38%) of h (the same floor t619u holds the page to). The injected CSS must match that model: row min-height = JOIN.layout.rowMinH px,
//   buttons min-height the same, margin-bottom = the page's --zp-bottom var (safe-area aware), one line (flex-wrap: nowrap,
//   white-space: nowrap), font a fraction of --zp-btn-fs (never larger than the Apply label).
// Measured in a real browser (DOM rects, both buttons on one line, scrollHeight <= innerHeight) by tools/zp-pay-browser-pass.mjs.
// Runs: Node (no browser). Runtime < 1 s. Exit 0 PASS, 1 FAIL. Optional root: argv[2] or $CHECK_ROOT.
// t727u MEASUREMENT CHANGE (Blake t727u/t728u: only titles in the Mission font, buttons Times; the cover stays black): the Apply pill's
// label is Times now, so the browser "Apply rect equals 28f131a" row becomes: top/height = 28f131a, left/width = T727U_APPLY_LW (the
// measured Times pill), centre = 28f131a. Canvas, one-screen, Join placement / size / font rows unchanged. Fail-before (8daf673 tree) /
// pass-after logs: module-system-notes/build-t640u/zp-light-pay-notes/.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const checksDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(checksDir, '..'));
let fails = 0;
const t = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const imp = async (rel) => { try { return await import(pathToFileURL(path.join(root, rel)).href); } catch (e) { return { __err: e }; } };

const FIT = await imp('zuniga-philosophy/zp-fit.js');
const J = await imp('shared/zp-join.js');
t('zp-fit.js and shared/zp-join.js import in Node', !FIT.__err && !J.__err, String((FIT.__err || J.__err || '').message || '').slice(0, 140));
const lay = !J.__err && J.JOIN && J.JOIN.layout;
t('JOIN.layout gives rowMinH (>= 44 px tap target) and fontScale (0 < s <= 1)', !!lay && lay.rowMinH >= 44 && lay.fontScale > 0 && lay.fontScale <= 1, JSON.stringify(lay));

const VIEWPORTS = [[390, 844], [375, 667], [1440, 900], [1280, 800]];
for (const [w, h] of VIEWPORTS) {
  if (FIT.__err || !lay) { t(`${w}x${h}: one screen with the Join row`, false, 'modules missing'); continue; }
  const L = FIT.fitLayout({ w, h });
  const below = L.copyH + L.buttonGap + L.buttonH + L.bottomPad + lay.rowMinH + L.bottomPad;
  const hero = h - below, floor = Math.round(h * FIT.MIN_HERO_FRAC);
  t(`${w}x${h}: copy + Apply + Join row fit with the hero >= ${FIT.MIN_HERO_FRAC * 100}% of h (hero ${hero.toFixed(0)} px >= ${floor})`, hero >= floor && below + floor <= h,
    `copy ${L.copyH} + gap ${L.buttonGap} + Apply ${L.buttonH} + pad ${L.bottomPad} + Join ${lay.rowMinH} + pad ${L.bottomPad}`);
}

const css = !J.__err && typeof J.joinCss === 'function' ? J.joinCss() : '';
const rule = (sel) => { const m = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}').exec(css); return m ? m[1] : ''; };
const row = rule('.zp-join'), btn = rule('.zp-join-btn');
t('row CSS: one line (display flex, flex-wrap nowrap), min-height = JOIN.layout.rowMinH px', /display:\s*flex/.test(row) && /flex-wrap:\s*nowrap/.test(row) && !!lay && new RegExp(`min-height:\\s*${lay.rowMinH}px`).test(row), row.trim().slice(0, 160));
t('row CSS: bottom margin = max(var(--zp-bottom...), env(safe-area-inset-bottom)) like the Apply pill', /margin:[^;]*max\(var\(--zp-bottom[^)]*\),\s*env\(safe-area-inset-bottom\)\)/.test(row), row.trim().slice(0, 160));
t('button CSS: min-height = rowMinH, nowrap, font = calc(var(--zp-btn-fs) * fontScale) capped by vw', !!lay && new RegExp(`min-height:\\s*${lay.rowMinH}px`).test(btn) && /white-space:\s*nowrap/.test(btn) && new RegExp(`font-size:\\s*min\\(calc\\(var\\(--zp-btn-fs, 18px\\) \\* ${lay.fontScale}\\)`).test(btn), btn.trim().slice(0, 200));

// ---- zp-pay3 (append-only, bylaw 13): BROWSER. The Join row must not cost the hero anything. At the five viewports the checks use, the
// hero / notebook canvas (CSS rect + drawing-buffer size) and the .zp-apply rect must EQUAL the baseline, measured on a clean worktree of
// 28f131a (no Join row) with this same setup: Playwright chromium, software GL (tools/zp-pw-launch.mjs), local static server of <root>,
// only localhost + the page's three.js CDN let through, load + data-zp-ready + 1.5 s. Plus: one screen, both Join buttons fully inside the
// viewport, >= 44 px tall, not overlapping Apply, the copy or each other, Join font <= Apply font.
// Baseline numbers (source commit 28f131a, /workspace/website/zp-pay-baseline-28f131a, measured Dec 2 2026): canvas [w, h] CSS px,
// buf = canvas.width/height, apply [left, top, width, height] CSS px.
const BASE_28F131A = {
  '1280x800': { dpr: 1, touch: false, canvas: [1280, 533.77], buf: [1280, 534], apply: [544.91, 734, 190.19, 46] },
  '393x852': { dpr: 3, touch: true, canvas: [393, 556.73], buf: [589, 835], apply: [98.45, 782, 196.09, 49] },
  '390x844': { dpr: 3, touch: true, canvas: [390, 551.45], buf: [585, 826], apply: [97.47, 775, 195.05, 48] },
  '375x667': { dpr: 2, touch: true, canvas: [375, 444.88], buf: [562, 667], apply: [99.28, 606, 176.42, 44] },
  '1440x900': { dpr: 1, touch: false, canvas: [1440, 604.67], buf: [1440, 605], apply: [620.69, 828, 198.63, 49] },
};
// t727u MC (append-only): the Apply pill's [left, width] once its label is Times New Roman (var(--zp-font-body), shared/zp-theme.js),
// measured with this same setup on the pay-test t727u tree (Dec 3 2026). top / height / canvas stay the 28f131a numbers above.
const T727U_APPLY_LW = {
  '1280x800': [537.56, 204.86],
  '393x852': [90.78, 211.44],
  '390x844': [89.86, 210.27],
  '375x667': [92.7, 189.58],
  '1440x900': [612.88, 214.23],
};
{
  const fs = await import('node:fs');
  const http = await import('node:http');
  let PWL = null;
  try { PWL = await import(pathToFileURL(path.join(checksDir, '..', 'tools', 'zp-pw-launch.mjs')).href); } catch (_) { }
  const PW = PWL && PWL.loadPlaywright();
  t('(browser) Playwright + tools/zp-pw-launch.mjs available', !!PW);
  if (PW) {
    const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
    const srv = await new Promise((res) => {
      const s = http.createServer((q, r) => {
        let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
        if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
        try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (_) { }
        fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); });
      });
      s.listen(0, '127.0.0.1', () => res(s));
    });
    const browser = await PWL.launchBrowser(PW);
    const near = (a, b, tol) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);
    const over = (a, b) => a && b && a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
    try {
      for (const [key, B] of Object.entries(BASE_28F131A)) {
        const [w, h] = key.split('x').map(Number);
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: B.dpr, hasTouch: B.touch, isMobile: B.touch });
        await ctx.route('**/*', (rt) => { const u = new URL(rt.request().url()); return (u.hostname === '127.0.0.1' || u.hostname === 'cdn.jsdelivr.net') ? rt.continue() : rt.abort(); });
        const page = await ctx.newPage();
        let m = null, err = '';
        try {
          await page.goto(`http://127.0.0.1:${srv.address().port}/zuniga-philosophy/`, { waitUntil: 'load', timeout: 60000 });
          await page.waitForFunction(() => document.documentElement.dataset.zpReady === '1' || !!document.querySelector('.zp-fallback'), null, { timeout: 60000, polling: 200 });
          await page.waitForSelector('.zp-join .zp-join-btn', { timeout: 30000 });
          await page.waitForTimeout(1500);
          m = await page.evaluate(() => {
            const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((v) => Math.round(v * 100) / 100); };
            const c = document.querySelector('#zp-hero canvas'), btn = document.querySelectorAll('.zp-join-btn');
            return { vw: innerWidth, vh: innerHeight, scrollH: document.documentElement.scrollHeight, canvas: r(c), buf: c ? [c.width, c.height] : null, apply: r(document.querySelector('.zp-apply')),
              copy: r(document.getElementById('zp-copy')), btns: [...btn].map(r), fsJoin: btn[0] ? parseFloat(getComputedStyle(btn[0]).fontSize) : NaN, fsApply: parseFloat(getComputedStyle(document.querySelector('.zp-apply')).fontSize) };
          });
        } catch (e) { err = String(e && e.message || e).split('\n')[0]; }
        await ctx.close();
        if (!m) { t(`(browser ${key}) page measured`, false, err); continue; }
        console.log(`     (browser ${key}) ${JSON.stringify(m)}`);
        t(`(browser ${key}) hero canvas equals 28f131a: CSS ${B.canvas.join('x')} (+-0.5), buffer ${B.buf.join('x')}`, !!m.canvas && near(m.canvas.slice(2), B.canvas, 0.5) && m.canvas[0] === 0 && m.canvas[1] === 0 && !!m.buf && near(m.buf, B.buf, 0), `got CSS ${m.canvas && m.canvas.slice(2).join('x')}, buffer ${m.buf && m.buf.join('x')}`);
        // t727u MC (tight; Blake t727u: buttons are Times New Roman, not the Mission font): the Apply label font moves Mission -> Times
        // (var(--zp-font-body)), so ONLY its width (and so its left, the pill stays centred) moves. top + height still equal 28f131a within
        // 1 px; left + width equal the t727u Times measurement within 1 px; the pill centre equals the 28f131a centre within 1 px.
        const A = T727U_APPLY_LW[key], c0 = B.apply[0] + B.apply[2] / 2;
        t(`(browser ${key}) t727u MC: Apply top/height equal 28f131a [${B.apply[1]}, ${B.apply[3]}], left/width equal the Times pill [${A.join(', ')}] within 1 px, centre equals 28f131a (${c0.toFixed(2)}) within 1 px`,
          !!m.apply && near([m.apply[1], m.apply[3]], [B.apply[1], B.apply[3]], 1) && near([m.apply[0], m.apply[2]], A, 1) && Math.abs(m.apply[0] + m.apply[2] / 2 - c0) <= 1, `got [${m.apply}]`);
        t(`(browser ${key}) one screen (scrollHeight ${m.scrollH} <= ${m.vh})`, m.scrollH <= m.vh);
        const inside = m.btns.length === 2 && m.btns.every((b) => b[0] >= 0 && b[1] >= 0 && b[0] + b[2] <= m.vw && b[1] + b[3] <= m.vh && b[3] >= 44);
        t(`(browser ${key}) both Join buttons fully inside the viewport, >= 44 px tall`, inside, JSON.stringify(m.btns));
        t(`(browser ${key}) Join buttons overlap neither Apply, the copy nor each other`, m.btns.length === 2 && !m.btns.some((b) => over(b, m.apply) || over(b, m.copy)) && !over(m.btns[0], m.btns[1]));
        t(`(browser ${key}) Join font ${m.fsJoin}px <= Apply font ${m.fsApply}px`, m.fsJoin <= m.fsApply);
      }
    } finally { await browser.close(); srv.close(); }
  }
}

console.log(fails ? `FAIL wb38-zp-join-one-screen (${fails})` : 'PASS wb38-zp-join-one-screen');
process.exit(fails ? 1 : 0);
