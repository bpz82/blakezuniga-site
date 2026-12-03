#!/usr/bin/env node
// t751u: builds assets/email/zp-application-received-title.gif (Email 1's own, compressed title animation) from the original
// assets/email/zp-gold-title.gif (read-only). 400 px wide, every 3rd frame (390 ms), 10 colours, no dither (a grainy, analog look),
// the paper rescaled to the email paper read from the theme (themeFor('email').color.paper) so no faint box shows.
// Needs python3 + Pillow. Usage: node tools/compress-email1-title-gif.mjs
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { themeFor } from '../shared/zp-theme.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = execFileSync('python3', ['-I', path.join(ROOT, 'tools/compress-gif.py'),
  path.join(ROOT, 'assets/email/zp-gold-title.gif'), path.join(ROOT, 'assets/email/zp-application-received-title.gif'),
  themeFor('email').color.paper, '400', '3', '10', 'none'], { encoding: 'utf8' });
console.log(out.trim());
