// t697u MEASUREMENT CHANGE (Blake t697u/t698u, 5:31 PM ET Dec 2 2026): closing line 'The source material.' -> 'A truly unique data set, and ever growing.' Only that last-line pin moves unless the longer line wraps and a fit/spacing row legitimately moves (recorded below if so). Heading and the other three lines otherwise unchanged. Fail-before on 2e8ae85: module-system-notes/build-t640u/t619u-zp-copy-mc-before.log; pass-after: t619u-zp-copy-mc-after.log.
// t619u-zp-one-screen (Blake ask t619u, pt619u Nov 30 2026 5:03 PM ET: "Put Zuniga philosophy on the notebook. And size it so
// it looks right. This will free up space on the bottom. We want everything readable with no scrolling. ... Then a button that
// says apply for access.") Preview branch only.
// Protects: the Zuniga Philosophy page fits ONE screen with no vertical scroll on 390x844, 375x667, 1440x900, 1280x800:
//   from the pure zuniga-philosophy/zp-fit.js fitLayout({w,h}) the page uses to set its CSS vars (word wrap estimated with the
//   real Zuniga Mission advances read from assets/fonts/ZunigaMission-Regular-v3.woff2 and a conservative 0.5 em/char for
//   Times New Roman): totalH <= h, button bottom <= h, pad hero >= 38% of h, copy lines >= 15 px (375x667) / >= 17 px
//   elsewhere; from padFit() (the same camera fit zp-landing.js uses): the ZUNIGA and PHILOSOPHY cap heights printed on the
//   pad are >= 14 px on phones / >= 20 px on desktop. Source asserts: exact 4 copy strings in order (U+2019 apostrophes,
//   "2521" without comma), heading .zp-copy-title + 3 .zp-copy-line; <button type="button" class="zp-apply">Apply for
//   Access</button> with no href / onclick / form / mailto / disabled and no JS handler; the glass pill look; no
//   overflow:hidden on html / body; 100svh flex column with the hero flex 1 / min-height 0; the separate 3D title is gone
//   (no TextGeometry / FontLoader / TITLE_SUB / buildTitle in zp-landing.js + zp-scene.js) and the title is drawn into the
//   pad's page CanvasTexture in Zuniga Mission only after document.fonts.load; the CSS fallback prints the title on the CSS pad.
// t621u (Blake pt621u 5:43 PM ET: "move the words up so there's not so much black space underneath"): tightened, never loosened:
//   text sizes equal the 74550db values; pad bottom -> heading <= 32 px, space under the button <= 32 px, |top - bottom| <= 40 px at all
//   4 viewports (from fitLayout + the pad extent over every idle yaw); main uses 100dvh after 100svh / 100vh; title font = explicit FontFace.
// t640u MEASUREMENT CHANGE (Blake pt640u): (1) copy = heading 'Most Songwriters Are Avid Readers.' + 4 Times New Roman lines (new first
//   line 'Gain access to Blake’s personal book notes.'), so #zp-copy holds 5 elements; (2) pad bottom -> heading gap bound TIGHTENED 34 -> 11 px
//   (measured max 10.1 px at 1440x900 after the copy is pulled up with a negative --zp-copy-top, copyTop -14 / -8 instead of 8 / 2 in the
//   BEFORE table; font sizes, button sizes, line heights, gaps are the 74550db values still); (3) main is 100svh (dvh dropped: dvh is what
//   moved the layout when the iOS toolbar showed / hid; t640u-zp-no-blink.mjs proves the rest). All other assertions unchanged.
//   Evidence: checks/logs/t619u-zp-one-screen-t640u-before.log (HEAD ebea31b root in a git-show HEAD ebea31b copy (kept outside the repo in zp-landing-notes/scratch-t640u/t640u-before-root)) FAIL / -t640u-after.log PASS.
// t727u + t728u MEASUREMENT CHANGE (pay-test; Blake t727u: only titles in the Mission font, the rest Times; t728u: the cover STAYS BLACK).
//   The .zp-apply pill is the same glass pill read from the DARK token set (var(--zp-pill-bg), var(--zp-pill-border), ink-strong text; the
//   tokens are asserted equal to the old literals) with the Times body font (var(--zp-font-body)), not Zuniga Mission. Radius / min-height /
//   visibility pins unchanged. Every other row unchanged. Fail-before (8daf673) / pass-after logs: module-system-notes/build-t640u/zp-light-pay-notes/.
// Optional root: argv[2] or $CHECK_ROOT, else the repo root (parent of checks/).
// Runs: Node (no browser). Runtime < 1 s. Exits nonzero on fail.
// Evidence t621u: before (HEAD 74550db files in checks/logs/t621u-before-root): checks/logs/t619u-zp-one-screen-t621u-before.log -> FAIL;
//           after: checks/logs/t619u-zp-one-screen-t621u-after.log -> PASS.
// Evidence: before (HEAD 1398c33 files in checks/logs/t619u-before-root): checks/logs/t619u-zp-one-screen-before.log -> FAIL
//           after  (preview-zp-landing worktree):                         checks/logs/t619u-zp-one-screen-after.log  -> PASS
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const checksDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(checksDir, '..'));
const ZP = 'zuniga-philosophy';
// the font always comes from this checkout (a before-root may only hold the zuniga-philosophy files)
const WOFF2 = fs.existsSync(path.join(root, 'assets/fonts/ZunigaMission-Regular-v3.woff2'))
  ? path.join(root, 'assets/fonts/ZunigaMission-Regular-v3.woff2') : path.join(checksDir, '..', 'assets/fonts/ZunigaMission-Regular-v3.woff2');

