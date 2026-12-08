/*
 * emails/zp-signin.render.mjs (t792u, Blake: email + password sign-in; the emailed link is only for "set" and "forgot" password). Pure, browser-safe
 * ESM: no node:fs, no DOM, no network. Nothing here sends anything. ONE layout: emails/zp-signin.html (heading, ONE line, ONE button). The substitution
 * engine is renderAccessEmail of emails/zp-24h-access.render.mjs (reused, not copied); the hero GIF comes from Email 1's render file, colours and fonts
 * from shared/zp-theme.js, the minutes from ZP_TOKEN.signinTtlSeconds. The ONE owner of the sign-in email's words (subjects, heading, line, button) is
 * SIGNIN_MAIL below.
 */
import { ZP_THEME, themeFor } from '../shared/zp-theme.js';
import { ZP_TOKEN } from '../shared/zp-access-token.js';
import { renderAccessEmail } from './zp-24h-access.render.mjs';
import { HERO, HERO_WIDTH, HERO_HEIGHT } from './zp-application-received.render.mjs';

const EMAIL = themeFor('email');
const MINUTES = ZP_TOKEN.signinTtlSeconds / 60;

export const SIGNIN_MAIL = Object.freeze({
  reset: Object.freeze({ subject: 'Reset your Zuniga Philosophy password', headline: 'Reset your password', button: 'Reset password' }),
  set: Object.freeze({ subject: 'Set your Zuniga Philosophy password', headline: 'Set your password', button: 'Set password' }),
  line: `Tap the button to choose a password. The link works once and expires in ${MINUTES} minutes. If you didn’t ask for it, you can ignore this email.`,
});

export function subjectForSignin(purpose) {
  if (!Object.prototype.hasOwnProperty.call(SIGNIN_MAIL, purpose) || purpose === 'line') throw new Error('email: unknown sign-in purpose');
  return SIGNIN_MAIL[purpose].subject;
}

// opts: { link (absolute https, the signed ?s= link), heroUrl? }
export function signinValues(purpose, opts = {}) {
  const c = SIGNIN_MAIL[purpose];
  if (!c || purpose === 'line') throw new Error('email: unknown sign-in purpose');
  return {
    headline: c.headline,
    intro: SIGNIN_MAIL.line,
    access_label: c.button,
    access_url: opts.link,
    paper: EMAIL.color.paper,
    ink: EMAIL.color.ink,
    oxblood: EMAIL.color.oxblood,         // pt880u: the button (shared/zp-theme.js)
    on_oxblood: EMAIL.color.onOxblood,
    font_title: ZP_THEME.font.title,
    font_body: ZP_THEME.font.body,
    font_title_family: ZP_THEME.font.titleFamily,
    font_url: '../' + ZP_THEME.font.titleFile,
    img_hero: opts.heroUrl || '../' + HERO.path,
    hero_width: String(HERO_WIDTH),
    hero_height: String(HERO_HEIGHT),
  };
}

export function renderSignin(template, purpose, opts = {}) {
  return renderAccessEmail(template, signinValues(purpose, opts), []);
}

// the plain-text alternative from the SAME values (heading, line, then "button: link")
export function buildSigninText(purpose, opts = {}) {
  const v = signinValues(purpose, opts);
  return [v.headline, '', v.intro, '', v.access_label + ': ' + v.access_url, ''].join('\n');
}
