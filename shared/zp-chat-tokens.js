// shared/zp-chat-tokens.js (t770u) — the ONE owner of the chat-only design values that shared/zp-theme.js does not carry.
// Today: the inline citation LINK colour (blue, Blake t770u "blue-ish link color that fits the ZP light theme").
// Why here: shared/zp-theme.js is a byte-pinned copy of the landing owner (checks/proof-zp-light-chat.mjs compares its sha256), so the chat
// job cannot add a `link` token to it, and shared/zp-chat-ui.js / .css carry no colour literal (the same proof). When the landing owner gains
// a `link` token, delete this file and read the token from the theme instead. Pure: no imports, no DOM.
// Contrast (WCAG): #1d4f91 is 7.5:1 on the paper (#f8f5ee) and 8.1:1 on the raised card (#ffffff); checks/t770u-zp-chat-sage.mjs measures it.

export const CHAT_TOKENS = Object.freeze({
  link: '#1d4f91',
});

// The text of the one <style> node that publishes the tokens as CSS custom properties (read by shared/zp-chat-ui.css as var(--zpc-link)).
export const CHAT_TOKENS_STYLE_ID = 'zpc-chat-tokens';
export const chatTokensCss = (t = CHAT_TOKENS) => `.zpc{--zpc-link:${t.link};}`;
