// layout/doc.js: the layout document (desktop + phone), viewport selection, localStorage working copy.
// Contract: pure state. No DOM placement and no scene access here. The entry point registers onChange()
// so it can re-apply everything whenever the doc changes.
export const STORAGE = 'bz-home-layout';

export const emptyDoc = () => ({ version: 1, desktop: {}, phone: {} });
export const viewportOf = (w, h) => (w < 600 || w < h) ? 'phone' : 'desktop';
export const isEdit = () => new URLSearchParams(location.search).get('edit') === '1';
export const hasKeys = (obj) => !!obj && typeof obj === 'object' && Object.keys(obj).length > 0;

let doc = emptyDoc();
let fileDoc = emptyDoc();
let changed = () => { };

export function onChange(fn) { changed = fn; }
export function getDoc() { return doc; }
export function getFileDoc() { return fileDoc; }
export function activeViewport() { return viewportOf(innerWidth, innerHeight); }
export function active() { return doc[activeViewport()] || {}; }

export function publish() {
  window.__homeLayoutDoc = doc;
  window.__homeLayout = active();
  window.__homeLayoutViewport = activeViewport();
  window.__homeLayoutVer = ver;
}

function normalize(d) {
  const o = Object.assign(emptyDoc(), d && typeof d === 'object' ? d : {});
  if (!o.desktop) o.desktop = {};
  if (!o.phone) o.phone = {};
  return o;
}

export function setDoc(next, persist) {
  doc = normalize(next);
  doc.version = 1;
  ver++;   // t686u: a working-doc mutation is a new layout version, so photo-tv steadyPanel re-bakes the panel once (reference camera)
  publish();
  changed();
  if (persist) saveLocal();
}

export function setItem(id, props, persist) {
  const v = activeViewport();
  if (!doc[v]) doc[v] = {};
  const cur = doc[v][id] && typeof doc[v][id] === 'object' ? doc[v][id] : {};
  doc[v][id] = Object.assign({}, cur, props);
  ver++;   // t686u: editor drag / slider -> new version -> panel re-bake (was: same ver, old pose re-applied, panel never moved)
  publish();
  changed();
  if (persist !== false) saveLocal();
}

export function resetViewport(v) {
  doc[v || activeViewport()] = {};
  ver++;   // t686u: see setItem
  publish();
  changed();
  saveLocal();
}

export function saveLocal() {
  try { localStorage.setItem(STORAGE, JSON.stringify(doc)); } catch (_) { }
}

export function toJSON() { return JSON.stringify(doc, null, 2); }

function loadStored() {
  try {
    const j = JSON.parse(localStorage.getItem(STORAGE) || 'null');
    if (j && typeof j === 'object' && j.version) return j;
  } catch (_) { }
  return null;
}

// Live page: layout.json only. ?edit=1: the localStorage working copy wins (read only here, never cleared).
// t623u (Blake, slow iPhone connection): one failed / late fetch used to leave the doc empty forever, so the photo panel baked its
// pose from defaults. Now the fetch retries with backoff (attempts at 0, 1, 2, 4, 8 s, the first with a 30 s timeout, later ones 60, 90, 120, 150 s). load() only waits
// for the FIRST attempt (same as before on a good network); later attempts run in the background and, on success, setDoc() re-applies.
import { RETRY_DELAYS } from '../shared/assets.js'; export { RETRY_DELAYS };   // t640u step 1: owned by shared/assets.js, values unchanged
export const FETCH_TIMEOUT = 30000;   // generous: a slow phone link must not abort a fetch that would have finished
let fileOk = false, ver = 0, settledP = Promise.resolve();
export function fileLoaded() { return fileOk; }
export function version() { return ver; }
export function whenSettled() { return settledP; }

async function fetchOnce(fileUrl, timeout) {
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const tm = ac ? setTimeout(() => ac.abort(), timeout) : 0;
  try {
    const r = await fetch(fileUrl + '?t=' + Date.now(), ac ? { cache: 'no-store', signal: ac.signal } : { cache: 'no-store' });
    if (!r.ok) return null;
    return normalize(await r.json());
  } catch (_) { return null; } finally { if (tm) clearTimeout(tm); }
}

function gotFile(d) {
  fileDoc = d; fileOk = true; ver++;
  window.__homeLayoutFileOk = true; window.__homeLayoutVer = ver;
}

export async function load(fileUrl, opts) {
  const delays = (opts && opts.delays) || RETRY_DELAYS, timeout = (opts && opts.timeout) || FETCH_TIMEOUT;
  const first = await fetchOnce(fileUrl, timeout);
  if (first) gotFile(first);
  else {
    settledP = (async () => {
      for (let i = 1; i < delays.length && !fileOk; i++) {
        await new Promise(res => setTimeout(res, delays[i]));
        const d = await fetchOnce(fileUrl, timeout * (i + 1));   // escalating timeout: a slow link that needs > 30 s still gets through on a later attempt
        if (d) {
          gotFile(d);
          if (!(isEdit() && loadStored())) setDoc(fileDoc);   // late arrival: re-apply (the editor's working copy still wins)
          else publish();
          return;
        }
      }
      if (!fileOk) window.__homeLayoutGaveUp = true;
    })();
  }
  const stored = isEdit() ? loadStored() : null;
  doc = normalize(stored || fileDoc);
  publish();
}
