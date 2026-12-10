// t457u-sign-centered (Blake ask t457u "Center the word precious memories on the panel"): photo-tv/sign-inlay.js inlaySign()
// must put the Precious Memories plaque at the horizontal centre of the photo panel (x === 0) for every layout.json neon pose
// and any lx, while keeping the rail logic: side (top if y >= 0 else bottom) and the plaque seated in the rail of the frame.
// Lettering: the real photo-tv.js signTextures() is run on a stub canvas and every lettering draw must be 'Precious Memories',
// textAlign 'center', at x = canvas width / 2.
// Exits nonzero on fail. Runs: Node (no browser). Runtime < 1 s. Optional argv[2] = site root (fixtures).
// Evidence (new check: FAIL before the fix, PASS after):
//   before fix (98e4c8c): checks/logs/t457u-sign-centered-before.log -> FAIL (exit 1)
//   after fix:            checks/logs/t457u-sign-centered-after.log  -> PASS (exit 0)
// t963u MEASUREMENT CHANGE: (a) source counts textAlign = 'center' x2 / const tx = w / 2, x2 (old :46-47) -> the real signTextures()
//   drawn on a stub canvas, every text draw checked (text, textAlign, x = w / 2, canvas 1024 wide, draw order);
//   (b) exact seated y equal to the frozen 98e4c8c railY() formula (old :40) -> properties of inlaySign's own result: side
//   from the sign of y, plaque fully inside the outer rail edge and seated on it, inside the straight rail, shrunk only when it
//   does not fit and then by <= 0.15 % of its limit. x === 0 and side rows are kept. Limits come from sign-inlay.js exports.
//   Loading signTextures: photo-tv.js does not export it, so a load hook appends an export to the in-memory source (site file untouched).
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as nodeModule from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || path.join(here, path.basename(here) === 'proposed-t963u' ? '../..' : '..'));
let fail = false;
const report = (ok, msg) => { if (!ok) fail = true; console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); };
console.log(`root ${root}`);

// stub canvas that records every text draw
const draws = [];
function makeCanvas() {
  const canvas = { width: 300, height: 150, style: {}, getContext() { return ctx; } };
  const grad = () => ({ addColorStop() {} });
  const ctx = {
    canvas, font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic',
    measureText(t) { return { width: String(t).length * (parseFloat(this.font) || 10) * 0.5 }; },
    createLinearGradient: grad, createRadialGradient: grad,
    fillText(text, x) { draws.push({ canvas, op: 'fillText', text, x, textAlign: this.textAlign }); },
    strokeText(text, x) { draws.push({ canvas, op: 'strokeText', text, x, textAlign: this.textAlign }); }
  };
  for (const m of ['clearRect', 'fillRect', 'beginPath', 'moveTo', 'lineTo', 'bezierCurveTo', 'ellipse', 'stroke', 'fill']) ctx[m] = () => {};
  return canvas;
}
globalThis.window = globalThis;
globalThis.document = { createElement: () => makeCanvas(), addEventListener() {}, body: { appendChild() {} } };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.location = { search: '', href: 'http://localhost/' };

const tvUrl = pathToFileURL(path.join(root, 'photo-tv/photo-tv.js')).href;
nodeModule.registerHooks({ load(url, ctx, next) {
  const r = next(url, ctx);
  return url === tvUrl ? { ...r, source: String(r.source) + '\nexport { signTextures as __signTextures };\n' } : r;
} });
let inlaySign = null, inlay = null, signTextures = null;
try { inlay = await import(pathToFileURL(path.join(root, 'photo-tv/sign-inlay.js')).href); inlaySign = inlay.inlaySign; } catch (e) { report(false, `sign-inlay.js not importable: ${e.message}`); }
try { signTextures = (await import(tvUrl)).__signTextures; } catch (e) { report(false, `photo-tv.js signTextures not reachable: ${e.message}`); }
if (!inlaySign || !signTextures) { console.log('FAIL t457u-sign-centered'); process.exit(1); }

// same inputs photo-tv.js passes (SCR_W/H/R, SIGN.w, PHS = SIGN.w * 192 / 1024, NS = SCR_W * 0.46 / SIGN.w)
const SCR_W = 0.58, SCR_H = 0.40, SCR_R = 0.105, SW = 0.76, PHS = SW * 192 / 1024, NS = (SCR_W * 0.46) / SW;
const call = (lx, ly, sk, rz) => inlaySign({ x: lx * SCR_W, y: ly * SCR_H, s: NS * sk, rz, scrW: SCR_W, scrH: SCR_H, scrR: SCR_R, signW: SW, signH: PHS });
// rail limits of the frame, from the module that owns them
const { FRAME, OUTER_MARGIN } = inlay;
const OHW = SCR_W / 2 + FRAME.outer - OUTER_MARGIN, OHH = SCR_H / 2 + FRAME.outer - OUTER_MARGIN;
const STRAIGHT = Math.max(0.001, OHW - Math.max(0.001, SCR_R + FRAME.outer - OUTER_MARGIN));
const ext = (s, rz) => { const ca = Math.abs(Math.cos(rz)), sa = Math.abs(Math.sin(rz)); return [(SW * s / 2) * ca + (PHS * s / 2) * sa, (SW * s / 2) * sa + (PHS * s / 2) * ca]; };

