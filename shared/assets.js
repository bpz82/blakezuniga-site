// shared/assets.js: loading site assets with retry (t640u step 1, F1 black-screen fix).
// Owns RETRY_DELAYS (moved from layout/doc.js:78, values unchanged; doc.js imports and re-exports it), loadTexture, status().
// No side effects on import; imports no page code; never throws into callers and never rejects. Exports are append-only.

// Delay before attempt i (attempt 0 is the first request, at once). Same timing as layout/doc.js load() (t623u).
// Frozen: doc.js and this module share the one array, so no importer can change the other's timing (both only read it).
export const RETRY_DELAYS = Object.freeze([0, 1000, 2000, 4000, 8000]);

// One row per loadTexture call; read by checks through status() (no window global). It grows per call for the life of the
// page load and is never trimmed: small by design (the guitar loads 9 files once per page load).
const log = [];

export function status() { return log.map((r) => ({ ...r })); }

// loadTexture(THREE, url, { retry, onLate, loader }) -> Promise<Texture|null>
// The first attempt is exactly today's TextureLoader request, with NO timeout (a texture that arrives after 35 s on a slow
// phone still shows). On an error event it resolves null (the caller applies its fallback at once) and keeps retrying in
// the background after retry[1], retry[2], ... ms; a retry that succeeds calls onLate(texture).
export function loadTexture(THREE, url, opts) {
  const o = opts || {}, delays = o.retry || RETRY_DELAYS, onLate = o.onLate;
  const row = { url, ok: false, tries: 0, ms: 0, late: false };
  log.push(row);
  const t0 = Date.now();
  let ldr = o.loader;
  return new Promise((resolve) => {
    let settled = false;
    const attempt = (i) => {
      row.tries++;
      const fail = () => {
        if (!settled) { settled = true; resolve(null); }
        if (i + 1 < delays.length) setTimeout(() => attempt(i + 1), delays[i + 1]);
        else row.ms = Date.now() - t0;
      };
      const ok = (tex) => {
        row.ok = true; row.ms = Date.now() - t0;
        if (!settled) { settled = true; resolve(tex); return; }
        row.late = true;
        if (typeof onLate === 'function') { try { onLate(tex); } catch (e) { try { console.warn('[assets] onLate failed:', url, e); } catch (_) { } } }
      };
      try {
        if (!ldr) ldr = new THREE.TextureLoader();
        ldr.load(url, ok, undefined, fail);
      } catch (_) { fail(); }
    };
    attempt(0);
  });
}
