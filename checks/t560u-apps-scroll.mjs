// t560u-apps-scroll (Blake t560u pass 3, Nov 29 2026 3:24 PM ET: "Make it so the customer can see you can scroll the apps list.")
// Protects: the home apps row never shrinks its tiles / labels to fit (phone size = round(vw*0.225) clamp 56..100, desktop clamp
// 106..129, label 0.16 * size) for 3..6 tiles; when the row is wider than the viewport it scrolls natively (overflow-x auto +
// scroll-snap-type x + scroll-snap-align on tiles, hidden scrollbar, overscroll-behavior-x contain, touch-action pan-x, vertical
// mouse wheel mapped to horizontal only while overflowing, keyboard focus scrolls the tile in, a mouse drag never clicks) and the
// scroll is VISIBLE: the next tile peeks 25-60% at rest (apps-row.js rowLayout), edge-fade masks on the sides with more content
// (classes gated on the scroll state), indicator dots (aria-label, one per tile, tap / click jumps, active one updates on scroll);
// a row that fits (desktop 1280 with 4 tiles) has overflow false, no dots, no fade, centred; reduced motion: dot jumps use
// behavior 'auto' and no dot transition. harness.js no longer contains the `size = fit` shrink.
// Optional root: argv[2] or $CHECK_ROOT, else the repo root (parent of checks/). Runs: Node (no browser). < 1 s. Exits nonzero on fail.
// Evidence (new check: FAIL before, PASS after):
//   before (committed HEAD 58e32f3 files copied to zp-landing-notes/before-pass3/root): checks/logs/t560u-apps-scroll-before.log -> FAIL (exit 1)
//   after  (preview-zp-landing worktree):                                             checks/logs/t560u-apps-scroll-after.log  -> PASS (exit 0)
// MEASUREMENT CHANGE (tight, Blake t688u, 11:38 AM ET Dec 2 2026: phone swipe on the apps row did nothing): the drag row used to
//   require the literal `s.mouse`, i.e. the bug (drag start limited to mouse; touch can't pan natively because index.html keeps
//   touch-action:none + touchmove preventDefault). It now requires the start NOT be gated on pointer type (no `s.mouse &&`) and the
//   exact ungated start `!s.moved && track && dist >= TAP_PX && maxScroll > 0`; lastDrag and `track.scrollLeft = s.scroll - dx` kept.
//   All other rows unchanged. Fail-before (95814c0): module-system-notes/build-t640u/swipe-t560u-mc-before.log;
//   pass-after (worktree): module-system-notes/build-t640u/swipe-t560u-mc-after.log.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const checksDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(checksDir, '..'));
let fails = 0;
const t = (name, ok, extra) => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && extra ? ' -> ' + extra : ''}`); };
const rd = (p) => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch { return ''; } };
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(rd('harness.css'));
const js = rd('harness.js');
const jsCode = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

let M = null;
try { M = await import(pathToFileURL(path.join(root, 'apps-row.js')).href); } catch { M = null; }
t('apps-row.js exists and exports rowLayout / activeDot', !!(M && typeof M.rowLayout === 'function' && typeof M.activeDot === 'function'));

const refSize = (vw) => vw < 600 ? Math.max(56, Math.min(100, Math.round(vw * 0.225))) : Math.round(Math.min(129, Math.max(106, vw * 0.168)));
if (M && M.rowLayout) {
  for (const vw of [360, 393, 430, 768, 1280, 1920]) {
    for (const count of [3, 4, 5, 6]) {
      for (const sc of [1, 1.16]) {
        const r = M.rowLayout({ vw, count, sc, phone: vw < 600 });
        const s = refSize(vw);
        t(`no shrink: vw ${vw} count ${count} sc ${sc}: size ${r.size} == ${s}, label ${r.labelPx.toFixed(2)}px == ${(s * 0.16).toFixed(2)}`,
          r.size === s && Math.abs(r.labelPx - s * 0.16) < 1e-9);
        if (vw === 393) t(`label >= 14px at 393 (count ${count}, sc ${sc})`, r.labelPx >= 14);
        if (vw >= 700) t(`label >= 16px at desktop ${vw} (count ${count})`, r.labelPx >= 16);
      }
    }
  }
  for (const sc of [1, 1.16]) {
    const r = M.rowLayout({ vw: 393, count: 4, sc, phone: true });
    t(`393 x 4 tiles sc ${sc}: overflows`, r.overflow === true);
    t(`393 x 4 tiles sc ${sc}: peek ${r.peekFraction.toFixed(2)} of a tile in 0.25..0.6`, r.peekFraction >= 0.25 && r.peekFraction <= 0.6);
    t(`393 x 4 tiles sc ${sc}: 2 dots (maxScroll clamps tile 2/3 snaps), fade on, not centred`, r.dots === 2 && r.fade === true && r.centred === false);
    t(`393 x 4 tiles sc ${sc}: leading pad within 8..56 px (first tile still near the left margin)`, r.leftPad >= 8 && r.leftPad <= 56);
  }
  for (const vw of [1280, 1920]) {
    const r = M.rowLayout({ vw, count: 4, phone: false });
    t(`${vw} x 4 tiles fits: overflow false, no dots, no fade, no peek, centred`, r.overflow === false && r.dots === 0 && r.fade === false && r.peekFraction === 0 && r.centred === true);
    t(`${vw} x 4 tiles: row is centred (equal left / right space)`, Math.abs(r.leftPad - r.rightPad) < 0.5 && r.leftPad > 0);
  }
  const rr = M.rowLayout({ vw: 393, count: 4, sc: 1.16, phone: true });
  const pos = M.pagePositions({ maxScroll: 300, pitch: rr.pitch, count: 4 });
  const ad = (sl) => M.activeDot({ scrollLeft: sl, positions: pos });
  t('activeDot: 0 at rest, last at the far end, middle follows scroll', ad(0) === 0 && ad(300) === 3 && ad(rr.pitch) === 1);
  { const p2 = M.pagePositions({ maxScroll: 88, pitch: 118, count: 4 }); t('pagePositions 393/4 tiles: [0, 88] -> 2 dots, nearest-active', p2.length === 2 && p2[0] === 0 && p2[1] === 88 && M.activeDot({ scrollLeft: 88, positions: p2 }) === 1 && M.activeDot({ scrollLeft: 30, positions: p2 }) === 0); }
  { const r6 = M.rowLayout({ vw: 360, count: 6, phone: true }); const ms = r6.contentW - 360; const p6 = M.pagePositions({ maxScroll: ms, pitch: r6.pitch, count: 6 }); const exp = Math.min(6, Math.ceil(ms / r6.pitch - 1e-9) + 1); t(`360 x 6 tiles: ${r6.dots} dots = reachable pages (${p6.map((x) => x.toFixed(0)).join(',')}), expected ${exp}`, r6.dots === p6.length && p6.length === exp && p6.length > 2 && p6[p6.length - 1] === ms); }
} else {
  t('rowLayout checks (no module)', false);
}

// harness.js: tile size formulas intact, the shrink is gone
t('harness.js no longer shrinks tiles (no `size = Math.max(... fit)`, no `size > fit`)', !/size\s*>\s*fit/.test(jsCode) && !/const\s+fit\b/.test(jsCode) && !/size\s*=\s*Math\.max\([^)]*fit\)/.test(jsCode));
t('harness.js still has the phone / desktop tile size formulas',
  /size\s*=\s*phone\s*\?\s*Math\.max\(\s*56\s*,\s*Math\.min\(\s*100\s*,\s*Math\.round\(\s*vw\s*\*\s*0\.225\s*\)\s*\)\s*\)/.test(jsCode) && /Math\.min\(\s*129\s*,\s*Math\.max\(\s*106\s*,\s*vw\s*\*\s*0\.168\s*\)\s*\)/.test(jsCode));
t('harness.js imports rowLayout from apps-row.js and calls it in layout()', /import\s*\{[^}]*rowLayout[^}]*\}\s*from\s*'\.\/apps-row\.js'/.test(jsCode) && /rowLayout\(\s*\{/.test(jsCode));
t('harness.js no JS scroll offset var (`let scroll`) any more; tiles live in the native track', !/let\s+scroll\s*=/.test(jsCode) && /className\s*=\s*'zg-track'/.test(jsCode) && /\(track \|\| ring\)\.appendChild\(el\)/.test(jsCode));
t('wheel handler maps deltaY to horizontal only while overflowing (maxScroll > 0), non-passive, preventDefault',
  /addEventListener\(\s*'wheel'/.test(jsCode) && /!\(maxScroll > 0\)/.test(jsCode) && /track\.scrollLeft \+= dy/.test(jsCode) && /preventDefault\(\)/.test(jsCode) && /passive:\s*false/.test(jsCode));
t('keyboard focus scrolls the focused tile into view', /addEventListener\('focus'[\s\S]{0,300}scrollIntoView\(/.test(jsCode));
t('a drag by ANY pointer type (mouse, touch, pen; start not gated on s.mouse) scrolls the track and never clicks (lastDrag guard)',
  !/s\.mouse\s*&&/.test(jsCode) && /!s\.moved && track && dist >= TAP_PX && maxScroll > 0/.test(jsCode) && /lastDrag/.test(jsCode) && /track\.scrollLeft = s\.scroll - dx/.test(jsCode));
t('dots element has an aria-label, buttons have aria-labels, click scrolls to the tile', /className\s*=\s*'zg-dots'/.test(jsCode) && /setAttribute\('aria-label',\s*'Scroll the apps list'\)/.test(jsCode) && /setAttribute\('aria-label',\s*'Show page '/.test(jsCode) && /track\.scrollTo\(/.test(jsCode));
t("reduced motion: dot jump uses behavior 'auto' (no smooth animation)", /behavior:\s*reduced\s*\?\s*'auto'\s*:\s*'smooth'/.test(jsCode));
t('fades and dots only while overflowing: zg-more-left / zg-more-right gated on lay.overflow && maxScroll > 0; dots hidden when it fits',
  /const more = lay\.overflow && maxScroll > 0/.test(jsCode) && /toggle\('zg-more-left', more/.test(jsCode) && /toggle\('zg-more-right', more/.test(jsCode) && /dotsEl\.hidden = !lay\.overflow/.test(jsCode) && /toggle\('zg-scrollable', lay\.overflow\)/.test(jsCode));
t('active dot updates on scroll (scroll listener -> updateScrollState)', /track\.addEventListener\('scroll', updateScrollState/.test(jsCode));

// CSS
const rule = (sel) => { const re = new RegExp('(?:^|[}\\s])' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'g'); let o = '', m; while ((m = re.exec(css))) o += m[1]; return o; };
const track = rule('.zg-track');
t('CSS .zg-track has scroll-snap-type x (mandatory / proximity)', /scroll-snap-type\s*:\s*x\s+(mandatory|proximity)/.test(track));
t('CSS .zg-track hides the scrollbar (scrollbar-width none + ::-webkit-scrollbar display none)', /scrollbar-width\s*:\s*none/.test(track) && /::-webkit-scrollbar\s*\{[^}]*display\s*:\s*none/.test(css));
t('CSS .zg-track overscroll-behavior-x contain + touch-action pan-x', /overscroll-behavior-x\s*:\s*contain/.test(track) && /touch-action\s*:\s*pan-x/.test(track));
t('CSS overflow-x auto/scroll on the row only when .zg-scrollable', /\.zg-ring\.zg-scrollable\s+\.zg-track\s*\{[^}]*overflow-x\s*:\s*(auto|scroll)/.test(css) && /overflow-x\s*:\s*hidden/.test(track));
t('CSS scroll-snap-align start on tiles (when scrollable) and tiles use touch-action pan-x then', /\.zg-ring\.zg-scrollable\s+\.zg-tile\s*\{[^}]*scroll-snap-align\s*:\s*start/.test(css) && /\.zg-ring\.zg-scrollable\s+\.zg-tile\s*\{[^}]*touch-action\s*:\s*pan-x/.test(css));
t('CSS mask-image fade classes .zg-more-right / .zg-more-left (and both) live on the NON-scrolling .zg-trackwrap, never on the scroller .zg-track',
  /\.zg-trackwrap\.zg-more-right\s*\{[^}]*mask-image\s*:\s*linear-gradient/.test(css) && /\.zg-trackwrap\.zg-more-left\s*\{[^}]*mask-image\s*:\s*linear-gradient/.test(css) && /\.zg-trackwrap\.zg-more-left\.zg-more-right\s*\{[^}]*mask-image/.test(css) && !/mask-image/.test(track) && !/\.zg-track\.zg-more/.test(css));
{ // pass 4 bug 1: tiles vanished mid-scroll (both-sides mask on the scroller)
  const wrap = rule('.zg-trackwrap');
  t('pass4: .zg-trackwrap has explicit mask-size 100% 100% + mask-repeat no-repeat', /mask-size\s*:\s*100%\s+100%/.test(wrap) && /mask-repeat\s*:\s*no-repeat/.test(wrap));
  t('pass4: track fills the wrapper (height 100%), wrapper is pointer-events none', /height\s*:\s*100%/.test(track) && /pointer-events\s*:\s*none/.test(wrap));
  const both = css.match(/\.zg-trackwrap\.zg-more-left\.zg-more-right\s*\{[^}]*?(?<!-webkit-)mask-image\s*:\s*linear-gradient\(([^;]*)\)\s*;/);
  let okBoth = false;
  if (both) { // stops: opaque in the middle (alpha 1 stop exists, ends >= 0.2 so tiles never fully hidden), positions ascending, 26px edges
    const stops = both[1].replace(/^to right,\s*/, '').split(/,\s*(?![^()]*\))/);
    okBoth = stops.length === 4 && /#000/.test(stops[1]) && /#000/.test(stops[2]) && /rgba\(0,\s*0,\s*0,\s*0?\.(2|25|3|4|5)\)/.test(stops[0]) && /rgba\(0,\s*0,\s*0,\s*0?\.(2|25|3|4|5)\)/.test(stops[3]);
  }
  t('pass4: both-sides fade is a valid 4-stop gradient with an opaque middle and non-zero alpha ends', okBoth);
  t('pass4: harness.js puts the fade classes on trackWrap (not the scroller) and appends track inside it',
    /trackWrap\.classList\.toggle\('zg-more-left'/.test(jsCode) && /trackWrap\.classList\.toggle\('zg-more-right'/.test(jsCode) && !/\btrack\.classList\.toggle\('zg-more/.test(jsCode) && /trackWrap\.appendChild\(track\)/.test(jsCode) && /trackWrap\.style\.height/.test(jsCode));
}
{ // pass 4 bug 2: dots overlapped Explore
  t('pass4: apps-row.js exports dotsPlacement; harness.js uses it for the dots top',
    !!(M && typeof M.dotsPlacement === 'function') && /dotsPlacement\(/.test(jsCode) && /dotsEl\.style\.top\s*=\s*dotsPlacement/.test(jsCode) && !/rowY \+ sizeH \+ Math\.max\(0, oy\) \+ 14/.test(jsCode));
  if (M && M.dotsPlacement) {
    const H = M.DOT_H, C = 4;
    // Phone layouts mirroring harness.js: pad 136 portrait, tile bottom = vh - sb - 136 + oy, explore top = vh - 79 (measured 773 at 852)
    for (const [vw, vh] of [[360, 780], [393, 852], [430, 932], [320, 568]]) {
      for (const oy of [0, 42]) {
        for (const sc of [1, 1.16]) {
          const size = refSize(vw), rowY = Math.max(0, vh - 136 - size);
          const tBottom = rowY + size + oy, tTop = tBottom - size * sc, exTop = vh - 79;
          const p = M.dotsPlacement({ tilesTop: tTop, tilesBottom: tBottom, exploreTop: exTop });
          const dTop = p.y, dBot = p.y + H;
          const clear = p.where === 'gap' ? (dTop >= tBottom + C && dBot <= exTop - C) : (dBot <= tTop - C);
          t(`dots ${vw}x${vh} tiles.y ${oy} sc ${sc}: ${p.where} y ${dTop.toFixed(0)}..${dBot.toFixed(0)}, no overlap with tiles (${tTop.toFixed(0)}..${tBottom.toFixed(0)}) / Explore (top ${exTop}), >= ${C}px clear`,
            clear && (dBot <= exTop - C));
        }
      }
    }
    const g = M.dotsPlacement({ tilesTop: 100, tilesBottom: 200, exploreTop: 300 });
    t('dotsPlacement: roomy gap -> centred in the gap', g.where === 'gap' && g.y === 238);
    const s = M.dotsPlacement({ tilesTop: 656, tilesBottom: 758, exploreTop: 773 });
    t('dotsPlacement: the measured 15 px gap (758..773) is too small -> dots above the tiles (y 628..652)', s.where === 'above' && s.y === 628);
    t('dotsPlacement: unknown Explore -> above the tiles', M.dotsPlacement({ tilesTop: 656, tilesBottom: 758, exploreTop: NaN }).where === 'above');
  }
}
t('CSS dots: .zg-dots, .zg-dot (>= 24 px hit area), active .zg-dot-on, hidden attribute respected', /\.zg-dots\s*\{/.test(css) && /\.zg-dot\s*\{[^}]*width\s*:\s*24px[^}]*height\s*:\s*24px/.test(css) && /\.zg-dot\.zg-dot-on/.test(css) && /\.zg-dots\[hidden\]\s*\{[^}]*display\s*:\s*none/.test(css));
t('CSS reduced motion: no dot transition, scroll-behavior auto', /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[^@]*\.zg-dot::before\s*\{[^}]*transition\s*:\s*none/.test(css) && /scroll-behavior\s*:\s*auto/.test(css));
t('CSS: tile look untouched (white glass, 1px #fff border, radius 22%, glimmer ::after, no scroll-behavior smooth)', /\.zg-tile\s*\{[^}]*border\s*:\s*1px solid #fff/.test(css) && /\.zg-tile\s*\{[^}]*border-radius\s*:\s*22%/.test(css) && /zg-glimmer/.test(css) && !/scroll-behavior\s*:\s*smooth/.test(css));

console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exit(fails ? 1 : 0);
