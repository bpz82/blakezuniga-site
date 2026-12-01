// t633u-phone-top-texture (Blake ask t633u "lighter photos on phones without any visible quality loss"): on phones (MOBILE) the body
// top photo must be the 1536-class WebP (assets/phone/top-1536-q90.webp, same aspect/UVs as top-2048-v2.jpg, <= 200 KB), never softer
// than 1500 px long edge (1024 was rejected in app8 for softness near the knobs), total estimated texture memory of all MOBILE files
// <= 40 MB; desktop keeps top-2048-v2.jpg. Reads the files per tier from models/guitar.skin.js via shared/skin.js resolveSkin (was:
// parses `const files = {...}` in index.html; t640u step 7 MEASUREMENT CHANGE below) and reads image sizes from file headers.
// Exits nonzero on fail. Runs: Node (no browser, no deps). Runtime < 1 s.
// t641u follow-up TIGHTENING (added, nothing removed): section (d) parses the amp10 10h GATE B strip-uploader threshold
// (`t.image.width * t.image.height >= <expr>`) in index.html and asserts the phone top photo's pixel count (from its WebP header) is
// >= the MOBILE threshold (so it still uploads in 256-row strips, not one long initTexture task) and the desktop threshold is still 4e6.
//   strip-before: checks/logs/t633u-phone-top-texture-strip-before.log -> FAIL;  strip-after: ...-strip-after.log -> PASS
// Evidence (new check: FAIL before the change, PASS after):
//   before (7565617): checks/logs/t633u-phone-top-texture-before.log -> FAIL (exit 1)
//   after:            checks/logs/t633u-phone-top-texture-after.log  -> PASS (exit 0)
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

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
// t640u step 7 MEASUREMENT CHANGE (WEBSITE under Blake t667u; PLAN rev 3.1 Part C item 5; tight): the guitar files table moved from
// index.html `const files = {...}` to models/guitar.skin.js. (a) now loads that manifest through shared/skin.js resolveSkin (the
// same function index.html's loadSkin uses) and pins that index.html loads the guitar with it (import + the TXP loadSkin call at
// line start, tier MOBILE). Same files, thresholds, aspect, byte and memory caps; (b), (c), (d) unchanged.
// Evidence: checks/logs/t633u-phone-top-texture-t640u-step7-{before,after,head}.log, plants: t640u-skin-manifests-plants.log.
let SKIN = null, resolveSkin = null;
try {
  SKIN = (await import(pathToFileURL(path.join(root, 'models/guitar.skin.js')).href)).default;
  resolveSkin = (await import(pathToFileURL(path.join(root, 'shared/skin.js')).href)).resolveSkin;
} catch (e) { console.log('     manifest / shared/skin.js not importable: ' + e.message); }
ok(!!SKIN && SKIN.base === 'assets/' && typeof resolveSkin === 'function', '(a) models/guitar.skin.js (base assets/) + shared/skin.js resolveSkin load');
ok(/^import GUITAR_SKIN from '\.\/models\/guitar\.skin\.js';/m.test(html) && /^const TXP = loadSkin\(THREE, GUITAR_SKIN, \{ tier: MOBILE,/m.test(html), '(a) index.html loads the guitar textures through loadSkin(THREE, GUITAR_SKIN, { tier: MOBILE, ... })');
if (!SKIN || typeof resolveSkin !== 'function') { console.log('FAILED (' + fails + ')'); process.exit(1); }
const evalFiles = mob => Object.fromEntries(Object.entries(resolveSkin(SKIN, mob)).map(([k, r]) => [k, r.url.startsWith(SKIN.base) ? r.url.slice(SKIN.base.length) : r.url]));
const ph = evalFiles(true), dk = evalFiles(false);

let mem = 0, top = null;
const ref = size(fs.readFileSync(path.join(root, 'assets/top-2048-v2.jpg')));
for (const [k, f] of Object.entries(ph)) {
  const fp = path.join(root, 'assets', f);
  if (!ok(fs.existsSync(fp), '(b) MOBILE ' + k + ': assets/' + f + ' exists')) continue;
  const buf = fs.readFileSync(fp), [w, h] = size(buf);
  mem += w * h * 4 * 1.33;
  console.log('     ' + k + ': ' + f + ' ' + w + 'x' + h + ' ' + buf.length + ' bytes');
  if (k === 'top') top = { f, w, h, bytes: buf.length };
}
if (ok(!!top, '(b) MOBILE top texture present')) {
  const long = Math.max(top.w, top.h);
  ok(long <= 1902, '(b) top long edge ' + long + ' <= 1902');
  ok(long >= 1500, '(b) top long edge ' + long + ' >= 1500 (not softer than 1536-class)');
  ok(top.bytes <= 200000, '(b) top bytes ' + top.bytes + ' <= 200000');
  const a = top.w / top.h, ra = ref[0] / ref[1];
  ok(Math.abs(a - ra) / ra <= 0.005, '(b) top aspect ' + a.toFixed(4) + ' within 0.5% of top-2048-v2.jpg ' + ra.toFixed(4));
}
const mb = mem / 1048576;
ok(mb <= 40, '(b) MOBILE texture memory est. ' + mb.toFixed(1) + ' MB <= 40 MB');
ok(dk.top === 'top-2048-v2.jpg', '(c) desktop top is still top-2048-v2.jpg (got ' + dk.top + ')');
// (d) strip-uploader threshold (added t641u follow-up)
const tm = html.match(/t\.image\.width \* t\.image\.height >= (\(MOBILE \? [0-9.e+]+ : [0-9.e+]+\)|[0-9.e+]+)/);
if (ok(!!tm, '(d) found strip threshold expression in index.html' + (tm ? ': ' + tm[1] : ''))) {
  const thr = mob => new Function('MOBILE', 'return ' + tm[1])(mob);
  const thM = thr(true), thD = thr(false);
  if (top) ok(top.w * top.h >= thM, '(d) MOBILE top photo pixels ' + top.w * top.h + ' >= MOBILE strip threshold ' + thM + ' (must still use the strip uploader)');
  ok(thD === 4e6, '(d) desktop strip threshold is still 4e6 (got ' + thD + ')');
}
console.log(fails ? 'FAILED (' + fails + ')' : 'ALL PASS');
process.exit(fails ? 1 : 0);
