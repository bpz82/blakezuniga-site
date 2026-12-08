#!/usr/bin/env node
// proof-zp-price-owner (ZP combined preview). ONE OWNER PER VALUE across the merged shared/:
//   prices   -> shared/zp-pay-config.js PLANS (amountCents). shared/zp-access-prices.js ZP_PRICE (email / welcome) and
//               shared/zp-chat-persona.js PERSONA.pricing (the chat) are VIEWS of it; no second typed price anywhere.
//   gold     -> shared/site-gold.js SITE_GOLD (3D title) equals the theme's goldFill (shared/zp-theme.js, byte-pinned, not edited).
//   contact  -> shared/zp-chat-persona.js PERSONA.contactEmail is the only place the contact address is typed.
//   theme    -> shared/zp-theme.js sha256 pinned.
// Runs: Node, no browser, < 1 s. Exit 0 PASS, 1 FAIL. Optional root: argv[2] or $CHECK_ROOT.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
let fails = 0, n = 0;
const t = (name, ok, extra = '') => { n++; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const imp = async (rel) => { try { return await import(pathToFileURL(path.join(root, rel)).href); } catch (e) { return { __err: e }; } };
const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : []);
const codeOnly = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');

const PAY = await imp('shared/zp-pay-config.js'), PR = await imp('shared/zp-access-prices.js'), PE = await imp('shared/zp-chat-persona.js');
const TH = await imp('shared/zp-theme.js'), SG = await imp('shared/site-gold.js');
t('the owners import (zp-pay-config, zp-access-prices, zp-chat-persona, zp-theme, site-gold)', ![PAY, PR, PE, TH, SG].some((m) => m.__err), [PAY, PR, PE, TH, SG].map((m) => m.__err && m.__err.message).filter(Boolean).join('; '));

if (!PAY.__err && !PR.__err) {
  const mo = PAY.PLANS.monthly.amountCents, li = PAY.PLANS.lifetime.amountCents;
  t('prices: ZP_PRICE.monthlyUsd * 100 === PLANS.monthly.amountCents and lifetimeUsd * 100 === PLANS.lifetime.amountCents', PR.ZP_PRICE.monthlyUsd * 100 === mo && PR.ZP_PRICE.lifetimeUsd * 100 === li, `${PR.ZP_PRICE.monthlyUsd}/${PR.ZP_PRICE.lifetimeUsd} vs ${mo}/${li}`);
  t('prices: ZP_PRICE keeps exactly its two export keys and stays frozen', Object.keys(PR.ZP_PRICE).sort().join() === 'lifetimeUsd,monthlyUsd' && Object.isFrozen(PR.ZP_PRICE));
  t('prices: pricingLine() / priceOfferLine() / joinLabel() / priceLabel() all carry the owner numbers', PR.pricingLine().includes('$' + li / 100) && PR.pricingLine().includes('$' + mo / 100) && PR.priceOfferLine().includes('$' + li / 100) && PAY.joinLabel('monthly').includes('$' + mo / 100) && PAY.priceLabel('lifetime').includes('$' + li / 100));
  t('prices: a changed owner moves the view (PLANS is the only source: ZP_PRICE.lifetimeUsd is computed, not typed)', /PLANS\.lifetime\.amountCents\s*\/\s*100/.test(fs.readFileSync(path.join(root, 'shared/zp-access-prices.js'), 'utf8')));
}
if (!PAY.__err && !PE.__err) {
  t('prices: PERSONA.pricing (chat) equals the owner', PE.PERSONA.pricing.monthly * 100 === PAY.PLANS.monthly.amountCents && PE.PERSONA.pricing.lifetime * 100 === PAY.PLANS.lifetime.amountCents);
  t('prices: PERSONA.pricing is frozen', Object.isFrozen(PE.PERSONA.pricing));
}

