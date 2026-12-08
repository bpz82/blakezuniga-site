/*
 * emails/zp-24h-access.render.mjs (t715u, Blake t715u: the 24-hour access email; t716u: personal lines + the invite variant).
 * Pure, browser-safe ESM: no node:fs, no DOM, no network. The preview page, the CLI and the proof import it.
 *
 * ONE layout: emails/zp-24h-access.html. ONE token list: TOKEN_TYPES below. ONE variant table: VARIANTS (copy only, no layout).
 * renderAccessEmail(template, values, keep) fills every {{token}}:
 *   - 'text'   values are HTML-escaped (& < > " ')
 *   - 'url'    values must be http(s) or relative (javascript:, data:, vbscript:, file: are REFUSED), then attribute-escaped
 *   - 'cssurl' like 'url' but for a url(...) inside <style>: no quotes, no parentheses, no escaping (CSS, not HTML)
 *   - 'color'  a #rrggbb hex only
 *   - 'font'   a CSS font-family stack (letters, digits, spaces, commas, hyphens, single quotes only; inserted as is: it sits in a
 *              style attribute or the <style> block, so HTML escaping would break the quotes). t727u.
 * Blocks: a region wrapped in <!--[block:NAME]--> ... <!--[/block:NAME]--> is KEPT (its markers removed) or REMOVED (with its
 * contents), decided by `keep`. Regions in BLOCKS only; unbalanced or unknown markers throw. Values never carry HTML.
 * Fails closed: an unknown token, a missing or empty value, a refused URL, or any '{{' left in the output throws.
 *
 * The offer numbers come ONLY from shared/zp-access-offer.js; the personal wording ONLY from shared/zp-email-personalize.js;
 * the placeholder invite link ONLY from shared/zp-invite-list.js; every colour and font ONLY from shared/zp-theme.js (t727u light mode:
 * the template has no colour or font literal, the {{tokens}} below carry ZP_THEME). Nothing here re-types them.
 *
 * t717u (sending): a real send passes its own links (opts.accessUrl / opts.inviteUrl / opts.welcomeUrl, built by
 * shared/zp-access-token.js), the test banner (opts.testBanner: the one copy of its wording is TEST_BANNER below) and the
 * sender copy from VARIANTS (subject). buildAccessText() is the plain-text alternative built from the SAME values.
 */
import { ZP_OFFER } from '../shared/zp-access-offer.js';
import { pricingLine } from '../shared/zp-access-prices.js';   // t728u: the prices are in the email (after the offer, before any money)
import { ZP_THEME, themeFor } from '../shared/zp-theme.js';   // the one owner of the email's colours and fonts (the 'email' surface = light)
const EMAIL = themeFor('email');
import { personalFields, sanitizeNote, firstName, PERSONALIZE } from '../shared/zp-email-personalize.js';
import { INVITE_TOKEN_PLACEHOLDER, inviteLink, ZP_INVITE_CONFIG } from '../shared/zp-invite-list.js';
import { ZP_HERO } from '../shared/zp-hero.js';   // t718u: the hero GIF's path and size (one owner: zp-hero.js)

