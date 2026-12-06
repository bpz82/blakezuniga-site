/*
 * emails/zp-approved.render.mjs (Blake t774u, Dec 3 2026: EMAIL 2, the acceptance email, the "approved" note). Pure,
 * browser-safe ESM: no node:fs, no DOM, no network. The preview page and the proof import it. Nothing here sends anything.
 *
 * ONE layout: emails/zp-approved.html (the heading, the four paragraphs and the two pay buttons are typed there, once).
 * The substitution engine is the one in emails/zp-24h-access.render.mjs (renderAccessEmail); nothing here re-implements it.
 * Mirrors Email 1 (emails/zp-application-received.render.mjs): the same hero GIF and signature (imported from it), the same name rule.
 *
 * One owner per value (nothing is typed here):
 *   prices, button labels   shared/zp-pay-config.js  priceAmount() / joinLabel() (PLANS)
 *   trial hours             shared/zp-access-offer.js ZP_OFFER.trialHours
 *   subject                 THIS module: SUBJECT / subject() (t786u; like Email 1). Not VARIANTS.access; the 24h subjects are unchanged.
 *   colours and fonts       shared/zp-theme.js (light paper, dark ink)
 *   first name              shared/zp-email-personalize.js firstName() ('there' when there is no usable name, like Email 1)
 * The access link ({{access_url}}) is the signed accept-gate link (the notes page with ?t=<token>) that the SENDER builds with
 * shared/zp-access-token.js tokenLink() and passes as opts.accessUrl; it is the "24 hour link" ONLY. The two pay buttons are SEPARATE signed
 * per-plan PAY links ({{pay_monthly_url}}, {{pay_lifetime_url}}: payTokenLink() of shared/zp-access-token.js, 30 days, checkout only),
 * passed as opts.payUrls = { monthly, lifetime }. The preview has no token and shows the notes-page link and placeholder pay links.
 */
import { ZP_THEME, themeFor } from '../shared/zp-theme.js';
import { firstName } from '../shared/zp-email-personalize.js';
import { ZP_OFFER } from '../shared/zp-access-offer.js';
import { priceAmount, joinLabel } from '../shared/zp-pay-config.js';
import { ZP_INVITE_CONFIG } from '../shared/zp-invite-list.js';
import { payTokenLink } from '../shared/zp-access-token.js';
import { renderAccessEmail } from './zp-24h-access.render.mjs';
import { HERO, HERO_WIDTH, HERO_HEIGHT, SIGNATURE, SIGNATURE_HEIGHT } from './zp-application-received.render.mjs';

const EMAIL = themeFor('email');

// t775u: the preview and the defaults use PLACEHOLDER pay tokens: the real token SHAPE (payload.signature) and path, clearly not valid
// (no signature was made; /api/zp-pay refuses them). The sender passes opts.payUrls = { monthly, lifetime } built with payTokenLink().
const PLACEHOLDER_SIG = 'NOT-VALID-'.repeat(5).slice(0, 43);
export const PAY_PLACEHOLDER = Object.freeze({ monthly: 'PLACEHOLDER-PAY-TOKEN-NOT-VALID-MONTHLY.' + PLACEHOLDER_SIG, lifetime: 'PLACEHOLDER-PAY-TOKEN-NOT-VALID-LIFETIME.' + PLACEHOLDER_SIG });

// The sender's subject line (Blake t786u): THE ONE COPY, like Email 1. U+2019 apostrophe, as in "Here’s" in this email. Future sends import these.
export const SUBJECT = 'You’re Approved for Zuniga Philosophy';
export function subject() { return SUBJECT; }
// the clean URL of emails/zp-approved.html on the site (the sender reads the template through the ASSETS binding at this path), like Email 1's TEMPLATE_PATH
export const TEMPLATE_PATH = '/emails/zp-approved';

// The token values for one applicant. applicant: { name }. opts: { accessUrl?, heroUrl?, signatureUrl? } (the sender passes absolute
// https URLs; the preview uses the relative paths from emails/ and the notes page link).
export function approvedValues(applicant, opts = {}) {
  const a = applicant && typeof applicant === 'object' ? applicant : {};
  return {
    first_name: firstName(a.name, ''),
    trial_hours: String(ZP_OFFER.trialHours),
    price_monthly: priceAmount('monthly'),
    price_lifetime: priceAmount('lifetime'),
    join_monthly_label: joinLabel('monthly'),
    join_lifetime_label: joinLabel('lifetime'),
    access_url: opts.accessUrl || ZP_INVITE_CONFIG.memberHomeHref,   // the "24 hour link" anchor ONLY (the 24 h access token)
    pay_monthly_url: (opts.payUrls && opts.payUrls.monthly) || payTokenLink(PAY_PLACEHOLDER.monthly),
    pay_lifetime_url: (opts.payUrls && opts.payUrls.lifetime) || payTokenLink(PAY_PLACEHOLDER.lifetime),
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
  };
}

// renderApproved(template, applicant, opts) -> the finished HTML. Throws (fails closed) on any problem; keep = [] (no blocks).
export function renderApproved(template, applicant, opts = {}) {
  return renderAccessEmail(template, approvedValues(applicant, opts), []);
}

const decode = (s) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const words = (s) => decode(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

// buildApprovedText(template, applicant, opts) -> the plain-text alternative. Built from the SAME rendered email (so the same
// sentences, name, prices and links; no second copy of the words): the heading and paragraphs, the signature's alt text, then each
// link as "label: url". Throws if anything is unfilled.
export function buildApprovedText(template, applicant, opts = {}) {
  const html = renderApproved(template, applicant, opts);
  const body = html.slice(html.indexOf('<body')).replace(/<!--[\s\S]*?-->/g, '');
  const lines = [];
  for (const m of body.matchAll(/<(h1|p)\b[^>]*>([\s\S]*?)<\/\1>/g)) lines.push(words(m[2]), '');
  const sig = /<img\b[^>]*\balt="([^"]*)"[^>]*blake-signature/.exec(body) || /<img\b[^>]*blake-signature[^>]*\balt="([^"]*)"/.exec(body);
  if (sig) lines.push(decode(sig[1]), '');
  for (const m of body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
    const href = /\bhref="([^"]*)"/.exec(m[1]);
    if (href) lines.push(words(m[2]) + ': ' + decode(href[1]));
  }
  lines.push('');
  const text = lines.join('\n');
  if (/\{\{|\}\}/.test(text)) throw new Error('email: unfilled token left in the text');
  return text;
}
