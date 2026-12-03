#!/usr/bin/env node
/*
 * tools/zp-theme-css.mjs (t729u, Blake's review round 3: first paint black, one owner). A GENERATOR, not a second owner: the text comes
 * only from shared/zp-theme.js themeCss(). It prints that text, or writes it into the one <style id="zp-theme-tokens"> node of a page, so the
 * static first paint equals what installTheme() later compares against (installTheme reuses the node when the text matches: no rewrite).
 *
 * Usage:
 *   node tools/zp-theme-css.mjs --surface landing|welcome|email|apply|chat|pay [--font-url URL]
 *        prints the exact themeCss text (stdout, no newline added)
 *   node tools/zp-theme-css.mjs --surface S [--font-url URL] --splice <file.html>
 *        rewrites the text between <style id="zp-theme-tokens"> and </style> in that page (the node must already exist)
 * --font-url: the same relative string the page passes to installTheme({ fontUrl }) (welcome: '../../assets/fonts/...woff2').
 * Exit: 0 ok, 2 usage / missing node.
 */
import fs from 'node:fs';
import { themeCss } from '../shared/zp-theme.js';

const NODE_RE = /(<style id="zp-theme-tokens">)[\s\S]*?(<\/style>)/;
const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const surface = opt('--surface');
const fontUrl = opt('--font-url');
const splice = opt('--splice');
if (!surface) { console.error('usage: zp-theme-css.mjs --surface <name> [--font-url URL] [--splice file.html]'); process.exit(2); }

const text = themeCss({ surface, fontUrl });   // fails closed on an unknown surface
if (/<|>/.test(text)) { console.error('zp-theme-css: the theme text must carry no markup'); process.exit(2); }

if (!splice) {
  process.stdout.write(text);
} else {
  const html = fs.readFileSync(splice, 'utf8');
  if (!NODE_RE.test(html)) { console.error(`zp-theme-css: no <style id="zp-theme-tokens"> node in ${splice}`); process.exit(2); }
  const next = html.replace(NODE_RE, (_, open, close) => open + text + close);   // a function replacement: no $-pattern expansion
  if (next === html) { console.log(`unchanged ${splice} (${surface})`); }
  else { fs.writeFileSync(splice, next); console.log(`spliced ${splice} (${surface}, ${text.length} chars)`); }
}
