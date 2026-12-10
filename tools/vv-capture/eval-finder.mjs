// tools/vv-capture/eval-finder.mjs : finder-only recall on a split of the INTERIM SYNTHETIC set. Usage: node eval-finder.mjs [dev|test] [--n 40]
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findSleeveCandidates } from '../../shared/vault-capture/finder.js';
import { quadIoU } from '../../shared/vault-capture/geometry.js';
const HERE = dirname(fileURLToPath(import.meta.url));
const split = process.argv[2] || 'dev', n = Number(process.argv.includes('--n') ? process.argv[process.argv.indexOf('--n') + 1] : 40);
const OPTS = process.argv.includes('--opts') ? JSON.parse(readFileSync(process.argv[process.argv.indexOf('--opts') + 1], 'utf8')) : {};
const dir = join(HERE, '../../../cache/synthetic'), man = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
const photos = man.photos.filter((p) => p.split === split).slice(0, n);
const Ks = [4, 8, 12, 24]; const hit = Object.fromEntries(Ks.map((k) => [k, 0])); let total = 0, ncand = 0, ms = 0; const misses = [];
for (const p of photos) {
  const { data, info } = await sharp(join(dir, p.file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const t = Date.now(), cands = findSleeveCandidates({ data, width: info.width, height: info.height }, OPTS); const dt = Date.now() - t; ms += dt; ncand += cands.length; if (dt > 1500) console.log('slow', p.file, dt, 'ms');
  for (const s of p.sleeves) {
    total++; let rank = -1; cands.forEach((c, i) => { if (rank < 0 && quadIoU(c.quad, s.quad, 4) >= 0.6) rank = i; });
    for (const k of Ks) if (rank >= 0 && rank < k) hit[k]++;
    if (rank < 0 || rank >= 12) misses.push(p.file + ' ' + s.recordId + ' vis=' + s.visible + ' rank=' + rank);
  }
}
console.log(split, 'photos', photos.length, 'sleeves', total, 'avg cands', (ncand / photos.length).toFixed(1), 'avg finder ms', (ms / photos.length).toFixed(0));
console.log(Ks.map((k) => 'recall@' + k + '=' + (hit[k] / total * 100).toFixed(1) + '%').join('  '));
console.log(misses.slice(0, 25).join('\n'));