const poses = [];
(function walk(o) { if (!o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) { if (k === 'neon' && v && v.lx != null) poses.push(v); else walk(v); } })(JSON.parse(fs.readFileSync(path.join(root, 'layout.json'), 'utf8')));
if (poses.length < 2) { console.log(`FAIL expected >= 2 layout.json neon poses, found ${poses.length}`); process.exit(1); }
const cases = poses.map((p, i) => [`layout.json neon #${i}`, p.lx, p.ly, p.s != null ? p.s : 1, p.rz || 0]);
for (const lx of [-0.5, -0.236, -0.1, 0, 0.022, 0.24, 0.285, 0.5]) for (const ly of [0.5, 0.384, -0.415, -0.5]) cases.push([`lx ${lx} ly ${ly}`, lx, ly, 1, 0]);
// oversize / rotated plaques that cannot fit as asked: exercise the shrink path
for (const [sk, rz] of [[2, 0], [3, 0], [1, 0.6], [2, 1.2]]) for (const ly of [0.5, -0.5]) cases.push([`oversize sk ${sk} rz ${rz} ly ${ly}`, 0.3, ly, sk, rz]);

const E = 1e-9;
for (const [name, lx, ly, sk, rz] of cases) {
  const r = call(lx, ly, sk, rz);
  const [ex, ey] = ext(r.s, r.rz), [ax, ay] = ext(NS * sk, rz);
  const wantSide = ly * SCR_H >= 0 ? 'top' : 'bottom';
  const wantShrunk = ax > OHW + E || ay > OHH + E || ax > STRAIGHT + E;   // does not fit as asked
  const limit = Math.min(OHW / ax, OHH / ay, STRAIGHT / ax);             // largest scale factor that fits
  const outward = Math.abs(r.y) + ey;                                    // outer edge of the plaque, measured from the panel centre
  const checks = [
    ['x centred', Math.abs(r.x) < 1e-6],
    [`side ${wantSide}`, r.side === wantSide && (r.y >= 0) === (wantSide === 'top')],
    ['inside outer rail edge', outward <= OHH + E],
    ['seated on the outer rail edge', Math.abs(outward - OHH) < 1e-6],
    ['inside straight rail', ex <= STRAIGHT + E && ex <= OHW + E],
    [wantShrunk ? 'shrunk only to fit (<= 0.15 % under the limit)' : 'not shrunk when it fits', wantShrunk ? (r.s / (NS * sk) <= limit + E && r.s / (NS * sk) >= limit * 0.9985) : Math.abs(r.s - NS * sk) < E]
  ];
  const bad = checks.filter((c) => !c[1]).map((c) => c[0]);
  report(!bad.length, `${name}: x=${r.x.toFixed(6)} side=${r.side} y=${r.y.toFixed(6)} s=${r.s.toFixed(6)}${bad.length ? ' BAD: ' + bad.join('; ') : ''}`);
}

// lettering: run the real signTextures() and look at what it drew
let threw = null;
try { signTextures('Zuniga Mission'); } catch (e) { threw = e.message; }
report(!threw, `signTextures('Zuniga Mission') runs on the stub canvas (${threw || 'ok'})`);
const txt = draws.filter((d) => d.text === 'Precious Memories');
const byCanvas = [...new Set(txt.map((d) => d.canvas))];
report(txt.length === draws.length && txt.length > 0, `every text draw is 'Precious Memories' (${txt.length} of ${draws.length})`);
report(byCanvas.length === 2 && byCanvas.every((c) => c.width === 1024), `lettering drawn on 2 canvases 1024 wide (letters + glow): ${byCanvas.map((c) => c.width).join(', ')}`);
for (const d of txt) {
  const dx = d.x - d.canvas.width / 2;
  report(d.textAlign === 'center', `${d.op} textAlign '${d.textAlign}' is 'center'`);
  report(Math.abs(dx) < 1e-9 || Math.abs(dx - 3) < 1e-9, `${d.op} x = w / 2 ${dx ? '+ ' + dx : ''} (x ${d.x}, w ${d.canvas.width})`);
}
const seq = byCanvas.map((c) => txt.filter((d) => d.canvas === c).map((d) => `${d.op}@${d.x - c.width / 2}`).join(' '));
const want = ['fillText@0 strokeText@0 fillText@3', 'fillText@0 fillText@0'];
report(JSON.stringify(seq) === JSON.stringify(want), `draw sequence letters [${seq[0] || ''}] glow [${seq[1] || ''}] = [${want[0]}] [${want[1]}]`);
console.log(fail ? 'FAIL t457u-sign-centered' : 'PASS t457u-sign-centered');
process.exit(fail ? 1 : 0);
