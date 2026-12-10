// Skin loader: turns a data-only manifest into a texture map. THREE is passed in (no three import here).
import { loadTexture } from './assets.js';

// manifest[key] = { file, phone?, color, repeat }. Returns [key, file, color, repeat] rows in manifest key order.
export function resolveSkin(manifest, tier) {
  return Object.entries(manifest).map(([key, s]) => [key, (tier === 'phone' && s.phone) ? s.phone : s.file, s.color, s.repeat]);
}

// All requests start in manifest order. Per texture: own(t), colorSpace, wrap, anisotropy. Failed file -> null.
export async function loadSkin(THREE, manifest, { base, tier, aniso, own }) {
  const loader = new THREE.TextureLoader();
  const entries = await Promise.all(resolveSkin(manifest, tier).map(
    async ([key, file, color, repeat]) => {
      const texture = await loadTexture(new URL(file, base).href, {
        loader,
        onTexture: t => {
          own(t);
          t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          t.wrapS = t.wrapT = repeat
            ? THREE.RepeatWrapping
            : THREE.ClampToEdgeWrapping;
          t.anisotropy = aniso;
        }
      });
      return [key, texture];
    }
  ));
  return Object.fromEntries(entries);
}
