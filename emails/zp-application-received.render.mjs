/*
 * emails/zp-application-received.render.mjs (t740u, Blake t740u/t742u: EMAIL 1, the 'application received' note). Pure, browser-safe ESM:
 * no node:fs, no DOM, no network. The preview page and the proof import it.
 *
 * ONE layout: emails/zp-application-received.html. The substitution engine is the one in emails/zp-24h-access.render.mjs
 * (renderAccessEmail: HTML escaping, URL refusal, fails closed on a missing value, an unknown token or a left-over '{{'). Nothing here
 * re-implements it. The three signature tokens it needs are listed in that module's TOKEN_TYPES (t740u).
 *
 * Geometry: the GIF is Email 1's own compressed title (HERO below, 400 x 225). It is shown at HERO_WIDTH, its height follows its ratio. The signature (assets/email/blake-signature.png, 440 x 108 RGBA) is shown at half size: 2x for retina.
 * Colours and fonts: themeFor('email') and ZP_THEME only (light paper, dark ink). No colour or font literal here.
 * Copy: none here. The two sentences and the heading's comma live in the template (the one copy of this email). The name is data:
 * the first name from shared/zp-email-personalize.js firstName().
 */
import { ZP_THEME, themeFor } from '../shared/zp-theme.js';
import { firstName } from '../shared/zp-email-personalize.js';
import { renderAccessEmail } from './zp-24h-access.render.mjs';
import { HIGHLIGHT, highlightAlt } from './zp-highlight.mjs';

const EMAIL = themeFor('email');

// the GIF (t751u): Email 1's OWN compressed title animation (built from the original by tools/compress-email1-title-gif.mjs; the
// original assets/email/zp-gold-title.gif stays the gold-title module's). Path and native size live here, together.
export const HERO = Object.freeze({
  path: 'assets/email/zp-application-received-title.gif',
  natural: Object.freeze({ width: 400, height: 225 }),
});
// shown at 300 CSS px (inside the 240 to 320 px band the design allows); the height follows the file's ratio
export const HERO_WIDTH = 300;
export const HERO_HEIGHT = Math.round((HERO.natural.height * HERO_WIDTH) / HERO.natural.width);

// the signature: one copy, assets/email/blake-signature.png (copied from the supplied Gmail signature PNG; not re-derived)
export const SIGNATURE = Object.freeze({
  path: 'assets/email/blake-signature.png',
  natural: Object.freeze({ width: 440, height: 108 }),
  width: 220,                                                       // CSS px: half of 440, so the 440 px file is 2x on retina
});
export const SIGNATURE_HEIGHT = Math.round((SIGNATURE.natural.height * SIGNATURE.width) / SIGNATURE.natural.width);   // 54

// The sender's subject line (t760u, Blake): THE ONE COPY. Email 1 has one subject, no variants. Future sends import these.
// pt880u (Blake Dec 8, critique item 3): was 'Zuniga Philosophy'.
export const SUBJECT = 'We received your Zuniga Philosophy application';
export function subject() { return SUBJECT; }
// The clean URL of emails/zp-application-received.html on the site (the Pages ASSETS binding serves it without '.html'): the ONE copy; the sender reads it.
export const TEMPLATE_PATH = '/emails/zp-application-received';

// The token values for one applicant. applicant: { name }. opts: { heroUrl?, signatureUrl?, highlightUrl? } (the sender passes absolute https
// URLs; the preview uses the relative paths below, from emails/).
export function applicationReceivedValues(applicant, opts = {}) {
  const a = applicant && typeof applicant === 'object' ? applicant : {};
  return {
    first_name: firstName(a.name, ''),
    paper: EMAIL.color.paper,
    ink: EMAIL.color.ink,
    font_title: ZP_THEME.font.title,
    font_body: ZP_THEME.font.body,
    font_title_family: ZP_THEME.font.titleFamily,
    font_url: '../' + ZP_THEME.font.titleFile,
    img_hero: opts.heroUrl || '../' + HERO.path,
    hero_width: String(HERO_WIDTH),
    hero_height: String(HERO_HEIGHT),
    img_signature: opts.signatureUrl || '../' + SIGNATURE.path,
    signature_width: String(SIGNATURE.width),
    signature_height: String(SIGNATURE_HEIGHT),
    // pt880u: the highlight picture (emails/zp-highlight.mjs): a static PNG, shown at HIGHLIGHT.width, alt = the quote and its author
    img_highlight: opts.highlightUrl || '../' + HIGHLIGHT.path,
    highlight_width: String(HIGHLIGHT.width),
    highlight_alt: highlightAlt(opts.highlightText),
  };
}

// renderApplicationReceived(template, applicant, opts) -> the finished HTML. Throws (fails closed) on any problem; keep = [] (no blocks).
export function renderApplicationReceived(template, applicant, opts = {}) {
  return renderAccessEmail(template, applicationReceivedValues(applicant, opts), []);
}
