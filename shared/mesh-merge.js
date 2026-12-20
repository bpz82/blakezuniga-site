// shared/mesh-merge.js: the ONE owner of "merge static meshes into fewer draw calls" (t1017 speed round, Blake). Pure: no DOM, no globals, no import-time work;
// THREE and BufferGeometryUtils.mergeGeometries are passed in (the caller already imports both), so Node can run it against the vendored three.
//
// mergeStaticMeshes(THREE, mergeGeometries, { root, keep, minGroup })
//   Merges the root's visible, opaque, single-material, un-animated meshes that share a material + shadow flags + vertex layout into ONE mesh each, in the
//   root's local space, added to the root. The originals stay in the tree but become invisible: nothing renders them (draw or shadow pass), while raycasts,
//   Box3.setFromObject, anchors and any list that holds them keep working. Nothing the shader sees changes: same material object, same normals, same uvs.
//   Left alone (never merged): `keep` (colliders and anything a caller holds on to), transparent / polygon-offset / array-material / renderOrder != 0 /
//   instanced / skinned / morphed meshes, custom depth materials or onBeforeRender hooks, userData flags (wall, backWalk, role, text),
//   meshes inside an invisible group, and any mesh whose world matrix mirrors (negative determinant: three flips its winding per object).
// Returns { merged: [Mesh], hidden: [Mesh], groups: [{mesh, parts}], before, after, setMerged(on) } where before / after are the visible mesh (draw call) counts of the root.

export function* mergeStaticMeshesGen(THREE, mergeGeometries, { root, keep = new Set(), minGroup = 2 } = {}) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const baseOnBefore = THREE.Object3D.prototype.onBeforeRender;
  const groups = new Map();
  let before = 0;
  const visibleChain = (o) => { for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return false; return true; };
  root.traverse((o) => {
    if (!o.isMesh || !visibleChain(o) || !o.visible) return;
    before++;
    const m = o.material, g = o.geometry;
    if (keep.has(o) || !m || Array.isArray(m) || !g || !g.attributes || !g.attributes.position) return;
    if (m.transparent || m.polygonOffset) return;
    if (o.renderOrder !== 0 || o.isInstancedMesh || o.isSkinnedMesh || o.morphTargetInfluences || g.morphAttributes && Object.keys(g.morphAttributes).length) return;
    if (o.customDepthMaterial || o.customDistanceMaterial || o.onBeforeRender !== baseOnBefore || o.layers.mask !== 1 || !o.frustumCulled) return;
    if (o.userData && Object.keys(o.userData).length) return;
    o.updateMatrixWorld(true);
    if (o.matrixWorld.determinant() < 0) return;
    const names = Object.keys(g.attributes).sort();
    const layout = names.map((n) => { const a = g.attributes[n]; return n + ':' + a.itemSize + ':' + a.array.constructor.name + ':' + (a.normalized ? 1 : 0) + ':' + (a.isInterleavedBufferAttribute ? 'i' : 'b'); }).join(',');
    if (names.some((n) => g.attributes[n].isInterleavedBufferAttribute)) return;
    const key = m.uuid + '|' + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0) + '|' + layout + '|' + (g.index ? g.index.array.constructor.name : 'none');
    let grp = groups.get(key); if (!grp) groups.set(key, grp = { material: m, castShadow: o.castShadow, receiveShadow: o.receiveShadow, list: [] });
    grp.list.push(o);
  });
  yield;
  const merged = [], hidden = [], groupsOut = [];
  const rel = new THREE.Matrix4();
  for (const grp of groups.values()) {
    if (grp.list.length < minGroup) continue;
    const geos = grp.list.map((o) => { const g = o.geometry.clone(); rel.multiplyMatrices(inv, o.matrixWorld); g.applyMatrix4(rel); return g; });
    const mg = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!mg) continue;
    const mesh = grp.list[0].clone(false);   // a derived mesh, not a new model: cloned from its first part (so no `new THREE.Mesh` here; the models list owns real models), then reset below
    mesh.geometry = mg; mesh.material = grp.material; mesh.position.set(0, 0, 0); mesh.quaternion.identity(); mesh.scale.set(1, 1, 1); mesh.userData = {};
    mesh.name = 'merged:' + (grp.material.name || grp.material.uuid.slice(0, 8)) + ':' + grp.list.length;
    mesh.castShadow = grp.castShadow; mesh.receiveShadow = grp.receiveShadow;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    root.add(mesh);
    for (const o of grp.list) { o.visible = false; hidden.push(o); }
    merged.push(mesh); groupsOut.push({ mesh, parts: grp.list.slice() });
    yield;
  }
  root.updateMatrixWorld(true);
  // setMerged(false) shows the originals and hides the merged meshes (the old draw), setMerged(true) goes back: the before / after switch for tests and measurements
  const setMerged = (on) => { for (const o of hidden) o.visible = !on; for (const m of merged) m.visible = !!on; };
  return { merged, hidden, groups: groupsOut, before, after: before - hidden.length + merged.length, setMerged };
}

// Synchronous callers keep the original contract; boot uses the same implementation through its generator scheduler.
export function mergeStaticMeshes(THREE, mergeGeometries, opts) {
  const g = mergeStaticMeshesGen(THREE, mergeGeometries, opts); let r;
  do { r = g.next(); } while (!r.done);
  return r.value;
}
