// t1017u-guitar-merge (Blake t1017u, Dec 14 2026, speed round item 3): "Merge the guitar's static meshes to cut draw calls, without visibly changing shading or shadows."
// Behaviour check, Node only: the REAL shared/mesh-merge.js runs on a small scene built with the REAL vendored three.js (vendor/three/build/three.module.min.js) and the REAL
// BufferGeometryUtils.mergeGeometries, with the cases the guitar has (many meshes per material, rotated / scaled / nested parts, shadow flags, colliders, hidden meshes, decals,
// a mirrored part). The page-level proof (the real guitar, pixel-for-pixel against ?nomerge) is checks/t1017u-guitar-merge-pixels.mjs.
//   a. draw calls go DOWN: the opaque draw count after < before, one merged mesh per (material, shadow flags, vertex layout) group
//   b. nothing the shader sees changes: for every group the multiset of world-space triangles (position AND normal AND uv) is identical before and after
//   c. shading / shadow flags: each merged mesh uses the SAME material object and carries the same castShadow / receiveShadow as its parts
//   d. originals are hidden, not removed: still in the tree, so raycasts, Box3.setFromObject and held lists keep working; the world bounding box is unchanged
//   e. never merged: `keep` (colliders), transparent / polygon-offset decals, userData-flagged parts, renderOrder != 0, a mirrored part (negative determinant), meshes in an invisible group
//   f. a group of one is left alone; nested + rotated + scaled parents are baked into the merged geometry (the merged meshes sit at the root's origin with identity matrix)
//   g. the root moving afterwards (the guitar flips over): merged meshes move with it (they are children of the root)
// CHECK_ROOT=<dir> runs against another tree (the fail-before run points at the previous commit, which has no shared/mesh-merge.js: the import fails, exit 1).
// Exit 0 = PASS, 1 = FAIL.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.env.CHECK_ROOT || path.join(here, '..'));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

let M;
try { M = await import(pathToFileURL(path.join(root, 'shared', 'mesh-merge.js')).href); }
catch (e) { console.log('FAIL shared/mesh-merge.js cannot be imported: ' + (e && e.message)); process.exit(1); }
const vend = path.join(here, '..', 'vendor', 'three');   // the vendored three is the same in every tree
const THREE = await import(pathToFileURL(path.join(vend, 'build', 'three.module.min.js')).href);
const { mergeGeometries } = await import(pathToFileURL(path.join(vend, 'examples', 'jsm', 'utils', 'BufferGeometryUtils.js')).href);

const wood = new THREE.MeshStandardMaterial({ color: 0x884422 }), chrome = new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 1 }), decal = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5 });
const poly = new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -1 }), lone = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
const mk = (geo, mat, x, y, z, { cast = true, recv = true, parent, rot, scale, userData, ro } = {}) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (rot) m.rotation.set(...rot); if (scale) m.scale.set(...scale);
  m.castShadow = cast; m.receiveShadow = recv; if (userData) Object.assign(m.userData, userData); if (ro) m.renderOrder = ro; (parent || G).add(m); return m;
};
const G = new THREE.Group(); G.position.set(5, 7, -3); G.scale.setScalar(3);   // unrotated like the guitar at boot (a rotated root makes Box3.setFromObject loose per part)
const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(0.3, 0.3, 2, 12), sph = new THREE.SphereGeometry(0.5, 8, 6);
const nest = new THREE.Group(); nest.position.set(2, 1, 0); nest.rotation.set(0.3, 0.9, 0.1); nest.scale.set(1.5, 1, 1); G.add(nest);
const sets = [];
for (let i = 0; i < 6; i++) sets.push(mk(box, wood, i * 1.2, 0, 0, { rot: [0, i * 0.3, 0] }));            // 6 wood boxes (cast + receive)
for (let i = 0; i < 4; i++) sets.push(mk(cyl, chrome, i, 2, 0, { parent: nest, scale: [1, 1 + i * 0.2, 1] }));  // 4 chrome cylinders in a rotated + scaled parent
for (let i = 0; i < 3; i++) sets.push(mk(sph, wood, i, 4, 0, { cast: false }));                         // wood spheres: receive-only = a DIFFERENT group from the cast+receive wood
const collider = mk(box, wood, 0, -2, 0), colliderKeep = new Set([collider]);                           // would merge with the wood boxes: `keep` stops it
const decalA = mk(box, decal, 0, 6, 0), decalB = mk(box, decal, 1, 6, 0), polyA = mk(box, poly, 2, 6, 0), polyB = mk(box, poly, 3, 6, 0);
const flagA = mk(box, wood, 0, 8, 0, { userData: { wall: true } }), roA = mk(box, wood, 1, 8, 0, { ro: 3 });
const mirrored = mk(box, chrome, 0, 10, 0, { scale: [-1, 1, 1] }), loneMesh = mk(box, lone, 0, 12, 0);
const hiddenGroup = new THREE.Group(); hiddenGroup.visible = false; G.add(hiddenGroup); const inHidden = mk(box, wood, 0, 14, 0, { parent: hiddenGroup }), hiddenSelf = mk(box, wood, 1, 14, 0); hiddenSelf.visible = false;
G.updateMatrixWorld(true);

