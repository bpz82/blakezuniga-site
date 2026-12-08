/*
 * emails/zp-highlight.mjs (pt880u, Blake Dec 8 2026: "i literally want it to be a picture of one of our highlights verbatim so they can start to see
 * branding ... do this quote by rockafeller"). THE ONE owner of the highlight picture in Email 1: which highlight it is, its words, the static
 * path of the PNG and the size it is shown at. Pure ESM (no node:, no DOM); the renderer, the sender and the proof import it.
 *
 * NO highlight TEXT lives here (this file is served publicly under site/emails/ and shared/): only ids, picture path and size. The words come from the
 * private library data (zp-chat-data/notes-library.json) at send time (functions/_lib/zp-highlight-alt.js) and at build time (the tool below): book 38-letters-from-rockefeller-to-his-son,
 * note 38-letters-from-rockefeller-to-his-son-n0005. tools/build-zp-email-highlight.mjs re-checks them against that data on every run
 * (--check) and renders the PNG from the app's OWN highlight card (renderItem + CSS of zp-member/notes/app/zuniga-philosophy.js, real fonts,
 * headless Chrome; no generated pixels). The picture is a static file of this site (Pages serves emails/img/), loaded by the email from the
 * link origin like the title GIF and the signature (shared/zp-mail.js linkOriginFor).
 */
export const HIGHLIGHT = Object.freeze({
  bookId: '38-letters-from-rockefeller-to-his-son',
  noteId: '38-letters-from-rockefeller-to-his-son-n0005',
  title: '38 Letters from Rockefeller to his Son',
  author: 'John D. Rockefeller',
  path: 'emails/img/zp-highlight-rockefeller@2x.png',   // static, under the site root
  width: 380,                                            // CSS px the email shows it at on desktop (on a phone it shrinks to the column, ~0.9x so the quote reads at body size); the PNG is rendered at 3x: 1140 px wide
  scale: 3,
});

// the img alt: the quote and who said it (what an image-blocking inbox shows). The quote comes from the caller (private data); without it a neutral line.
export const HIGHLIGHT_ALT_NEUTRAL = 'A highlight from the Zuniga Philosophy library';
export function highlightAlt(text, h = HIGHLIGHT) {
  return typeof text === 'string' && text ? `\u201C${text}\u201D \u2014 ${h.author}, ${h.title}` : HIGHLIGHT_ALT_NEUTRAL;
}
