/* t857u (perf3): the guitar boot's shader-warm helpers. ONE owner for "which meshes need a program / a warm draw" (warmEntries, used by
   index.html's bootFinish) and for the early link start (earlyCompile). Nothing here changes a pixel: it only decides WHEN a program's link
   begins, and only on phones that expose KHR_parallel_shader_compile (the links then run on the driver's threads while the main thread keeps
   building the rest of the module). Without the extension earlyCompile does nothing and the boot is exactly the old one. */

// the distinct (material set + geometry layout + receiveShadow) meshes whose programs the first views need; the word, its blob shadow and the veil
// were drawn in the first frames and are skipped; `force` meshes count even while hidden (stage floor / catcher, the word clone).
export function warmEntries({ scene, G, STAGE, BOOT, meshes, wm }) {
  const skip = new Set([BOOT.word, BOOT.wordShadow, BOOT.wordVeil]);
  const key = (o) => { const g = o.geometry; return (Array.isArray(o.material) ? o.material : [o.material]).map((m) => m.uuid).join('+') + '|' + (g ? Object.keys(g.attributes).join(',') + (g.index ? 'i' : '') : '') + '|' + (o.receiveShadow ? 1 : 0); };
  const force = new Set([STAGE.floor, STAGE.catcher]); if (wm) force.add(wm);
  const inChain = (o) => { for (let p = o; p && p !== scene; p = p.parent) { if (p !== G && !p.visible && !force.has(p)) return false; } return true; };
  const seen = new Map();
  for (const o of meshes) { if (skip.has(o) || !inChain(o)) continue; const k = key(o); if (!seen.has(k)) seen.set(k, o); }
  return [...seen.values()];
}

// A merged mesh can carry many materials. Compile and first-draw ONE material at a time: three finalizes each program's
// uniform table on that first draw, so drawing the whole material array made one boot frame pay for every group at once.
export function warmParts(entries) {
  const out = [];
  for (const object of entries) for (const material of (Array.isArray(object.material) ? object.material : [object.material])) if (material) out.push({ object, material });
  return out;
}

export function runWarmPart(part, fn) {
  const { object, material } = part, previous = object.material;
  if (previous === material) return fn(object);
  object.material = material;
  try { return fn(object); } finally { object.material = previous; }
}

// Wait for already-queued GL commands without a synchronous getProgramParameter/readback. WebGL1 (or any fence failure) is a safe no-op.
export async function waitGpuSync(gl, yieldFrame, maxFrames = 600) {
  if (!gl || typeof gl.fenceSync !== 'function' || !gl.SYNC_GPU_COMMANDS_COMPLETE || !gl.SIGNALED) return;
  let fence = null;
  try {
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) return;
    gl.flush();
    for (let i = 0; i < maxFrames; i++) {
      const status = gl.getSyncParameter(fence, gl.SYNC_STATUS);
      if (status === gl.SIGNALED || status === null) break;
      await yieldFrame();
    }
  } catch (_) {
    // A lost/limited context must not block the existing first-use compile fallback.
  } finally {
    try { if (fence) gl.deleteSync(fence); } catch (_) { }
  }
}

// the warm target: a 4x4 twin of the composer's target (same type, format, MSAA samples, depth/stencil, colour space) so the programs built against it
// are the ones the real frame uses. ONE owner: earlyCompile and bootFinish both build it here, so their programs always share a cache key.
export function makeWarmTarget(rt) {
  return new rt.constructor(4, 4, { type: rt.texture.type, format: rt.texture.format, samples: rt.samples, depthBuffer: rt.depthBuffer, stencilBuffer: rt.stencilBuffer, colorSpace: rt.texture.colorSpace });
}

// Start the program links for every guitar mesh NOW (the model is built, the shadow flags are set) so they overlap the rest of the module's
// start-up and the texture uploads; bootFinish's own compile step then finds every program cached. Returns the number of compile calls made.
export function earlyCompile({ renderer, scene, camera, G, STAGE, BOOT }) {
  if (!renderer.extensions.has('KHR_parallel_shader_compile')) return 0;
  const meshes = []; scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const entries = warmParts(warmEntries({ scene, G, STAGE, BOOT, meshes, wm: null }));
  const rt = STAGE.composer.renderTarget1;
  const tmp = makeWarmTarget(rt);
  const prev = renderer.getRenderTarget(); let n = 0;
  renderer.setRenderTarget(tmp);
  try { for (const part of entries) { runWarmPart(part, (e) => renderer.compile(e, camera, scene)); n++; } }
  finally { renderer.setRenderTarget(prev); }
  try { tmp.dispose(); } catch (_) { }
  return n;
}
