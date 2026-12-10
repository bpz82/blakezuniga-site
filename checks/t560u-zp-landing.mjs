// t727u + t728u MEASUREMENT CHANGE (Blake t727u: only titles in the Mission font, the rest Times; t728u: the cover is BLACK again). Every
// font + colour on the page is a var(--zp-*) from shared/zp-theme.js (zp-landing.js installs the dark landing tokens). Rows that move, each
// marked "t727u MC" / "t728u MC" (tight, never looser): the import whitelist gains exactly '../shared/zp-theme.js'; the title font
// (var(--zp-font-title)) only on title selectors, never the .zp-apply pill; the body text is var(--zp-font-body) = 'Times New Roman', Times,
// serif; the hero fades into var(--zp-paper) (#000 in the dark set); the vignette is the theme token. The stage rows are unchanged
// (the home black studio; zp-scene.js and shared/stage.js are at HEAD).
// Fail-before / pass-after logs: .t727u-notes/ (round 2 notes in module-system-notes/build-t640u/).
// t697u MEASUREMENT CHANGE (Blake t697u/t698u, 5:31 PM ET Dec 2 2026): closing line 'The source material.' -> 'A truly unique data set, and ever growing.' Only that last-line pin moves; heading and the other three lines, fonts, size budget, and every non-copy row unchanged. Fail-before on 2e8ae85: module-system-notes/build-t640u/t560u-zp-copy-mc-before.log; pass-after: t560u-zp-copy-mc-after.log.
// t689u MEASUREMENT CHANGE (Blake t689u, 12:31 PM ET Dec 2 2026: "turn down the sensitivity 2 or 3 notches" -- the look-around, not the app row):
// GUITAR_ORBIT sensTouch / sensMouse 0.0048 / 0.0026 -> 0.00288 / 0.00156 (0.6x). Only the sensitivity number pins (and their products) move;
// every sign, dragK 1.2, 0.032 rad/s, delay 3, ease 2, damp 12, pitch -1.35..1.45 and every tolerance are unchanged. Earlier history kept below.
// t640u MEASUREMENT CHANGE (Blake pt640u): (1) copy = heading 'Most Songwriters Are Avid Readers.' + 4 lines (section 10); (2) section 11:
// the pad no longer has its own spin / drag maths in zp-entrance.js (SPIN / spinStep / dragYaw / dampK moved to retired/zp-entrance-spin-t640u.js):
// the same constants + behaviours are asserted on zuniga-philosophy/zp-orbit.js (ZP-scoped mirror of the home's inline orbit; the home is
// UNCHANGED, the shared module is WB-42), and the pad now ORBITS THE CAMERA (yaw + pitch, canvas touch-action none; the page does not scroll)
// instead of rotating the object (yaw only, touch-action pan-y); (3) JS import whitelist gains ./zp-orbit.js (dynamic import: the page survives
// its loss); (3b) round e: the assertions that required the HOME to import motion/orbit.js are removed (home untouched) and replaced by "home
// imports no ZP / motion file"; (4) #zp-copy's top
// margin is now var(--zp-copy-top, 4px) (negative at runtime: the copy is pulled up under the pad). Every other assertion and the 56 KB cap unchanged.
// t640u evidence: checks/logs/t560u-zp-landing-t640u-before.log (HEAD ebea31b root in a git-show HEAD ebea31b copy (kept outside the repo in zp-landing-notes/scratch-t640u/t640u-before-root), FAIL) / -t640u-after.log (PASS).
// t619u MEASUREMENT CHANGE (Blake pt619u: title onto the pad, new copy, Apply button, one screen): replaced, each marked
// "t619u MC" below: the separate 3D title (zp-title.typeface.json glyph / metric / size tests, buildTitle + TextGeometry,
// title material values, TITLE_SCALE, typeface preload + TextGeometry / FontLoader modulepreload + fetch-in-parallel), the
// title-first entrance order (now pad-only from t = 0, same easing / overshoot / reduced-motion bars, plus "no title state"),
// the t582u copy strings + fixed 18-22 px sizes (now the t619u copy + fitLayout vars; minima proven by t619u-zp-one-screen),
// the content-height hero (now flex 1 in a 100svh column, camera fitted by zp-fit.js), Zuniga Mission also allowed on the
// .zp-apply pill (the home pill buttons use it). Everything else and the 56 KB cap are unchanged.
// t619u evidence: checks/logs/t560u-zp-landing-t619u-before.log (HEAD 1398c33 root in checks/logs/t619u-before-root, FAIL) /
// -t619u-after.log (PASS).
// t582u MEASUREMENT CHANGE (Blake chose the final copy, pt580u-pt582u): the t564u copy-option assertions (3 options, plans,
// Join buttons, fact markers, switcher, "Copy goes here" only) are replaced by section 10: #zp-copy = title + 4 exact lines, static.
// t582u evidence: checks/logs/t560u-zp-landing-t582u-before.log (FAIL) / -t582u-after.log (PASS).
// t560u-zp-landing (Blake ask t560u: "a whole new page just like our home page, same background and everything. when you
// click the app: Zuniga with the word Philosophy under it pops up right after (3d ofc) a 3d yellow legal pad all with smooth
// pop ups and fade ins. Make that. And leave room at the bottom so we can add copy." Preview branch only.)
// Protects: the zuniga-philosophy/ landing page exists with the home's three.js version (importmap), the home's stage values
// (black clear colour + background, fog, ACES exposure 1.08, environmentIntensity 1.35, floor glow, radius L * 0.55, same L),
// the home's 3D title build (TextGeometry ZUNIGA + PHILOSOPHY, shared ../assets/fonts typeface, material values), Zuniga Mission
// only on title selectors; the pure entrance timing (title first, pad right after, eased monotone fade, gentle overshoot,
// reduced motion = final pose by 200 ms with no overshoot); padSpec (yellow paper, >= 12 blue rules, red double margin,
// maroon binding); the empty copy slot (#zp-copy data-copy-slot, only "Copy goes here"); no hidden-text CSS; the home app tile
// (widget-ids ACTIVE + widgets.js href 'zuniga-philosophy/'); harness href validation (same-origin page path accepted, '../x',
// '//evil.com', 'javascript:', 'http:' rejected) and same-tab rendering (no target=_blank) while https tiles keep target=_blank.
// Pass 2 (Blake 3:03 PM ET, Nov 29 2026: "only the same background plus the 3D Zuniga Philosophy logo and the 3D yellow legal
// pad ... It has to load quick"): title font = zuniga-philosophy/zp-title.typeface.json with every ZUNIGA + PHILOSOPHY glyph,
// glyphs + metrics identical to the shared json where they overlap (Z included); no Home link, no chrome.css, no home-module
// imports; JS imports whitelisted to zp-*.js + three + TextGeometry + FontLoader (no post-processing); page files < 45 KB;
// preload title json + woff2, modulepreload three + both addons; pixel ratio caps 2 / 1.5; grain + vignette = CSS overlay;
// performance marks zp-scene-ready / zp-entrance-done + <html data-zp-ready / data-zp-done>.
// Pass 7 (t564u, Blake pt564u: "Before we launch we need to make the copy for the bottom"): three preview copy options in
// zuniga-philosophy/copy-options.json rendered by zp-copy.js only with ?copy=1|2|3 (static #zp-copy stays "Copy goes here");
// plans $25/week, $150/month, $1,000 lifetime with disabled placeholder Join buttons (no links, no payment code); every number
// sits inside a {{fact:}} marker (public-facts bylaw: Blake reads back); no "David"; size budget 45 -> 52 KB (measured change).
// t564u evidence: checks/logs/t560u-zp-landing-t564u-before.log (FAIL) / -t564u-after.log (PASS).
// Optional root: argv[2] or $CHECK_ROOT, else the repo root (parent of checks/).
// Runs: Node (no browser). Runtime < 1 s. Exits nonzero on fail.
// Evidence (new check: FAIL before, PASS after):
//   before (pristine origin/main 8bfcc9f): checks/logs/t560u-zp-landing-before.log -> FAIL (exit 1)
//   after  (preview-zp-landing worktree):  checks/logs/t560u-zp-landing-after.log  -> PASS (exit 0)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const checksDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(checksDir, '..'));
const ZP = 'zuniga-philosophy';

