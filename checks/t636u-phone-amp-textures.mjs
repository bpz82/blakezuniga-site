// t636u-phone-amp-textures (Blake ask t636u "do that with the amp too" = lighter amp textures on phones, no visible quality loss):
// protects amp13/amp.js loadTextures(): on phones (AMP10_PHONE) the 7 keys rear, panel, badge, zingaro, handle5, grille, speaker load the
// downscaled WebPs in amp13/assets/phone/ (same aspect/UVs, each <= its desktop file in bytes, long edges <= 768 / panel <= 1536,
// the 7 total <= 400000 bytes, est. texture memory of ALL specs <= 16 MB); desktop keeps the original filenames.
// Reads the specs per tier from amp13/amp.skin.js via shared/skin.js resolveSkin (was: parses the `const specs = {...}` object;
// t640u step 7 MEASUREMENT CHANGE below) and reads image sizes from file headers. Exits nonzero on fail. Node, no deps, < 1 s.
// Evidence (new check: FAIL before the change, PASS after):
//   before: checks/logs/t636u-phone-amp-textures-before.log -> FAIL (exit 1)
//   after:  checks/logs/t636u-phone-amp-textures-after.log  -> PASS (exit 0)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; return c; };

function size(buf) {
  if (buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG') return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let p = 2;
    while (p < buf.length) {
      if (buf[p] !== 0xff) { p++; continue; }
      const m = buf[p + 1];
      if (m === 0xff) { p++; continue; }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { p += 2; continue; }
      const len = buf.readUInt16BE(p + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [buf.readUInt16BE(p + 7), buf.readUInt16BE(p + 5)];
      p += 2 + len;
    }
  }
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') {
    const t = buf.toString('latin1', 12, 16);
    if (t === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
    if (t === 'VP8L') { const b = buf.readUInt32LE(21); return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1]; }
    if (t === 'VP8X') return [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1];
  }
  throw new Error('unknown image format');
}

const js = fs.readFileSync(path.join(root, 'amp13/amp.js'), 'utf8');
// t640u step 7 MEASUREMENT CHANGE (WEBSITE under Blake t667u; PLAN rev 3.1 Part C item 5; tight): the amp specs moved from amp.js
// loadTextures `const specs = {...}` to amp13/amp.skin.js. (a) now loads that manifest through shared/skin.js resolveSkin (the
// function amp.js's loadSkin uses) and pins that amp.js loadTextures loads through it (import + the loadSkin call at line start,
// tier AMP10_PHONE). ph / dk keep the old [file, color, repeat] shape. Same keys, files, limits, aspect, byte and memory caps;
// (b), (c) unchanged. Evidence: checks/logs/t636u-phone-amp-textures-t640u-step7-{before,after,head}.log, plants:
// t640u-skin-manifests-plants.log.
let SKIN = null, resolveSkin = null;
try {
  SKIN = (await import(pathToFileURL(path.join(root, 'amp13/amp.skin.js')).href)).default;
  resolveSkin = (await import(pathToFileURL(path.join(root, 'shared/skin.js')).href)).resolveSkin;
} catch (e) { console.log('     manifest / shared/skin.js not importable: ' + e.message); }
ok(!!SKIN && SKIN.base === 'amp13/assets/' && typeof resolveSkin === 'function', '(a) amp13/amp.skin.js (base amp13/assets/) + shared/skin.js resolveSkin load');
ok(/^import AMP_SKIN from '\.\/amp\.skin\.js';/m.test(js) && /^function loadTextures\(base, aniso, bag\) \{\n  return loadSkin\(THREE, \{ \.\.\.AMP_SKIN, base \}, \{ tier: AMP10_PHONE,/m.test(js), '(a) amp.js loadTextures loads through loadSkin(THREE, { ...AMP_SKIN, base }, { tier: AMP10_PHONE, ... })');
if (!SKIN || typeof resolveSkin !== 'function') { console.log('FAILED (' + fails + ')'); process.exit(1); }
const evalSpecs = phone => Object.fromEntries(Object.entries(resolveSkin(SKIN, phone)).map(([k, r]) => [k, [r.url.startsWith(SKIN.base) ? r.url.slice(SKIN.base.length) : r.url, r.srgb, r.repeat]]));
const ph = evalSpecs(true), dk = evalSpecs(false);
const KEYS = ['rear', 'panel', 'badge', 'zingaro', 'handle5', 'grille', 'speaker'];
const ORIG = { rear: 'rear.jpg', panel: 'panel.jpg', badge: 'badge-amp7.webp', zingaro: 'zingaro-logo4-cutout-amp7.webp', handle5: 'handle-red5-amp9.webp', grille: 'grille.jpg', speaker: 'speaker.jpg' };
const LIM = { rear: ['long', 768], panel: ['w', 1536], badge: ['long', 768], zingaro: ['long', 768], handle5: ['long', 768] };
const info = f => { const fp = path.join(root, 'amp13/assets', f); if (!fs.existsSync(fp)) return null; const b = fs.readFileSync(fp); const [w, h] = size(b); return { w, h, bytes: b.length }; };

let mem = 0, total = 0;
for (const [k, [f]] of Object.entries(ph)) {
  const i = info(f);
  if (!ok(!!i, '(b) phone ' + k + ': amp13/assets/' + f + ' exists')) continue;
  mem += i.w * i.h * 4 * 1.33;
  console.log('     ' + k + ': ' + f + ' ' + i.w + 'x' + i.h + ' ' + i.bytes + ' bytes');
  if (!KEYS.includes(k)) continue;
  total += i.bytes;
  const o = info(dk[k][0]);
  if (LIM[k]) { const v = LIM[k][0] === 'w' ? i.w : Math.max(i.w, i.h); ok(v <= LIM[k][1], '(b) ' + k + ' ' + LIM[k][0] + ' ' + v + ' <= ' + LIM[k][1]); }
  if (o) {
    ok(i.bytes <= o.bytes, '(b) ' + k + ' bytes ' + i.bytes + ' <= desktop ' + dk[k][0] + ' ' + o.bytes);
    const a = i.w / i.h, ra = o.w / o.h;
    ok(Math.abs(a - ra) / ra <= 0.01, '(b) ' + k + ' aspect ' + a.toFixed(4) + ' within 1% of desktop ' + ra.toFixed(4));
  }
}
ok(total <= 400000, '(b) total phone bytes of the 7 keys ' + total + ' <= 400000');
const mb = mem / 1048576;
ok(mb <= 16, '(b) phone texture memory est. (all specs) ' + mb.toFixed(1) + ' MB <= 16 MB');
for (const k of KEYS) ok(dk[k][0] === ORIG[k], '(c) desktop ' + k + ' is still ' + ORIG[k] + ' (got ' + dk[k][0] + ')');
console.log(fails ? 'FAILED (' + fails + ')' : 'ALL PASS');
process.exit(fails ? 1 : 0);
