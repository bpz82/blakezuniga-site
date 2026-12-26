// shared/zp-quote-lines.js — ONE browser/server-safe owner of master's newline-preserving Combine join.
export function joinQuoteLines(texts) {
  return texts.map((text) => String(text ?? '').trim()).filter(Boolean).join('\n');
}