const tris = (meshes) => {   // multiset of world-space triangles: position + normal + uv per vertex, keyed by material and shadow flags
  const out = new Map(), v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), r = (x) => Math.round(x * 1e3) / 1e3;
  for (const o of meshes) {
    const g = o.geometry, p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv, idx = g.index ? g.index.array : null;
    nm.getNormalMatrix(o.matrixWorld); const cnt = idx ? idx.length : p.count; const key = o.material.uuid + '|' + (+o.castShadow) + (+o.receiveShadow);
    if (!out.has(key)) out.set(key, []);
    for (let i = 0; i < cnt; i += 3) {
      const t = [];
      for (let k = 0; k < 3; k++) { const j = idx ? idx[i + k] : i + k; v.fromBufferAttribute(p, j).applyMatrix4(o.matrixWorld); n.fromBufferAttribute(nn, j).applyMatrix3(nm).normalize(); t.push([r(v.x), r(v.y), r(v.z), r(n.x), r(n.y), r(n.z), r(uv.getX(j)), r(uv.getY(j))].join(',')); }
      out.get(key).push(t.join(';'));   // winding order preserved: a flipped face is a different triangle
    }
  }
  for (const a of out.values()) a.sort();
  return out;
};
const visMeshes = () => { const a = []; G.traverse((o) => { if (o.isMesh) { let vis = true; for (let p = o; p; p = p.parent) if (!p.visible) vis = false; if (vis) a.push(o); } }); return a; };
const before = visMeshes(), trisBefore = tris(before), bboxBefore = new THREE.Box3().setFromObject(G);
const opaqueBefore = before.filter((o) => !o.material.transparent).length;
const R = M.mergeStaticMeshes(THREE, mergeGeometries, { root: G, keep: colliderKeep });
const after = visMeshes(), trisAfter = tris(after);

ok(after.length < before.length && R.after === after.length, `a. visible meshes (draw calls) ${before.length} -> ${after.length}; reported before/after ${R.before} -> ${R.after}`);
ok(R.merged.length === 3, `a. one merged mesh per (material, shadow flags, layout) group: ${R.merged.length} merged (wood cast+receive, chrome, wood receive-only)`);
let same = trisBefore.size === trisAfter.size;
for (const [k, a] of trisBefore) { const b = trisAfter.get(k); if (!b || a.length !== b.length || a.some((x, i) => x !== b[i])) { same = false; console.log('  group differs: ' + k + ' before ' + a.length + ' after ' + (b ? b.length : 'none')); } }
ok(same, `b. every group's world-space triangles (position, normal, uv, winding) are identical before and after (${[...trisBefore.values()].reduce((s, a) => s + a.length, 0)} triangles in ${trisBefore.size} groups)`);
ok(R.merged.every((m) => [wood, chrome].includes(m.material)) && R.merged.some((m) => m.material === wood && m.castShadow && m.receiveShadow) && R.merged.some((m) => m.material === wood && !m.castShadow && m.receiveShadow) && R.merged.some((m) => m.material === chrome && m.castShadow),
  'c. merged meshes reuse the SAME material objects and keep castShadow / receiveShadow (wood cast+receive, wood receive-only, chrome)');
ok(R.hidden.length === 13 && R.hidden.every((o) => o.visible === false && o.parent), `d. the ${R.hidden.length} merged-away originals are hidden, still in the tree`);
const c0 = new THREE.Vector3().setFromMatrixPosition(sets[0].matrixWorld), rc = new THREE.Raycaster(c0.clone().add(new THREE.Vector3(0, 20, 0)), new THREE.Vector3(0, -1, 0));
const bboxAfter = new THREE.Box3().setFromObject(G), near = (a, b) => a.distanceTo(b) < 1e-3;
ok(sets[0].visible === false && rc.intersectObject(sets[0], false).length > 0, 'd. a hidden original can still be raycast (colliders and held lists keep working)');
ok(near(bboxAfter.min, bboxBefore.min) && near(bboxAfter.max, bboxBefore.max), 'd. Box3.setFromObject(root) is unchanged');
ok(collider.visible && !R.hidden.includes(collider), 'e. a `keep` mesh (collider) is never merged');
ok(decalA.visible && decalB.visible && polyA.visible && polyB.visible, 'e. transparent and polygon-offset decals are never merged (their draw order matters)');
ok(flagA.visible && roA.visible, 'e. userData-flagged parts and renderOrder != 0 are never merged');
ok(mirrored.visible && !R.hidden.includes(mirrored), 'e. a mirrored part (negative determinant) is left alone (three flips its winding per object)');
ok(loneMesh.visible && !R.hidden.includes(loneMesh), 'f. a group of one is left alone');
ok(inHidden.visible && !R.hidden.includes(inHidden) && !hiddenSelf.visible, 'e. meshes inside an invisible group, and hidden meshes, stay as they were');
ok(R.merged.every((m) => m.parent === G && m.matrixWorld.equals(G.matrixWorld)), 'f. merged meshes are children of the root with identity local matrices (parents baked into the geometry)');
// g. flip the root: merged meshes follow
const probe = R.merged[0]; const w0 = new THREE.Vector3().setFromMatrixPosition(probe.matrixWorld);
G.rotation.z = Math.PI; G.position.x = -4; G.updateMatrixWorld(true);
const w1 = new THREE.Vector3().setFromMatrixPosition(probe.matrixWorld), g1 = new THREE.Vector3().setFromMatrixPosition(G.matrixWorld);
ok(w1.distanceTo(g1) < 1e-6 && w0.distanceTo(w1) > 0, 'g. after the root moves (the guitar flips over) the merged meshes move with it');
console.log(fails ? `FAIL: ${fails} assertion(s)` : 'PASS: t1017u-guitar-merge');
process.exit(fails ? 1 : 0);
