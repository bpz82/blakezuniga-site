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

export const embedOne = (text) => fakeEmbed(text, { dims: EMBED.dims, tokenize, concepts });

export default async function embed(texts) {
  return texts.map(embedOne);
}
