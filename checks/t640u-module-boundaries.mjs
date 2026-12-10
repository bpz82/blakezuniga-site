#!/usr/bin/env node
// t640u-module-boundaries: the t640u tripwire (module plan rev 3.1, step 3; PLAN Part B "Enforcement").
// Node only, no browser, no network; target < 10 s.
//
// FUTURE REGISTRY.md ROW (NOT registered yet: registering needs the baseline allowlist, i.e. Blake's Decision 6.
// With the official allowlist empty this check fails on today's tree, so a registered row would fail the suite):
// | t640u-module-boundaries | t640u, t646u, t664u | shared-module boundaries: no private copy of a shared rule outside its owner (texture loader, device/touch rule, stage setup, orbit drag maths, viewportOf, font check()), no new window global, every model file listed in shared/models.js, allowlist rows dated | `node checks/t640u-module-boundaries.mjs` (Node, < 10 s) |
//
// NOTE: this file and the allowlist JSON spell the bylaw rule 4 signatures only as regexes (see RULES) or split
// strings, so the interim signature search (which greps the whole repo) shows no new hit from the tripwire itself.
//
// What it does
// - Text rules (a tripwire; allowed by bylaw rule 5). Comments are stripped first; only JS is scanned: .js/.mjs/.cjs
//   files and the <script> blocks of .html files (CSS coarse-pointer media queries are never scanned).
//   Skipped top-level dirs: checks/, amp10/, retired/ (plus dot-dirs and node_modules).
//     texture-loader   constructing a THREE texture loader outside shared/
//     touch-detect     the coarse-pointer media query, the touchstart-handler test or the touch-points count, outside shared/device.js
//     setup-stage      a stage setup function declaration outside shared/stage.js
//     orbit-drag       `-=`/`+=` dx times a sensitivity, or `+=`/`-=` a function of dx (not Math.*), outside shared/orbit.js
//     window-globals   a window double-underscore name not in checks/t640u-window-globals.json (the HEAD snapshot, not an allowlist)
//     viewport-retype  a re-typed viewportOf rule `X < 600 || X < Y` outside layout/doc.js (its only owner, layout/doc.js:7), or
//                      the H9 width-only rule `innerWidth|vw|w|width < 600` outside shared/device.js (its only owner,
//                      widthOnlyPhone; t640u predicates MC split the one-owner rule into one owner per pattern)
//     font-check       `fonts.check(` (a font check() used as a success test; H1)
//     retired-names    names deleted in step 2 (RETIRED below), matched on comment-stripped code in every scanned file;
//                      plus retired PATHS that must not exist under the root (fs check, so amp10/ and .json files count too)
// - Model scan: any scanned file with `new THREE.Mesh(` or `new THREE.<X>Geometry(` must be a MODELS owner
//   (shared/models.js) or allowlisted. shared/stage.js is excluded by name (stage parts, not models); no other file is.
//   KNOWN LIMIT: the scan is per file, so a NEW model added inside an existing owner file (index.html, amp13/amp.js,
//   photo-tv/photo-tv.js) passes this check. Covered by bylaw rule 6 (review names every model a diff adds, file:line)
//   and the step 0 snapshot's top-level model count per owner file.
// - List rules: every MODELS entry needs id, owner, skin, motion, layoutKey; the owner file and the skin manifest
//   file must exist (the three skins arrive in step 7; until then they fail unless allowlisted).
// - Allowlist: JSON array (or { entries: [...] }) of { file, pattern, reason, ask, deleteBy } plus optional
//   `count` (the most hits the entry may cover; extra hits stay violations, so a new copy in an allowlisted file still
//   fails). `pattern` is a JS RegExp source tested against the hit's source line (for list rules, against
//   "manifest missing (MODELS id <id>)"). An entry whose deleteBy (YYYY-MM-DD) is before today FAILS. Missing fields FAIL.
//   Default path checks/t640u-allowlist.json; if that file is absent the allowlist is EMPTY.
//
// Usage: node checks/t640u-module-boundaries.mjs [--root <dir>] [--allowlist <path>] [--globals <path>]
//        node checks/t640u-module-boundaries.mjs --list-globals [--root <dir>]   (prints today's window global names as JSON)
//        node checks/t640u-module-boundaries.mjs --fixtures --allowlist <path>  (planted in-memory fixtures; nothing is written)
// Exit 0 = PASS, 1 = FAIL, 2 = usage/internal error.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKIP_TOP = new Set(['checks', 'amp10', 'retired']);
const SCAN_EXT = new Set(['.js', '.mjs', '.cjs', '.html']);
// Step 2 (t640u, Blake t667u) deleted these. Names: matched on comment-stripped code (comments may keep mentioning them).
// Paths: must not exist under the root (checked with fs, so files the walk does not scan, e.g. .json or amp10/, are covered).
const RETIRED = Object.freeze([
  { name: 'amp6PlaceV1', re: /\bamp6PlaceV1\b/ },
  { name: 'amp6PlaceV2', re: /\bamp6PlaceV2\b/ },
  { name: 'amp6Place3', re: /\bamp6Place3\b/ },
  { name: 'amp7PlaceAuto', re: /\bamp7PlaceAuto\b/ },   // \b: the live amp7PlaceAutoGen does not match
  { name: 'amp7AfterIntro', re: /\bamp7AfterIntro\b/ },
  { name: 'computePlacement', re: /\bcomputePlacement\b/ },
  { name: 'photosWidget', re: /\bphotosWidget\b/ },
  { path: 'zuniga3d.js' },
  { path: 'photos.js' },
  { path: 'photos/photos.json' },
  { path: 'photo-tv/speed-layout.js' },
  { path: 'amp10/', dir: true },
  { path: 'amp13/assets/fonts/zuniga-mission-v3.typeface.json' },
]);
const STAGE_EXCLUDED = 'shared/stage.js';

