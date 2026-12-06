// tools/vendor-three.mjs : reproduces vendor/three/ (t857u). Usage: node tools/vendor-three.mjs   (needs network once; writes vendor/three/)
// Self-hosts three@0.170.0 (the exact build the site used from cdn.jsdelivr.net) plus ONLY the addon files the site imports (and the addons' own
// relative imports), with the addons' bare `from 'three'` rewritten to a relative path to the self-hosted build, so no import map and no CDN is needed.
// Writes vendor/three/MANIFEST.json (sha256 of every file as written and as downloaded) and vendor/three/LICENSE (MIT, three.js authors).
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, posix } from 'node:path';
const VER = '0.170.0', CDN = 'https://cdn.jsdelivr.net/npm/three@' + VER + '/';
const OUT = new URL('../vendor/three/', import.meta.url).pathname;
const ENTRIES = [   // every addon imported anywhere in the served tree (index.html main module, photo-tv/photo-tv.js, amp13/index.html)
  'environments/RoomEnvironment', 'postprocessing/EffectComposer', 'postprocessing/RenderPass', 'postprocessing/UnrealBloomPass',
  'postprocessing/ShaderPass', 'postprocessing/OutputPass', 'shaders/FXAAShader', 'utils/BufferGeometryUtils',
  'loaders/FontLoader', 'geometries/TextGeometry',
];
const sha = (b) => createHash('sha256').update(b).digest('hex');
const get = async (p) => { const r = await fetch(CDN + p); if (!r.ok) throw new Error(p + ' ' + r.status); return Buffer.from(await r.arrayBuffer()); };
const manifest = { three: VER, source: CDN, license: 'MIT', files: {} };
const put = (p, buf, src) => {
  const f = OUT + p; mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, buf);
  manifest.files[p] = { bytes: buf.length, sha256: sha(buf), downloadedSha256: sha(src) };
};
const BUILD = 'build/three.module.min.js';
const seen = new Set();
async function addon(rel) {   // rel like 'postprocessing/Pass.js' (under examples/jsm/)
  const p = 'examples/jsm/' + rel; if (seen.has(p)) return; seen.add(p);
  const src = await get(p); let t = src.toString('utf8');
  const deps = [];
  t = t.replace(/(\bfrom\s*)(['"])([^'"]+)\2/g, (m, a, q, s) => {
    if (s === 'three') return a + q + posix.relative(dirname(p), BUILD) + q;
    if (s.startsWith('.')) { deps.push(posix.normalize(posix.join(dirname(rel), s))); return m; }
    throw new Error(p + ': unsupported specifier ' + s);
  });
  if (/(^|[^.\w])import\s*\(/.test(t)) throw new Error(p + ': dynamic import');
  put(p, Buffer.from(t), src);
  for (const d of deps) await addon(d);
}
const b = await get(BUILD); put(BUILD, b, b);
for (const e of ENTRIES) await addon(e + '.js');
const lic = await get('LICENSE'); writeFileSync(OUT + 'LICENSE', lic);
manifest.files.LICENSE = { bytes: lic.length, sha256: sha(lic) };
writeFileSync(OUT + 'MANIFEST.json', JSON.stringify(manifest, null, 1) + '\n');
console.log(Object.keys(manifest.files).length, 'files');