let fails = 0;
const t = (name, ok, extra = '') => {
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
};
const rd = (rel) => { try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch { return ''; } };
const has = (rel) => fs.existsSync(path.join(root, rel));
const imp = async (rel) => { try { return await import(pathToFileURL(path.join(root, rel)).href); } catch (e) { return { __err: e }; } };

// ---------------- 1. files ----------------
// t619u MC: zp-title.typeface.json is no longer required (unused, Blake moves it); zp-fit.js (one-screen layout) is
const FILES = ['index.html', 'zp-landing.js', 'zp-landing.css', 'zp-scene.js', 'zp-entrance.js', 'zp-fit.js', 'icon.svg'].map((f) => ZP + '/' + f);
for (const f of FILES) t(`file ${f} exists`, has(f));
const home = rd('index.html');
// t729u: the generated theme token node (tools/zp-theme-css.mjs, = themeCss text) is not page markup: proof-zp-light section 7 asserts it
// equals the theme's own output. Everything else in the page is judged here, unchanged.
const page = rd(ZP + '/index.html').replace(/<style id="zp-theme-tokens">[\s\S]*?<\/style>/g, '<style id="zp-theme-tokens"></style>');
const css = rd(ZP + '/zp-landing.css');
const land = rd(ZP + '/zp-landing.js');
const sceneJs = rd(ZP + '/zp-scene.js');

// ---------------- 2. same three.js + same stage values as the home ----------------
const importmap = (h) => { const m = /<script type="importmap">([\s\S]*?)<\/script>/.exec(h); try { return m ? JSON.parse(m[1]).imports : null; } catch { return null; } };
const imH = importmap(home), imP = importmap(page);
t('importmap three version equals index.html', !!imH && !!imP && imH.three === imP.three && imH['three/addons/'] === imP['three/addons/'] && /three@0\.170\.0/.test(imP.three || ''),
  imP ? imP.three : 'no importmap');