const RULES = [
  { id: 'texture-loader', owner: (f) => f.startsWith('shared/'), res: [/new\s+THREE\.TextureLoader\b/] },
  { id: 'touch-detect', owner: (f) => f === 'shared/device.js', res: [/pointer\s*:\s*coarse/, /on[t]ouchstart/, /max[T]ouchPoints/] },
  { id: 'setup-stage', owner: (f) => f === 'shared/stage.js', res: [/function\s+setup[S]tage\b/] },
  { id: 'orbit-drag', owner: (f) => f === 'shared/orbit.js', res: [/[-+]=\s*-?\s*dx\s*\*/, /[-+]=\s*(?!Math\.)[A-Za-z_$][\w$.]*\s*\(\s*-?\s*dx\b/] },
  // t640u predicates MC (tight rule split): one owner PER pattern. The or-portrait viewportOf form `X < 600 || X < Y` is owned ONLY by
  // layout/doc.js (a copy in shared/device.js FAILS); the H9 width-only form `(innerWidth|vw|w|width) < 600` is owned ONLY by
  // shared/device.js widthOnlyPhone (a copy anywhere else, layout/doc.js included, FAILS). The width-only regex skips exactly the
  // or-portrait form (same X, then `|| X < <identifier>`), which the first regex catches instead, so on every file other than the two
  // owners the pair matches the same lines as the old single-owner pair (no loosening).
  { id: 'viewport-retype', parts: [
    { owner: (f) => f === 'layout/doc.js', re: /([A-Za-z_$][\w$.]*)\s*<\s*600\s*\|\|\s*\1\s*<\s*[A-Za-z_$][\w$.]*/ },
    { owner: (f) => f === 'shared/device.js', re: /(?<![\w$.])((?:window\.)?(?:innerWidth|vw|w|width))\s*<\s*600\b(?!\s*\|\|\s*\1\s*<\s*[A-Za-z_$])/ }] },
  { id: 'font-check', owner: () => false, res: [/\bfonts\s*\.\s*check\s*\(/] },
];
// a rule hits a line when a regex matches outside its owner (per-part owners for split rules)
const ruleHit = (r, f, ln) => (r.parts ? r.parts.some((p) => !p.owner(f) && p.re.test(ln)) : !r.owner(f) && r.res.some((re) => re.test(ln)));
const MODEL_RE = /new\s+THREE\.(?:Mesh|[A-Za-z]*Geometry)\s*\(/;
const GLOBAL_RE = /\bwindow\s*\.\s*(__[A-Za-z0-9_$]+)/g;

// ---------- comment stripping (keeps strings, template text and regex literals; keeps every newline) ----------
const KW_BEFORE_REGEX = new Set(['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'yield', 'await', 'instanceof']);
export function stripJS(src) {
  const out = src.split('');
  const n = src.length;
  let i = 0;
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n' && out[k] !== '\r') out[k] = ' '; };
  const stack = [];   // template nesting: brace depth at which each `${` was opened
  let depth = 0;
  let lastSig = '';   // last significant code char (or word) for the regex/division decision
  const regexAllowed = () => {
    if (lastSig === '') return true;
    if (/^[A-Za-z_$]/.test(lastSig)) return KW_BEFORE_REGEX.has(lastSig);
    if (/^[0-9]/.test(lastSig)) return false;
    return !/[)\]}'"`]/.test(lastSig);
  };
  const skipString = (q) => { i++; while (i < n && src[i] !== q) { if (src[i] === '\\') i++; else if (src[i] === '\n') break; i++; } i++; };
  const skipTemplate = () => {   // at a '`' or just after a closing '}' of ${...}; returns true if it stopped at '${'
    while (i < n) {
      const c = src[i];
      if (c === '\\') { i += 2; continue; }
      if (c === '`') { i++; return false; }
      if (c === '$' && src[i + 1] === '{') { i += 2; return true; }
      i++;
    }
    return false;
  };
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { const a = i; while (i < n && src[i] !== '\n') i++; blank(a, i); continue; }
    if (c === '/' && d === '*') { const a = i; const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; blank(a, i); continue; }
    if (c === '"' || c === "'") { skipString(c); lastSig = c; continue; }
    if (c === '`') { i++; if (skipTemplate()) { stack.push(depth); depth++; lastSig = '{'; } else lastSig = '`'; continue; }
    if (c === '/') {
      if (regexAllowed()) {
        i++; let cls = false;
        while (i < n && src[i] !== '\n') { const r = src[i]; if (r === '\\') { i += 2; continue; } if (r === '[') cls = true; else if (r === ']') cls = false; else if (r === '/' && !cls) break; i++; }
        i++; while (i < n && /[a-z]/i.test(src[i])) i++;
        lastSig = ')';   // a regex literal behaves like an operand
        continue;
      }
      i++; lastSig = '/'; continue;
    }
    if (c === '{') { depth++; lastSig = '{'; i++; continue; }
    if (c === '}') {
      depth--; i++;
      if (stack.length && stack[stack.length - 1] === depth) { stack.pop(); if (skipTemplate()) { stack.push(depth); depth++; lastSig = '{'; } else lastSig = '`'; }
      else lastSig = '}';
      continue;
    }
    if (/[A-Za-z_$0-9]/.test(c)) { const a = i; while (i < n && /[\w$]/.test(src[i])) i++; lastSig = src.slice(a, i); continue; }
    if (!/\s/.test(c)) lastSig = c;
    i++;
  }
  return out.join('');
}

// HTML: keep only JS <script> bodies (blank everything else, newlines kept) so line numbers match the file.
export function jsOfHtml(src) {
  const out = src.replace(/[^\n\r]/g, ' ').split('');
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  let m;
  while ((m = re.exec(src))) {
    const t = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(m[1]);
    if (t && !/^(module|text\/javascript|application\/javascript)$/i.test(t[1])) continue;
    const start = m.index + m[0].indexOf('>') + 1;
    for (let k = 0; k < m[2].length; k++) out[start + k] = m[2][k];
  }
  return out.join('');
}

export const codeOf = (file, src) => stripJS(file.endsWith('.html') ? jsOfHtml(src) : src);

// ---------- file walk ----------
function walk(root) {
  const files = [];
  const rec = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (!rel && SKIP_TOP.has(e.name)) continue; rec(path.join(dir, e.name), r); }
      else if (e.isFile() && SCAN_EXT.has(path.extname(e.name))) files.push(r);
    }
  };
  rec(root, '');
  return files.sort();
}