let fails = 0;
const t = (name, ok, extra = '') => {
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
};
const rd = (rel) => { try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch { return ''; } };
const imp = async (rel) => { try { return await import(pathToFileURL(path.join(root, rel)).href); } catch (e) { return { __err: e }; } };
const stripJs = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
const stripCss = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

// ---------------- Zuniga Mission metrics straight from the woff2 (hmtx advances + cmap + OS/2 cap height) ----------------
const TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];
function woff2Font(file) {
  const b = fs.readFileSync(file);
  if (b.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a woff2');
  const n = b.readUInt16BE(12);
  let o = 48;
  const dir = [];
  const b128 = () => { let v = 0; for (let i = 0; i < 5; i++) { const c = b[o++]; v = v * 128 + (c & 127); if (!(c & 128)) return v; } throw new Error('bad UIntBase128'); };
  for (let i = 0; i < n; i++) {
    const fl = b[o++];
    let tag;
    if ((fl & 63) === 63) { tag = b.toString('latin1', o, o + 4); o += 4; } else tag = TAGS[fl & 63];
    const orig = b128(), tv = fl >> 6;
    const transformed = tag === 'glyf' || tag === 'loca' ? tv === 0 : tv !== 0;
    dir.push({ tag, transformed, len: transformed ? b128() : orig });
  }
  const data = zlib.brotliDecompressSync(b.subarray(o, o + b.readUInt32BE(20)));
  const T = {};
  let p = 0;
  for (const d of dir) { T[d.tag] = { ...d, buf: data.subarray(p, p + d.len) }; p += d.len; }
  const upem = T.head.buf.readUInt16BE(18), nh = T.hhea.buf.readUInt16BE(34);
  const adv = [];
  for (let i = 0; i < nh; i++) adv.push(T.hmtx.transformed ? T.hmtx.buf.readUInt16BE(1 + i * 2) : T.hmtx.buf.readUInt16BE(i * 4));
  const cm = T.cmap.buf, map = new Map();
  for (let i = 0; i < cm.readUInt16BE(2); i++) {
    const off = cm.readUInt32BE(4 + i * 8 + 4), fmt = cm.readUInt16BE(off);
    if (fmt === 4) {
      const segX2 = cm.readUInt16BE(off + 6), ends = off + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ros = deltas + segX2;
      for (let s = 0; s < segX2 / 2; s++) {
        const e = cm.readUInt16BE(ends + s * 2), st = cm.readUInt16BE(starts + s * 2), dl = cm.readInt16BE(deltas + s * 2), ro = cm.readUInt16BE(ros + s * 2);
        for (let c = st; c <= e && c !== 0xffff; c++) {
          let g;
          if (!ro) g = (c + dl) & 0xffff;
          else { const gi = cm.readUInt16BE(ros + s * 2 + ro + (c - st) * 2); g = gi ? (gi + dl) & 0xffff : 0; }
          if (!map.has(c)) map.set(c, g);
        }
      }
    } else if (fmt === 12) {
      for (let j = 0; j < cm.readUInt32BE(off + 12); j++) {
        const a = cm.readUInt32BE(off + 16 + j * 12), z = cm.readUInt32BE(off + 20 + j * 12), g0 = cm.readUInt32BE(off + 24 + j * 12);
        for (let c = a; c <= z; c++) if (!map.has(c)) map.set(c, g0 + c - a);
      }
    }
  }
  const os2 = T['OS/2'];
  const capEm = os2 && os2.buf.readUInt16BE(0) >= 2 ? os2.buf.readInt16BE(88) / upem : null;
  return { upem, capEm, map, advance: (ch) => { const g = map.get(ch.codePointAt(0)); return g ? adv[Math.min(g, nh - 1)] / upem : null; } };
}
let F = null;
try { F = woff2Font(WOFF2); } catch (e) { console.log('woff2 parse error: ' + e.message); }
t('Zuniga Mission woff2 parsed (advances match the t473u table: Z 452, I 289, M 583 / 1000)', !!F && F.upem === 1000 && F.advance('Z') === 0.452 && F.advance('I') === 0.289 && F.advance('M') === 0.583,
  F ? `upem ${F.upem}, Z ${F.advance('Z')}` : 'no font');
// cap height: OS/2 sCapHeight, else the shared typeface json's Z outline top (same TTF)
let capEm = F && F.capEm > 0.4 ? F.capEm : null;
if (!capEm) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(checksDir, '..', 'assets/fonts/zuniga-mission-v3.typeface.json'), 'utf8'));
    const nums = j.glyphs.Z.o.trim().split(/\s+/).filter((x) => !/[a-z]/i.test(x)).map(Number);
    capEm = Math.max(...nums.filter((_, i) => i % 2 === 1)) / j.resolution;
  } catch { capEm = null; }
}
t('Zuniga Mission cap height known (0.55-0.85 em)', capEm > 0.55 && capEm < 0.85, String(capEm));
const missingCh = new Set();
const zunEm = (s) => [...s].reduce((n, c) => { const a = F && F.advance(c); if (a == null) { missingCh.add(c); return n + 0.7; } return n + a; }, 0);
const timesEm = (s) => s.length * 0.5; // conservative Times New Roman average (Blake brief)

