// Texture loading: the ONE owner (Modular bylaw). One loader.load per call, no timeout, NO retry; a failed file resolves null.
// THREE and the loader are passed in, so this module imports nothing.
export function loadTexture(url, { loader, onTexture }) {
  return new Promise(resolve => {
    loader.load(
      url,
      t => { onTexture(t); resolve(t); },
      undefined,
      () => resolve(null)
    );
  });
}