function loadSources(root, plant = {}) {
  const map = new Map();
  for (const f of walk(root)) map.set(f, fs.readFileSync(path.join(root, f), 'utf8'));
  for (const [f, s] of Object.entries(plant)) map.set(f, s);   // in-memory fixtures only
  return map;
}

export function globalsOf(sources) {
  const names = new Set();
  for (const [f, src] of sources) for (const m of codeOf(f, src).matchAll(GLOBAL_RE)) names.add(m[1]);
  return [...names].sort();
}

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function readAllowlist(p) {
  if (!p || !fs.existsSync(p)) return { entries: [], note: `allowlist ${p ? path.relative(process.cwd(), p) || p : '(none)'} absent: EMPTY` };
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  return { entries: Array.isArray(j) ? j : (j.entries || []), note: `allowlist ${path.relative(process.cwd(), p) || p}` };
}

// ---------- the check ----------
export async function runCheck({ root, allowlist = [], globalsList = null, plant = {}, models = null, now = today() }) {
  const sources = loadSources(root, plant);
  const hits = [];   // { rule, file, line, text }
  const codeCache = new Map();
  for (const [f, src] of sources) {
    const code = codeOf(f, src);
    codeCache.set(f, code);
    const raw = src.split('\n'), lines = code.split('\n');
    lines.forEach((ln, k) => {
      if (!ln.trim()) return;
      const text = (raw[k] || '').trim();   // full line: allowlist patterns match it; the report truncates for display
      for (const r of RULES) if (ruleHit(r, f, ln)) hits.push({ rule: r.id, file: f, line: k + 1, text });
      for (const rt of RETIRED) if (rt.re && rt.re.test(ln)) hits.push({ rule: 'retired-names', file: f, line: k + 1, text });
      if (globalsList) for (const m of ln.matchAll(GLOBAL_RE)) if (!globalsList.has(m[1])) hits.push({ rule: 'window-globals', file: f, line: k + 1, text: `new name window.${m[1]}: ${text}` });
    });
  }
  // retired paths: on disk under the root, or planted (fixtures)
  for (const rt of RETIRED) {
    if (!rt.path) continue;
    const back = fs.existsSync(path.join(root, rt.path)) || Object.keys(plant).some((p) => (rt.dir ? p.startsWith(rt.path) : p === rt.path));
    if (back) hits.push({ rule: 'retired-names', file: rt.path, line: 0, text: `retired path ${rt.path} is back` });
  }

  // models list
  if (!models) {
    const mp = path.join(root, 'shared/models.js');
    models = fs.existsSync(mp) ? (await import(pathToFileURL(mp).href)).MODELS : null;
  }
  const listErrors = [];
  const owners = new Set();
  if (!Array.isArray(models) || !models.length) listErrors.push({ rule: 'models-list', file: 'shared/models.js', line: 1, text: 'shared/models.js missing or MODELS empty' });
  else for (const m of models) {
    for (const k of ['id', 'owner', 'skin', 'motion', 'layoutKey']) if (typeof m[k] !== 'string' || !m[k]) listErrors.push({ rule: 'models-list', file: 'shared/models.js', line: 1, text: `MODELS id ${m.id}: missing ${k}` });
    if (m.owner) { owners.add(m.owner); if (!sources.has(m.owner) && !fs.existsSync(path.join(root, m.owner))) listErrors.push({ rule: 'models-list', file: m.owner, line: 0, text: `owner missing (MODELS id ${m.id})` }); }
    if (m.skin && !sources.has(m.skin) && !fs.existsSync(path.join(root, m.skin))) listErrors.push({ rule: 'models-list', file: m.skin, line: 0, text: `manifest missing (MODELS id ${m.id})` });
  }
  hits.push(...listErrors);

  // model scan
  for (const [f, code] of codeCache) {
    if (owners.has(f) || f === STAGE_EXCLUDED) continue;
    const raw = sources.get(f).split('\n');
    code.split('\n').forEach((ln, k) => { if (MODEL_RE.test(ln)) hits.push({ rule: 'model-scan', file: f, line: k + 1, text: (raw[k] || '').trim() }); });
  }

  // allowlist
  const alErrors = [];
  const entries = allowlist.map((e, idx) => {
    const bad = ['file', 'pattern', 'reason', 'ask', 'deleteBy'].filter((k) => typeof e[k] !== 'string' || !e[k]);
    let re = null;
    try { re = new RegExp(e.pattern); } catch (_) { bad.push('pattern (invalid RegExp)'); }
    if (e.deleteBy && !/^\d{4}-\d{2}-\d{2}$/.test(e.deleteBy)) bad.push('deleteBy (not YYYY-MM-DD)');
    if (bad.length) alErrors.push(`entry #${idx} (${e.file}): missing/invalid ${bad.join(', ')}`);
    else if (e.deleteBy < now) alErrors.push(`entry #${idx} (${e.file} /${e.pattern}/): EXPIRED, deleteBy ${e.deleteBy} < today ${now}`);
    return { idx, e, re, used: 0, max: Number.isInteger(e.count) ? e.count : Infinity };
  });
  for (const h of hits) {
    const en = entries.find((x) => x.re && x.e.file === h.file && x.used < x.max && x.re.test(h.text));
    if (en) { en.used++; h.allowed = en.idx; }
  }
  const unused = entries.filter((x) => x.re && x.used === 0);

  const ruleIds = [...RULES.map((r) => r.id).slice(0, 4), 'window-globals', 'viewport-retype', 'font-check', 'retired-names', 'model-scan', 'models-list'];
  const results = ruleIds.map((id) => {
    const all = hits.filter((h) => h.rule === id);
    const viol = all.filter((h) => h.allowed === undefined);
    let extra = '';
    if (id === 'window-globals' && !globalsList) { viol.push({ rule: id, file: 'checks/t640u-window-globals.json', line: 0, text: 'baseline inventory missing' }); }
    if (id === 'window-globals' && globalsList) extra = ` (baseline ${globalsList.size} names)`;
    if (id === 'retired-names') extra = ` (${RETIRED.filter((r) => r.re).length} names, ${RETIRED.filter((r) => r.path).length} paths)`;
    return { id, all, viol, extra };
  });
  results.push({ id: 'allowlist', all: [], viol: alErrors.map((t) => ({ text: t })), extra: ` (${entries.length} entries)` });
  return { results, hits, unused, entries, ok: results.every((r) => !r.viol.length), files: sources.size };
}

