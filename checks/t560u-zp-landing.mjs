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
const FILES = ['index.html', 'zp-landing.js', 'zp-landing.css', 'zp-scene.js', 'zp-entrance.js', 'icon.svg', 'zp-title.typeface.json'].map((f) => ZP + '/' + f);
for (const f of FILES) t(`file ${f} exists`, has(f));
const home = rd('index.html');
const page = rd(ZP + '/index.html');
const css = rd(ZP + '/zp-landing.css');
const land = rd(ZP + '/zp-landing.js');
const sceneJs = rd(ZP + '/zp-scene.js');

// ---------------- 2. same three.js + same stage values as the home ----------------
const importmap = (h) => { const m = /<script type="importmap">([\s\S]*?)<\/script>/.exec(h); try { return m ? JSON.parse(m[1]).imports : null; } catch { return null; } };
const imH = importmap(home), imP = importmap(page);
t('importmap three version equals index.html', !!imH && !!imP && imH.three === imP.three && imH['three/addons/'] === imP['three/addons/'] && /three@0\.170\.0/.test(imP.three || ''),
  imP ? imP.three : 'no importmap');
const homeStage = (() => { const a = home.indexOf('function setupStage('); return a < 0 ? '' : home.slice(a, home.indexOf('\n}\n', a)); })();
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
  const a = re.exec(homeStage), b = re.exec(sceneJs);
  t(`stage ${name} equals the home's`, !!a && !!b && (a[1] === undefined || a[1].replace(/\s/g, '') === b[1].replace(/\s/g, '')), b ? (b[1] || b[0]).slice(0, 60) : 'missing');
}
const homeL = /\bL = ([\d.]+);/.exec(home), zpL = /HOME_L = ([\d.]+);/.exec(sceneJs);
t('HOME_L equals the home L (index.html)', !!homeL && !!zpL && +homeL[1] === +zpL[1]);
t('stage focus radius L * 0.55 (home: radius: L * 0.55)', /radius: L \* 0\.55/.test(home) && /radius: L \* 0\.55/.test(land));

