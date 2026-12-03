// checks/fixtures/zp-chat-embed-stub.mjs (t737u) — a deterministic stand-in for the Workers AI embedding model in tests.
// Words of one CONCEPT land on the same dims (shared/zp-chat-embed.js fakeEmbed), so "love" is close to "affection" and
// "devotion" although they share no letters: a meaning-only match BM25 cannot make. Invented, no real notes, no network.
// Used by tools/zp-chat-deploy-data.mjs --embed-stub (default export) and by checks/t737u-zp-chat-semantic.mjs.
import { EMBED, fakeEmbed } from '../../shared/zp-chat-embed.js';
import { tokenize } from '../../shared/zp-chat-retrieval.js';

export const model = EMBED.model;   // the stub stands in for THE model, so the function accepts its calibration

export const CONCEPT_WORDS = Object.freeze({
  love: ['love', 'loving', 'affection', 'devotion', 'cherish', 'fond', 'adore', 'heart'],
  grief: ['grief', 'grieve', 'sorrow', 'mourning', 'mourn', 'bereaved', 'loss'],
  courage: ['courage', 'brave', 'bravery', 'valor', 'fearless'],
});

// token stem -> concept (stems from the retrieval tokenizer, so the stub sees exactly what retrieval sees)
export const concepts = Object.freeze(Object.fromEntries(
  Object.entries(CONCEPT_WORDS).flatMap(([c, words]) => words.map((w) => [tokenize(w)[0], c])).filter(([k]) => k),
));

// t759u: real sentence embeddings are anisotropic: every pair of texts has a clearly positive cosine (bge: about 0.4 to
// 0.7). The hashed fake embedder is not, so its best cosines sat near 0 and the calibrated floor could not be positive.
// Every stub vector therefore gets the same unit COMMON direction added (then renormalized), as a real model does.
const COMMON = (() => {
  const c = fakeEmbed('zp chat common direction', { dims: EMBED.dims, tokenize });
  const n = Math.hypot(...c) || 1;
  return c.map((x) => x / n);
})();
export const embedOne = (text) => {
  const v = fakeEmbed(text, { dims: EMBED.dims, tokenize, concepts });
  const n = Math.hypot(...v) || 1;
  const out = v.map((x, i) => x / n + COMMON[i]);
  const m = Math.hypot(...out) || 1;
  return out.map((x) => x / m);
};

export default async function embed(texts) {
  return texts.map(embedOne);
}
