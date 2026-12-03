// | t640u-skin-manifests | t640u / t646u / t667u | model skins (PLAN rev 3.1 step 7; F3, F12, H13) | `node checks/t640u-skin-manifests.mjs [root]` (Node, ~3 s); `--plants` runs the planted drifts |
// Gating check for t640u step 7. Node only, no browser, no network.
// (0) shared/skin.js exports resolveSkin, loadSkin, makeCanvasTexture, canvasSize, fitText; every shared/models.js MODELS entry's
//     skin manifest exists and default-exports { id (= the MODELS id), base, textures, canvas, budget }.
// (1) SNAPSHOT: the resolved table per tier equals the file-per-device data of HEAD fc2ce32. The snapshot is the verbatim source
//     text below (index.html `const files`, `FALLBACK`, `texSet`; amp13/amp.js `const specs`; photo-tv.js NEON_CW / NEON_CH), each
//     VERIFIED at run time to be in `git show fc2ce32:<file>` of the repo holding this check (so it cannot drift with a new table),
//     then evaluated for phone (MOBILE / AMP10_PHONE = true) and desktop. Guitar: url (assets/ + file), srgb + repeat (texSet: all
//     true), fallback colour. Amp: url (amp13/assets/ + file), srgb (= color), repeat. Panel: canvasSize signW / signH = 1024 / 192
//     on BOTH tiers. Same key set and key order.
// (2) GENERIC, every manifest: each desktop and phone file exists; each phone variant has the desktop aspect within 1% and
//     bytes <= the desktop file.
// (3) BUDGET, every manifest: sum of phone-variant bytes <= budget.phoneTotalBytes (when a number); estimated phone texture memory
//     (w * h * 4 * 1.33 over every key's phone-tier file, the t633u / t636u formula) <= budget.phoneTexMB (when a number). The
//     budget numbers are pinned to what the older checks pin: amp 400000 B / 16 MB (t636u), guitar 40 MB (t633u), panel 0 B.
// (4) OWNERS: index.html imports models/guitar.skin.js and loads through loadSkin(THREE, GUITAR_SKIN, { tier: MOBILE, ... });
//     amp.js loadTextures loads through loadSkin with AMP_SKIN and tier AMP10_PHONE, and prefetchAmpTextures goes through
//     loadTextures (one path); photo-tv.js reads NEON_CW / NEON_CH through canvasSize(PANEL_SKIN, ...) and fits both lettering
//     canvases with fitText (the two inline copies are gone); none of the old tables (files / FALLBACK / specs) is left in code.
// (5) BEHAVIOUR (shared/skin.js run in Node with a stub THREE): resolveSkin is pure (input not mutated, same output twice);
//     loadSkin resolves (never rejects) with null for a file that errors and a texture for one that loads, styles each texture
//     (own, colorSpace from color, wrap from repeat, anisotropy), calls onEach once per key, and a background retry that lands
//     calls onEach(..., { late: true }); a manifest that throws resolves {}; makeCanvasTexture keeps canvasTex's defaults
//     (sRGB, repeat) and anisotropy; fitText = the old inline maths (120 px measure, floor, cap) on a grid of text widths.
// Fails before (HEAD fc2ce32 copy: no manifests, no shared/skin.js): checks/logs/t640u-skin-manifests-before.log;
// passes after: -after.log; planted drifts (temp copies, nothing in <root> written): -plants.log (`--plants`).
// Exits nonzero on fail.
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { imageSize, stubDom } from './lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SNAP_REV = 'fc2ce32';