// t640u step 12 MEASUREMENT CHANGE: the home stage left index.html in t640u step 9 (shared/stage.js setupStage, home post: true) and
// ZP's zp-scene.js now wraps the SAME function (post: false). "ZP stage values equal the home's" is measured as: (a) the home
// index.html imports setupStage from ./shared/stage.js and calls it; (b) zp-scene.js imports it from ../shared/stage.js and calls it;
// (c) every value below is read from shared/stage.js setupStage (the one source both pages run) and must equal the literal the
// home / ZP had at af8164b (STAGE_AT, exact, whitespace-insensitive). The old index.html-vs-zp-scene.js mirror regex is dropped.
const stageJs = rd('shared/stage.js');
const homeStage = (() => { const a = stageJs.indexOf('export function setupStage('); return a < 0 ? '' : stageJs.slice(a); })();
const sceneStrip = sceneJs.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
t('t640u MC: the home imports + calls shared/stage.js setupStage (post: true) and zp-scene.js imports + calls the same setupStage (post: false)',
  /import \{ setupStage \} from '\.\/shared\/stage\.js'/.test(home) && /setupStage\(renderer, scene, camera,[^;]*post: true/.test(home)
  && /import \{ setupStage as (\w+) \} from '\.\.\/shared\/stage\.js'/.test(sceneStrip) && /sharedStage\(renderer, scene, camera, focus, \{[^}]*post: false/.test(sceneStrip) && !/function setupStage\(/.test(sceneStrip));
const STAGE_AT = { exposure: '1.08', 'clear colour': '0x000000,1', 'scene background': '0x000000', fog: '0x000000,R*5.5,R*13', environmentIntensity: '1.35', 'PMREM sigma': '0.03' }; // af8164b literals (zp-scene.js + index.html had the same)
const VALUES = [
  ['ACES tone mapping', /renderer\.toneMapping\s*=\s*THREE\.ACESFilmicToneMapping/],
  ['exposure', /renderer\.toneMappingExposure\s*=\s*([\d.]+)/],
  ['VSM shadows', /renderer\.shadowMap\.type\s*=\s*THREE\.VSMShadowMap/],
  ['clear colour', /renderer\.setClearColor\(([^)]*)\)/],
  ['scene background', /scene\.background\s*=\s*new THREE\.Color\(([^)]*)\)/],
  ['fog', /scene\.fog\s*=\s*new THREE\.Fog\(([^)]*)\)/],
  ['environmentIntensity', /scene\.environmentIntensity\s*=\s*([\d.]+)/],
  ['PMREM sigma', /pmrem\.fromScene\(envScene,\s*([\d.]+)\)/],
  ['floor glow stops', /grad\.addColorStop\(0\.0, 'rgb\(70,40,26\)'\); grad\.addColorStop\(0\.3, 'rgb\(34,19,12\)'\);/],
  ['floor falloff stops', /grad\.addColorStop\(0\.0, 'rgb\(255,255,255\)'\); grad\.addColorStop\(0\.35, 'rgb\(190,190,190\)'\); grad\.addColorStop\(0\.7, 'rgb\(60,60,60\)'\)/],
  ['floor material', /new THREE\.MeshStandardMaterial\(\{ color: 0x050505, map: fallTex, roughness: 1, metalness: 0, envMapIntensity: 0\.0, emissive: 0xffffff, emissiveMap: glowTex \}\)/],
  ['shadow catcher', /new THREE\.ShadowMaterial\(\{ color: 0x000000, opacity: 0\.5/],
  ['key light', /spot\(0xfff1e0, 4\.2, new THREE\.Vector3\(R \* 1\.1, R \* 2\.2, R \* 1\.3\)/],
];
for (const [name, re] of VALUES) {
  const a = re.exec(homeStage);
  t(`stage ${name} equals the home's (t640u MC: read from shared/stage.js, the one stage both pages call)`, !!a && (a[1] === undefined || a[1].replace(/\s/g, '') === STAGE_AT[name]), a ? (a[1] || a[0]).slice(0, 60) : 'missing');
}
const homeL = /\bL = ([\d.]+);/.exec(home), zpL = /HOME_L = ([\d.]+);/.exec(sceneJs);
t('HOME_L equals the home L (index.html)', !!homeL && !!zpL && +homeL[1] === +zpL[1]);
t('stage focus radius L * 0.55 (home: radius: L * 0.55)', /radius: L \* 0\.55/.test(home) && /radius: L \* 0\.55/.test(land));

// ---------------- 3. title (t619u MC: printed on the pad, no separate 3D title) ----------------
// Replaces the pass-2 zp-title.typeface.json glyph / metric / size tests and the buildTitle / TextGeometry / title material
// tests: the title is now drawn into the pad's paper CanvasTexture in the page font (t619u-zp-one-screen proves sizes).
const FIT = await imp(ZP + '/zp-fit.js');
const fitSrc = rd(ZP + '/zp-fit.js');
const fontJs = rd(ZP + '/zp-font.js');
t("t619u MC: pad title words 'ZUNIGA' + 'PHILOSOPHY' (PAD_TITLE in zp-fit.js) printed by drawPadTitle onto the paper texture",
  !FIT.__err && FIT.PAD_TITLE && FIT.PAD_TITLE.main === 'ZUNIGA' && FIT.PAD_TITLE.sub === 'PHILOSOPHY' && /function drawPadTitle\(/.test(fontJs) && /g\.fillText\(T\.main,/.test(fontJs) && /g\.fillText\(T\.sub,/.test(fontJs) && /printPadTitle\(/.test(land)); // t621u MEASUREMENT CHANGE: drawPadTitle moved to zp-font.js (pure parse move)
t('t619u MC: no separate 3D title anywhere (no TextGeometry / FontLoader / buildTitle / typeface json fetch)', !/TextGeometry|FontLoader|buildTitle|typeface\.json/.test(land.replace(/^\s*\*.*$/gm, '') + sceneJs.replace(/^\s*\*.*$/gm, '') + page.replace(/<!--[\s\S]*?-->/g, '')) && !/zp-title\.typeface/.test(fitSrc));
const copiedFont = has(ZP) ? fs.readdirSync(path.join(root, ZP)).filter((f) => /typeface|\.woff2?$|\.ttf$|\.otf$/i.test(f) && f !== 'zp-title.typeface.json') : [];
t('no other font files in zuniga-philosophy/ (woff2 stays shared in ../assets/fonts)', copiedFont.length === 0, copiedFont.join(', '));
t('title size L * 0.16 like the home (the pad unit)', /const size = L \* 0\.16;/.test(home) && /const size = L \* 0\.16;/.test(land));

// ---------------- 4. fonts: Zuniga Mission only on title selectors ----------------
const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
// t727u MC: the title font is var(--zp-font-title) (shared/zp-theme.js); only title selectors may use it (the .zp-apply pill no longer may:
// Blake t727u, buttons are Times); the literal 'Zuniga Mission' may only be the @font-face family
const zmRules = rules.filter((r) => /var\(--zp-font-title\)/.test(r.body) && !/^@font-face/.test(r.sel));
const badSel = zmRules.filter((r) => !r.sel.split(',').every((s) => /title/.test(s)));
const zmLiteral = rules.filter((r) => /Zuniga Mission/.test(r.body) && !/^@font-face/.test(r.sel));
t('t727u MC: zp-landing.css: the title font (var(--zp-font-title)) only on title selectors (not the .zp-apply pill); no Zuniga Mission literal outside @font-face', zmRules.length > 0 && badSel.length === 0 && zmLiteral.length === 0, badSel.map((r) => r.sel).join(' | ') || zmRules.map((r) => r.sel).join(' | '));
t('@font-face points at ../assets/fonts/ZunigaMission-Regular-v3.woff2', /@font-face\s*\{[^}]*url\('\.\.\/assets\/fonts\/ZunigaMission-Regular-v3\.woff2'\)/.test(css));
const TH = await imp('shared/zp-theme.js');   // t727u MC
t("t727u MC: body text is var(--zp-font-body) = exactly 'Times New Roman', Times, serif (ZP_THEME.font.body; was system-ui)", rules.some((r) => /(^|,)\s*body\b/.test(r.sel) && /font-family:\s*var\(--zp-font-body\)/.test(r.body)) && !TH.__err && TH.ZP_THEME.font.body === "'Times New Roman', Times, serif");
t('no Zuniga Mission in page HTML / JS styles', !/Zuniga Mission/.test(page) && !/Zuniga Mission/.test(land.replace(/^\s*\*.*$/gm, '')));

// ---------------- 5. entrance timing (pure) ----------------
const E = await imp(ZP + '/zp-entrance.js');
t('zp-entrance.js imports in Node (pure)', !E.__err && typeof E.entranceState === 'function' && typeof E.padSpec === 'function', E.__err ? String(E.__err.message || E.__err) : '');
const ent = rd(ZP + '/zp-entrance.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
t('zp-entrance.js has no three / DOM imports', ent.length > 0 && !/\bimport\b/.test(ent) && !/document\.|window\./.test(ent));
if (!E.__err && typeof E.entranceState === 'function') {
  const END = E.ENTRANCE_END_MS;
  const S = [];
  for (let ms = 0; ms <= END + 400; ms += 2) S.push([ms, E.entranceState(ms, { reduced: false })]);
  const first = (fn) => { const r = S.find(([, s]) => fn(s)); return r ? r[0] : Infinity; };
  // t619u MC: the title is printed on the pad, so the title-first order is replaced by: the pad pops on its own from t = 0
  // (no title state at all, no waiting); every easing / overshoot / reduced-motion bar below applies to the pad unchanged.
  const pStart = first((s) => s.pad.opacity > 0);
  t('t619u MC: no separate title in the entrance state (title printed on the pad)', S.every(([, s]) => !('title' in s)) && E.TITLE_DUR_MS === undefined && E.TITLE_SCALE === undefined);
  t('t619u MC: pad starts right away (opacity > 0 within 20 ms, PAD_START_MS 0)', pStart <= 20 && E.PAD_START_MS === 0, `pad ${pStart} ms`);
  const fin = E.entranceState(END, { reduced: false });
  t('at done the pad reaches opacity 1 / scale 1 / y 0', fin.done && fin.pad.opacity === 1 && fin.pad.scale === 1 && fin.pad.y === 0);
  t('not done before the end', !E.entranceState(END - 10, { reduced: false }).done);
  let mono = true; let monoY = true;
  for (let i = 1; i < S.length; i++) {
    if (S[i][1].pad.opacity < S[i - 1][1].pad.opacity - 1e-12) mono = false;
    if (S[i][1].pad.y < S[i - 1][1].pad.y - 1e-12) monoY = false;
  }
  t('opacity monotone non-decreasing (no flicker)', mono);
  t('rise monotone (y from below to 0)', monoY && S[0][1].pad.y < 0);
  const o20 = E.entranceState(E.PAD_START_MS + E.PAD_DUR_MS * 0.1, { reduced: false }).pad.opacity;
  t('opacity is eased (ease-out, not linear)', o20 > 0.1 / E.OPACITY_SPAN + 0.1, o20.toFixed(3));
  const s0 = S[0][1].pad.scale, smax = Math.max(...S.map(([, s]) => s.pad.scale));
  t('pop starts near 0.85 scale', s0 >= 0.8 && s0 <= 0.9, s0.toFixed(3));
  t('gentle overshoot (1 < max scale <= 1.05)', smax > 1 && smax <= 1.05, smax.toFixed(4));
  t('pad pop ~0.9 s (t619u MC: was the title pop length)', E.PAD_DUR_MS >= 700 && E.PAD_DUR_MS <= 1100 && END === E.PAD_START_MS + E.PAD_DUR_MS);
  // reduced motion
  const R = [];
  for (let ms = 0; ms <= 1000; ms += 2) R.push([ms, E.entranceState(ms, { reduced: true })]);
  const r200 = E.entranceState(200, { reduced: true });
  t('reduced motion: final pose by <= 200 ms', r200.done && r200.pad.opacity === 1 && r200.pad.scale === 1 && r200.pad.y === 0);
  t('reduced motion: no overshoot, no scale, no rise', R.every(([, s]) => s.pad.scale === 1 && s.pad.y === 0));
  t('reduced motion: no idle float', [0, 500, 3000, 9000].every((ms) => { const f = E.floatOffset(ms, { reduced: true }); return f.y === 0 && f.rx === 0; }));
  const fEnd = E.floatOffset(END, { reduced: false }), fLater = E.floatOffset(END + 3000, { reduced: false });
  t('idle float starts from the landed pose and stays tiny (|y| <= 1 normalized)', fEnd.y === 0 && Math.abs(fLater.y) <= 1 && Math.abs(fLater.y) > 0);
}

// ---------------- 6. padSpec ----------------
const hex = (h) => { const m = /^#([0-9a-f]{6})$/i.exec(h || ''); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
if (!E.__err && typeof E.padSpec === 'function') {
  const p = E.padSpec();
  const paper = hex(p.paper && p.paper.color), line = hex(p.ruled && p.ruled.color), red = hex(p.margin && p.margin.color), bind = hex(p.binding && p.binding.color);
  t('padSpec: canary yellow paper', !!paper && paper[0] > 220 && paper[1] > 200 && paper[2] < 150, p.paper && p.paper.color);
  t('padSpec: >= 12 pale blue ruled lines that fit on the page', !!line && line[2] > line[0] && p.ruled.count >= 12 && p.ruled.top + (p.ruled.count - 1) * p.ruled.spacing <= p.height, `${p.ruled && p.ruled.count} lines`);
  t('padSpec: red double vertical margin on the left', !!red && red[0] > 180 && red[1] < 100 && red[2] < 100 && p.margin.x > 0 && p.margin.x < p.width / 3 && p.margin.gap > 0);
  t('padSpec: dark maroon/brown binding with height', !!bind && bind[0] > bind[1] && bind[0] > bind[2] && bind[0] < 140 && p.binding.height > 0 && p.binding.bevel > 0);
  t('padSpec: real thickness (stacked pages)', p.thickness > 0 && p.edge && p.edge.pages > 1);
  t('3D pad drawn from padSpec on a CanvasTexture', /padSpec\(\)/.test(land) && /new THREE\.CanvasTexture\(cv\)/.test(land) && /castShadow = true/.test(land));
}

// ---------------- 7. page: copy slot, title, robots, home link, no hidden text ----------------
t('<title>Zuniga Philosophy</title>', /<title>Zuniga Philosophy<\/title>/.test(page));
t('meta robots noindex (preview)', /<meta name="robots" content="noindex[^"]*">/.test(page));
t('no Home link / pill (pass 2: nothing from the home page but the background)',
  !/zp-home|zg-home/.test(page + css + land) && !/<a\b/i.test(page) && !/>\s*Home\s*</.test(page) && !/href="\.\.\/"/.test(page));
const copy = /<section id="zp-copy"([^>]*)>([\s\S]*?)<\/section>/.exec(page);
t('#zp-copy exists with data-copy-slot + aria-label', !!copy && /\bdata-copy-slot\b/.test(copy[1]) && /aria-label="Zuniga Philosophy"/.test(copy[1]));
const HIDE = [/display\s*:\s*none/i, /visibility\s*:\s*hidden/i, /left\s*:\s*-\d{3,}/i, /text-indent\s*:\s*-\d{3,}/i, /clip\s*:\s*rect\(/i, /clip-path\s*:\s*inset\(\s*50%/i, /width\s*:\s*1px\s*;\s*height\s*:\s*1px/i, /sr-only|visually-hidden|seo-copy/i];
const hiddenHits = HIDE.filter((re) => re.test(css) || re.test(page) || re.test(land));
t('no hidden-text CSS / attributes in the page', hiddenHits.length === 0 && !/\shidden[\s>=]/.test(page) && !/\.hidden\s*=\s*true/.test(land), hiddenHits.map(String).join(' '));
t('fallback built only on failure (showFallback on catch)', /start3D\(prefersReduced\(\)\)\.catch\(showFallback\)/.test(land) && /console\.warn/.test(land));
t('zp-landing.js has no static three import (failure isolation)', !/^\s*import\s[^(]*from\s+['"]three/m.test(land));
t('home index.html does not link the ZP page (preview tile only)', !home.includes(ZP));

// ---------------- 8. home tile wiring ----------------
const ids = await imp('widget-ids.js');
t("widget-ids ACTIVE has 'zuniga-philosophy' (not retired)", !ids.__err && ids.ACTIVE.includes(ZP) && !ids.RETIRED.includes(ZP));
const W = await imp('widgets.js');
const zw = !W.__err && W.widgets.find((w) => w.id === ZP);
const ZPH = await imp('shared/zp-home.js');
t("widgets.js lists Zuniga Philosophy with href https://zp.blakezuniga.com/zuniga-philosophy/ (pt832u: same tab, sameTab true; owner shared/zp-home.js)", !!zw && !ZPH.__err && zw.href === 'https://zp.blakezuniga.com/' + ZP + '/' && zw.href === ZPH.ZP_HOME.landingUrl && zw.sameTab === true && zw.title === 'Zuniga Philosophy' && zw.iconSrc === ZP + '/icon.svg' && has(zw.iconSrc));
const icon = rd(ZP + '/icon.svg');
t('icon.svg: 48x48 legal pad (yellow, maroon binding, blue lines, red margin)', /viewBox="0 0 48 48"/.test(icon) && /#f7e36b/i.test(icon) && /#5b1e1c/i.test(icon) && /#5f8fc4/i.test(icon) && /#d63c35/i.test(icon));

const harness = rd('harness.js');
const blk = /\/\/ t560u href validators begin[^\n]*\n([\s\S]*?)\/\/ t560u href validators end/.exec(harness);
let V = null;
try { V = blk ? new Function(blk[1] + '\nreturn { validHref, validPageHref };')() : null; } catch (e) { V = null; }
t('harness href validators present', !!V);
if (V) {
  const ACCEPT = ['zuniga-philosophy/', 'https://thecurltapes.com'];
  const REJECT = ['../x', '//evil.com', 'javascript:alert(1)', 'http://x', '/zuniga-philosophy/', 'zuniga-philosophy/../x', 'a\\b', 'x?y=1', 'x#y', 'data:text/html,hi', 'a'.repeat(201)];
  t('validHref accepts zuniga-philosophy/ and https', ACCEPT.every((h) => V.validHref(h)));
  const bad = REJECT.filter((h) => V.validHref(h));
  t("validHref rejects '../x', '//evil.com', 'javascript:alert(1)', 'http://x' (+ /abs, ?, #, data:, >200)", bad.length === 0, bad.join(' '));
  t('https is never a same-tab page link', !V.validPageHref('https://thecurltapes.com') && V.validPageHref('zuniga-philosophy/'));
}
const fnSrc = (src, name) => {
  const a = src.indexOf('function ' + name + '(');
  if (a < 0) return '';
  let i = src.indexOf('{', a), d = 0;
  for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}' && --d === 0) break; }
  return src.slice(a, i + 1);
};
// render tiles with a tiny fake DOM to prove same-origin = same tab and https = new tab
const fakeDoc = { createElement: (tag) => ({ tagName: tag.toUpperCase(), dataset: {}, style: {}, attrs: {}, kids: [], setAttribute(k, v) { this.attrs[k] = v; }, append(...k) { this.kids.push(...k); }, appendChild(k) { this.kids.push(k); }, addEventListener() {} }) };
let build = null;
try { build = new Function('document', fnSrc(harness, 'span') + '\n' + fnSrc(harness, 'buildTile') + '\nreturn buildTile;')(fakeDoc); } catch { build = null; }
if (build) {
  const same = build({ def: { id: ZP, title: 'Zuniga Philosophy', icon: '', iconSrc: '', href: ZP + '/', sameTab: true } });
  const ext = build({ def: { id: 'collaborative-projects', title: 'Collaborative Projects', icon: '', iconSrc: '', href: 'https://thecurltapes.com', sameTab: false } });
  t('same-origin tile renders as <a> without target=_blank', same.tagName === 'A' && same.href === ZP + '/' && !same.target && !same.rel);
  t('https tile keeps target=_blank rel=noopener', ext.tagName === 'A' && ext.target === '_blank' && /noopener/.test(ext.rel || ''));
} else {
  t('harness buildTile renders in Node', false);
}
t('snapshot marks same-origin hrefs sameTab; tap uses location.assign for them (no window.open)',
  /sameTab = validPageHref\(href\)/.test(harness) && /entry\.def\.href && entry\.def\.sameTab\) \{\s*try \{ window\.location\.assign\(entry\.def\.href\)/.test(harness));
const cpw = !W.__err && W.widgets.find((w) => w.id === 'collaborative-projects');
t('Collaborative Projects still an https new-tab tile', !!cpw && /^https:/.test(cpw.href) && !!V && !V.validPageHref(cpw.href));

// ---------------- 9. pass 2: only the background + title + pad, and it loads fast ----------------
const zpSrc = (has(ZP) ? fs.readdirSync(path.join(root, ZP)) : []).filter((f) => /\.(js|css|html)$/.test(f)).map((f) => rd(ZP + '/' + f));
const allSrc = zpSrc.join('\n');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');
t('no chrome.css / amp-chrome.css or other home stylesheet', zpSrc.length > 0 && !/chrome\.css/.test(allSrc) && [...page.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].every((m) => /href="zp-landing\.css"/.test(m[0])));
// t704u MC (tight): 'title\.js' -> '(?:^|\/)title\.js'. The old unanchored term also matched '../shared/gold-title.js' (a substring), a
// false positive; the home module is layout/title.js (path ends in /title.js). Still matches layout/title.js and any bare title.js.
const HOME_MODS = /harness\.js|widgets\.js|widget-ids\.js|chrome\.js|(?:^|\/)title\.js|layout\/|layout\.json|photo-tv\/|apps\//;
const homeHits = zpSrc.map(strip).flatMap((s) => [...s.matchAll(/(?:import\s*\(\s*|from\s+|src=|href=)['"]([^'"]+)['"]/g)].map((m) => m[1])).filter((u) => HOME_MODS.test(u));
t('no imports / src / href of home modules (harness, widgets, widget-ids, chrome, title, layout/, photo-tv/, apps/)', zpSrc.length > 0 && homeHits.length === 0 && !HOME_MODS.test(strip(allSrc)), homeHits.join(' '));
// import whitelist: the page's own zp-*.js and three (t619u MC: TextGeometry + FontLoader dropped with the 3D title, now forbidden)
// t640u step 12 MC: + the shared modules ZP adopts (stage, skin, orbit, assets) and the notebook skin manifest; zp-orbit.js +
// notebook.skin.js are now scanned too. No addon / postprocessing / home-module path is allowed.
// t640u predicates MC (tight): + exactly '../shared/device.js' (zp-landing.js imports hasTouchPoints, the verbatim owner copy of its
// old inline `(navigator.maxTouchPoints || 0) > 0`; device.js imports nothing). No other specifier added; every other row unchanged.
// t704u MC (tight): + exactly '../shared/gold-title.js' (zp-landing.js dynamic-imports the gold title insert and calls mount once).
// The addons (FontLoader, TextGeometry) stay in shared/gold-title.js and are NOT allowed in any zuniga-philosophy/ file. No other specifier added.
// t715u MC (tight): + exactly '../shared/zp-apply-form.js' (zp-landing.js dynamic-imports the apply form and calls mount(document) once).
// No other specifier added; the form's own imports live in shared/, outside this whitelist's scope.
// t727u MC (tight): + exactly '../shared/zp-theme.js' (zp-landing.js installs the landing theme tokens and reads the blob shadow ramp via
// themeFor; zp-scene.js has NO theme import: the black landing stage is HEAD). zp-theme.js imports nothing. No other specifier added.
const ALLOWED = new Set(['../shared/zp-theme.js', '../shared/zp-signin-form.js', './zp-entrance.js', './zp-scene.js', './zp-fit.js', './zp-font.js', './zp-orbit.js', 'three', './notebook.skin.js', '../shared/stage.js', '../shared/skin.js', '../shared/orbit.js', '../shared/assets.js', '../shared/device.js', '../shared/gold-title.js', '../shared/zp-apply-form.js', '../shared/zp-back-home.js']); // t640u MC: + the ZP orbit module (dynamic import); t952u MC (Blake OK 9:38 PM ET Dec 9 2026 (t952u back button, by name)): + exactly '../shared/zp-back-home.js' (zp-landing.js dynamic-imports the shared back button and calls mountBackHome once)
const jsSpecs = [land, sceneJs, rd(ZP + '/zp-entrance.js'), fitSrc, fontJs, rd(ZP + '/zp-orbit.js'), rd(ZP + '/notebook.skin.js')].map(strip).flatMap((s) => [...s.matchAll(/(?:\bimport\s*\(\s*|\bfrom\s+|^\s*import\s+)['"]([^'"]+)['"]/gm)].map((m) => m[1]));
const badSpecs = jsSpecs.filter((s) => !ALLOWED.has(s));
t('t619u MC: JS imports only zp-*.js + three (no addons)', jsSpecs.includes('three') && jsSpecs.includes('./zp-fit.js') && badSpecs.length === 0, badSpecs.join(' '));
t('no post-processing (EffectComposer / passes / FXAA / RoundedBox addons)', !/postprocessing\/|EffectComposer|UnrealBloom|ShaderPass|OutputPass|FXAAShader|RoundedBoxGeometry|RoomEnvironment\.js/.test(strip(allSrc)));
const ZP_EXT = /\.(js|css|html|json)$/;
const sizeFiles = has(ZP) ? fs.readdirSync(path.join(root, ZP)).filter((f) => ZP_EXT.test(f)) : [];
const total = sizeFiles.reduce((n, f) => n + fs.statSync(path.join(root, ZP, f)).size, 0);
// t564u MEASURED CHANGE: budget 45 KB -> 52 KB, measured total 51689 B after adding the copy-option renderer + 3 options (preview-only review scaffolding)
// t577u MEASURED CHANGE: budget 52 -> 56 KB (measured 55133 B + the pad spin / drag maths and the content-height hero; ceil 54 + 2 headroom, within ceil+3)
t('zuniga-philosophy/*.js+*.css+*.html+*.json total < 56 KB', sizeFiles.length >= 5 && total < 56 * 1024, `${total} B over ${sizeFiles.length} files`);
const linkTag = (re) => [...page.matchAll(/<link\b[^>]*>/g)].map((m) => m[0]).find((l) => re.test(l)) || '';
t('t619u MC: no preload of the unused title typeface json', !linkTag(/typeface\.json/));
const pWoff = linkTag(/href="\.\.\/assets\/fonts\/ZunigaMission-Regular-v3\.woff2"/);
t('preload the woff2 (as=font type=font/woff2 crossorigin)', /rel="preload"/.test(pWoff) && /as="font"/.test(pWoff) && /type="font\/woff2"/.test(pWoff) && /\bcrossorigin\b/.test(pWoff));
const mp = [...page.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);
const base = imP ? imP['three/addons/'] : '';
t('t619u MC: modulepreload three (importmap URL) + zp-scene / zp-entrance / zp-fit, no addon preloads', !!imP && mp.includes(imP.three) && ['zp-scene.js', 'zp-entrance.js', 'zp-fit.js'].every((f) => mp.includes(f)) && !mp.some((u) => base && u.startsWith(base)), mp.join(' '));
t('importmap precedes every modulepreload', page.indexOf('type="importmap"') >= 0 && mp.length > 0 && page.indexOf('type="importmap"') < page.indexOf('rel="modulepreload"'));
t('t619u MC: title font loaded in parallel with the module import (document.fonts.load at module start, before start3D runs)', /const padFont = /.test(land) && land.indexOf('loadPadFont(') > 0 && land.indexOf('loadPadFont(') < land.indexOf('async function start3D') /* t621u MEASUREMENT CHANGE: explicit FontFace, see t621u-pad-title-font */ && /import\('\.\/zp-scene\.js'\)/.test(land));
t('pixel ratio capped at 2 desktop / 1.5 phone', /Math\.min\(window\.devicePixelRatio \|\| 1, mobile \? 1\.5 : 2\)/.test(sceneJs) && !/setPixelRatio\((?!S\.pixelRatioFor|pixelRatioFor)/.test(land + sceneJs));
// t640u step 12 MC: the 1024 / 1536 numbers live in the notebook manifest (notebook.skin.js canvas.paper), read by zp-landing.js via
// shared/skin.js canvasSize with ZP's `mobile` flag as the tier; the resolved widths are evaluated, not only parsed.
const NB = await imp(ZP + '/notebook.skin.js'), SK = await imp('shared/skin.js');
t('phone pad texture 1024 px wide (1536 desktop) (t640u MC: from notebook.skin.js via canvasSize(NOTEBOOK_SKIN, \'paper\', mobile))',
  /buildPad\(THREE, k, maxAniso, canvasSize\(NOTEBOOK_SKIN, 'paper', mobile\)\)/.test(land) && /import NOTEBOOK_SKIN from '\.\/notebook\.skin\.js'/.test(land)
  && !NB.__err && !SK.__err && SK.canvasSize(NB.default, 'paper', true) === 1024 && SK.canvasSize(NB.default, 'paper', false) === 1536);
// t640u step 12 MC: the direct render / clear colour / shadow settings are read from shared/stage.js (zp-scene.js wraps it, post: false)
const stagePostFalse = (() => { const a = stageJs.indexOf('if (!post) {'); return a < 0 ? '' : stageJs.slice(a, stageJs.indexOf('\n  }\n', a)).replace(/\/\/.*$/gm, ''); })();
t('renderer draws directly with MSAA (antialias: true), black clear kept', /antialias: true/.test(land) && /renderer\.render\(scene, camera\)/.test(stagePostFalse) && !/composer/.test(stagePostFalse) && /setClearColor\(0x000000, 1\)/.test(homeStage));
t('soft shadows kept (VSM, key castShadow, shadow radius / blurSamples)', /key\.castShadow = true/.test(homeStage) && /key\.shadow\.radius = /.test(homeStage) && /key\.shadow\.blurSamples = /.test(homeStage));
const cssNoC = css.replace(/\/\*[\s\S]*?\*\//g, '');
t('vignette + film grain as one CSS overlay on #zp-hero (radial gradient + inline SVG noise, no extra request; t728u MC: the gradient is the dark theme token var(--zp-vignette))',
  /#zp-hero::before\s*\{[^}]*(radial-gradient\(|var\(--zp-vignette\))/.test(cssNoC) && /#zp-hero::after\s*\{[^}]*url\("data:image\/svg\+xml,[^"]*feTurbulence/.test(cssNoC) && /pointer-events:\s*none/.test(cssNoC));
t('grain animation off under prefers-reduced-motion', /@media \(prefers-reduced-motion: reduce\)\s*\{\s*#zp-hero::after\s*\{\s*animation:\s*none/.test(cssNoC));
const fr = land.indexOf("mark('zp-scene-ready', 'zpReady')"), fstR = land.lastIndexOf('stage.render();', fr);
t("performance.mark('zp-scene-ready') + data-zp-ready=1 right after the first frame renders", fr > 0 && fstR > 0 && fr - fstR < 40 && /performance\.mark\(name\)/.test(land) && /document\.documentElement\.dataset\[flag\] = '1'/.test(land));
t("performance.mark('zp-entrance-done') + data-zp-done=1 when the entrance finishes", /if \(st\.done && !finalized\) \{\s*finalized = true;\s*mark\('zp-entrance-done', 'zpDone'\);/.test(land));

// ---------------- 10. t582u MEASUREMENT CHANGE (Blake chose the final copy, pt580u-pt582u) ----------------
// Replaces the t564u copy-option assertions (3 options, plans, Join buttons, fact markers, switcher, zp-copy.js, "Copy goes here" only).
// #zp-copy is static HTML: one Zuniga Mission title + 4 Times New Roman lines, nothing else, no JS, no fetch.
// t619u MC: Blake's pt619u copy replaces the t582u strings (heading + 3 lines; t619u-zp-one-screen pins U+2019 + "2346"; t768u Blake 2521->2346)
const EXPECT_TITLE = 'Most Songwriters Are Avid Readers.'; // t640u MC (Blake pt640u)
const EXPECT_LINES = ['Gain access to Blake’s personal book notes.', 'Philosophy, biographies, and autobiographies of the musicians and philosophers who inspire Blake’s music.', '2346 highlights from almost 40 books.', 'A truly unique data set, and ever growing.'];
const copyInner = copy ? copy[2] : '';
const kids = [...copyInner.matchAll(/<(\w+)\b([^>]*)>([^<]*)<\/\1>/g)];
const leftover = copyInner.replace(/<(\w+)\b[^>]*>[^<]*<\/\1>/g, '').replace(/\s+/g, '');
t('t640u MC: #zp-copy has exactly 5 elements (heading + 4 lines) and nothing else', kids.length === 5 && leftover === '', 'elements=' + kids.length + ' leftover=' + JSON.stringify(leftover));
t('t582u: title is exactly "' + EXPECT_TITLE + '" in an h2.zp-copy-title (the title class, Zuniga Mission)', !!kids[0] && kids[0][1] === 'h2' && /class="zp-copy-title"/.test(kids[0][2]) && kids[0][3] === EXPECT_TITLE, JSON.stringify(kids[0] && kids[0][3]));
EXPECT_LINES.forEach((line, i) => {
  const k = kids[i + 1];
  t('t582u: line ' + (i + 1) + ' is exactly ' + JSON.stringify(line) + ' in its own p.zp-copy-line, in order', !!k && k[1] === 'p' && /class="zp-copy-line"/.test(k[2]) && k[3] === line, JSON.stringify(k && k[3]));
});
t('t582u: #zp-copy aria-label is not the old placeholder', !!copy && /aria-label="Zuniga Philosophy"/.test(copy[1]) && !/placeholder/i.test(copy[1]));
const bodyText = page.replace(/[\s\S]*<body>/, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
t('t640u MC: visible page text is only the no-JS ZUNIGA PHILOSOPHY pad + the heading + the 4 lines + Apply for Access', bodyText === 'ZUNIGA PHILOSOPHY ' + EXPECT_TITLE + ' ' + EXPECT_LINES.join(' ') + ' Apply for Access', JSON.stringify(bodyText));
const lineRule = rules.find((r) => /(^|,)\s*\.zp-copy-line\s*$/.test(r.sel));
t("t727u MC: body lines font-family is var(--zp-font-body), exactly 'Times New Roman', Times, serif (ZP_THEME.font.body)", !!lineRule && /font-family:\s*var\(--zp-font-body\)\s*;/.test(lineRule.body) && !TH.__err && TH.ZP_THEME.font.body === "'Times New Roman', Times, serif", lineRule ? lineRule.body.trim() : 'no .zp-copy-line rule');
// t619u MC: fixed 18-22 px sizes -> fitLayout var with a clamp() default whose floor is >= 15 px (one screen on 375x667);
// the per-viewport minima (>= 15 px 375x667, >= 17 px elsewhere) are proven in checks/t619u-zp-one-screen.mjs
const lsz = /font-size:\s*var\(--zp-copy-fs,\s*clamp\((\d+)px,[^;]*,\s*(\d+)px\)\)/.exec(lineRule ? lineRule.body : '');
t('t619u MC: body size = var(--zp-copy-fs) with a clamp(>= 15 px .. <= 22 px) default', !!lsz && +lsz[1] >= 15 && +lsz[2] <= 22, lsz ? lsz[0] : 'missing');
t('t727u MC: the title font only on the title selector (.zp-copy-title) among copy rules, never on .zp-copy-line', zmRules.some((r) => /\.zp-copy-title/.test(r.sel)) && !/Zuniga Mission|--zp-font-title/.test(lineRule ? lineRule.body : 'Zuniga Mission'));
const zpAll = (has(ZP) ? fs.readdirSync(path.join(root, ZP)) : []).filter((f) => /\.(js|css|html|json|svg)$/.test(f)).map((f) => [f, rd(ZP + '/' + f)]);
t('t582u: no Join / price / payment / plan strings in index.html or zp-landing.css', !/\bJoin\b|\$\s?\d|per week|per month|lifetime|payments? coming|zp-plan|zp-review|zp-fact/i.test(page + css));
t('no stripe / paypal / checkout / payment-link strings anywhere in zuniga-philosophy/', zpAll.length > 0 && zpAll.every(([, s]) => !/stripe\.com|js\.stripe|buy\.stripe|paypal|checkout|venmo|cash\.app|payment[_ -]?link/i.test(s)), 'the bare word "stripe" is the pad-drawing margin stripe, not payments');
t('no "David" anywhere in zuniga-philosophy/', zpAll.length > 0 && zpAll.every(([, s]) => !/david/i.test(s)));
t('t582u: index.html no longer loads zp-copy.js (no copy script, no copy-options, no fetch in zp-landing.js)', !/zp-copy\.js|copy-options/.test(page) && !/zp-copy\.js|copy-options/.test(land));
const sTags = [...page.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
t('t582u: the only script tags are the importmap and zp-landing.js', sTags.length === 2 && /importmap/.test(sTags[0]) && /src="zp-landing\.js"/.test(sTags[1]), sTags.join(' '));
t('t582u: no hidden text on the copy (no display:none / visibility:hidden / hidden attr on #zp-copy content)', !/hidden|display\s*:\s*none|aria-hidden/i.test(copyInner));
t('t582u: static copy has no placeholder text "Copy goes here" or the dashed placeholder border', !/Copy goes here|zp-copy-label/.test(page + css) && !/dashed/.test(((/#zp-copy\s*\{([^}]*)\}/.exec(cssNoC) || [])[1]) || ''));

// ---------------- 11. t577u: smaller title + pad, pad spins / drags like the home guitar, copy directly under the pad ----------------
// Blake pt577u: "The title needs to be smaller. The notebook needs to rotate like the other one and the notebook needs to be
// smaller. The copy is going to go directly underneath the notebook on the same page."
// t640u MC: the pad maths is zuniga-philosophy/zp-orbit.js (a ZP-scoped mirror of the home inline orbit; WB-42 makes it shared); asserted here on the module itself
const O = await imp(ZP + '/zp-orbit.js');
const orbSrc = strip(rd(ZP + '/zp-orbit.js'));
t('zuniga-philosophy/zp-orbit.js imports in Node and exports createOrbit / dragOrbit / stepOrbit / orbitOffset / orbitSettled', !O.__err && ['createOrbit', 'dragOrbit', 'stepOrbit', 'orbitOffset', 'orbitSettled'].every((n) => typeof O[n] === 'function'), O.__err ? String(O.__err.message || O.__err) : '');
// t640u step 12 MC: zp-orbit.js is an adapter over shared/orbit.js createOrbit(GUITAR_ORBIT): the constants are read from GUITAR_ORBIT
// (the one source) and zp-orbit.js must hand exactly GUITAR_ORBIT (camera frame) to it; same numbers as before, the behaviour rows below unchanged
// t640u step 13 MC (Decision 10, Blake 7:58 PM ET Dec 1 2026; tight, mirrors the step-13 MC on t640u-zp-orbit-mirror): zp-orbit.js now hands
// NOTEBOOK_ORBIT = Object.freeze({ ...GUITAR_ORBIT, frame: 'object' }) (pitch kept, not nulled). Every GUITAR_ORBIT number pin is kept exactly
// (and GUITAR_ORBIT itself stays frame 'camera'); the old "sharedOrbit(GUITAR_ORBIT, / no spread / no frame: 'object'" pin is replaced by an exact
// pin of that one object (one spread, one frame:, no pitch: null, no GUITAR_ORBIT mutation, no sharedOrbit(GUITAR_ORBIT) plus a runtime
// vertical-drag proof that pitch is kept. The behaviour rows flip SIGN only (frame 'object' = sign -1: spin yaw -=, drag yaw += dx * s * 1.2);
// every magnitude / tolerance is unchanged.
const GO = await imp('shared/orbit.js'), G = GO.GUITAR_ORBIT;
t('spin constants = the home guitar (0.032 rad/s, 3 s delay, 2 s ease, sens 0.00288 / 0.00156 x 1.2 (t689u), pitch -1.35..1.45, damp 12), in zp-orbit.js (t640u MC: GUITAR_ORBIT via shared/orbit.js createOrbit; the full ZP-vs-home mirror is t640u-zp-orbit-mirror)',
  !O.__err && !GO.__err && !!G && G.radPerSec === 0.032 && G.easeS === 2 && G.delayS === 3 && G.sensTouch === 0.00288 && G.sensMouse === 0.00156 && G.dragK === 1.2 && G.damp === 12 && G.frame === 'camera'
  && /from '\.\.\/shared\/orbit\.js'/.test(orbSrc) && O.PITCH_MIN === -1.35 && O.PITCH_MAX === 1.45
  // step 13 MC: exactly { ...GUITAR_ORBIT, frame: 'object' } handed to createOrbit (was: sharedOrbit(GUITAR_ORBIT, ...) with no spread / frame: 'object')
  && /const NOTEBOOK_ORBIT = Object\.freeze\(\{ \.\.\.GUITAR_ORBIT, frame: 'object' \}\);/.test(orbSrc) && /=> sharedOrbit\(NOTEBOOK_ORBIT, \{ yaw, pitch \}\)/.test(orbSrc)
  && (orbSrc.match(/\.\.\./g) || []).length === 1 && (orbSrc.match(/frame:/g) || []).length === 1 && !/pitch:\s*null|GUITAR_ORBIT\.\w+\s*=|sharedOrbit\(GUITAR_ORBIT/.test(orbSrc)
  && /PITCH_MIN = GUITAR_ORBIT\.pitch\.min, PITCH_MAX = GUITAR_ORBIT\.pitch\.max/.test(orbSrc)
  && (() => { const v = O.createOrbit({ yaw: 0, pitch: 0 }); O.dragOrbit(v, 0, 100, true); return Math.abs(v.pitch - 100 * 0.00288 * 1.2) < 1e-12 && v.yaw === 0; })());
// t640u MEASUREMENT CHANGE (round e): the home is UNCHANGED this round (the shared orbit module is WB-42), so the round c/d assertions that
// required the home to load motion/orbit.js are REMOVED and replaced by: the home imports NO ZP / motion file, and ZP uses zuniga-philosophy/zp-orbit.js
t('home index.html imports no ZP / motion module (no motion/orbit.js, no zp-orbit.js, no zuniga-philosophy import); ZP loads its own zp-orbit.js by a caught dynamic import',
  !/motion\/orbit|zp-orbit|import[^\n;]*zuniga-philosophy\/|import\(['"][^'"]*zuniga-philosophy/.test(home) && /import\('\.\/zp-orbit\.js'\)\.catch\(/.test(strip(land)));
t('zp-entrance.js no longer holds spin / drag maths (SPIN / spinStep / dragYaw / dampK moved to zp-orbit.js)', E.spinStep === undefined && E.dragYaw === undefined && E.dampK === undefined && E.SPIN === undefined);
if (!O.__err) {
  const run = (secs, spinning = true) => { const o = O.createOrbit({ yaw: 0, pitch: 0 }); for (let i = 0; i < Math.round(secs * 100); i++) O.stepOrbit(o, 0.01, spinning); return o; };
  t('no idle spin before 3 s', run(2.99).yaw === 0);
  const y4 = run(4).yaw, y5 = run(5).yaw, y6 = run(6).yaw;
  // step 13 MC: frame 'object' spins yaw the negative way (sign flip only; |rate| 0.032, same bounds / tolerances, monotone in that direction)
  t('eased ramp 3 s -> 5 s (slower than full speed, monotone; step 13: yaw decreasing, frame object)', y4 < 0 && y4 > -0.032 * 1 * 0.5 && y5 < y4 && y5 > -0.032 * 2, `y4 ${y4.toFixed(5)} y5 ${y5.toFixed(5)}`);
  t('full 0.032 rad/s from 5 s on (step 13: -0.032, frame object)', Math.abs((y6 - y5) + 0.032) < 2e-4, (y6 - y5).toFixed(5));
  t('yaw after 5 s = smoothstep integral (-0.032 * 1 s, step 13 frame object)', Math.abs(y5 + 0.032 * 1) < 2e-3 + 0.0002, y5.toFixed(5));
  t('reduced motion: no idle spin ever (spinning: false)', run(30, false).yaw === 0);
  const d = O.createOrbit({ yaw: 0, pitch: 0 }), dm = O.createOrbit({ yaw: 0, pitch: 0 });
  O.dragOrbit(d, 100, 0, true); O.dragOrbit(dm, 100, 0, false);
  // step 13 MC: frame 'object' drags yaw += dx (was yaw -= dx, the camera-frame pin); same sensitivities, same 1e-12 magnitudes
  t('drag yaw += dx * s * 1.2 (touch 0.00288, mouse 0.00156 since t689u; step 13 frame object), drag right moves the camera the Decision 10 way (opposite of the camera-frame pin)', Math.abs(d.yaw - 100 * 0.00288 * 1.2) < 1e-12 && Math.abs(dm.yaw - 100 * 0.00156 * 1.2) < 1e-12 && (() => { const l = O.createOrbit(); O.dragOrbit(l, -50, 0, true); return l.yaw < 0; })());
  const st = run(8); O.stepOrbit(st, 0.01, true); const was = st.t; O.dragOrbit(st, 0, 0, true);
  t('after a drag the clock restarts: no spin for 3 s again', st.t === 0 && run(2.9).yaw === 0 && was > 3);
  // t640u step 12 MC: the shared orbit state is read-only (getters), so "target 1, smoothed 0" is set up by a drag from rest instead of
  // writing dd.sYaw: yaw target Y = -dx * 0.00288 * 1.2 (t689u), sYaw 0; one paused step must give sYaw = Y * (1 - exp(-12 dt)) (same formula)
  const dd = O.createOrbit({ yaw: 0, pitch: 0 }); O.dragOrbit(dd, -1 / (0.00288 * 1.2), 0, true); const Y = dd.yaw; O.stepOrbit(dd, 0.016, false);
  // step 13 MC: the same drag now sets target Y = -1 (frame object sign); |Y| = 1 pinned with its sign, same damp formula
  t('smoothed angle follows with damp(12): 1 - exp(-12 dt) (step 13: target Y = -1, frame object)', Math.abs(Y + 1) < 1e-12 && Math.abs(dd.sYaw - Y * (1 - Math.exp(-12 * 0.016))) < 1e-12);
}
t('landing code: drag = M.dragOrbit(orb, dx, dy, ...) (yaw + pitch), pointer capture, no click handler', /M\.dragOrbit\(orb, dx, dy, e\.pointerType !== 'mouse'\)/.test(land) && /setPointerCapture/.test(land) && !/addEventListener\('click'/.test(land));
t('landing code: spin starts after the entrance ends and never under reduced motion; the CAMERA orbits (orbitOffset), the pad is never rotated per frame; title untouched', /M\.stepOrbit\(orb, dt \/ 1000, !reduced && elapsed >= ENTRANCE_END_MS\)/.test(land) && /M\.orbitOffset\(orb, distAt\(orb\.sPitch\)\)/.test(land) && !/pad\.group\.rotation\.y\s*=/.test(land) && !/title\.mesh\.rotation/.test(land));
t('canvas touch-action: none (css; the page does not scroll, drag orbits)', /#zp-hero canvas\s*\{[^}]*touch-action:\s*none/.test(cssNoC) && !/touchAction/.test(land));
// sizes vs the pass-7 backup (HEAD 1c3a4a7): title size L * 0.16 -> x TITLE_SCALE, pad k 0.27 -> x PAD_SCALE
// t619u MC: TITLE_SCALE / tsize are gone with the 3D title (the printed title is sized in zp-fit.js PAD_TITLE)
t('t619u MC: no TITLE_SCALE / tsize left (title printed on the pad)', E.TITLE_SCALE === undefined && !/TITLE_SCALE|tsize/.test(land));
t('pad ~65-70% of the old size (PAD_SCALE 0.65-0.70), k = size * 0.27 * PAD_SCALE; pale cream colour unchanged', typeof E.PAD_SCALE === 'number' && E.PAD_SCALE >= 0.65 && E.PAD_SCALE <= 0.7 && /const k = size \* 0\.27 \* PAD_SCALE;/.test(land) && E.padSpec && E.padSpec().paper.color === '#f7e36b' && E.padSpec().pose.tiltX === -0.2, String(E.PAD_SCALE));
// layout: hero as tall as title + pad, #zp-copy right after
const heroRule = (/#zp-hero\s*\{([^}]*)\}/.exec(cssNoC) || [])[1] || '';
t('#zp-hero is not 100vh / 100svh (no empty full-screen floor)', !!heroRule && !/(^|[;\s])height:\s*100(s|d|l)?vh/.test(heroRule) && !/min-height:\s*(100|9\d)(s|d|l)?vh/.test(heroRule), heroRule.replace(/\s+/g, ' ').trim().slice(0, 90));
// t619u MC: the hero is no longer sized from title + pad: it takes what the one-screen column leaves, the camera fits the pad
t('t619u MC: hero = flex 1 / min-height 0 in the 100svh main column; camera fitted to the hero (fitDistance), no JS hero height', /flex:\s*1 1 0/.test(heroRule) && /min-height:\s*0/.test(heroRule) && /fitDistance\(fitPts, w \/ h\)/.test(land) && !/hero\.style\.height/.test(land));
const fadeM = /#zp-hero::before\s*\{[^}]*linear-gradient\(\s*to bottom,\s*transparent\s+calc\(100%\s*-\s*(\d+)px\),\s*var\(--zp-paper\)\s*\)/.exec(cssNoC);   // t727u MC: #000 -> var(--zp-paper)
t('t577u: hero bottom fades into the page (t727u MC: the PAPER, var(--zp-paper); 24-64 px linear-gradient on the pointer-events:none overlay), no seam above #zp-copy', !!fadeM && +fadeM[1] >= 24 && +fadeM[1] <= 64 /* t621u MEASUREMENT CHANGE: 48 -> 24 so the pad sits close above the copy */ && /#zp-hero::before,\s*#zp-hero::after\s*\{[^}]*pointer-events:\s*none/.test(cssNoC), fadeM ? fadeM[1] + ' px' : 'missing');
const copyRule = (/#zp-copy\s*\{([^}]*)\}/.exec(cssNoC) || [])[1] || '';
const mTop = /margin:\s*(?:var\(--zp-copy-top,\s*)?(\d+)(px)?\)?\s+auto/.exec(copyRule); // t640u MC: parse accepts var(--zp-copy-top, Npx)
t('#zp-copy follows the hero directly in the same flow (top margin <= 24 px, not fixed / absolute)', !!mTop && +mTop[1] <= 24 && !/position:\s*(fixed|absolute)/.test(copyRule));
const mainHtml = /<main>([\s\S]*)<\/main>/.exec(page);
t('#zp-copy is the next sibling after #zp-hero in <main>', !!mainHtml && /<\/section>\s*<section id="zp-copy"/.test(mainHtml[1]));

console.log(fails ? `FAIL t560u-zp-landing (${fails})` : 'PASS t560u-zp-landing');
process.exit(fails ? 1 : 0);
