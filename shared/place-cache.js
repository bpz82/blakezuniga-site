// shared/place-cache.js: the ONE owner of "remember a finished search result so the next identical search is free" (t1017 speed round, Blake). Used by the amp placement
// search (index.html amp9PlaceGen): ~0.2 s of CPU in 19-24 slices (slices up to 30 ms) right as the amp fades in, every load and every resize, for an answer that depends
// only on the viewport and the scene's numbers. Pure: no DOM, no THREE, no globals, no import-time work; the storage is passed in (localStorage in the page, a Map-like in Node).
//
//   digest(parts)                   a stable 53-bit hex digest of every number / string / array / object in `parts` (the cache KEY: it must carry EVERY input of the search,
//                                   so a different screen, box, guitar or search code can never hit a stale answer; a key miss just means "search as before")
//   createPlaceCache({storage, name, max})
//     .get(key) -> value | undefined   in-memory first, then storage (once); values are JSON-clean copies
//     .put(key, value)                 keeps the `max` newest entries (LRU), persists to storage in one key; a storage that throws (private mode, quota) is ignored
// Never throws.

export function digest(parts) {
  let h1 = 0xdeadbeef ^ 0x9e3779b9, h2 = 0x41c6ce57 ^ 0x85ebca6b;   // cyrb53
  const feed = (str) => { for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } };
  const walk = (v) => {
    if (typeof v === 'number') feed(Number.isFinite(v) ? v.toString(36) : String(v));   // exact: no rounding, 0.1 + 0.2 and 0.3 are different keys
    else if (v && typeof v === 'object' && (Array.isArray(v) || ArrayBuffer.isView(v))) { feed('['); for (let i = 0; i < v.length; i++) { walk(v[i]); feed(','); } feed(']'); }
    else if (v && typeof v === 'object') { feed('{'); for (const k of Object.keys(v).sort()) { feed(k + ':'); walk(v[k]); feed(','); } feed('}'); }
    else feed(typeof v + String(v));
    feed(';');
  };
  walk(parts);
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

export function createPlaceCache({ storage = null, name = 'zg-place-cache', max = 8 } = {}) {
  let entries = null;   // [[key, value], ...] oldest first
  const load = () => {
    if (entries) return;
    entries = [];
    try {
      const raw = storage && storage.getItem(name);
      const o = raw ? JSON.parse(raw) : null;
      if (o && o.v === 1 && Array.isArray(o.e)) entries = o.e.filter((e) => Array.isArray(e) && typeof e[0] === 'string' && e[1] && typeof e[1] === 'object').slice(-max);
    } catch (_) { entries = []; }
  };
  const clone = (v) => JSON.parse(JSON.stringify(v));
  return {
    get(key) {
      try { load(); const e = entries.find((x) => x[0] === key); if (!e) return undefined; entries.splice(entries.indexOf(e), 1); entries.push(e); return clone(e[1]); }
      catch (_) { return undefined; }
    },
    put(key, value) {
      try {
        load(); const v = clone(value);
        const i = entries.findIndex((x) => x[0] === key); if (i >= 0) entries.splice(i, 1);
        entries.push([key, v]); while (entries.length > max) entries.shift();
        try { if (storage) storage.setItem(name, JSON.stringify({ v: 1, e: entries })); } catch (_) { /* storage full / blocked: the in-memory copy still serves this page */ }
      } catch (_) { /* a value that cannot be cloned is simply not cached */ }
    },
  };
}
