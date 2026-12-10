// tools/vv-capture/ocr-eval.mjs : DEV split. How fast is tesseract.js on a sleeve crop, and how often does it read a word of the real artist/album? (decides whether OCR may sit on the hot path)
import sharp from 'sharp';
import { join } from 'node:path';
import * as tesseract from 'tesseract.js';
import { loadManifest, loadIndexFiles, loadRgba, CACHE } from './node-adapter.mjs';
import { createTesseractOcr } from '../../shared/vault-capture/ocr.js';
import { warpQuadToSquare } from '../../shared/vault-capture/geometry.js';
import { norm } from '../../shared/vault-capture/catalog.js';
const N = Number(process.argv[2] || 30), man = loadManifest(), { index, targets } = loadIndexFiles('dinov2-small'), byId = new Map(index.entries.map((e) => [e.id, e]));
const encode = (c) => sharp(Buffer.from(c.data.buffer, c.data.byteOffset, c.data.byteLength), { raw: { width: c.width, height: c.height, channels: 4 } }).resize(448).png().toBuffer();   // upscale: cover lettering is small
const t0 = Date.now(), ocr = await createTesseractOcr({ tesseract, encode, cachePath: join(CACHE, 'models/tesseract') }), loadMs = Date.now() - t0;
let n = 0, hit = 0, any = 0; const times = [];
for (const p of man.photos.filter((x) => x.split === 'dev')) {
  const img = await loadRgba(join(CACHE, 'synthetic', p.file));
  for (const s of p.sleeves) {
    if (n >= N) break; const e = byId.get(targets[s.recordId]); if (!e || s.visible < 0.95) continue;
    const crop = warpQuadToSquare(img, s.quad, 448), t = Date.now(), text = await ocr(crop); times.push(Date.now() - t); n++;
    const want = new Set(norm(e.artist + ' ' + e.album).split(' ').filter((w) => w.length >= 4)), got = norm(text).split(' ').filter((w) => w.length >= 4);
    if (got.length) any++; if (got.some((w) => want.has(w))) hit++;
  }
  if (n >= N) break;
}
times.sort((a, b) => a - b); console.log('tesseract.js on', n, 'clean-ish sleeve crops (>=95% visible): worker load', loadMs, 'ms | median', times[Math.floor(times.length / 2)], 'ms, p90', times[Math.floor(times.length * 0.9)], 'ms per crop | read any word >=4 letters:', any + '/' + n, '| read a word of the true artist/album:', hit + '/' + n);
await ocr.terminate();