export const TOKEN_TYPES = Object.freeze({
  preheader: 'text',
  first_name: 'text',
  full_name: 'text',
  personal_line: 'text',
  headline: 'text',
  subline: 'text',
  intro: 'text',
  invite_note: 'text',
  test_banner: 'text',
  access_label: 'text',
  footer_reason: 'text',
  trial_hours: 'text',
  pricing_line: 'text',
  highlights_line: 'text',
  brand_gold: 'color',
  gold_ink: 'color',
  paper: 'color',
  paper_raised: 'color',
  ink: 'color',
  ink_soft: 'color',
  ink_muted: 'color',
  rule: 'color',
  font_title: 'font',
  font_body: 'font',
  font_title_family: 'font',
  window_heading: 'text',
  font_url: 'cssurl',
  access_url: 'url',
  pay_monthly_url: 'url',   // t775u: Email 2's two pay buttons (signed per-plan pay links, functions/api/zp-pay.js); the 24h template does not use them
  pay_lifetime_url: 'url',
  invite_url: 'url',
  welcome_url: 'url',
  view_in_browser_url: 'url',
  unsubscribe_url: 'url',
  img_hero: 'url',
  hero_width: 'text',
  hero_height: 'text',
  img_photo1: 'url',
  img_photo2: 'url',
  img_photo3: 'url',
  // t740u: EMAIL 1 (the application received note, emails/zp-application-received.html) uses this same substitution engine, so its
  // signature image tokens are listed here too. The 24h template does not use them.
  img_signature: 'url',
  signature_width: 'text',
  signature_height: 'text',
  // t774u: EMAIL 2 (the acceptance email, emails/zp-approved.html) uses this same engine. Its price and button-label tokens are
  // filled from shared/zp-pay-config.js by emails/zp-approved.render.mjs. The 24h template does not use them.
  price_monthly: 'text',
  price_lifetime: 'text',
  join_monthly_label: 'text',
  join_lifetime_label: 'text',
  // pt880u (Blake Dec 8): oxblood buttons in the emails (the one owner of the colour is shared/zp-theme.js), Email 1's highlight picture, Email 2's trial
  // button label and the hour-20 trial-ending email (emails/zp-trial-ending.html) labels. The 24h template does not use them.
  oxblood: 'color',
  on_oxblood: 'color',
  img_highlight: 'url',
  highlight_width: 'text',
  highlight_alt: 'text',
  trial_button_label: 'text',
  trial_monthly_label: 'text',
  trial_lifetime_label: 'text',
  trial_lead_hours: 'text',
});

// The blocks a template may use. Inner blocks come first (attrib sits inside personal).
export const BLOCKS = Object.freeze(['attrib', 'personal', 'note', 'testbanner']);

// The test banner's wording: the ONE copy in the repo. Shown only when a send is in test mode (opts.testBanner is the intended address).
export const TEST_BANNER = 'TEST MODE: would have gone to ';

const T = ZP_OFFER.trialHours;

// The variant table: COPY ONLY. 'access' = the applicant's email (they applied). 'invite' = Blake invited them (no application).
// button: which URL token the access button points to. personal / note: which blocks the variant shows.
export const VARIANTS = Object.freeze({
  access: Object.freeze({
    preheader: `PLACEHOLDER preheader: your ${T} hours start now.`,
    headline: 'PLACEHOLDER headline: the notes, the highlights, the room.',
    subline: 'PLACEHOLDER subline: a short line about what you are getting.',
    intro: 'PLACEHOLDER intro: you applied for access, and here is your link.',
    window_heading: `Your ${T} hours start now`,   // access: the clock starts when they open the email's link
    access_label: `PLACEHOLDER: start my ${T} hours`,
    footer_reason: 'You are getting this because you applied for access.',
    button: 'access_url',
    personal: true,
    note: false,
    subject: `Your ${T}-hour access is ready`,   // draft sender copy (the subject line goes to the inbox; Blake to approve)
  }),
  invite: Object.freeze({
    preheader: 'PLACEHOLDER invite preheader: Blake invited you to the notes.',
    headline: 'PLACEHOLDER invite headline: come in and look around.',
    subline: 'PLACEHOLDER invite subline: one link, nothing to fill in.',
    intro: 'PLACEHOLDER intro: Blake invited you to the notes. Open your link to start.',
    window_heading: `Your invitation to try it for ${T} hours`,   // invite: the window starts on redeem, not on send
    access_label: `PLACEHOLDER: open my ${T} hours`,
    footer_reason: 'You are getting this because Blake invited you.',
    button: 'invite_url',
    personal: false,
    note: true,
    subject: 'Blake invited you to the notes',   // draft sender copy (Blake to approve)
  }),
});