// ---------- the HEAD fc2ce32 snapshot, verbatim (verified against git at run time) ----------
const SNAP = {
  guitarFiles: { file: 'index.html', text: "const files = { top: MOBILE ? 'phone/top-1536-q90.webp' : 'top-2048-v2.jpg', wood: MOBILE ? 'phone/wood-768.webp' : 'wood-1024.jpg', maple: 'maple.jpg', headFace: MOBILE ? 'phone/headstock-face-sym.webp' : 'headstock-face-sym.jpg', knobVol: 'knob-volume.jpg', knobTone: 'knob-tone.jpg', knobSkirt: 'knob-skirt.jpg', label1225: 'label-1225.jpg', labelBPZ: 'label-bpz.jpg' };" },
  guitarFallback: { file: 'index.html', text: 'const FALLBACK = { top: 0x2b060a, wood: 0x2c0409, maple: 0xb47b55, headFace: 0x3d2e24, knobVol: 0xddd3bb, knobTone: 0xe1d6bd, knobSkirt: 0xe3d7b9, label1225: 0xeb3e4a, labelBPZ: 0xee414d };' },
  guitarTexSet: { file: 'index.html', text: 'const texSet = (t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Q.aniso; return t; };' },
  guitarLoad: { file: 'index.html', text: "loadTexture(THREE, 'assets/' + f," },
  ampSpecs: { file: 'amp13/amp.js', text: `  const specs = {
    tolex: ['tolex.jpg', true, true],
    normal: ['tolex-normal.jpg', false, true],
    grille: [AMP10_PHONE ? 'phone/grille-512.webp' : 'grille.jpg', true, true],
    leather: ['leather.jpg', true, true],
    panel: [AMP10_PHONE ? 'phone/panel-1536.webp' : 'panel.jpg', true, false],
    // amp10 (Blake t196u) 10d: phones get a 1024x115 webp of the rear strip (was 2048x230, 1.8 MB level-0); desktop unchanged
    rearStrip: [AMP10_PHONE ? 'phone/rear-strip-1024.webp' : 'rear-strip.jpg', true, false],
    rear: [AMP10_PHONE ? 'phone/rear-768.webp' : 'rear.jpg', true, false],
    speaker: [AMP10_PHONE ? 'phone/speaker-512.webp' : 'speaker.jpg', true, false],
    chromeRough: ['chrome-rough.jpg', false, true],
    badge: [AMP10_PHONE ? 'phone/badge-768.webp' : 'badge-amp7.webp', true, false],
    zingaro: [AMP10_PHONE ? 'phone/zingaro-768.webp' : 'zingaro-logo4-cutout-amp7.webp', true, false],
    knobCap: ['knob-1-inlay-extended-amp7.webp', true, false],
    leg: ['leg-amp8.webp', true, false],  // amp8 (Blake t174u/t178u): tilt-back leg photo, 124x1024 webp+alpha
    handle5: [AMP10_PHONE ? 'phone/handle-768.webp' : 'handle-red5-amp9.webp', true, false]   // amp9 (Blake t188u): red handle #5 grain + stitching, 1024x256
  };` },
  ampStyle: { file: 'amp13/amp.js', text: `            t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            t.wrapS = t.wrapT = repeat
              ? THREE.RepeatWrapping
              : THREE.ClampToEdgeWrapping;` },
  ampUrl: { file: 'amp13/amp.js', text: 'new URL(file, base).href' },
  panelCanvas: { file: 'photo-tv/photo-tv.js', text: 'const NEON_CW = 1024, NEON_CH = 192, SIGN_TEXT_W = 800;' },
  panelFit: { file: 'photo-tv/photo-tv.js', text: "    let px = 120; g.font = px + 'px ' + family;\n    const tw = g.measureText(NEON_TEXT).width || 1; px = Math.min(104, Math.floor(px * SIGN_TEXT_W / tw));" },
};
const BUDGET_PINS = { guitar: { phoneTotalBytes: null, phoneTexMB: 40 }, amp: { phoneTotalBytes: 400000, phoneTexMB: 16 }, 'photo-panel': { phoneTotalBytes: 0, phoneTexMB: null },
  notebook: { phoneTotalBytes: 0, phoneTexMB: 8 }, 'gold-title': { phoneTotalBytes: 0, phoneTexMB: 0 } };   // t640u step 12 MEASUREMENT CHANGE: + the ZP notebook (no image files; pinned to its manifest); t704u MC: + gold-title (no files, no textures)
const BASES = { guitar: 'assets/', amp: 'amp13/assets/', 'photo-panel': 'photo-tv/', notebook: '', 'gold-title': '' };   // t640u step 12 MC: + notebook (code-drawn: no base); t704u MC: + gold-title

const objOf = (text) => text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
function snapshotTables() {
  const g = (tier) => new Function('MOBILE', 'return ' + objOf(SNAP.guitarFiles.text))(tier);
  const fb = new Function('return ' + objOf(SNAP.guitarFallback.text))();
  const a = (tier) => new Function('AMP10_PHONE', 'return ' + objOf(SNAP.ampSpecs.text))(tier);
  const guitar = {}, amp = {};
  for (const tier of [true, false]) {
    const t = tier ? 'phone' : 'desktop';
    guitar[t] = Object.fromEntries(Object.entries(g(tier)).map(([k, f]) => [k, { url: 'assets/' + f, srgb: true, repeat: true, fallback: fb[k] }]));
    amp[t] = Object.fromEntries(Object.entries(a(tier)).map(([k, [f, color, repeat]]) => [k, { url: 'amp13/assets/' + f, srgb: color, repeat, fallback: null }]));
  }
  const [, cw, ch] = SNAP.panelCanvas.text.match(/NEON_CW = (\d+), NEON_CH = (\d+)/);
  return { guitar, amp, panel: { signW: +cw, signH: +ch } };
}

// ---------- strip comments for the owner pins (keeps strings) ----------
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');

