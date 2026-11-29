/* slideshow-order (Blake t547u / t549u): pure cycle order for the Precious Memories
   home slideshow. No DOM, no THREE — the Node check imports this directly.
   When featured is set, EVERY pass shuffles those ids first, then shuffles the
   rest, and reshuffles at each wrap (featured always plays first, still random).
   If featured is empty, one full shuffle is reused on every pass. Unknown or
   duplicate featured ids are skipped. */
export function fisherYates(arr, random = Math.random) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Unique indexes of known featured ids, first occurrence only. Unknown ids skipped. */
export function featuredIndexes(photos, featuredIds) {
  const byId = new Map();
  for (let i = 0; i < photos.length; i++) {
    const id = photos[i] && photos[i].id;
    if (id != null && id !== '' && !byId.has(id)) byId.set(id, i);
  }
  const seen = new Set();
  const idx = [];
  if (!Array.isArray(featuredIds)) return idx;
  for (const id of featuredIds) {
    if (id == null || id === '' || !byId.has(id) || seen.has(id)) continue;
    seen.add(id);
    idx.push(byId.get(id));
  }
  return idx;
}

/**
 * Featured-first order when featured ids resolve to at least one photo:
 * shuffled featured, then shuffled rest. Empty / missing featured is a full shuffle.
 * The `pass` option is accepted for compatibility and ignored — every pass uses
 * the same featured-first rule (t549u).
 */
export function buildSlideshowOrder(photos, featuredIds, { random = Math.random } = {}) {
  const all = photos.map((_, i) => i);
  const feat = featuredIndexes(photos, featuredIds);
  if (!feat.length) return fisherYates(all, random);
  const featSet = new Set(feat);
  const rest = all.filter((i) => !featSet.has(i));
  return fisherYates(feat, random).concat(fisherYates(rest, random));
}

/** Iterator used by photo-tv.js. Empty featured repeats the first shuffle; otherwise every wrap reshuffles featured-first. */
export function createSlideshowQueue(photos, featuredIds, random = Math.random) {
  const hasFeatured = featuredIndexes(photos, featuredIds).length > 0;
  let order = buildSlideshowOrder(photos, featuredIds, { random });
  let pos = 0;
  return {
    get order() { return order.slice(); },
    nextIndex() {
      if (!order.length) return null;
      if (pos >= order.length) {
        if (hasFeatured) order = buildSlideshowOrder(photos, featuredIds, { random });
        pos = 0;
      }
      const i = order[pos];
      pos += 1;
      return i;
    },
  };
}