// Shared constants for every variant (placeholders until the real copy and images exist).
const BASE = Object.freeze({
  trial_hours: String(ZP_OFFER.trialHours),
  pricing_line: pricingLine(),
  highlights_line: 'PLACEHOLDER copy: highlights line goes here (not the landing copy).',
  // t727u: colours + fonts, every one from ZP_THEME (light paper, dark ink; gold fill for the button + rules, gold ink for gold text)
  brand_gold: EMAIL.color.goldFill,
  gold_ink: EMAIL.color.goldInk,
  paper: EMAIL.color.paper,
  paper_raised: EMAIL.color.paperRaised,
  ink: EMAIL.color.ink,
  ink_soft: EMAIL.color.inkSoft,
  ink_muted: EMAIL.color.inkMuted,
  rule: EMAIL.color.rule,
  font_title: ZP_THEME.font.title,
  font_body: ZP_THEME.font.body,
  font_title_family: ZP_THEME.font.titleFamily,
  font_url: '../' + ZP_THEME.font.titleFile,
  access_url: ZP_INVITE_CONFIG.memberHomeHref,
  welcome_url: ZP_INVITE_CONFIG.memberHomeHref,
  view_in_browser_url: '#view-in-browser-placeholder',
  unsubscribe_url: '#unsubscribe-placeholder',
  img_hero: '../' + ZP_HERO.path,                 // t718u: the animated gold title GIF (relative = the preview; sender passes opts.heroUrl)
  hero_width: String(ZP_HERO.width),
  hero_height: String(ZP_HERO.height),
  img_photo1: '../assets/email-placeholders/photo-1.png',
  img_photo2: '../assets/email-placeholders/photo-2.png',
  img_photo3: '../assets/email-placeholders/photo-3.png',
});

// Sample applicants for the preview and the proof. They use the form's field names (name, email, paragraph).
// 0: a thoughtful paragraph (the quote is a short first sentence, the rest is not shown)
// 1: a short one, lower-case name
// 2: no name and a junk 'why' (markup, a link, an address, a phone number, symbols): the generic line, no quote
export const SAMPLE_APPLICANTS = Object.freeze([
  Object.freeze({
    name: 'MARIA SANTOS',
    email: 'maria.santos@example.com',
    paragraph: 'I write songs late at night and I keep getting stuck on the bridge. I want to read how the people in these notes take a melody apart before they put it back together. If it helps, I will bring it to my writing group on Thursday.',
  }),
  Object.freeze({
    name: 'sam',
    email: 'sam@example.com',
    paragraph: 'Just curious, want a look.',
  }),
  Object.freeze({
    name: '',
    email: 'no-name@example.com',
    paragraph: '<b>!!! ??? </b> https://spam.example/x 555-123-4567 a@b.cc ~~~~ ......',
  }),
]);

const TOKEN_RE = /\{\{\s*([a-z0-9_]+)\s*\}\}/g;