// ---------------- 1. one screen at the 4 viewports, from the layout function the page uses ----------------
const FIT0 = await imp(ZP + '/zp-fit.js');
const CS = await imp('checks/t640u-zp-fit-checkside.mjs'); // t640u: padFit / padTitleSizes live check-side (same maths, on the shipped fit)
const FIT = FIT0.__err || CS.__err ? (FIT0.__err ? FIT0 : CS) : { ...FIT0, padFit: CS.padFit, padTitleSizes: CS.padTitleSizes };
t('zuniga-philosophy/zp-fit.js imports in Node and exports fitLayout / layoutVars / padFit / PAD_TITLE', !FIT.__err && typeof FIT.fitLayout === 'function' && typeof FIT.layoutVars === 'function' && typeof FIT.padFit === 'function' && !!FIT.PAD_TITLE,
  FIT.__err ? String(FIT.__err.message || FIT.__err).slice(0, 120) : '');
const VIEWPORTS = [
  { name: 'phone 390x844', w: 390, h: 844, phone: true, minCopy: 17 },
  { name: 'phone 375x667', w: 375, h: 667, phone: true, minCopy: 15 },
  { name: 'desktop 1440x900', w: 1440, h: 900, phone: false, minCopy: 17 },
  { name: 'desktop 1280x800', w: 1280, h: 800, phone: false, minCopy: 17 },
];

