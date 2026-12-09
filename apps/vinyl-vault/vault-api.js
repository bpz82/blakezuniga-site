/**
 * Vinyl Vault lazy-module helpers (t921u). THE one copy of what the lazy sign-in sheet (vault-account.js) and the lazy community section
 * (vault-community.js) both need: building an element, calling /api/vault/*, and the "could not reach" sentence. Never imported by vinyl-vault.js, so
 * the first load of Vinyl Vault does not fetch it; it arrives with whichever lazy module is opened first. No window globals, no secrets.
 *
 *   el(tag, className?, text?)      -> element (text via textContent only)
 *   call(path, body?)               -> { status, body }   GET when body is undefined, else a JSON POST; same origin, cookies sent; never throws (status 0 = unreachable)
 *   OFFLINE                          the one "could not reach" sentence
 *   failText(r)                      the sentence to show for a failed call r: OFFLINE when unreachable, else the server's message, else the generic try-again sentence
 *   injectStyle(near, id, css)       (t936u) put ONE <style id> with css into the shadow root that holds `near` (the page head when there is none); a second call with the same id does nothing
 */
export const API = '/api/vault/';
export const OFFLINE = "Couldn't reach Vinyl Vault. Try again.";

export const failText = (r) => (r.status === 0 ? OFFLINE : (r.body && r.body.message) || 'Please try again.');

export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export async function call(path, body) {
  const init = body === undefined ? { credentials: 'same-origin' } : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  try {
    const r = await fetch(API + path, init);
    let j = null;
    try { j = await r.json(); } catch (_) { j = null; }
    return { status: r.status, body: j || {} };
  } catch (_) {
    return { status: 0, body: {} };
  }
}

// the lazy modules own their CSS (the popup lives in a shadow root, so the rules must be in that root's styles): one <style> per id, added once
export function injectStyle(near, id, css) {
  let root = null;
  try { root = near && near.getRootNode ? near.getRootNode() : null; } catch (_) { root = null; }
  const parent = root && root !== document && root.append ? root : document.head;
  if (Array.from(parent.children || []).some((c) => c.id === id)) return;
  const st = document.createElement('style');
  st.id = id;
  st.textContent = css;
  parent.append(st);
}