// ---------------- 3. 3D title ----------------
// t560u pass 2: the shared ../assets/fonts json is subset to "ZUNIGA FolkBues" (no P/H/L/O/S/Y), so the title uses a
// title-only subset from the same TTF + generator; it must cover both words and be glyph-identical where they overlap.
const TITLE_FONT = ZP + '/zp-title.typeface.json', SHARED_FONT = 'assets/fonts/zuniga-mission-v3.typeface.json';
const jparse = (rel) => { try { return JSON.parse(rd(rel)); } catch { return null; } };
const tf = jparse(TITLE_FONT), sf = jparse(SHARED_FONT);
t('title typeface is zuniga-philosophy/zp-title.typeface.json (FONT_URL), not the shared json',
  /const FONT_URL = 'zp-title\.typeface\.json';/.test(land) && /fetch\(FONT_URL\b/.test(land) && !land.includes('zuniga-mission-v3.typeface.json'));
const needGlyphs = [...new Set('ZUNIGAPHILOSOPHY')];
const missing = tf && tf.glyphs ? needGlyphs.filter((c) => !tf.glyphs[c] || typeof tf.glyphs[c].o !== 'string' || !tf.glyphs[c].o.length || !(tf.glyphs[c].ha > 0)) : needGlyphs;
t('zp-title.typeface.json has every glyph of "ZUNIGA" and "PHILOSOPHY" (with outlines)', missing.length === 0, missing.join(''));
t("zp-title Z glyph equals the shared assets/fonts json's Z glyph", !!tf && !!sf && !!sf.glyphs.Z && JSON.stringify(tf.glyphs.Z) === JSON.stringify(sf.glyphs.Z));
const shared = tf && sf ? Object.keys(tf.glyphs).filter((c) => sf.glyphs[c]) : [];
const diffG = shared.filter((c) => JSON.stringify(tf.glyphs[c]) !== JSON.stringify(sf.glyphs[c]));
t('every glyph both fonts have is identical (same TTF + generator)', shared.length >= 6 && diffG.length === 0, diffG.join('') || shared.join(''));
const metaKeys = sf ? Object.keys(sf).filter((k) => k !== 'glyphs') : [];
const diffM = tf ? metaKeys.filter((k) => JSON.stringify(tf[k]) !== JSON.stringify(sf[k])) : ['(no title font)'];
t('font metrics (resolution, ascender, boundingBox, family...) equal the shared json', metaKeys.length > 0 && diffM.length === 0, diffM.join(', '));
const copiedFont = has(ZP) ? fs.readdirSync(path.join(root, ZP)).filter((f) => /typeface|\.woff2?$|\.ttf$|\.otf$/i.test(f) && f !== 'zp-title.typeface.json') : [];
t('no other font files in zuniga-philosophy/ (woff2 stays shared in ../assets/fonts)', copiedFont.length === 0, copiedFont.join(', '));
t('zp-title.typeface.json is small (<= 6 KB)', has(TITLE_FONT) && fs.statSync(path.join(root, TITLE_FONT)).size <= 6144);
t("title words 'ZUNIGA' + 'PHILOSOPHY' passed to buildTitle", /TITLE_WORD = 'ZUNIGA'/.test(land) && /TITLE_SUB = 'PHILOSOPHY'/.test(land) && /buildTitle\(font, TITLE_WORD, TITLE_SUB, t?size\)/.test(land)); // t577u MEASUREMENT CHANGE: the title is built at tsize (= size * TITLE_SCALE) now; the t577u section pins the scale
t('buildTitle uses TextGeometry for the word and the tagline', /new TextGeometry\(word,/.test(sceneJs) && /new TextGeometry\(tagline,/.test(sceneJs));
t('title size L * 0.16 like the home', /const size = L \* 0\.16;/.test(home) && /const size = L \* 0\.16;/.test(land));
const TITLE_VALS = [/depth: size \* 0\.22/, /roughness: 0\.35/, /emissive: 0x222222/, /size \* 0\.44/, /-size \* 0\.86/, /bevelEnabled: true/];
t('title geometry + material values match the home ZUNIGA / tagline', TITLE_VALS.every((re) => re.test(home) && re.test(sceneJs)));

// ---------------- 4. fonts: Zuniga Mission only on title selectors ----------------
const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
const zmRules = rules.filter((r) => /Zuniga Mission/.test(r.body) && !/^@font-face/.test(r.sel));
const badSel = zmRules.filter((r) => !r.sel.split(',').every((s) => /title/.test(s)));
t('zp-landing.css: Zuniga Mission only on title selectors', zmRules.length > 0 && badSel.length === 0, badSel.map((r) => r.sel).join(' | ') || zmRules.map((r) => r.sel).join(' | '));
t('@font-face points at ../assets/fonts/ZunigaMission-Regular-v3.woff2', /@font-face\s*\{[^}]*url\('\.\.\/assets\/fonts\/ZunigaMission-Regular-v3\.woff2'\)/.test(css));
t('body text is system-ui', rules.some((r) => /(^|,)\s*body\b/.test(r.sel) && /font-family:\s*system-ui/.test(r.body)));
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
  const tStart = first((s) => s.title.opacity > 0), pStart = first((s) => s.pad.opacity > 0);
  const tEnd = first((s) => s.title.opacity === 1 && s.title.scale === 1 && s.title.y === 0);
  t('title starts before the pad', tStart < pStart, `title ${tStart} ms, pad ${pStart} ms`);
  t('pad starts no later than title end + 0.2 s', pStart <= tEnd + 200, `pad ${pStart} ms, title end ${tEnd} ms`);
  t('pad starts after the title is under way (right after, not together)', pStart > tStart + 200);
  const fin = E.entranceState(END, { reduced: false });
  t('at done both reach opacity 1 / scale 1 / y 0', fin.done && [fin.title, fin.pad].every((o) => o.opacity === 1 && o.scale === 1 && o.y === 0));
  t('not done before the end', !E.entranceState(END - 10, { reduced: false }).done);
  let mono = true; let monoY = true;
  for (let i = 1; i < S.length; i++) for (const k of ['title', 'pad']) {
    if (S[i][1][k].opacity < S[i - 1][1][k].opacity - 1e-12) mono = false;
    if (S[i][1][k].y < S[i - 1][1][k].y - 1e-12) monoY = false;
  }
  t('opacity monotone non-decreasing (no flicker)', mono);
  t('rise monotone (y from below to 0)', monoY && S[0][1].title.y < 0);
  const o20 = E.entranceState(E.TITLE_DUR_MS * 0.1, { reduced: false }).title.opacity;
  t('opacity is eased (ease-out, not linear)', o20 > 0.1 / E.OPACITY_SPAN + 0.1, o20.toFixed(3));
  const s0 = S[0][1].title.scale, smax = Math.max(...S.map(([, s]) => Math.max(s.title.scale, s.pad.scale)));
  t('pop starts near 0.85 scale', s0 >= 0.8 && s0 <= 0.9, s0.toFixed(3));
  t('gentle overshoot (1 < max scale <= 1.05)', smax > 1 && smax <= 1.05, smax.toFixed(4));
  t('title pop ~0.9 s', E.TITLE_DUR_MS >= 700 && E.TITLE_DUR_MS <= 1100);
  // reduced motion
  const R = [];
  for (let ms = 0; ms <= 1000; ms += 2) R.push([ms, E.entranceState(ms, { reduced: true })]);
  const r200 = E.entranceState(200, { reduced: true });
  t('reduced motion: final pose by <= 200 ms', r200.done && [r200.title, r200.pad].every((o) => o.opacity === 1 && o.scale === 1 && o.y === 0));
  t('reduced motion: no overshoot, no scale, no rise', R.every(([, s]) => [s.title, s.pad].every((o) => o.scale === 1 && o.y === 0)));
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
t('#zp-copy exists with data-copy-slot + aria-label', !!copy && /\bdata-copy-slot\b/.test(copy[1]) && /aria-label="Copy placeholder"/.test(copy[1]));
const copyText = copy ? copy[2].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : null;
t('#zp-copy contains only "Copy goes here"', copyText === 'Copy goes here', JSON.stringify(copyText));
const bodyText = page.replace(/[\s\S]*<body>/, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
t('no invented copy: visible page text is only ZUNIGA PHILOSOPHY (no-JS fallback) / Copy goes here', bodyText === 'ZUNIGA PHILOSOPHY Copy goes here', JSON.stringify(bodyText));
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
t("widgets.js lists Zuniga Philosophy with href 'zuniga-philosophy/'", !!zw && zw.href === ZP + '/' && zw.title === 'Zuniga Philosophy' && zw.iconSrc === ZP + '/icon.svg' && has(zw.iconSrc));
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
const HOME_MODS = /harness\.js|widgets\.js|widget-ids\.js|chrome\.js|title\.js|layout\/|layout\.json|photo-tv\/|apps\//;
const homeHits = zpSrc.map(strip).flatMap((s) => [...s.matchAll(/(?:import\s*\(\s*|from\s+|src=|href=)['"]([^'"]+)['"]/g)].map((m) => m[1])).filter((u) => HOME_MODS.test(u));
t('no imports / src / href of home modules (harness, widgets, widget-ids, chrome, title, layout/, photo-tv/, apps/)', zpSrc.length > 0 && homeHits.length === 0 && !HOME_MODS.test(strip(allSrc)), homeHits.join(' '));
// import whitelist: the page's own zp-*.js, three, and exactly the two addons TextGeometry + FontLoader
const ALLOWED = new Set(['./zp-entrance.js', './zp-scene.js', 'three', 'three/addons/geometries/TextGeometry.js', 'three/addons/loaders/FontLoader.js']);
const jsSpecs = [land, sceneJs, rd(ZP + '/zp-entrance.js')].map(strip).flatMap((s) => [...s.matchAll(/(?:\bimport\s*\(\s*|\bfrom\s+|^\s*import\s+)['"]([^'"]+)['"]/gm)].map((m) => m[1]));
const badSpecs = jsSpecs.filter((s) => !ALLOWED.has(s));
t('JS imports only zp-*.js, three, TextGeometry, FontLoader', jsSpecs.includes('three/addons/loaders/FontLoader.js') && jsSpecs.includes('three/addons/geometries/TextGeometry.js') && badSpecs.length === 0, badSpecs.join(' '));
t('no post-processing (EffectComposer / passes / FXAA / RoundedBox addons)', !/postprocessing\/|EffectComposer|UnrealBloom|ShaderPass|OutputPass|FXAAShader|RoundedBoxGeometry|RoomEnvironment\.js/.test(strip(allSrc)));
const ZP_EXT = /\.(js|css|html|json)$/;
const sizeFiles = has(ZP) ? fs.readdirSync(path.join(root, ZP)).filter((f) => ZP_EXT.test(f)) : [];
const total = sizeFiles.reduce((n, f) => n + fs.statSync(path.join(root, ZP, f)).size, 0);
// t564u MEASURED CHANGE: budget 45 KB -> 52 KB, measured total 51689 B after adding the copy-option renderer + 3 options (preview-only review scaffolding)
// t577u MEASURED CHANGE: budget 52 -> 56 KB (measured 55133 B + the pad spin / drag maths and the content-height hero; ceil 54 + 2 headroom, within ceil+3)
t('zuniga-philosophy/*.js+*.css+*.html+*.json total < 56 KB', sizeFiles.length >= 5 && total < 56 * 1024, `${total} B over ${sizeFiles.length} files`);
const linkTag = (re) => [...page.matchAll(/<link\b[^>]*>/g)].map((m) => m[0]).find((l) => re.test(l)) || '';
const pFont = linkTag(/href="zp-title\.typeface\.json"/);
t('preload zp-title.typeface.json (as=fetch crossorigin)', /rel="preload"/.test(pFont) && /as="fetch"/.test(pFont) && /\bcrossorigin\b/.test(pFont));
const pWoff = linkTag(/href="\.\.\/assets\/fonts\/ZunigaMission-Regular-v3\.woff2"/);
t('preload the woff2 (as=font type=font/woff2 crossorigin)', /rel="preload"/.test(pWoff) && /as="font"/.test(pWoff) && /type="font\/woff2"/.test(pWoff) && /\bcrossorigin\b/.test(pWoff));
const mp = [...page.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);
const base = imP ? imP['three/addons/'] : '';
t('modulepreload three + TextGeometry + FontLoader (importmap URLs)', !!imP && mp.includes(imP.three) && mp.includes(base + 'geometries/TextGeometry.js') && mp.includes(base + 'loaders/FontLoader.js'), mp.join(' '));
t('importmap precedes every modulepreload', page.indexOf('type="importmap"') >= 0 && mp.length > 0 && page.indexOf('type="importmap"') < page.indexOf('rel="modulepreload"'));
t('font json fetched in parallel with the module imports (Promise.all)', /Promise\.all\(\[[^\]]*import\('\.\/zp-scene\.js'\)[^\]]*fontJson/.test(land) && /new FL\.FontLoader\(\)\.parse\(json\)/.test(land));
t('pixel ratio capped at 2 desktop / 1.5 phone', /Math\.min\(window\.devicePixelRatio \|\| 1, mobile \? 1\.5 : 2\)/.test(sceneJs) && !/setPixelRatio\((?!S\.pixelRatioFor|pixelRatioFor)/.test(land + sceneJs));
t('phone pad texture 1024 px wide (1536 desktop)', /buildPad\(THREE, k, maxAniso, mobile \? 1024 : 1536\)/.test(land));
t('renderer draws directly with MSAA (antialias: true), black clear kept', /antialias: true/.test(land) && /renderer\.render\(scene, camera\)/.test(sceneJs) && /setClearColor\(0x000000, 1\)/.test(sceneJs));
t('soft shadows kept (VSM, key castShadow, shadow radius / blurSamples)', /key\.castShadow = true/.test(sceneJs) && /key\.shadow\.radius = /.test(sceneJs) && /key\.shadow\.blurSamples = /.test(sceneJs));
const cssNoC = css.replace(/\/\*[\s\S]*?\*\//g, '');
t('vignette + film grain as one CSS overlay on #zp-hero (radial gradient + inline SVG noise, no extra request)',
  /#zp-hero::before\s*\{[^}]*radial-gradient\(/.test(cssNoC) && /#zp-hero::after\s*\{[^}]*url\("data:image\/svg\+xml,[^"]*feTurbulence/.test(cssNoC) && /pointer-events:\s*none/.test(cssNoC));
t('grain animation off under prefers-reduced-motion', /@media \(prefers-reduced-motion: reduce\)\s*\{\s*#zp-hero::after\s*\{\s*animation:\s*none/.test(cssNoC));
const fr = land.indexOf("mark('zp-scene-ready', 'zpReady')"), fstR = land.lastIndexOf('stage.render();', fr);
t("performance.mark('zp-scene-ready') + data-zp-ready=1 right after the first frame renders", fr > 0 && fstR > 0 && fr - fstR < 40 && /performance\.mark\(name\)/.test(land) && /document\.documentElement\.dataset\[flag\] = '1'/.test(land));
t("performance.mark('zp-entrance-done') + data-zp-done=1 when the entrance finishes", /if \(st\.done && !finalized\) \{\s*finalized = true;\s*mark\('zp-entrance-done', 'zpDone'\);/.test(land));

// ---------------- 10. t564u: bottom copy options (preview-only, ?copy=1|2|3), placeholder plans, no payment code ----------------
// Blake pt564u: "Before we launch we need to make the copy for the bottom and then set up the payment system."
const cj = jparse(ZP + '/copy-options.json');
const cjs = rd(ZP + '/zp-copy.js');
const plans = cj && cj.plans;
t('copy-options.json has exactly 3 options (ids 1..3)', !!cj && Array.isArray(cj.options) && cj.options.length === 3 && cj.options.map((o) => o.id).join() === '1,2,3');
t('plans are exactly Weekly $25 per week, Monthly $150 per month, Lifetime $1,000 once',
  !!plans && plans.length === 3 && plans[0].id === 'weekly' && plans[0].price === '$25' && plans[0].cadence === 'per week'
  && plans[1].id === 'monthly' && plans[1].price === '$150' && plans[1].cadence === 'per month'
  && plans[2].id === 'lifetime' && plans[2].price === '$1,000' && plans[2].cadence === 'once');
const optStrings = (o) => [o.headline, o.lead, o.getTitle, o.plansTitle, ...(o.bullets || [])];
const FACT = /\{\{fact:([^}]+)\}\}/g;
if (cj && Array.isArray(cj.options)) {
  for (const o of cj.options) {
    const ss = optStrings(o);
    const outside = ss.map((s) => String(s).replace(FACT, '')).join(' ');
    t(`option ${o.id}: headline + lead + 3-4 bullets (short, organized)`, !!o.headline && !!o.lead && o.bullets.length >= 3 && o.bullets.length <= 4 && o.lead.length < 240);
    t(`option ${o.id}: every number / count word is inside a fact marker`, !/\d/.test(outside) && !/\b(thirteen|thirty|hundred|thousand|million)\b/i.test(outside), outside.match(/\d+|thirteen|thirty|hundred|thousand/i) ? outside.match(/\d+|thirteen|thirty|hundred|thousand/i)[0] : '');
    t(`option ${o.id}: has fact markers and no stray braces`, ss.join(' ').match(FACT) && !/[{}]/.test(outside));
    t(`option ${o.id}: no quotation marks (no quoted book text), no song/book/author names`, !/["“”]/.test(ss.join(' ')) && !/dylan|ogilvy|hopkins|meditations|chronicles|atomic|willie|peart/i.test(ss.join(' ')));
    t(`option ${o.id}: implies the songwriting foundation without saying it outright`, /song|music|legal pad|notebook/i.test(o.headline) && !/foundation of my songwriting/i.test(ss.join(' ')));
  }
}
const zpAll = (has(ZP) ? fs.readdirSync(path.join(root, ZP)) : []).filter((f) => /\.(js|css|html|json|svg)$/.test(f)).map((f) => [f, rd(ZP + '/' + f)]);
t('no stripe / paypal / checkout / payment-link strings anywhere in zuniga-philosophy/', zpAll.length > 0 && zpAll.every(([, s]) => !/stripe\.com|js\.stripe|buy\.stripe|paypal|checkout|venmo|cash\.app|payment[_ -]?link/i.test(s)), 'the bare word "stripe" is the pad-drawing margin stripe, not payments');
t('no "David" anywhere in zuniga-philosophy/', zpAll.length > 0 && zpAll.every(([, s]) => !/david/i.test(s)));
t('copy-options.json has no URLs / hrefs', !!cj && !/https?:|href|\/\//i.test(JSON.stringify(cj)));
t('zp-copy.js exists, has no imports and no network beyond copy-options.json', cjs.length > 0 && !/\bimport\s*[({'"]/.test(cjs.replace(/import\.meta/g, '')) && /fetch\(new URL\('copy-options\.json', import\.meta\.url\)\)/.test(cjs) && (cjs.match(/fetch\(/g) || []).length === 1);
t('Join buttons: type=button, disabled + aria-disabled, data-plan, no link / navigation / handlers',
  /el\('button', 'zp-plan-join', 'Join'\)/.test(cjs) && /b\.type = 'button'/.test(cjs) && /b\.disabled = true/.test(cjs) && /b\.setAttribute\('aria-disabled', 'true'\)/.test(cjs) && /b\.dataset\.plan = p\.id/.test(cjs)
  && !/<a\b|createElement\(['"]a['"]\)|setAttribute\(['"]href|\.href\s*=|location\.(assign|replace)|window\.open|form/i.test(cjs) && !/zp-plan-join[^\n]*addEventListener/.test(cjs));
t('only ?copy=1|2|3 activates the renderer; failure = console.warn, placeholder stays', /want >= 1 && want <= 3/.test(cjs) && /console\.warn\('zp-copy:'/.test(cjs) && /render\(data, want\); \/\/ throws before any UI/.test(cjs));
t('renders after window load (never competes with the 3D entrance)', /addEventListener\('load', run/.test(cjs));
t('fact markers render dotted amber underline + "check" superscript with title "Needs Blake\'s read-back"',
  /f\.title = "Needs Blake's read-back"/.test(cjs) && /el\('sup', 'zp-fact-mark', 'check'\)/.test(cjs) && /\.zp-fact\s*\{[^}]*underline dotted #f5a623/.test(cssNoC));
t('review switcher "Option 1 | 2 | 3" with aria-label "Copy option preview", system-ui, >= 44 px buttons',
  /'aria-label', 'Copy option preview'/.test(cjs) && /'Option ' \+ o\.id/.test(cjs) && /\.zp-review-btn\s*\{[^}]*min-height:\s*(4[4-9]|[5-9]\d)px/.test(cssNoC) && /\.zp-review\s*\{[^}]*position:\s*fixed[^}]*system-ui/.test(cssNoC));
t('Join buttons >= 44 px tall; plan cards stack on phone (1 column) and sit in a row from 720 px', /\.zp-plan-join\s*\{[^}]*min-height:\s*(4[4-9]|[5-9]\d)px/.test(cssNoC)
  && /\.zp-plans\s*\{[^}]*grid-template-columns:\s*1fr;/.test(cssNoC) && /@media \(min-width: 720px\)\s*\{\s*\.zp-plans\s*\{\s*grid-template-columns:\s*repeat\(3, 1fr\)/.test(cssNoC));
t('Zuniga Mission only for the option headline + plan names (.zp-copy-title, .zp-plan-title); never in zp-copy.js / json',
  zmRules.some((r) => /\.zp-copy-title/.test(r.sel)) && zmRules.some((r) => /\.zp-plan-title/.test(r.sel)) && !/Zuniga Mission/.test(cjs) && !/Zuniga Mission/.test(JSON.stringify(cj || {}))
  && /\.zp-plan-price\s*\{[^}]*system-ui/.test(cssNoC) && /\.zp-plan-join\s*\{[^}]*system-ui/.test(cssNoC));
const sTags = [...page.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
const iLand = sTags.findIndex((s) => /src="zp-landing\.js"/.test(s)), iCopy = sTags.findIndex((s) => /src="zp-copy\.js"/.test(s));
t('index.html loads zp-copy.js as type=module + defer, after the 3D script (zp-landing.js)', iLand >= 0 && iCopy > iLand && /type="module"/.test(sTags[iCopy]) && /\bdefer\b/.test(sTags[iCopy]));
t('static #zp-copy still only "Copy goes here" (placeholder unchanged without ?copy)', copyText === 'Copy goes here' && !/zp-copy-on|zp-plan/.test(page));

// ---------------- 11. t577u: smaller title + pad, pad spins / drags like the home guitar, copy directly under the pad ----------------
// Blake pt577u: "The title needs to be smaller. The notebook needs to rotate like the other one and the notebook needs to be
// smaller. The copy is going to go directly underneath the notebook on the same page."
const SP = E.SPIN || {};
const homeSpin = /AMP9_SPIN = window\.__amp9Spin = \{ homeRadPerSec: ([\d.]+), amp8RadPerSec: [\d.]+, easeS: ([\d.]+) \}/.exec(home);
const homeSens = /SENS_TOUCH = \.(\d+), SENS_MOUSE = \.(\d+);/.exec(home);
const homeLoop = /showT > (\d+)\) \{ const u = Math\.min\(1, \(showT - \d+\) \/ AMP9_SPIN\.easeS\); showYaw \+= dt \* AMP9_SPIN\.homeRadPerSec \* u \* u \* \(3 - 2 \* u\)/.exec(home);
const homeDrag = /showYaw -= dx \* s \* ([\d.]+);/.exec(home), homeDamp = /sYaw \+= \(showYaw - sYaw\) \* damp\((\d+), dt\)/.exec(home);
t('spin constants = the home guitar (0.032 rad/s, 3 s delay, 2 s ease, sens 0.0048 / 0.0026 x 1.2, damp 12), parsed from index.html',
  !!homeSpin && !!homeSens && !!homeLoop && !!homeDrag && !!homeDamp && SP.radPerSec === +homeSpin[1] && SP.easeS === +homeSpin[2] && SP.delayS === +homeLoop[1]
  && SP.sensTouch === +('0.' + homeSens[1]) && SP.sensMouse === +('0.' + homeSens[2]) && SP.dragK === +homeDrag[1] && SP.damp === +homeDamp[1] && SP.radPerSec === 0.032, JSON.stringify(SP));
t('zp-entrance.js exports spinStep / dragYaw / dampK', typeof E.spinStep === 'function' && typeof E.dragYaw === 'function' && typeof E.dampK === 'function');
if (typeof E.spinStep === 'function' && typeof E.dragYaw === 'function') {
  const run = (secs, opts, st) => { st = st || { t: 0, yaw: 0 }; for (let i = 0; i < Math.round(secs * 100); i++) E.spinStep(st, 0.01, opts); return st; };
  t('no idle spin before 3 s', run(2.99).yaw === 0);
  const y4 = run(4).yaw, y5 = run(5).yaw, y6 = run(6).yaw;
  t('eased ramp 3 s -> 5 s (slower than full speed, monotone)', y4 > 0 && y4 < 0.032 * 1 * 0.5 && y5 > y4 && y5 < 0.032 * 2, `y4 ${y4.toFixed(5)} y5 ${y5.toFixed(5)}`);
  t('full 0.032 rad/s from 5 s on', Math.abs((y6 - y5) - 0.032) < 2e-4, (y6 - y5).toFixed(5));
  t('yaw after 5 s = smoothstep integral (0.032 * 1 s)', Math.abs(y5 - 0.032 * 1) < 2e-3 + 0.0002, y5.toFixed(5)); // integral of u*u*(3-2u) over 2 s = 1 s at full speed
  t('reduced motion: no idle spin ever', run(30, { reduced: true }).yaw === 0);
  const d = E.dragYaw(100, 'touch'), dm = E.dragYaw(100, 'mouse');
  t('drag yaw -= dx * s * 1.2 (touch 0.0048, mouse 0.0026), drag right turns the pad the guitar\'s way', Math.abs(d + 100 * 0.0048 * 1.2) < 1e-12 && Math.abs(dm + 100 * 0.0026 * 1.2) < 1e-12 && E.dragYaw(-50, 'touch') > 0);
  const st = run(8); E.spinStep(st, 0.01); const was = st.t; st.t = 0; // what a drag does (landing code: sp.t = 0)
  t('after a drag the clock restarts: no spin for 3 s again', run(2.9, undefined, { t: 0, yaw: 0 }).yaw === 0 && was > 3);
  t('dampK(dt) = 1 - exp(-12 dt)', Math.abs(E.dampK(0.016) - (1 - Math.exp(-12 * 0.016))) < 1e-12);
}
t('landing code: drag resets the spin clock (sp.t = 0), yaw only, pointer capture, no click handler', /sp\.yaw \+= dragYaw\(dx, e\.pointerType\); sp\.t = 0;/.test(land) && /setPointerCapture/.test(land) && !/addEventListener\('click'/.test(land) && !/pitch/i.test(strip(land).replace(/tiltX/g, '')));
t('landing code: spin starts after the entrance ends; reduced motion never calls the idle spin; pad yaw = tiltY + damped yaw; title untouched', /elapsed >= ENTRANCE_END_MS\) spinStep\(sp, sec, \{ reduced \}\)/.test(land) && /pad\.group\.rotation\.y = pad\.spec\.pose\.tiltY \+ shown/.test(land) && !/title\.mesh\.rotation/.test(land));
t('canvas touch-action: pan-y (css + js), so vertical page scrolling still works', /#zp-hero canvas\s*\{[^}]*touch-action:\s*pan-y/.test(cssNoC) && /canvas\.style\.touchAction = 'pan-y'/.test(land));
// sizes vs the pass-7 backup (HEAD 1c3a4a7): title size L * 0.16 -> x TITLE_SCALE, pad k 0.27 -> x PAD_SCALE
t('title ~60-65% of the old size (TITLE_SCALE 0.60-0.65), built at size * TITLE_SCALE', typeof E.TITLE_SCALE === 'number' && E.TITLE_SCALE >= 0.6 && E.TITLE_SCALE <= 0.65 && /const tsize = size \* TITLE_SCALE;/.test(land) && /const titleY = padY \+ pad\.top \+ tsize \* 0\.42/.test(land), String(E.TITLE_SCALE));
t('pad ~65-70% of the old size (PAD_SCALE 0.65-0.70), k = size * 0.27 * PAD_SCALE; pale cream colour unchanged', typeof E.PAD_SCALE === 'number' && E.PAD_SCALE >= 0.65 && E.PAD_SCALE <= 0.7 && /const k = size \* 0\.27 \* PAD_SCALE;/.test(land) && E.padSpec && E.padSpec().paper.color === '#f7e36b' && E.padSpec().pose.tiltX === -0.2, String(E.PAD_SCALE));
// layout: hero as tall as title + pad, #zp-copy right after
const heroRule = (/#zp-hero\s*\{([^}]*)\}/.exec(cssNoC) || [])[1] || '';
t('#zp-hero is not 100vh / 100svh (no empty full-screen floor)', !!heroRule && !/(^|[;\s])height:\s*100(s|d|l)?vh/.test(heroRule) && !/min-height:\s*(100|9\d)(s|d|l)?vh/.test(heroRule), heroRule.replace(/\s+/g, ' ').trim().slice(0, 90));
t('hero height set from title + pad extent (zp-landing.js resize), capped to the viewport', /hero\.style\.height = h \+ 'px'/.test(land) && /innerHeight \* 0\.92/.test(land));
const fadeM = /#zp-hero::before\s*\{[^}]*linear-gradient\(\s*to bottom,\s*transparent\s+calc\(100%\s*-\s*(\d+)px\),\s*#000\s*\)/.exec(cssNoC);
t('t577u: hero bottom fades into the page black (48-64 px linear-gradient transparent -> #000 on the pointer-events:none overlay), no seam above #zp-copy', !!fadeM && +fadeM[1] >= 48 && +fadeM[1] <= 64 && /#zp-hero::before,\s*#zp-hero::after\s*\{[^}]*pointer-events:\s*none/.test(cssNoC), fadeM ? fadeM[1] + ' px' : 'missing');
const copyRule = (/#zp-copy\s*\{([^}]*)\}/.exec(cssNoC) || [])[1] || '';
const mTop = /margin:\s*(\d+)(px)?\s+auto/.exec(copyRule);
t('#zp-copy follows the hero directly in the same flow (top margin <= 24 px, not fixed / absolute)', !!mTop && +mTop[1] <= 24 && !/position:\s*(fixed|absolute)/.test(copyRule));
const mainHtml = /<main>([\s\S]*)<\/main>/.exec(page);
t('#zp-copy is the next sibling after #zp-hero in <main>', !!mainHtml && /<\/section>\s*<section id="zp-copy"/.test(mainHtml[1]));
t('?copy=1..3 options still render in the slot under the pad (zp-copy.js targets #zp-copy)', /getElementById\('zp-copy'\)|querySelector\('#zp-copy'\)/.test(cjs));

console.log(fails ? `FAIL t560u-zp-landing (${fails})` : 'PASS t560u-zp-landing');
process.exit(fails ? 1 : 0);