export function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// http(s) or relative only. The URL parser resolves against a dummy https base, so a javascript: / data: / vbscript: / file: scheme
// shows up as its own protocol and is refused.
function safeUrl(v) {
  const s = v.trim();
  if (/[\u0000- "'<>\\()]/.test(s)) throw new Error('email: url has a forbidden character');
  let u;
  try { u = new URL(s, 'https://placeholder.invalid/'); } catch (_) { throw new Error('email: bad url'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('email: url scheme refused (' + u.protocol + ')');
  return s;
}

function fillOne(name, value) {
  const type = TOKEN_TYPES[name];
  if (type === 'color') {
    if (!/^#[0-9a-fA-F]{6}$/.test(value)) throw new Error('email: ' + name + ' is not a #rrggbb colour');
    return value;
  }
  if (type === 'font') {
    if (!/^[A-Za-z0-9 ,'-]+$/.test(value)) throw new Error('email: ' + name + ' is not a plain font-family stack');
    return value;
  }
  if (type === 'cssurl') {
    safeUrl(value);
    if (/[\u0000-\u001f\s;{}]/.test(value)) throw new Error('email: ' + name + ' has a forbidden character');
    return value.trim();
  }
  if (type === 'url') return escapeHtml(safeUrl(value));
  return escapeHtml(value);
}

// Keep or drop each block. Inner blocks first. A block whose markers do not balance, or an unknown marker, throws.
function applyBlocks(template, keep) {
  let out = template;
  for (const name of BLOCKS) {
    const open = '<!--[block:' + name + ']-->';
    const close = '<!--[/block:' + name + ']-->';
    if (out.split(open).length !== out.split(close).length) throw new Error('email: unbalanced block ' + name);
    const re = new RegExp(open.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([\\s\\S]*?)' + close.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    out = out.replace(re, (_, inner) => (keep.includes(name) ? inner : ''));
  }
  if (/<!--\[\/?block:/.test(out)) throw new Error('email: unknown block marker');
  return out;
}

// renderAccessEmail(template, values, keep) -> the HTML string. Throws (fails closed) on any problem; never returns half an email.
// keep defaults to every block (the proof and the old preview call it with two arguments).
export function renderAccessEmail(template, values, keep) {
  if (typeof template !== 'string') throw new Error('email: template must be a string');
  if (!values || typeof values !== 'object') throw new Error('email: values required');
  // default: every block, except the test banner, which is kept only when there is a banner text (an empty value would throw)
  const kept = keep || BLOCKS.filter((b) => b !== 'testbanner' || !!values.test_banner);
  const body = applyBlocks(template, kept);
  const out = body.replace(TOKEN_RE, (_, name) => {
    if (!Object.prototype.hasOwnProperty.call(TOKEN_TYPES, name)) throw new Error('email: unknown token ' + name);
    const v = values[name];
    if (typeof v !== 'string' || v.trim() === '') throw new Error('email: missing value for ' + name);
    return fillOne(name, v);
  });
  if (out.indexOf('{{') >= 0 || out.indexOf('}}') >= 0) throw new Error('email: unfilled token left in the output');
  return out;
}

// variantValues(variantName, applicant, opts) -> every token value for one email. opts: { token?, note? }.
// The token defaults to the placeholder (the shell never mints a real one). The note is sanitised; '' when none.
export function variantValues(variantName, applicant, opts = {}) {
  if (!Object.prototype.hasOwnProperty.call(VARIANTS, variantName)) throw new Error('email: unknown variant');
  const v = VARIANTS[variantName];
  const a = applicant && typeof applicant === 'object' ? applicant : {};
  // the access email uses the applicant's form fields (greeting, quote). An invite greets by the first name on the list when there
  // is one ('Hi Maya,'); with no name it says 'there'. An invite never quotes anyone (no 'why' on the list).
  const pf = v.personal
    ? personalFields(applicant)
    : { first_name: firstName(a.name, ''), full_name: '', personal_line: '' };
  const inviteUrl = opts.inviteUrl || inviteLink(opts.token === undefined ? INVITE_TOKEN_PLACEHOLDER : opts.token, ZP_INVITE_CONFIG.memberHomeHref);
  const accessUrl = v.button === 'invite_url' ? inviteUrl : (opts.accessUrl || BASE.access_url);
  return {
    ...BASE,
    preheader: v.preheader,
    headline: v.headline,
    window_heading: v.window_heading,
    subline: v.subline,
    intro: v.intro,
    access_label: v.access_label,
    footer_reason: v.footer_reason,
    access_url: accessUrl,
    invite_url: inviteUrl,
    welcome_url: opts.welcomeUrl || BASE.welcome_url,
    img_hero: opts.heroUrl || BASE.img_hero,
    first_name: pf.first_name,
    full_name: pf.full_name,
    personal_line: pf.personal_line,
    invite_note: sanitizeNote(opts.note),
    test_banner: opts.testBanner ? TEST_BANNER + opts.testBanner : '',
  };
}

// the sender's subject line for a variant (VARIANTS is the only copy)
export function subjectFor(variantName) {
  if (!Object.prototype.hasOwnProperty.call(VARIANTS, variantName)) throw new Error('email: unknown variant');
  return VARIANTS[variantName].subject;
}

// regionsFor(variantName, values): the blocks this email keeps. Access: the personal quote (and its attribution when the name is
// known). Invite: the admin's note, only when there is one.
export function regionsFor(variantName, values) {
  const v = VARIANTS[variantName];
  const keep = [];
  if (values.test_banner) keep.push('testbanner');
  if (v.personal) { keep.push('personal'); if (values.full_name) keep.push('attrib'); }
  if (v.note && values.invite_note) keep.push('note');
  return keep;
}

// buildAccessEmail(template, variantName, applicant, opts) -> the finished HTML for one applicant or invitee.
export function buildAccessEmail(template, variantName, applicant, opts = {}) {
  const values = variantValues(variantName, applicant, opts);
  return renderAccessEmail(template, values, regionsFor(variantName, values));
}

// buildAccessText(variantName, applicant, opts) -> the plain-text alternative of the same email (same VARIANTS copy, same values).
// No HTML, no escaping (plain text), and no unfilled token may remain.
export function buildAccessText(variantName, applicant, opts = {}) {
  const values = variantValues(variantName, applicant, opts);
  const keep = regionsFor(variantName, values);
  const lines = [];
  if (keep.includes('testbanner')) lines.push(values.test_banner, '');
  lines.push(`Hi ${values.first_name},`, '');
  if (keep.includes('personal')) lines.push(values.personal_line, '');
  lines.push(values.window_heading, values.intro, '');
  if (keep.includes('note')) lines.push(`A note from Blake: ${values.invite_note}`, '');
  lines.push(`${values.access_label}: ${values.access_url}`, '');
  lines.push(values.pricing_line, values.footer_reason, '');
  const text = lines.join('\n');
  if (/\{\{|\}\}/.test(text)) throw new Error('email: unfilled token left in the text');
  return text;
}

// SAMPLE: the flat values the old two-argument call uses (the first sample applicant, access copy, a sample note for the note block).
export const SAMPLE = Object.freeze({
  ...variantValues('access', SAMPLE_APPLICANTS[0]),
  invite_note: 'PLACEHOLDER note from Blake, one line.',
});

// the token names a template uses (for the proof and the preview)
export function tokensIn(template) {
  return [...new Set([...String(template).matchAll(TOKEN_RE)].map((m) => m[1]))].sort();
}

// pt880u: the plain-text alternative of a RENDERED approved-style email (Email 2, the trial-ending email): the heading and paragraphs, the signature's alt text,
// then each link as "label: url". One walker for both (moved here from emails/zp-approved.render.mjs, behaviour unchanged). Throws if a token is left.
const decodeEntities = (s) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const wordsOf = (s) => decodeEntities(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
export function plainTextFromHtml(html) {
  const body = html.slice(html.indexOf('<body')).replace(/<!--[\s\S]*?-->/g, '');
  const lines = [];
  for (const m of body.matchAll(/<(h1|p)\b[^>]*>([\s\S]*?)<\/\1>/g)) lines.push(wordsOf(m[2]), '');
  const sig = /<img\b[^>]*\balt="([^"]*)"[^>]*blake-signature/.exec(body) || /<img\b[^>]*blake-signature[^>]*\balt="([^"]*)"/.exec(body);
  if (sig) lines.push(decodeEntities(sig[1]), '');
  for (const m of body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
    const href = /\bhref="([^"]*)"/.exec(m[1]);
    if (href) lines.push(wordsOf(m[2]) + ': ' + decodeEntities(href[1]));
  }
  lines.push('');
  const text = lines.join('\n');
  if (/\{\{|\}\}/.test(text)) throw new Error('email: unfilled token left in the text');
  return text;
}