// t621u: tightened. Spacing in page px from the same pure maths the page uses (the pad's idle-spin extent over every yaw).
// GAP_MAX = measured after-run max + ~1 px (t621u: 32.7 px at 1440x900; t640u: 10.1 px); the earlier versions are far above it.
const GAP_MAX = 11; // t640u: was 34 (t621u); measured max 10.1 px at 1440x900 (+ ~1 px)
const BEFORE = {
  'phone 390x844': { copyFont: 19.5, titleFont: 24.18, buttonFont: 18.52, buttonH: 48, lineH: 1.32, lineGap: 7.8, titleGap: 13.65, copyTop: -14, buttonGap: 20 },
  'phone 375x667': { copyFont: 15.67, titleFont: 23.25, buttonFont: 16, buttonH: 44, lineH: 1.22, lineGap: 3.45, titleGap: 7.05, copyTop: -8, buttonGap: 12 },
  'desktop 1440x900': { copyFont: 21, titleFont: 36, buttonFont: 19, buttonH: 49, lineH: 1.32, lineGap: 8.4, titleGap: 14.7, copyTop: -14, buttonGap: 20 },
  'desktop 1280x800': { copyFont: 18.8, titleFont: 32, buttonFont: 17.86, buttonH: 46, lineH: 1.32, lineGap: 7.52, titleGap: 13.16, copyTop: -14, buttonGap: 20 },
};
function spacing(v, L) {
  const k = FIT.PAD_K, padY = 14 + (11.75 * k) / 2, pts = FIT.padFitPoints(k, padY), aspect = v.w / L.heroH;
  const { target, dist } = FIT.fitDistance(pts, aspect), cam = FIT.makeCamera(target, dist, aspect);
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) { const q = cam.project(p); lo = Math.min(lo, q.y); hi = Math.max(hi, q.y); }
  const top = ((1 - hi) / 2) * L.heroH, belowPad = ((lo + 1) / 2) * L.heroH;
  return { top, gap: belowPad + L.copyTop, bottom: v.h - L.buttonBottom };
}
if (!FIT.__err && typeof FIT.fitLayout === 'function' && typeof FIT.padFit === 'function') {
  for (const v of VIEWPORTS) {
    const L = FIT.fitLayout({ w: v.w, h: v.h }, { zuniga: zunEm, times: timesEm });
    const P = FIT.padFit({ heroW: v.w, heroH: L.heroH }, { mainEm: zunEm(FIT.PAD_TITLE.main), subEm: zunEm(FIT.PAD_TITLE.sub), capEm });
    const capMin = v.phone ? 14 : 20;
    console.log(`     ${v.name}: hero ${L.heroH}px, copy ${L.copyH}px (title ${L.titleLines} line(s) @ ${L.titleFont}px, lines ${L.lineLines.join('+')} @ ${L.copyFont}px), button ${L.buttonH}px, total ${L.totalH}px; pad page ${P.pageW.toFixed(0)}x${P.pageH.toFixed(0)}px, caps ZUNIGA ${P.mainCapPx.toFixed(1)}px / PHILOSOPHY ${P.subCapPx.toFixed(1)}px`);
    // t621u: tightened. Text sizes = the 74550db values; pad close above the copy; modest balanced space top / bottom.
    const B = BEFORE[v.name], eq = Object.keys(B).every((k) => L[k] === B[k]);
    t(`${v.name}: text sizes unchanged from 74550db (copy ${B.copyFont}, heading ${B.titleFont}, button ${B.buttonFont} / ${B.buttonH}px, lineH ${B.lineH})`, eq, eq ? '' : JSON.stringify(Object.fromEntries(Object.keys(B).map((k) => [k, L[k]]))));
    const S = spacing(v, L);
    console.log(`     ${v.name}: t621u spacing: above pad ${S.top.toFixed(0)} px, pad bottom -> heading ${S.gap.toFixed(0)} px, below button ${S.bottom.toFixed(0)} px, |top - bottom| ${Math.abs(S.top - S.bottom).toFixed(0)} px`);
    t(`${v.name}: t621u pad bottom -> heading gap ${S.gap.toFixed(1)} px <= ${GAP_MAX}`, S.gap <= GAP_MAX);
    t(`${v.name}: t621u space below the Apply button ${S.bottom.toFixed(1)} px <= 32`, S.bottom <= 32);
    t(`${v.name}: t621u balanced: top space ${S.top.toFixed(1)} vs bottom ${S.bottom.toFixed(1)}, |diff| <= 40`, Math.abs(S.top - S.bottom) <= 40);
    t(`${v.name}: everything fits (totalH ${L.totalH} <= ${v.h}), no vertical scroll`, L.totalH <= v.h);
    t(`${v.name}: Apply button fully visible (bottom ${L.buttonBottom} <= ${v.h}, height ${L.buttonH} >= 44)`, L.buttonBottom <= v.h && L.buttonH >= 44);
    t(`${v.name}: pad hero >= 38% of the height (${L.heroH} px = ${(100 * L.heroH / v.h).toFixed(1)}%)`, L.heroH >= 0.38 * v.h);
    t(`${v.name}: copy lines >= ${v.minCopy} px (${L.copyFont}), heading >= copy`, L.copyFont >= v.minCopy && L.titleFont >= L.copyFont);
    t(`${v.name}: Apply label >= 16 px (${L.buttonFont})`, L.buttonFont >= 16);
    t(`${v.name}: ZUNIGA cap height on the pad >= ${capMin} px (${P.mainCapPx.toFixed(1)})`, P.mainCapPx >= capMin);
    t(`${v.name}: PHILOSOPHY cap height on the pad >= ${capMin} px (${P.subCapPx.toFixed(1)})`, P.subCapPx >= capMin);
    t(`${v.name}: printed title sits below the binding and above the page middle`, P.titleTopIn > 0.9 + 0.1 && P.subBaselineIn < 11.75 / 2);
  }
  // the v3 woff2 has no U+2019 glyph: the browser draws that one character from the next family in the stack; it is
  // measured here at a conservative 0.7 em. Anything else missing is a fail.
  const otherMissing = [...missingCh].filter((c) => c !== '’');
  const punct = [...'’\'":,.!?-'].map((c) => c + (F && F.advance(c) != null ? '' : '(none)')).join(' ');
  t('every heading / pad-title character except U+2019 has a Zuniga Mission advance in the woff2', otherMissing.length === 0, `missing: ${[...missingCh].join(' ') || 'none'}; punctuation coverage: ${punct}`);
  const z = FIT.padTitleSizes(zunEm('ZUNIGA'), zunEm('PHILOSOPHY'));
  t('ZUNIGA spans 70-80% of the page width; PHILOSOPHY is proportionally smaller', FIT.PAD_TITLE.mainWidthFrac >= 0.7 && FIT.PAD_TITLE.mainWidthFrac <= 0.8 && z.subIn < z.mainIn && z.subW < z.mainW && z.subW > 0.4 * z.mainW,
    `ZUNIGA ${(100 * z.mainW / 8.5).toFixed(0)}%, PHILOSOPHY ${(100 * z.subW / 8.5).toFixed(0)}% of 8.5 in`);
  t('ink is dark brown-black and slightly transparent (rules show through)', /^#2[0-9a-f]2[0-9a-f]1[0-9a-f]$/i.test(FIT.PAD_TITLE.ink) && FIT.PAD_TITLE.inkAlpha >= 0.75 && FIT.PAD_TITLE.inkAlpha < 1);
  const vars = FIT.layoutVars(FIT.fitLayout({ w: 375, h: 667 }));
  t('layoutVars covers copy / heading / gaps / button sizes', ['--zp-copy-fs', '--zp-title-fs', '--zp-line-gap', '--zp-line-lh', '--zp-btn-h', '--zp-btn-fs'].every((k) => k in vars));
}

// ---------------- 2. page source ----------------
const page = rd(ZP + '/index.html');
const css = stripCss(rd(ZP + '/zp-landing.css'));
const landRaw = rd(ZP + '/zp-landing.js'), land = stripJs(landRaw);
const scene = stripJs(rd(ZP + '/zp-scene.js'));
const fontSrc = stripJs(rd(ZP + '/zp-font.js'));
const EXPECT = [
  ['h2', 'zp-copy-title', 'Most Songwriters Are Avid Readers.'],
  ['p', 'zp-copy-line', 'Gain access to Blake’s personal book notes.'],
  ['p', 'zp-copy-line', '2521 highlights from almost 40 books.'],
  ['p', 'zp-copy-line', 'Philosophy, biographies, and autobiographies of the musicians and philosophers who inspire Blake’s music.'],
  ['p', 'zp-copy-line', 'A truly unique data set, and ever growing.'],
];
const copy = /<section id="zp-copy"[^>]*>([\s\S]*?)<\/section>/.exec(page);
const kids = copy ? [...copy[1].matchAll(/<(\w+)\b([^>]*)>([^<]*)<\/\1>/g)] : [];
t('#zp-copy holds exactly the 5 copy elements (heading + 4 lines), nothing else', kids.length === 5 && copy[1].replace(/<(\w+)\b[^>]*>[^<]*<\/\1>/g, '').trim() === '', 'elements=' + kids.length);
EXPECT.forEach(([tag, cls, text], i) => {
  const k = kids[i];
  t(`copy ${i + 1}: <${tag} class="${cls}"> is exactly ${JSON.stringify(text)}`, !!k && k[1] === tag && new RegExp(`class="${cls}"`).test(k[2]) && k[3] === text, JSON.stringify(k && k[3]));
});
t('apostrophes are U+2019 (no straight \' or &rsquo; in the copy), "2521" has no comma', !!copy && !/'|&rsquo;|&#8217;/.test(copy[1]) && (copy[1].match(/’/g) || []).length === 2 && /\b2521\b/.test(copy[1]) && !/2,521/.test(page));
if (!FIT.__err && FIT.COPY_TITLE) t('zp-fit.js measures the same strings the page shows', FIT.COPY_TITLE === EXPECT[0][2] && JSON.stringify(FIT.COPY_LINES) === JSON.stringify(EXPECT.slice(1).map((e) => e[2])));
const btns = [...page.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
const btn = btns.find((m) => /class="zp-apply"/.test(m[1]));
t('exactly one <button type="button" class="zp-apply">Apply for Access</button>', btns.length === 1 && !!btn && /^\s*type="button"\s+class="zp-apply"\s*$/.test(btn[1]) && btn[2] === 'Apply for Access', btn ? btn[0] : 'missing');
t('button sits after #zp-copy in <main>', /<\/section>\s*<button type="button" class="zp-apply">/.test(page));
t('Apply does nothing: no href / onclick / form / formaction / mailto / disabled / link around it', !!btn && !/href|onclick|form|disabled|mailto/i.test(btn[1]) && !/<form\b|<a\b|mailto:/i.test(page));
const zpJs = fs.existsSync(path.join(root, ZP)) ? fs.readdirSync(path.join(root, ZP)).filter((f) => /\.js$/.test(f)).map((f) => stripJs(rd(ZP + '/' + f))).join('\n') : '';
t('no JS touches the button (no zp-apply / button query, no onclick, no click handler)', zpJs.length > 0 && !/zp-apply|querySelector(All)?\(\s*['"][^'"]*button|getElementsByTagName\(\s*['"]button|\.onclick|addEventListener\(\s*['"]click/.test(zpJs));
const rule = (sel) => { const m = new RegExp(`(^|\\})\\s*${sel.replace(/[.#]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css); return m ? m[2] : ''; };
const ap = rule('.zp-apply');
// t727u MC (tight; Blake t727u: buttons are Times, not the Mission font; t728u: the cover stays black): the Apply pill is the SAME glass
// pill read from the DARK landing tokens (var(--zp-pill-bg), 1px var(--zp-pill-border), var(--zp-ink-strong) text) and those tokens must
// still be the old values (rgba(14,14,18,.58), rgba(255,255,255,.3), #ffffff: the look is unchanged); the font is var(--zp-font-body)
// (Times), never Mission. 999px radius, min-height 44px, visible: unchanged.
const THm = await imp('shared/zp-theme.js');
const thL = !THm.__err ? THm.themeFor('landing') : null;
t('t727u MC: .zp-apply = the dark glass pill from the theme (var(--zp-pill-bg) = rgba(14,14,18,.58), 1px var(--zp-pill-border) = rgba(255,255,255,.3), 999px radius, min-height 44px, var(--zp-font-body) Times, var(--zp-ink-strong) = #ffffff; no Mission)',
  /background:\s*var\(--zp-pill-bg\)/.test(ap) && /border:\s*1px solid var\(--zp-pill-border\)/.test(ap) && /border-radius:\s*999px/.test(ap)
  && /min-height:\s*44px/.test(ap) && /font-family:\s*var\(--zp-font-body\)/.test(ap) && !/Zuniga Mission|--zp-font-title/.test(ap) && /color:\s*var\(--zp-ink-strong\)/.test(ap) && !/display:\s*none|visibility:\s*hidden|opacity:\s*0\s*;/.test(ap)
  && !!thL && /^rgba\(14,\s*14,\s*18,\s*0?\.58\)$/.test(thL.mix.pillBg) && /^rgba\(255,\s*255,\s*255,\s*0?\.3\)$/.test(thL.mix.pillBorder) && thL.color.inkStrong === '#ffffff' && THm.ZP_THEME.font.body === "'Times New Roman', Times, serif",
  ap.replace(/\s+/g, ' ').trim().slice(0, 100));
const htmlBody = [...css.matchAll(/(?<=^|\})()\s*([^{}]+)\{([^}]*)\}/g)].filter((m) => m[2].split(',').some((s) => /^\s*(html|body)\s*$/.test(s)));
t('no overflow:hidden / clip on html or body (content must really fit)', htmlBody.length > 0 && htmlBody.every((m) => !/overflow(-y)?\s*:\s*(hidden|clip)/.test(m[3])));
const mainR = rule('main');
t('main = 100svh (100vh fallback first; no dvh: t640u) flex column', /height:\s*100vh/.test(mainR) && /height:\s*100svh/.test(mainR) && !/dvh/.test(mainR) && mainR.indexOf('100vh') < mainR.indexOf('100svh') && /display:\s*flex/.test(mainR) && /flex-direction:\s*column/.test(mainR), mainR.replace(/\s+/g, ' ').trim().slice(0, 120)); // t640u MEASUREMENT CHANGE: dvh removed on purpose (was the t621u tightening); svh is stable while the iOS toolbar moves
const heroR = rule('#zp-hero');
t('#zp-hero takes the remaining height (flex 1, min-height 0), no fixed height', /flex:\s*1 1 0/.test(heroR) && /min-height:\s*0/.test(heroR) && !/(^|;)\s*height:/.test(heroR));
t('copy / button sizes come from the fitLayout CSS vars with clamp() vh/vw defaults', /font-size:\s*var\(--zp-copy-fs,\s*clamp\(/.test(rule('.zp-copy-line')) && /font-size:\s*var\(--zp-title-fs,\s*clamp\(/.test(rule('.zp-copy-title')) && /min-height:\s*var\(--zp-btn-h/.test(css + ap));
t('zp-landing.js applies fitLayout -> layoutVars on <html> at load and on resize', /import \{[^}]*fitLayout[^}]*\} from '\.\/zp-fit\.js'/.test(land) && /layoutVars\(fitLayout\(/.test(land) && /documentElement\.style\.setProperty/.test(land) && /addEventListener\('resize', applyLayout/.test(land));
t('camera uses the pure padFit maths (fitDistance on padFitPoints) for the hero size it gets', /fitDistance\(fitPts, /.test(land) && /padFitPoints\(k, padY\)/.test(land) && /hero\.clientHeight/.test(land) && !/hero\.style\.height\s*=/.test(land));

// ---------------- 3. title on the pad, no separate 3D title ----------------
t('separate 3D title removed (no TextGeometry / FontLoader / buildTitle / TITLE_SUB / title.mesh / titleBlob)', land.length > 0 && !/TextGeometry|FontLoader|buildTitle|TITLE_SUB|title\.mesh|titleBlob|typeface\.json/.test(land) && !/TextGeometry|buildTitle/.test(scene));
t('index.html no longer preloads the typeface json or the TextGeometry / FontLoader addons', !/typeface\.json|TextGeometry|FontLoader/.test(page));
t('title drawn into the pad page CanvasTexture: drawPadTitle(g, ...) (zp-font.js) via printPadTitle, then paperTex.needsUpdate (t621u)', /function drawPadTitle\(/.test(fontSrc) && /printPadTitle\(\s*padFont,\s*pad\.g, /.test(land) && /pad\.paperTex\.needsUpdate = true/.test(land));
const dpt = (() => { const a = fontSrc.indexOf('function drawPadTitle('); if (a < 0) return ''; let i = fontSrc.indexOf('{', a), d = 0; for (; i < fontSrc.length; i++) { if (fontSrc[i] === '{') d++; else if (fontSrc[i] === '}' && --d === 0) break; } return fontSrc.slice(a, i + 1); })();
t('drawPadTitle uses PAD_TITLE.family (the registered Mission FontFace family) and refuses to draw unless the FontFace is loaded (t621u; no document.fonts.check)', /const T = PAD_TITLE/.test(dpt) && /T\.family/.test(dpt) && /face\.status !== 'loaded'\) return false/.test(dpt) && !/fonts\.check\(/.test(dpt) && FIT.PAD_TITLE && /ZP Mission Pad/.test(FIT.PAD_TITLE.family));
// t640u step 12 MEASUREMENT CHANGE (tight): zp-font.js loadPadFont is a thin caller of shared/assets.js loadFont, so the FontFace /
// face.load / fonts.add text is read from loadFont (the face path), and zp-font.js must call it (exact args pinned in t621u-pad-title-font)
const loadFontSrc = (() => { const s = stripJs(rd('shared/assets.js')), a = s.indexOf('export function loadFont('); return a < 0 ? '' : s.slice(a); })();
const padViaShared = /import \{ loadFont \} from '\.\.\/shared\/assets\.js'/.test(fontSrc) && /return loadFont\(\{ family: PAD_TITLE\.familyName,[^}]*css: false, format: 'woff2'/.test(fontSrc);
t('woff2 loaded with new FontFace + face.load + document.fonts.add before the title is drawn (draw only from the loaded face; see t621u-pad-title-font)', padViaShared && /new FF\(/.test(loadFontSrc) && /face\.load\(\)/.test(loadFontSrc) && /fonts\.add\(face\)/.test(loadFontSrc) && /ZunigaMission-Regular-v3\.woff2/.test(page) && /loadPadFont\(/.test(land) && (land.match(/printPadTitle\(padFont/g) || []).length === 1);
t('the back of the pad stays plain (title only on the paper face texture)', /\[sideMat, sideMat, topMat, topMat, paperMat, backMat\]/.test(land) && /color: spec\.back\.color/.test(land));
const fb = (() => { const a = land.indexOf('function showFallback('); return a < 0 ? '' : land.slice(a, land.indexOf('\n}\n', a)); })();
t('CSS fallback prints ZUNIGA / PHILOSOPHY on the CSS pad (title inside .zp-pad-css)', /pad\.append\(h1\)/.test(fb) && /<div class="zp-pad-css">\s*<h1 class="zp-title-fallback">/.test(page));

// t640u: the check-side padFit runs on the SHIPPED camera fit (no copy of the fit maths), and the shipped file no longer carries it
const csSrc = stripJs(rd('checks/t640u-zp-fit-checkside.mjs')), fitSrc = stripJs(rd(ZP + '/zp-fit.js'));
t('check-side padFit uses the shipped padFitPoints / fitDistance / makeCamera (imported from zp-fit.js; no local fit maths); zp-fit.js ships no padFit / padTitleSizes',
  !CS.__err && /import \{[^}]*padFitPoints[^}]*fitDistance[^}]*\} from '\.\.\/zuniga-philosophy\/zp-fit\.js'/.test(csSrc) && !/function (fitDistance|padFitPoints|makeCamera|pitchFit)\b|const (fitDistance|padFitPoints|makeCamera) =/.test(csSrc) &&
  CS.fitDistance === FIT.fitDistance && CS.padFitPoints === FIT.padFitPoints && CS.PAD_TITLE === FIT.PAD_TITLE && !/function padFit\b|function padTitleSizes\b/.test(fitSrc));

console.log(fails ? `FAIL t619u-zp-one-screen (${fails})` : 'PASS t619u-zp-one-screen');
process.exit(fails ? 1 : 0);