export async function runCheck(root, log = console.log) {
  let fails = 0;
  const ok = (c, m) => { log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; return c; };
  const rd = (rel) => { try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch (_) { return null; } };
  const imp = async (rel) => import(pathToFileURL(path.join(root, rel)).href + '?t=' + Date.now() + Math.random());

  // (1a) snapshot verified against git
  for (const [k, s] of Object.entries(SNAP)) {
    let src = null;
    try { src = execFileSync('git', ['-C', path.resolve(HERE, '..'), 'show', `${SNAP_REV}:${s.file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); } catch (_) { }
    ok(src != null && src.includes(s.text), `(1) snapshot ${k} is verbatim in git show ${SNAP_REV}:${s.file}`);
  }
  const S = snapshotTables();

  // (0) module + manifests
  let K = null;
  try { K = await imp('shared/skin.js'); } catch (e) { log('     shared/skin.js: ' + e.message); }
  const fns = ['resolveSkin', 'loadSkin', 'makeCanvasTexture', 'canvasSize', 'fitText'];
  ok(!!K && fns.every((f) => typeof K[f] === 'function'), `(0) shared/skin.js exports ${fns.join(', ')}`);
  let MODELS = null;
  try { MODELS = (await imp('shared/models.js')).MODELS; } catch (e) { log('     shared/models.js: ' + e.message); }
  ok(Array.isArray(MODELS) && MODELS.length === 5, '(0) shared/models.js MODELS has the 5 models (t640u step 12 MEASUREMENT CHANGE: 3 -> 4, + the ZP notebook; t704u MC: 4 -> 5, + gold-title)');
  const M = {};
  for (const m of MODELS || []) {
    let man = null;
    try { man = (await imp(m.skin)).default; } catch (e) { log(`     ${m.skin}: ${e.code || ''} ${e.message.split('\n')[0]}`); }
    const shape = !!man && man.id === m.id && typeof man.base === 'string' && man.textures && typeof man.textures === 'object' && man.canvas && typeof man.canvas === 'object' && man.budget && typeof man.budget === 'object';
    ok(shape, `(0) ${m.skin} exists and default-exports { id: '${m.id}', base, textures, canvas, budget }`);
    if (shape) M[m.id] = { file: m.skin, man };
  }
  for (const [id, b] of Object.entries(BASES)) if (M[id]) ok(M[id].man.base === b, `(0) ${M[id].file} base is '${b}' (got '${M[id].man.base}')`);
  if (!K || !fns.every((f) => typeof K[f] === 'function') || Object.keys(M).length !== 5) {   // t640u step 12 MC: 3 -> 4; t704u MC: 4 -> 5
  log(`FAILED (${fails})`); return fails; }

  // (1b) resolved per tier == snapshot
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const tier of [true, false]) {
    const t = tier ? 'phone' : 'desktop';
    for (const id of ['guitar', 'amp']) {
      const got = K.resolveSkin(M[id].man, tier), want = S[id][t];
      ok(same(Object.keys(got), Object.keys(want)), `(1) ${id} ${t}: same keys in the same order as ${SNAP_REV} (${Object.keys(got).join(',')})`);
      for (const k of Object.keys(want)) ok(same(got[k], want[k]), `(1) ${id} ${t} ${k}: ${JSON.stringify(got[k])} = ${SNAP_REV} ${JSON.stringify(want[k])}`);
    }
    for (const k of ['signW', 'signH']) {
      let v = null; try { v = K.canvasSize(M['photo-panel'].man, k, tier); } catch (_) { }
      ok(v === S.panel[k], `(1) photo-panel ${t} canvasSize ${k} = ${v} (${SNAP_REV} ${S.panel[k]})`);
    }
  }
  ok(Object.keys(K.resolveSkin(M['photo-panel'].man, true)).length === 0, '(1) photo-panel has no image-file textures (all code-drawn)');

  // (2) generic: files exist, phone aspect within 1%, phone bytes <= desktop
  const info = (rel) => { const fp = path.join(root, rel); if (!fs.existsSync(fp)) return null; const b = fs.readFileSync(fp); try { const [w, h] = imageSize(b); return { w, h, bytes: b.length }; } catch (_) { return { w: 0, h: 0, bytes: b.length, bad: true }; } };
  const est = {};
  for (const [id, { file, man }] of Object.entries(M)) {
    let mem = 0, phoneBytes = 0;
    for (const [k, e] of Object.entries(man.textures)) {
      const d = info(man.base + e.desktop);
      ok(!!d && !d.bad, `(2) ${id} ${k} desktop ${man.base}${e.desktop} exists${d ? ` (${d.w}x${d.h}, ${d.bytes} B)` : ''}`);
      let use = d;
      if (e.phone) {
        const p = info(man.base + e.phone);
        if (ok(!!p && !p.bad, `(2) ${id} ${k} phone ${man.base}${e.phone} exists${p ? ` (${p.w}x${p.h}, ${p.bytes} B)` : ''}`) && d && !d.bad) {
          const a = p.w / p.h, ra = d.w / d.h;
          ok(Math.abs(a - ra) / ra <= 0.01, `(2) ${id} ${k} phone aspect ${a.toFixed(4)} within 1% of desktop ${ra.toFixed(4)}`);
          ok(p.bytes <= d.bytes, `(2) ${id} ${k} phone bytes ${p.bytes} <= desktop ${d.bytes}`);
          phoneBytes += p.bytes;
        }
        use = p;
      }
      if (use && !use.bad) mem += use.w * use.h * 4 * 1.33;
    }
    est[id] = { mem, phoneBytes };
    // (3) budget
    const b = man.budget, pin = BUDGET_PINS[id];
    ok(b.phoneTotalBytes === pin.phoneTotalBytes && b.phoneTexMB === pin.phoneTexMB, `(3) ${file} budget ${JSON.stringify(b)} = the pinned caps ${JSON.stringify(pin)} (t633u / t636u)`);
    if (typeof b.phoneTotalBytes === 'number') ok(phoneBytes <= b.phoneTotalBytes, `(3) ${id} phone-variant bytes ${phoneBytes} <= budget.phoneTotalBytes ${b.phoneTotalBytes}`);
    if (typeof b.phoneTexMB === 'number') ok(mem / 1048576 <= b.phoneTexMB, `(3) ${id} phone texture memory est. ${(mem / 1048576).toFixed(1)} MB <= budget.phoneTexMB ${b.phoneTexMB}`);
  }

  // (4) owners load through the skin; old tables gone
  const html = stripComments(rd('index.html') || ''), amp = stripComments(rd('amp13/amp.js') || ''), ptv = stripComments(rd('photo-tv/photo-tv.js') || '');
  ok(/^import \{ loadSkin \} from '\.\/shared\/skin\.js';/m.test(html) && /^import GUITAR_SKIN from '\.\/models\/guitar\.skin\.js';/m.test(html), '(4) index.html imports loadSkin and models/guitar.skin.js');
  ok(/^const TXP = loadSkin\(THREE, GUITAR_SKIN, \{ tier: MOBILE, aniso: Q\.aniso, onEach: /m.test(html), '(4) index.html TXP = loadSkin(THREE, GUITAR_SKIN, { tier: MOBILE, aniso: Q.aniso, onEach })');
  ok(/const c = entry\.fallback;/.test(html) && !/\bFALLBACK\s*=/.test(html) && !/\bconst files\s*=/.test(html) && !/\bloadTexture\(/.test(html), '(4) index.html: fallback colour from the manifest entry; no FALLBACK / files table / direct loadTexture left');
  ok(/^import \{ loadSkin \} from '\.\.\/shared\/skin\.js';/m.test(amp) && /^import AMP_SKIN from '\.\/amp\.skin\.js';/m.test(amp), '(4) amp.js imports loadSkin and ./amp.skin.js');
  ok(/^function loadTextures\(base, aniso, bag\) \{\n  return loadSkin\(THREE, \{ \.\.\.AMP_SKIN, base \}, \{ tier: AMP10_PHONE, aniso, own: v => bag\.own\(v\) \}\);\n\}/m.test(amp), '(4) amp.js loadTextures = loadSkin(THREE, { ...AMP_SKIN, base }, { tier: AMP10_PHONE, aniso, own })');
  {
    const pre = amp.slice(amp.indexOf('export function prefetchAmpTextures'), amp.indexOf('export function prefetchAmpTextures') + 900);
    const mount = amp.match(/tx = await loadTextures\(base, aniso, bag\);/g) || [];
    ok(/loadTextures\(base, 1, loose\)/.test(pre) && mount.length === 1 && !/\bconst specs\s*=/.test(amp) && !/\.load\(/.test(amp.replace(/\.load\(\s*\)/g, '')), '(4) amp.js: prefetchAmpTextures and mountAmp both go through loadTextures (one path); no specs table / direct loader.load left');
  }
  ok(/^import \{ makeCanvasTexture, canvasSize, fitText \} from '\.\.\/shared\/skin\.js';/m.test(ptv) && /^import PANEL_SKIN from '\.\/panel\.skin\.js';/m.test(ptv), '(4) photo-tv.js imports makeCanvasTexture, canvasSize, fitText and ./panel.skin.js');
  ok(/^const NEON_CW = canvasSize\(PANEL_SKIN, 'signW', PHONE_TIER\), NEON_CH = canvasSize\(PANEL_SKIN, 'signH', PHONE_TIER\),/m.test(ptv), '(4) photo-tv.js NEON_CW / NEON_CH = canvasSize(PANEL_SKIN, signW / signH, PHONE_TIER)');
  ok((ptv.match(/const px = fitText\(g, NEON_TEXT, family, SIGN_TEXT_W, SIGN_MAX_PX\);/g) || []).length === 2 && /const SIGN_MAX_PX = 104;/.test(ptv) && !/measureText\(/.test(ptv) && !/Math\.min\(104,/.test(ptv), '(4) photo-tv.js: both lettering canvases fit with fitText (SIGN_MAX_PX 104); no inline measure / fit copy left');
  ok(/function canvasTex\(w, h, draw, srgb = true, repeat = true\) \{\n  return makeCanvasTexture\(THREE, w, h, draw, \{ srgb, repeat, aniso: 2 \}\);\n\}/.test(ptv) && !/new THREE\.CanvasTexture\(/.test(ptv), '(4) photo-tv.js canvasTex is a thin caller of makeCanvasTexture (aniso 2, same defaults)');

  // (5) behaviour
  const K2 = K;
  {
    const man = { id: 'x', base: 'b/', textures: { a: { desktop: 'a.jpg', phone: 'p/a.webp', color: true, repeat: false, fallback: 0x123456 }, n: { desktop: 'n.jpg', color: false, repeat: true } }, canvas: { c: { desktop: 10, phone: 5 } }, budget: {} };
    const snap = JSON.stringify(man), r1 = K2.resolveSkin(man, true), r2 = K2.resolveSkin(man, true);
    ok(JSON.stringify(man) === snap && same(r1, r2) && same(r1, { a: { url: 'b/p/a.webp', srgb: true, repeat: false, fallback: 0x123456 }, n: { url: 'b/n.jpg', srgb: false, repeat: true, fallback: null } })
      && same(K2.resolveSkin(man, false).a, { url: 'b/a.jpg', srgb: true, repeat: false, fallback: 0x123456 }) && same(K2.resolveSkin(man, 'phone'), r1) && same(K2.resolveSkin(man, 'desktop'), K2.resolveSkin(man, false)),
    '(5) resolveSkin: pure (input unchanged, same output twice), phone file on phone tier, desktop otherwise, srgb / repeat / fallback carried');
    ok(K2.canvasSize(man, 'c', true) === 5 && K2.canvasSize(man, 'c', false) === 10, '(5) canvasSize reads the tier value');
    // stub THREE: '.jpg' loads; 'p/a.webp' errors once then loads on the first retry (1 s)
    const tries = {};
    const THREE = { SRGBColorSpace: 'srgb', NoColorSpace: 'none', RepeatWrapping: 'rep', ClampToEdgeWrapping: 'clamp',
      TextureLoader: class { load(u, okf, _p, err) { tries[u] = (tries[u] || 0) + 1; setTimeout(() => (/\.webp$/.test(u) && tries[u] === 1 ? err(new Error('stub')) : okf({ url: u })), 0); } } };
    const owned = [], each = [];
    let rejected = false;
    const out = await K2.loadSkin(THREE, man, { tier: true, aniso: 3, own: (t) => owned.push(t.url), onEach: (k, t, i) => each.push([k, t ? t.url : null, i.late, i.entry.url]) }).catch(() => { rejected = true; return null; });
    ok(!rejected && out && out.a === null && out.n && out.n.colorSpace === 'none' && out.n.wrapS === 'rep' && out.n.wrapT === 'rep' && out.n.anisotropy === 3,
      `(5) loadSkin resolves (never rejects): failed key null, loaded key styled from the manifest (${JSON.stringify(out)})`);
    await new Promise((r) => setTimeout(r, 1300));
    const late = each.find((e) => e[0] === 'a' && e[2] === true);
    ok(same(each.filter((e) => !e[2]).map((e) => e[0]).sort(), ['a', 'n']) && each.filter((e) => !e[2] && e[0] === 'a')[0][1] === null && !!late && late[1] === 'b/p/a.webp' && owned.includes('b/p/a.webp') && owned.includes('b/n.jpg'),
      `(5) loadSkin onEach: once per key when settled, again with late: true when the retry lands (own() called for both): ${JSON.stringify(each)}`);
    let rej2 = false; const bad = await K2.loadSkin(THREE, null, {}).catch(() => { rej2 = true; });
    const warn = console.warn, warned = []; console.warn = (...a) => warned.push(String(a[0]));   // the expected '[skin] onEach failed' lines
    let rej3 = false, bad2;
    try { bad2 = await K2.loadSkin(THREE, man, { tier: true, onEach: () => { throw new Error('planted onEach'); } }).catch(() => { rej3 = true; }); } finally { console.warn = warn; }
    ok(!rej2 && same(bad, {}) && !rej3 && !!bad2 && warned.filter((w) => w.startsWith('[skin] onEach failed')).length === 2, `(5) loadSkin never rejects: null manifest -> {}, a throwing onEach is contained and logged (${warned.length} warnings)`);
    // makeCanvasTexture + fitText (stub DOM / canvas from checks/lib.mjs)
    stubDom();
    const T3 = { SRGBColorSpace: 'srgb', RepeatWrapping: 'rep', CanvasTexture: function (c) { this.image = c; } };
    let drawn = null;
    const t1 = K2.makeCanvasTexture(T3, 64, 32, (g, w, h) => { drawn = [w, h, g.canvas.width, g.canvas.height]; });
    const t2 = K2.makeCanvasTexture(T3, 8, 8, () => { }, { srgb: false, repeat: false, aniso: 2 });
    ok(same(drawn, [64, 32, 64, 32]) && t1.colorSpace === 'srgb' && t1.wrapS === 'rep' && t1.wrapT === 'rep' && t1.anisotropy === undefined && t2.colorSpace === undefined && t2.wrapS === undefined && t2.anisotropy === 2,
      '(5) makeCanvasTexture: draws on a w x h canvas; defaults sRGB + repeat (canvasTex), opt-outs honoured, anisotropy only when given');
    let bad3 = 0;
    for (const chars of [1, 5, 10, 17, 30, 60]) for (const scale of [0.3, 0.5, 0.75, 1]) {
      const g = { font: '', measureText(t) { return { width: t.length * parseFloat(this.font) * scale }; } };
      const text = 'x'.repeat(chars);
      let px = 120; g.font = px + 'px F';   // the old inline maths (fc2ce32 photo-tv.js:73-74)
      const tw = g.measureText(text).width || 1; px = Math.min(104, Math.floor(px * 800 / tw));
      const g2 = { font: '', measureText: g.measureText };
      const got = K2.fitText(g2, text, 'F', 800, 104);
      if (got !== px || g2.font !== '120px F') bad3++;
    }
    const gz = { font: '', measureText() { return { width: 0 }; } };
    ok(bad3 === 0 && K2.fitText(gz, '', 'F', 800, 104) === 104, `(5) fitText = the old inline fit (120 px measure, floor, cap; zero width measures as 1) on 24 widths (${bad3} differ)`);
  }
  log(fails ? `FAILED (${fails})` : 'ALL PASS');
  return fails;
}

// ---------- planted drifts (temp copies; nothing under <root> is written) ----------
// Text files are copied; asset directories are copied as per-file symlinks so a plant can replace one image.
function fakeWebp(w, h, bytes) {   // VP8X header with the given size, zero-padded to `bytes`
  const b = Buffer.alloc(Math.max(30, bytes));
  b.write('RIFF', 0, 'latin1'); b.writeUInt32LE(b.length - 8, 4); b.write('WEBP', 8, 'latin1'); b.write('VP8X', 12, 'latin1');
  b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3);
  return b;
}
async function plants(root) {
  const TEXT = ['index.html', 'shared', 'models', 'amp13/amp.js', 'amp13/amp.skin.js', 'photo-tv/photo-tv.js', 'photo-tv/panel.skin.js', 'zuniga-philosophy/notebook.skin.js'];   // t640u step 12 MC: + the notebook manifest (MODELS row 4)
  const LINKDIRS = ['assets', 'amp13/assets'];
  const mk = () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't640u-skin-plant-'));
    const cp = (rel) => { const s = path.join(root, rel), d = path.join(tmp, rel); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.cpSync(s, d, { recursive: true }); };
    for (const r of TEXT) cp(r);
    const link = (rel) => { fs.mkdirSync(path.join(tmp, rel), { recursive: true }); for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) { if (e.isDirectory()) link(path.join(rel, e.name)); else fs.symlinkSync(path.join(root, rel, e.name), path.join(tmp, rel, e.name)); } };
    for (const r of LINKDIRS) link(r);
    return tmp;
  };
  const edit = (tmp, rel, from, to) => { const f = path.join(tmp, rel), s = fs.readFileSync(f, 'utf8'); if (s.split(from).length !== 2) throw new Error(`plant target not found once in ${rel}: ${from}`); fs.writeFileSync(f, s.replace(from, to)); };
  const swap = (tmp, rel, buf) => { const f = path.join(tmp, rel); fs.rmSync(f); fs.writeFileSync(f, buf); };
  const P = [
    ['wrong phone file (guitar top -> the wood WebP)', (t) => edit(t, 'models/guitar.skin.js', "phone: 'phone/top-1536-q90.webp'", "phone: 'phone/wood-768.webp'"), /^FAIL \(1\) guitar phone top: /m],
    ['worse aspect (amp grille phone file 512x400, same name)', (t) => swap(t, 'amp13/assets/phone/grille-512.webp', fakeWebp(512, 400, 20000)), /^FAIL \(2\) amp grille phone aspect /m],
    ['bigger than desktop (amp speaker phone file 40000 B > 36420 B, same name and size)', (t) => swap(t, 'amp13/assets/phone/speaker-512.webp', fakeWebp(512, 512, 40000)), /^FAIL \(2\) amp speaker phone bytes 40000 <= desktop/m],
    ['phone variant missing (guitar wood phone file deleted)', (t) => fs.rmSync(path.join(t, 'assets/phone/wood-768.webp')), /^FAIL \(2\) guitar wood phone assets\/phone\/wood-768\.webp exists/m],
    ['srgb drift (amp normal map color: true)', (t) => edit(t, 'amp13/amp.skin.js', "normal: { desktop: 'tolex-normal.jpg', color: false", "normal: { desktop: 'tolex-normal.jpg', color: true"), /^FAIL \(1\) amp phone normal: /m],
    ['repeat drift (amp panel repeat: true)', (t) => edit(t, 'amp13/amp.skin.js', "phone: 'phone/panel-1536.webp', color: true, repeat: false", "phone: 'phone/panel-1536.webp', color: true, repeat: true"), /^FAIL \(1\) amp desktop panel: /m],
    ['fallback colour drift (guitar top 0x2b060b)', (t) => edit(t, 'models/guitar.skin.js', 'fallback: 0x2b060a', 'fallback: 0x2b060b'), /^FAIL \(1\) guitar desktop top: /m],
    ['key dropped (guitar labelBPZ removed)', (t) => edit(t, 'models/guitar.skin.js', "    labelBPZ: { desktop: 'label-bpz.jpg', color: true, repeat: true, fallback: 0xee414d },\n", ''), /^FAIL \(1\) guitar phone: same keys/m],
    ['smaller phone sign canvas (panel signW phone 512)', (t) => edit(t, 'photo-tv/panel.skin.js', 'signW: { desktop: 1024, phone: 1024 }', 'signW: { desktop: 1024, phone: 512 }'), /^FAIL \(1\) photo-panel phone canvasSize signW = 512/m],
    ['loosened budget (amp phoneTexMB 32)', (t) => edit(t, 'amp13/amp.skin.js', 'phoneTexMB: 16', 'phoneTexMB: 32'), /^FAIL \(3\) amp13\/amp\.skin\.js budget /m],
    ['over budget (amp phoneTotalBytes cap 300000: the 385652 B of phone variants exceed it; the pin also catches the edit)', (t) => { edit(t, 'amp13/amp.skin.js', 'phoneTotalBytes: 400000', 'phoneTotalBytes: 300000'); }, /^FAIL \(3\) amp phone-variant bytes \d+ <= budget\.phoneTotalBytes 300000/m],
    ['manifest missing (models/guitar.skin.js deleted)', (t) => fs.rmSync(path.join(t, 'models/guitar.skin.js')), /^FAIL \(0\) models\/guitar\.skin\.js exists/m],
    ['owner bypass (index.html loads with tier true)', (t) => edit(t, 'index.html', 'loadSkin(THREE, GUITAR_SKIN, { tier: MOBILE,', 'loadSkin(THREE, GUITAR_SKIN, { tier: true,'), /^FAIL \(4\) index\.html TXP = loadSkin/m],
    // (the planted loader text is split so this file adds no interim-search hit)
    ['prefetch bypass (prefetchAmpTextures with its own loader)', (t) => edit(t, 'amp13/amp.js', 'const promise = loadTextures(base, 1, loose)', 'const promise = Promise.resolve(new THREE.' + 'TextureLoader().load(base))'), /^FAIL \(4\) amp\.js: prefetchAmpTextures and mountAmp/m],
    ['fit copy back (photo-tv glow inline fit)', (t) => edit(t, 'photo-tv/photo-tv.js', "    const px = fitText(g, NEON_TEXT, family, SIGN_TEXT_W, SIGN_MAX_PX);   // t640u step 7 (H13): shared/skin.js\n    g.font = px + 'px ' + family; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';\n    const tx = w / 2, ty = h / 2 + px * 0.04;\n    g.shadowColor", "    let px = 120; g.font = px + 'px ' + family;\n    const tw = g.measureText(NEON_TEXT).width || 1; px = Math.min(104, Math.floor(px * SIGN_TEXT_W / tw));\n    g.font = px + 'px ' + family; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';\n    const tx = w / 2, ty = h / 2 + px * 0.04;\n    g.shadowColor"), /^FAIL \(4\) photo-tv\.js: both lettering canvases fit with fitText/m],
    ['fitText maths drift (cap 105)', (t) => edit(t, 'shared/skin.js', 'return Math.min(maxPx, Math.floor(px * maxW / tw));', 'return Math.min(maxPx + 1, Math.floor(px * maxW / tw));'), /^FAIL \(5\) fitText = the old inline fit/m],
    ['loadSkin styling drift (no anisotropy)', (t) => edit(t, 'shared/skin.js', "if (typeof o.aniso === 'number') t.anisotropy = o.aniso;\n      return t;", 'return t;'), /^FAIL \(5\) loadSkin resolves \(never rejects\)/m],
    ['loadSkin late path dropped (no onLate)', (t) => edit(t, 'shared/skin.js', 'onLate: (t) => { style(t, e); each(key, t, true, e); },', ''), /^FAIL \(5\) loadSkin onEach: once per key/m],
  ];
  let allCaught = true;
  {   // control: unmutated copy passes
    const t = mk(); const lines = [];
    try { const f = await runCheck(t, (l) => lines.push(l)); console.log(`${f === 0 ? 'OK  ' : 'BAD '} control: unmutated temp copy PASS (${f} failing)`); if (f) { allCaught = false; console.log(lines.filter((l) => l.startsWith('FAIL')).join('\n')); } }
    finally { fs.rmSync(t, { recursive: true, force: true }); }
  }
  for (const [name, fn, want] of P) {
    const t = mk(); const lines = [];
    try {
      fn(t);
      const f = await runCheck(t, (l) => lines.push(l));
      const out = lines.join('\n'), hit = f > 0 && want.test(out);
      if (!hit) allCaught = false;
      console.log(`${hit ? 'OK  ' : 'BAD '} plant "${name}": ${f} failing${hit ? '' : ' (expected line ' + want + ' not seen)'}`);
      for (const l of lines.filter((x) => x.startsWith('FAIL')).slice(0, 4)) console.log('       ' + l.slice(0, 200));
    } catch (e) { allCaught = false; console.log(`BAD  plant "${name}": ${e.message}`); }
    finally { fs.rmSync(t, { recursive: true, force: true }); }
  }
  // t633u / t636u (their step 7 measurement change reads these manifests): each check is copied into the temp copy's checks/
  // and must FAIL on a drifted manifest / owner. [check, name, plant, expected FAIL line]
  const Q = [
    ['t633u-phone-top-texture', 'control (unmutated)', null, null],
    ['t633u-phone-top-texture', 'phone top -> the wood WebP (softer)', (t) => edit(t, 'models/guitar.skin.js', "phone: 'phone/top-1536-q90.webp'", "phone: 'phone/wood-768.webp'"), /^FAIL \(b\) top long edge 951 >= 1500/m],
    ['t633u-phone-top-texture', 'desktop top drift', (t) => edit(t, 'models/guitar.skin.js', "top: { desktop: 'top-2048-v2.jpg'", "top: { desktop: 'top-2048.jpg'"), /^FAIL \(c\) desktop top is still top-2048-v2\.jpg/m],
    ['t633u-phone-top-texture', 'index.html loads with tier true', (t) => edit(t, 'index.html', 'loadSkin(THREE, GUITAR_SKIN, { tier: MOBILE,', 'loadSkin(THREE, GUITAR_SKIN, { tier: true,'), /^FAIL \(a\) index\.html loads the guitar textures/m],
    ['t633u-phone-top-texture', 'manifest missing', (t) => fs.rmSync(path.join(t, 'models/guitar.skin.js')), /^FAIL \(a\) models\/guitar\.skin\.js/m],
    ['t636u-phone-amp-textures', 'control (unmutated)', null, null],
    ['t636u-phone-amp-textures', 'phone speaker bigger than desktop', (t) => swap(t, 'amp13/assets/phone/speaker-512.webp', fakeWebp(512, 512, 40000)), /^FAIL \(b\) speaker bytes 40000 <= desktop/m],
    ['t636u-phone-amp-textures', 'desktop handle5 drift', (t) => edit(t, 'amp13/amp.skin.js', "handle5: { desktop: 'handle-red5-amp9.webp'", "handle5: { desktop: 'leg-amp8.webp'"), /^FAIL \(c\) desktop handle5 is still handle-red5-amp9\.webp/m],
    ['t636u-phone-amp-textures', 'amp.js loads with tier true', (t) => edit(t, 'amp13/amp.js', '{ tier: AMP10_PHONE, aniso, own:', '{ tier: true, aniso, own:'), /^FAIL \(a\) amp\.js loadTextures loads through loadSkin/m],
    ['t636u-phone-amp-textures', 'manifest missing', (t) => fs.rmSync(path.join(t, 'amp13/amp.skin.js')), /^FAIL \(a\) amp13\/amp\.skin\.js/m],
  ];
  for (const [id, name, fn, want] of Q) {
    const t = mk();
    try {
      fs.mkdirSync(path.join(t, 'checks'), { recursive: true });
      fs.copyFileSync(path.join(root, 'checks', id + '.mjs'), path.join(t, 'checks', id + '.mjs'));
      if (fn) fn(t);
      let out = '', code = 0;
      try { out = execFileSync(process.execPath, [path.join(t, 'checks', id + '.mjs')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { code = e.status; out = (e.stdout || '') + (e.stderr || ''); }
      const hit = fn ? code === 1 && want.test(out) : code === 0;
      if (!hit) allCaught = false;
      console.log(`${hit ? 'OK  ' : 'BAD '} ${id} ${fn ? 'plant' : ''} "${name}": exit ${code}${hit ? '' : fn ? ' (expected line ' + want + ' not seen)' : ' (control must PASS)'}`);
      for (const l of out.split('\n').filter((x) => x.startsWith('FAIL')).slice(0, 3)) console.log('       ' + l.slice(0, 200));
    } catch (e) { allCaught = false; console.log(`BAD  ${id} plant "${name}": ${e.message}`); }
    finally { fs.rmSync(t, { recursive: true, force: true }); }
  }
  console.log(allCaught ? 'ALL PLANTS CAUGHT' : 'SOME PLANT NOT CAUGHT');
  return allCaught ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), pl = args.includes('--plants');
  const root = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(HERE, '..'));
  console.log(`t640u-skin-manifests  root=${root}${pl ? '  (planted drifts)' : ''}`);
  const code = pl ? await plants(root) : ((await runCheck(root)) ? 1 : 0);
  console.log(code ? 'FAIL t640u-skin-manifests' : 'PASS t640u-skin-manifests');
  process.exit(code);
}
