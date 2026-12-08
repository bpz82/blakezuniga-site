/*
 * emails/zp-trial-ending.render.mjs (pt880u, Blake Dec 8 2026: "i like the email at hr 20, make it super close to the branding the others have").
 * The hour-20 TRIAL-ENDING email. Pure, browser-safe ESM. Same template shape, header GIF, signature, paper/ink and oxblood buttons as Email 2
 * (emails/zp-approved.render.mjs); the engine is emails/zp-24h-access.render.mjs. Words live in emails/zp-trial-ending.html (the one copy).
 * One owner per value: prices/labels shared/zp-pay-config.js; trial hours and "about N hours" shared/zp-access-offer.js; colours shared/zp-theme.js;
 * subject THIS module. The two pay links are the SAME signed per-plan pay links Email 2 carries (opts.payUrls = { monthly, lifetime }).
 */
import { ZP_THEME, themeFor } from '../shared/zp-theme.js';
import { firstName } from '../shared/zp-email-personalize.js';
import { ZP_OFFER } from '../shared/zp-access-offer.js';
import { priceAmount, planById } from '../shared/zp-pay-config.js';
import { renderAccessEmail, plainTextFromHtml } from './zp-24h-access.render.mjs';
import { HERO, HERO_WIDTH, HERO_HEIGHT, SIGNATURE, SIGNATURE_HEIGHT } from './zp-application-received.render.mjs';
import { PAY_PLACEHOLDER } from './zp-approved.render.mjs';
import { payTokenLink } from '../shared/zp-access-token.js';

const EMAIL = themeFor('email');

export const SUBJECT = `Your Zuniga Philosophy trial ends in about ${ZP_OFFER.reminderHoursBefore} hours`;   // N from shared/zp-access-offer.js (one owner)
export function subject() { return SUBJECT; }
export const TEMPLATE_PATH = '/emails/zp-trial-ending';

const label = (id) => `${priceAmount(id)} ${planById(id).label.toLowerCase()}`;   // "$100 monthly", "$500 lifetime"

export function trialEndingValues(applicant, opts = {}) {
  const a = applicant && typeof applicant === 'object' ? applicant : {};
  return {
    first_name: firstName(a.name, ''),
    trial_hours: String(ZP_OFFER.trialHours),
    trial_lead_hours: String(ZP_OFFER.reminderHoursBefore),
    price_monthly: priceAmount('monthly'),
    price_lifetime: priceAmount('lifetime'),
    trial_monthly_label: label('monthly'),
    trial_lifetime_label: label('lifetime'),
    pay_monthly_url: (opts.payUrls && opts.payUrls.monthly) || payTokenLink(PAY_PLACEHOLDER.monthly),
    pay_lifetime_url: (opts.payUrls && opts.payUrls.lifetime) || payTokenLink(PAY_PLACEHOLDER.lifetime),
    paper: EMAIL.color.paper,
    ink: EMAIL.color.ink,
    oxblood: EMAIL.color.oxblood,
    on_oxblood: EMAIL.color.onOxblood,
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

export function renderTrialEnding(template, applicant, opts = {}) {
  return renderAccessEmail(template, trialEndingValues(applicant, opts), []);
}

export function buildTrialEndingText(template, applicant, opts = {}) {
  return plainTextFromHtml(renderTrialEnding(template, applicant, opts));
}