// no second typed price: scan code (comments stripped) of every shipped source dir
const DIRS = ['shared', 'functions', 'zuniga-philosophy', 'zp-member', 'zp-chat', 'emails'];
const files = DIRS.flatMap((d) => walk(path.join(root, d))).filter((f) => /\.(m?js|html|css)$/.test(f));
const rel = (f) => path.relative(root, f);
const hits = (re, ownerOnly) => files.filter((f) => rel(f) !== ownerOnly).filter((f) => re.test(/\.m?js$/.test(f) ? codeOnly(fs.readFileSync(f, 'utf8')) : fs.readFileSync(f, 'utf8'))).map(rel);
const own = 'shared/zp-pay-config.js';
const a = hits(/\bamountCents\s*:\s*\d/, own);
t('no second typed amountCents outside the owner', a.length === 0, a.join(','));
const b = hits(/\b(?:lifetimeUsd|monthlyUsd)\s*:\s*\d/);
t('no typed lifetimeUsd / monthlyUsd number anywhere', b.length === 0, b.join(','));
const c = hits(/\$\s?(?:100|500)\b|\b(?:monthly|lifetime)\s*:\s*(?:100|500)\b|unit_amount\D{0,6}(?:10000|50000)\b/);
t('no typed $100 / $500 / monthly: 100 / lifetime: 500 / unit_amount literal in any shipped source (comments stripped)', c.length === 0, c.join(','));
const ownerSrc = codeOnly(fs.readFileSync(path.join(root, own), 'utf8'));
t('the owner holds each amount exactly once (10000 and 50000)', (ownerSrc.match(/\b10000\b/g) || []).length === 1 && (ownerSrc.match(/\b50000\b/g) || []).length === 1);

// gold
if (!SG.__err && !TH.__err) {
  const fill = TH.themeFor('landing').color.goldFill;
  t('gold: SITE_GOLD (3D title) equals the theme goldFill', typeof SG.SITE_GOLD === 'number' && fill.toLowerCase() === '#' + SG.SITE_GOLD.toString(16).padStart(6, '0'), `${SG.SITE_GOLD} vs ${fill}`);
  const gold = files.filter((f) => /ffc04d/i.test(fs.readFileSync(f, 'utf8'))).map(rel);
  const allowed = new Set(['shared/site-gold.js', 'shared/zp-theme.js']);
  const stray = gold.filter((f) => !allowed.has(f) && !/\.html$/.test(f));
  t('gold: the hex ffc04d is typed only in shared/site-gold.js and shared/zp-theme.js (the html token nodes are generated from the theme)', stray.length === 0, stray.join(','));
  const htmlGold = gold.filter((f) => /\.html$/.test(f));
  const gen = htmlGold.every((f) => { const s = fs.readFileSync(path.join(root, f), 'utf8').replace(/<style id="zp-theme-tokens">[\s\S]*?<\/style>/g, ''); return !/ffc04d/i.test(s); });
  t('gold: in html the hex appears only inside the generated <style id="zp-theme-tokens"> node', gen, htmlGold.join(','));
}

// contact address
const mailFiles = files.filter((f) => /blake@blakezuniga\.com/.test(fs.readFileSync(f, 'utf8'))).map(rel);
t('contact: blake@blakezuniga.com is typed only in shared/zp-chat-persona.js', mailFiles.length === 1 && mailFiles[0] === 'shared/zp-chat-persona.js', mailFiles.join(','));

// theme pin
const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, 'shared/zp-theme.js'))).digest('hex');
// pt880u RE-PIN (Blake Dec 8 2026: the oxblood tokens move into shared/zp-theme.js). Old pin 78ac70fcf52a088cd5a862705e6ad6875c4976032e2c0e3333e3f093e434ed21.
// pt880u r4 RE-PIN 2cae607f -> 298cd8cf: shared/zp-theme.js gained the submitBorder token (--zp-submit-border; dark = GOLD, cream = OXBLOOD) for the send button border.
t('theme: shared/zp-theme.js sha256 is the pinned 298cd8cf... (pt880u oxblood tokens + submitBorder, r4)', sha === '298cd8cf551c6d6d270894af94e2bbc2657f6b84bf2f5da7d3f9afd9cb7938ac', sha);

// no merge markers in tracked source
const MARK = /^(<<<<<<<|=======|>>>>>>>)( |$)/m;
const marked = [...files, ...walk(path.join(root, 'checks')).filter((f) => /\.(m?js|md)$/.test(f)), ...walk(path.join(root, 'tools')).filter((f) => /\.(m?js|sh)$/.test(f))].filter((f) => MARK.test(fs.readFileSync(f, 'utf8'))).map(rel);
t('no merge conflict markers in shared / functions / pages / checks / tools', marked.length === 0, marked.join(','));

console.log(fails ? `FAIL proof-zp-price-owner (${fails} of ${n})` : `PASS proof-zp-price-owner (${n}/${n})`);
process.exit(fails ? 1 : 0);