export function report(res, log = console.log) {
  for (const r of res.results) {
    const allowed = r.all.filter((h) => h.allowed !== undefined).length;
    log(`${r.viol.length ? 'FAIL' : 'PASS'} ${r.id}: ${r.viol.length} violation(s), ${allowed} allowlisted${r.extra}`);
  }
  for (const u of res.unused) log(`WARN allowlist entry #${u.idx} (${u.e.file} /${u.e.pattern}/) matched nothing (delete it with the step that removed the copy)`);
  log(`--- summary: ${res.files} files scanned; ${res.hits.length} hit(s), ${res.hits.filter((h) => h.allowed === undefined).length} not allowlisted`);
  for (const r of res.results) for (const v of r.viol) if (!r.all.includes(v)) log(`  [VIOLATION] ${r.id}: ${v.file ? `${v.file}:${v.line} ` : ''}${v.text}`);
  for (const h of res.hits) log(`  ${h.allowed === undefined ? '[VIOLATION]' : `[allowlisted #${h.allowed}]`} ${h.rule}: ${h.file}:${h.line}  ${h.text.slice(0, 160)}`);
  log(`${res.ok ? 'PASS' : 'FAIL'} t640u-module-boundaries`);
}

// ---------- in-memory planted fixtures (nothing is written to disk) ----------
// The planted texts are assembled from pieces (J) so this file does not itself spell the interim-search signatures.
const J = (...p) => p.join('');
async function fixtures(root, allowlist, globalsList) {
  const cases = [
    { name: '(a) TextureLoader outside shared/', rule: 'texture-loader', plant: { 'photo-tv/planted-loader.js': J("import * as THREE from 'three';\nexport const t = new THREE.", 'TextureLoader', "().load('x.jpg');\n") } },
    { name: '(b) unlisted file builds a Mesh', rule: 'model-scan', plant: { 'models/planted-lamp.js': "import * as THREE from 'three';\nexport const lamp = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));\n" } },
    { name: '(c) allowlist entry with deleteBy in the past', rule: 'allowlist', extra: [{ file: 'index.html', pattern: 'planted', reason: 'planted fixture', ask: 't640u', deleteBy: '2025-01-01' }] },
    { name: '(d) new window global name', rule: 'window-globals', plant: { 'layout/planted-global.js': J('window.', '__plantedNewGlobal = 1;\n') } },
    { name: '(e) extra copy of an allowlisted rule in index.html (count cap)', rule: 'touch-detect', plant: 'index.html' },
    { name: '(f) retired name called again (comment mention alone passes)', rule: 'retired-names', plant: { 'layout/planted-retired.js': '// amp6PlaceV1 was deleted in step 2 (comment: not a hit)\nexport const p = amp6PlaceV1(box);\n' } },
    { name: '(g) retired path back (photos/photos.json, not a scanned type)', rule: 'retired-names', plant: { 'photos/photos.json': '[]\n' } },
  ];
  const base = await runCheck({ root, allowlist, globalsList });
  console.log(`baseline (no plant) with this allowlist: ${base.ok ? 'PASS' : 'FAIL (fixtures need a passing baseline to be meaningful)'}`);
  let allFailed = base.ok;
  for (const c of cases) {
    let plant = c.plant || {};
    if (plant === 'index.html') {
      const src = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
      plant = { 'index.html': src.replace('</body>', J("<script>const PLANTED_TOUCH = (window.matchMedia && matchMedia('(pointer", ": coarse)').matches) || 'on", "touchstart' in window;</script>\n</body>")) };   // same form as the allowlisted guitar-boot TOUCH line
    }
    const r = await runCheck({ root, allowlist: [...allowlist, ...(c.extra || [])], globalsList, plant });
    const rr = r.results.find((x) => x.id === c.rule);
    const ok = !r.ok && rr && rr.viol.length > 0;
    if (!ok) allFailed = false;
    console.log(`${ok ? 'OK  ' : 'BAD '} fixture ${c.name}: check ${r.ok ? 'PASSED (fixture NOT caught)' : 'FAILED'}; rule ${c.rule} ${rr && rr.viol.length ? 'FAIL' : 'PASS'}`);
    for (const v of (rr ? rr.viol : [])) console.log(`       ${v.file ? `${v.file}:${v.line} ` : ''}${v.text.slice(0, 160)}`);
  }
  console.log(allFailed ? 'ALL FIXTURES CAUGHT' : 'SOME FIXTURE NOT CAUGHT');
  return allFailed;
}

// ---------- CLI ----------
async function main(argv) {
  const opt = { root: path.resolve(HERE, '..'), allowlist: null, globals: null, listGlobals: false, fixtures: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root') opt.root = path.resolve(argv[++i]);
    else if (a === '--allowlist') opt.allowlist = path.resolve(argv[++i]);
    else if (a === '--globals') opt.globals = path.resolve(argv[++i]);
    else if (a === '--list-globals') opt.listGlobals = true;
    else if (a === '--fixtures') opt.fixtures = true;
    else { console.error(`unknown argument ${a}`); return 2; }
  }
  const t0 = Date.now();
  if (opt.listGlobals) { console.log(JSON.stringify(globalsOf(loadSources(opt.root)), null, 2)); return 0; }
  const alPath = opt.allowlist || path.join(opt.root, 'checks/t640u-allowlist.json');
  const al = readAllowlist(alPath);
  const gPath = opt.globals || path.join(opt.root, 'checks/t640u-window-globals.json');
  const g = fs.existsSync(gPath) ? JSON.parse(fs.readFileSync(gPath, 'utf8')) : null;
  const globalsList = g ? new Set(Array.isArray(g) ? g : g.names) : null;
  console.log(`t640u-module-boundaries  root=${opt.root}  ${al.note}  today=${today()}`);
  if (opt.fixtures) { const ok = await fixtures(opt.root, al.entries, globalsList); console.log(`(${Date.now() - t0} ms)`); return ok ? 0 : 1; }
  const res = await runCheck({ root: opt.root, allowlist: al.entries, globalsList });
  report(res);
  console.log(`(${Date.now() - t0} ms)`);
  return res.ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e); process.exit(2); });
}
