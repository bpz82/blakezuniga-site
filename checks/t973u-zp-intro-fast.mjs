#!/usr/bin/env node
// t973u-zp-intro-fast (Blake Dec 10 4:46 PM, t973u: "make the ZP intro match the main site's fast intro timing"): on the ZP line the
// intro down/fly is INTRO.downS === 1.2 (frozen, layout/title.js), and index.html READS it (import + phaseU(INTRO.downS)), no literal.
// Usage: node checks/t973u-zp-intro-fast.mjs [root]   (Node, browser-free)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
let bad = 0; const row = (ok, m) => { console.log((ok ? 'PASS ' : 'FAIL ') + m); if (!ok) bad++; };
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const title = fs.readFileSync(path.join(root, 'layout/title.js'), 'utf8');
let I = null; try { I = (await import(pathToFileURL(path.join(root, 'layout/title.js')).href + '?t973u')).INTRO; } catch (e) { row(false, 'import layout/title.js: ' + e.message); }
row(!!I && I.downS === 1.2, `INTRO.downS === 1.2 (got ${I ? I.downS : 'n/a'})`);
row(!!I && Object.isFrozen(I), 'INTRO is frozen');
row(/export const INTRO = Object\.freeze\(\{ downS: 1\.2 \}\)/.test(title), 'layout/title.js declares the value once, as 1.2');
row(/import \{ INTRO \} from '\.\/layout\/title\.js'/.test(html), "index.html imports { INTRO } from './layout/title.js'");
const uses = html.match(/phaseU\(INTRO\.downS\)/g) || [];
row(uses.length === 2, `index.html reads INTRO.downS at both down-phase sites (${uses.length})`);
row(!/\bDOWN_S\b/.test(html), 'index.html has no DOWN_S name');
row(!/phaseU\(\s*1\.[25]\s*\)/.test(html), 'index.html has no phaseU(1.2 / 1.5) literal');
console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
