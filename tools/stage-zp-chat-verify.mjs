#!/usr/bin/env node
// tools/stage-zp-chat-verify.mjs <out-dir> [--with-embed] [--wrangler] (t721u; t737u additions) — checks a staged ZP chat deploy
// layout. Node only, no network, deploys nothing. Called by tools/stage-zp-chat-preview.sh; also run by the checks.
// 1. Layout: the functions, shared modules, private data files and wrangler config exist beside each other.
//    t737u: functions/api/zp-embed.js (deploy-time embed endpoint) is present ONLY when --with-embed is given.
// 2. Bundle: the local esbuild (ZP_ESBUILD_DIR, default /workspace/website/chat-tools-t721u) bundles every
//    <out>/functions/api/*.js. Any unresolved import fails. No key value (gsk_...) nor a bare GROQ in any bundle.
//    t737u SIZE GUARD: all functions bundled together (one worker, as Pages builds it), gzip -9 must be
//    <= EMBED.bundleGzipMaxBytes (shared/zp-chat-embed.js) else FAIL with the hint to switch to bge-small (384 dims).
//    --wrangler: also runs `wrangler pages functions build` (local, ZP_WRANGLER or the chat-tools copy) into a temp dir
//    and applies the same gzip guard to everything it emits.
// 3. Notes stay out of site/: no passage of the index (>= 60 chars) and no pool question appears in any text file under
//    <out>/site, and no data file name (DATA_FILES) exists under site/.
// 4. Vectors (t737u): when the vectors module is non-empty it unpacks, and it is bound to THIS index (count + idsHash).
// 5. (t787u; t803u: the notebook shape {v:2, books:[{id,title,author,toc_page,blurb?,notes:[...]}]}) the members' notes page library: present beside the
//    functions, well-formed (keys exact), no excluded book, unique ids, and NO text of it anywhere under <out>/site: every text field (note text, aside,
//    attribution, blurb, session label) >= 30 chars in every text file; a deterministic sample in every other file). With
//    --expect-copy-counts (the stage script passes it for the real books.clean.json) the quote count must equal the number in the landing
//    line (zuniga-philosophy/zp-fit.js COPY_LINES[2], the one owner) and the book count must be under 40 ("almost 40 books").
// Output: counts, sizes and file names only. Exit 0 = PASS, 1 = FAIL, 2 = usage.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith('--'));
const withEmbed = args.includes('--with-embed');
const withWrangler = args.includes('--wrangler');
const expectCopyCounts = args.includes('--expect-copy-counts');
if (!out) { console.error('usage: stage-zp-chat-verify.mjs <out-dir> [--with-embed] [--wrangler]'); process.exit(2); }
const root = path.resolve(out);
const fails = [];
const ok = (msg) => console.log(`PASS ${msg}`);
const bad = (msg) => { fails.push(msg); console.log(`FAIL ${msg}`); };

const imp = (rel) => import(pathToFileURL(path.join(HERE, '..', rel)).href);
const { EMBED, unpackVectors, bytesFromBase64, idsHash } = await imp('shared/zp-chat-embed.js');
const { DATA_FILES } = await imp('shared/zp-chat-retrieval.js');
const { BINDING: LOG_BINDING } = await imp('shared/zp-chat-log.js');
const { ENV_NAMES } = await imp('shared/zp-pay-config.js');   // t797s: the members KV binding name has ONE owner
const MEMBERS_BINDING = ENV_NAMES.membersKv;
// t737u fix2: a pool question byte-identical to a question already hand-typed in the PUBLIC probe lists reveals nothing
// about the private notes, so the pool-leak scan skips exactly those (exact string equality, no substring, no normalizing).
// The lists are imported, never copied: every string in TOPICAL_PROBES / OFF_TOPIC_PROBES and every .q in the check lists.
const PROBES = await imp('shared/zp-chat-calibration-probes.js');
const PUBLIC_QUESTIONS = new Set(Object.values(PROBES).flatMap((l) => (Array.isArray(l) ? l : []))
  .map((x) => (typeof x === 'string' ? x : x && typeof x.q === 'string' ? x.q : null)).filter(Boolean));
const D = (f) => `${DATA_FILES.dir}/${f}`;

// 1. layout
const need = [
  'functions/api/zp-chat.js', 'functions/api/zp-chat-suggest.js',
  'shared/zp-chat-contract.js', 'shared/zp-chat-persona.js', 'shared/zp-chat-retrieval.js',
  'shared/zp-chat-setanswers.js', 'shared/zp-chat-engines.js', 'shared/zp-chat-limits.js', 'shared/zp-chat-gate.js',
  'shared/zp-chat-embed.js', 'shared/zp-chat-suggest.js',
  D(DATA_FILES.index), D(DATA_FILES.vectorsModule), D(DATA_FILES.calibration), D(DATA_FILES.suggestions), D(DATA_FILES.library),   // t787u: the library beside the functions
  'functions/api/zp-library.js', 'shared/zp-library-exclusions.js',
  'wrangler.jsonc', 'site/index.html',
];
for (const f of need) (fs.existsSync(path.join(root, f)) ? ok(`layout ${f}`) : bad(`layout missing ${f}`));
// 1b. COMBINED PREVIEW (landing + chat + pay), ASSERT ONLY: the pay functions + their lib + shared modules, the email previews, the
// member pages (the notes page is the member landing page) all ship; the apply / access functions ship; and the notes data stays out of site/ (section 3).
const needCombined = [
  'functions/api/zp-checkout.js', 'functions/api/zp-webhook.js', 'functions/api/zp-claim.js', 'functions/api/zp-notes.js',
  'functions/api/zp-session.js', 'functions/api/zp-mock-pay.js', 'functions/api/zp-apply.js', 'functions/api/zp-access.js',
  'functions/_lib/zp-pay-wire.js', 'functions/_lib/zp-notes-data.js', 'emails/zp-24h-access.render.mjs', 'emails/zp-application-received.render.mjs',
  'emails/zp-approved.render.mjs', // t774u: Email 2 (staged beside shared/; its preview and template are under site/emails/ below)
  'shared/zp-pay-config.js', 'shared/zp-pay-provider-mock.js', 'shared/zp-pay-provider-stripe.js', 'shared/zp-membership.js',
  'shared/zp-member-store.js', 'shared/zp-crypto.js', 'shared/zp-join.js', 'shared/zp-access-prices.js', 'shared/zp-theme.js',
  'site/zp-member/zp-member.js', 'site/zp-member/zp-member.css', 'site/zp-member/notes/index.html', 'site/zp-member/success/index.html', 'site/zp-member/notes/app/zuniga-philosophy.js', 'site/zp-member/notes/app/data/books-meta.json',
  'site/zp-member/mock-checkout/index.html', 'site/zuniga-philosophy/index.html', 'site/zp-member/notes/zp-notes-page.js',
  'site/zp-chat/index.html', 'site/emails/zp-application-received-preview.html', 'site/emails/zp-24h-access-preview.html',
  'site/emails/zp-approved-preview.html', 'site/emails/zp-approved.html',   // t774u: Email 2 (the preview fetches the template beside it)
  // Job 4 Step 2: the acceptance gate (the module + the two Pages middleware files; the pages themselves are served only through them)
  'shared/zp-accept-gate.js', 'shared/zp-access-token.js', 'functions/zp-member/_middleware.js',
  'functions/api/zp-pay.js', // t775u: the signed pay-link endpoint (ASSERT only: staged, and the bundle check below covers every functions/ route)
  'functions/api/zp-library-edit.js', 'functions/api/zp-library-private.js', 'shared/zp-master.js', 'shared/zp-library-overlay.js', 'shared/zp-library-private.js', 'shared/zp-book-links.js',
  'site/zp-member/notes/zp-master-editor.js', 'site/shared/zp-book-links.js', 'site/shared/zp-pay-config.js',
  'functions/api/zp-notebooks.js', 'shared/zp-notebooks.js', 'site/shared/zp-notebooks.js', 'site/zp-member/notes/zp-notebooks-view.js', 'site/zp-member/notes/zp-notebook-scanner.js', 'site/zp-member/notes/zp-notebook-image.js', // scanned notebooks (t1311u)
  // master publisher: endpoint + shared owners + gated client assets
  // Blake Dec 6 2026 (finish and launch ZP): the owner's Approve route, its modules, and the Email 2 render module ship (the Email 2 template is site/emails/zp-approved.html above)
  'functions/api/zp-approve.js', 'shared/zp-applications.js', 'shared/zp-approve-token.js', 'shared/zp-owner.js',
];
for (const f of needCombined) (fs.existsSync(path.join(root, f)) ? ok(`combined ${f}`) : bad(`combined missing ${f}`));
// t787u: the separate welcome page is gone: neither the page nor its middleware may ship
const GONE = ['site/zuniga-philosophy/' + 'welcome' + '/index.html', 'functions/zuniga-philosophy/' + 'welcome' + '/_middleware.js'];   // built from parts: no live path literal of the removed page
for (const f of GONE) (!fs.existsSync(path.join(root, f)) ? ok(`gone (t787u): ${f}`) : bad(`${f} is staged (the welcome page is removed)`));
// the cover must not carry Join or a price (Blake t728u): the staged cover files hold no zp-join / zp-pay-config reference
for (const f of ['site/zuniga-philosophy/index.html', 'site/zuniga-philosophy/zp-landing.js']) {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) continue;
  /zp-join|zp-pay-config|zp-checkout/.test(fs.readFileSync(p, 'utf8')) ? bad(`${f} references the Join / pay modules (the cover has no Join and no price)`) : ok(`${f} has no Join / pay reference`);
}
// no site-served copy of the functions, tools, checks or the private data dir
for (const d of ['site/functions', 'site/tools', 'site/checks', 'site/zp-chat-data']) (!fs.existsSync(path.join(root, d)) ? ok(`not under site/: ${d}`) : bad(`${d} exists under site/`));
const embedFile = path.join(root, 'functions/api/zp-embed.js');
if (withEmbed) fs.existsSync(embedFile) ? ok('embed endpoint functions/api/zp-embed.js staged (--with-embed)') : bad('embed endpoint missing although --with-embed');
else !fs.existsSync(embedFile) ? ok('embed endpoint functions/api/zp-embed.js NOT staged (final deploy)') : bad('embed endpoint staged without --with-embed');

// 2. bundles + size guard
const fnDir = path.join(root, 'functions/api');
const entries = fs.existsSync(fnDir) ? fs.readdirSync(fnDir).filter((f) => f.endsWith('.js')).map((f) => path.join(fnDir, f)) : [];
// Job 4 Step 2: the two gate middleware files are bundled too (every import must resolve in the staged layout)
const middlewares = ['functions/zp-member/_middleware.js'].map((f) => path.join(root, f)).filter((f) => fs.existsSync(f));
const dir = process.env.ZP_ESBUILD_DIR || '/workspace/website/chat-tools-t721u';
let esbuild = null;
try {
  const req = createRequire(path.join(dir, 'package.json'));
  esbuild = req(req.resolve('esbuild'));
} catch (e) {
  bad(`esbuild not loadable from ${dir}`);
}
const sizeHint = `switch EMBED to model '@cf/baai/bge-small-en-v1.5' with dims 384 in shared/zp-chat-embed.js and re-run tools/zp-chat-deploy-data.mjs`;
// t737u: the generated vectors module is one base64 literal (letters A-Z a-z 0-9 + /, never '_', so never a gsk_ key).
// By chance it can spell GROQ, so the key scan runs on the bundle with that one literal cut out; all code is still scanned.
let vecLiteral = '';
try {
  const m = /export default '([A-Za-z0-9+/=]*)'/.exec(fs.readFileSync(path.join(root, D(DATA_FILES.vectorsModule)), 'utf8'));
  vecLiteral = m ? m[1] : '';
} catch (_) { vecLiteral = ''; }
if (esbuild) {
  for (const entry of [...entries, ...middlewares]) {
    const name = path.relative(root, entry);
    try {
      const res = await esbuild.build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', platform: 'neutral', logLevel: 'silent' });
      const full = res.outputFiles[0].text;
      const text = vecLiteral.length > 64 ? full.split(vecLiteral).join('') : full;
      ok(`bundle ${name} (${full.length} bytes, all imports resolve)`);
      /gsk_[A-Za-z0-9]/.test(text) ? bad(`${name}: bundle contains a gsk_ key-shaped value`) : ok(`${name}: bundle has no gsk_ key value`);
      /GROQ(?!_API_KEY)/.test(text) ? bad(`${name}: bundle contains the bare string GROQ`) : ok(`${name}: bundle has no bare GROQ (the name GROQ_API_KEY only)`);
    } catch (e) {
      bad(`bundle ${name} failed: ${String(e && e.message).split('\n')[0]}`);
    }
  }
  try {
    const contents = entries.map((e, i) => `export * as f${i} from ${JSON.stringify(e)};`).join('\n');
    const res = await esbuild.build({ stdin: { contents, resolveDir: root, loader: 'js' }, bundle: true, write: false, format: 'esm', platform: 'neutral', logLevel: 'silent' });
    const raw = Buffer.from(res.outputFiles[0].contents);
    const gz = zlib.gzipSync(raw, { level: 9 }).length;
    const msg = `worker (all ${entries.length} functions, esbuild) raw ${raw.length} bytes, gzip -9 ${gz} bytes, limit ${EMBED.bundleGzipMaxBytes}`;
    gz <= EMBED.bundleGzipMaxBytes ? ok(`size guard: ${msg}`) : bad(`size guard: ${msg}. Hint: ${sizeHint}`);
  } catch (e) {
    bad(`combined bundle failed: ${String(e && e.message).split('\n')[0]}`);
  }
}
if (withWrangler) {
  const wr = process.env.ZP_WRANGLER || path.join(dir, 'node_modules/.bin/wrangler');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-wrangler-'));
  const r = spawnSync(wr, ['pages', 'functions', 'build', '--outdir', tmp], { cwd: root, encoding: 'utf8', timeout: 180000, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  if (r.status !== 0) bad(`wrangler pages functions build exit ${r.status}`);
  else {
    let gz = 0, raw = 0, files = 0;
    for (const f of fs.readdirSync(tmp, { recursive: true })) {
      const p = path.join(tmp, f);
      if (!fs.statSync(p).isFile()) continue;
      const b = fs.readFileSync(p);
      raw += b.length; gz += zlib.gzipSync(b, { level: 9 }).length; files++;
    }
    const msg = `wrangler worker (${files} module file(s)) raw ${raw} bytes, gzip -9 ${gz} bytes, limit ${EMBED.bundleGzipMaxBytes}`;
    gz <= EMBED.bundleGzipMaxBytes ? ok(`size guard: ${msg}`) : bad(`size guard: ${msg}. Hint: ${sizeHint}`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });   // only the temp dir this step created
}

// 3. notes not under site/
function* walk(dirPath) {
  for (const e of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const p = path.join(dirPath, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.isFile()) yield p;
  }
}
const readJson = (rel, dflt) => { try { return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')); } catch (_) { return dflt; } };
const indexPath = path.join(root, D(DATA_FILES.index));
const idx = readJson(D(DATA_FILES.index), null);
const poolAll = (readJson(D(DATA_FILES.suggestions), {}).pool || []).map((p) => p && p.q).filter((q) => typeof q === 'string' && q.length >= 20);
const pool = poolAll.filter((q) => !PUBLIC_QUESTIONS.has(q));   // the ones scanned for under site/
const poolPublic = poolAll.length - pool.length;
if (idx) {
  const long = idx.passages.map((p) => p.text).filter((t) => t.length >= 60);
  const siteRoot = path.join(root, 'site');
  let leaks = 0, poolLeaks = 0, named = 0, files = 0;
  const names = new Set([DATA_FILES.index, DATA_FILES.vectorsBin, DATA_FILES.vectorsModule, DATA_FILES.calibration, DATA_FILES.suggestions, DATA_FILES.library]);
  // Text-like files only (notes are text; scanning every image or font would take minutes for no gain).
  const TEXT = /\.(html?|m?js|cjs|css|json|txt|md|xml|svg|webmanifest|map)$/i;
  if (fs.existsSync(siteRoot)) {
    for (const f of walk(siteRoot)) {
      if (names.has(path.basename(f))) { named++; console.log(`  data file under site: ${path.relative(root, f)}`); }
      if (!TEXT.test(f)) continue;
      files++;
      const body = fs.readFileSync(f, 'utf8');
      if (long.some((t) => body.includes(t))) { leaks++; console.log(`  leak in ${path.relative(root, f)}`); }
      if (pool.some((q) => body.includes(q))) { poolLeaks++; console.log(`  pool question in ${path.relative(root, f)}`); }
    }
  }
  leaks === 0 ? ok(`no notes passage (${long.length} checked) in ${files} file(s) under site/`) : bad(`${leaks} site file(s) contain notes text`);
  poolLeaks === 0 ? ok(`no pool question (${pool.length} checked, ${poolPublic} exempt: identical to a public probe question) under site/`) : bad(`${poolLeaks} site file(s) contain pool questions`);
  named === 0 ? ok('no private data file (index, vectors, calibration, suggestions) under site/') : bad(`${named} private data file(s) under site/`);
} else {
  bad(`${D(DATA_FILES.index)} missing, cannot check the site`);
}

// 5. the notes page library (t787u; t803u: the 58fa965 notebook shape {v:2, books:[{id,title,author,toc_page,blurb?,notes:[...]}]})
const lib = readJson(D(DATA_FILES.library), null);
const { LIBRARY_VERSION, LIBRARY_NOTE_KEYS, LIBRARY_BOOK_KEYS } = await import(pathToFileURL(path.join(HERE, 'build-zp-library.mjs')).href);
const libOk = lib && lib.v === LIBRARY_VERSION && Array.isArray(lib.books) && lib.books.every((b) => b && Array.isArray(b.notes));
const noteCount = libOk ? lib.books.reduce((n, b) => n + b.notes.length, 0) : 0;
libOk ? ok(`library ${D(DATA_FILES.library)}: v${lib.v}, ${lib.books.length} books, ${noteCount} quotes, ${lib.books.filter((b) => b.blurb).length} blurbs`) : bad(`${D(DATA_FILES.library)} missing or malformed`);
if (libOk) {
  const { isExcludedBook } = await imp('shared/zp-library-exclusions.js');
  const { COPY_LINES } = await import(pathToFileURL(path.join(HERE, '..', 'zuniga-philosophy', 'zp-fit.js')).href);
  const str = (v) => typeof v === 'string' && v.length > 0;
  const keysIn = (o, allowed) => Object.keys(o).every((k) => allowed.includes(k));
  const noteIds = lib.books.flatMap((b) => b.notes.map((n) => n.id));
  const noteOk = (n) => n && keysIn(n, LIBRARY_NOTE_KEYS) && str(n.id) && str(n.text)
    && (n.starred === undefined || n.starred === true) && (n.aside === undefined || str(n.aside)) && (n.attribution === undefined || str(n.attribution))
    && (n.session === undefined || (n.session && Object.keys(n.session).join() === 'label' && str(n.session.label)));
  const shapeOk = lib.books.every((b) => keysIn(b, LIBRARY_BOOK_KEYS) && str(b.id) && str(b.title) && typeof b.author === 'string' && Number.isFinite(b.toc_page) && (b.blurb === undefined || str(b.blurb)) && b.notes.length > 0 && b.notes.every(noteOk));
  shapeOk ? ok('library shape: books {id,title,author,toc_page,blurb?,notes}, notes {id,text,starred?,aside?,attribution?,session?:{label}}; no other field (no source_line, images, journal fields)') : bad('library has extra / missing fields');
  new Set(lib.books.map((b) => b.id)).size === lib.books.length && new Set(noteIds).size === noteIds.length ? ok('library ids: book ids unique, note ids unique') : bad('library has a duplicate book or note id');
  lib.books.some((b) => isExcludedBook(b)) ? bad('library holds an excluded book (shared/zp-library-exclusions.js)') : ok('library holds no excluded book');
  if (expectCopyCounts) {
    const n = Number((/^\d+/.exec(COPY_LINES[2]) || [])[0]);
    noteCount === n ? ok(`library quotes ${noteCount} === the landing line number ${n} (zp-fit.js COPY_LINES[2])`) : bad(`library quotes ${noteCount} !== landing line number ${n}`);
    lib.books.length < 40 ? ok(`library books ${lib.books.length} < 40 ("almost 40 books")`) : bad(`library books ${lib.books.length} is not under 40`);
  }
  // the leak scan: no library text anywhere under site/. t803u: EVERY text field (note text, aside, attribution, the book blurb, the session label):
  // every string >= 30 chars in every text file; every other file (fonts, images) a deterministic sample (every SAMPLE_STEP-th note's strings, plus the
  // first and last note of each book, and every blurb), files up to BIN_MAX bytes.
  const SAMPLE_STEP = 16, BIN_MAX = 8 * 1024 * 1024;
  const fieldsOf = (b) => [b.blurb, ...b.notes.flatMap((n) => [n.text, n.aside, n.attribution, n.session && n.session.label])].filter((t) => typeof t === 'string');
  const longQ = [...new Set(lib.books.flatMap(fieldsOf).filter((t) => t.length >= 30))];
  const sample = new Set();
  let k = 0;
  for (const b of lib.books) {
    if (str(b.blurb) && b.blurb.length >= 30) sample.add(b.blurb);
    b.notes.forEach((n, i) => {
      for (const t of [n.text, n.aside, n.attribution, n.session && n.session.label]) {
        if (typeof t === 'string' && t.length >= 30 && (i === 0 || i === b.notes.length - 1 || k % SAMPLE_STEP === 0)) sample.add(t);
      }
      k++;
    });
  }
  const siteRoot2 = path.join(root, 'site');
  let libLeaks = 0, nText = 0, nBin = 0;
  const TEXT2 = /\.(html?|m?js|cjs|css|json|txt|md|xml|svg|webmanifest|map|csv|tsv)$/i;
  if (fs.existsSync(siteRoot2)) {
    for (const f of walk(siteRoot2)) {
      const isText = TEXT2.test(f);
      if (!isText && fs.statSync(f).size > BIN_MAX) continue;
      const buf = fs.readFileSync(f);
      const hit = isText ? (() => { nText++; const body = buf.toString('utf8'); return longQ.some((t) => body.includes(t)); })()
        : (() => { nBin++; return [...sample].some((t) => buf.includes(t)); })();
      if (hit) { libLeaks++; console.log(`  library text in ${path.relative(root, f)}`); }
    }
  }
  libLeaks === 0 ? ok(`no library text (${longQ.length} strings >= 30 chars: notes, asides, attributions, blurbs, session labels, in ${nText} text files; ${sample.size}-string sample in ${nBin} other files) under site/`) : bad(`${libLeaks} site file(s) contain library text`);
}

// 4. vectors bound to this index
const vecModule = path.join(root, D(DATA_FILES.vectorsModule));
if (fs.existsSync(vecModule) && idx) {
  try {
    const b64 = (await import(pathToFileURL(vecModule).href)).default;
    if (b64 === '') ok('vectors module is empty (BM25 only for this stage)');
    else {
      const v = unpackVectors(bytesFromBase64(b64));
      if (!v) bad('vectors module does not unpack');
      else {
        const match = v.count === idx.passages.length && v.idsHash === idsHash(idx.passages.map((p) => p.id));
        match ? ok(`vectors ${v.count}x${v.dims} are bound to this index (count + idsHash)`) : bad(`vectors ${v.count}x${v.dims} do NOT match this index (${idx.passages.length} passages)`);
        v.dims === EMBED.dims ? ok(`vector dims ${v.dims} = EMBED.dims`) : bad(`vector dims ${v.dims} != EMBED.dims ${EMBED.dims}`);
      }
    }
  } catch (e) {
    bad(`vectors module import failed: ${String(e && e.message).split('\n')[0]}`);
  }
}
const cal = readJson(D(DATA_FILES.calibration), {});
console.log(`info calibration model=${cal.model === EMBED.model ? 'EMBED.model' : cal.model ? 'other' : 'none'} minCosine=${typeof cal.minCosine === 'number' ? cal.minCosine.toFixed(4) : 'none'} pool=${pool.length}`);

// 5. wrangler.jsonc (t779u; go-live c): the KV pair (names from shared/zp-chat-log.js and shared/zp-pay-config.js ENV_NAMES.membersKv) under env.preview (preview ids)
//    AND at the top level (production ids, different namespaces), exactly four distinct ids in the file, no other binding kinds, the AI binding at the top level and under env.preview.
//    No values are printed except the ids (not secrets).
try {
  const w = JSON.parse(fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8'));
  const pv = (w.env && w.env.preview) || {};
  const kvTop = Array.isArray(w.kv_namespaces) ? w.kv_namespaces : [];
  const kvPv = Array.isArray(pv.kv_namespaces) ? pv.kv_namespaces : [];
  const idMatches = JSON.stringify(w).match(/"id"\s*:\s*"([^"]+)"/g) || [];
  const hex32 = (e) => !!e && /^[0-9a-f]{32}$/.test(e.id || '');
  const pair = (kv) => kv.length === 2 && kv[0].binding === LOG_BINDING && kv[1].binding === MEMBERS_BINDING && hex32(kv[0]) && hex32(kv[1]) && kv[0].id !== kv[1].id && Object.keys(kv[0]).sort().join() === 'binding,id' && Object.keys(kv[1]).sort().join() === 'binding,id';
  pair(kvTop)
    ? ok(`wrangler: top-level kv_namespaces (production) = [{ binding ${LOG_BINDING}, id ${kvTop[0].id} }, { binding ${MEMBERS_BINDING}, id ${kvTop[1].id} }]`)
    : bad('wrangler: top-level kv_namespaces must be exactly two { binding, id: 32 hex }: LOG_BINDING then ENV_NAMES.membersKv, distinct ids');
  pair(kvPv)
    ? ok(`wrangler: env.preview.kv_namespaces = [{ binding ${LOG_BINDING}, id ${kvPv[0].id} }, { binding ${MEMBERS_BINDING}, id ${kvPv[1].id} }] (names read from shared/zp-chat-log.js and shared/zp-pay-config.js ENV_NAMES.membersKv)`)
    : bad('wrangler: env.preview.kv_namespaces must be exactly two { binding, id: 32 hex }: LOG_BINDING then ENV_NAMES.membersKv, distinct ids');
  pair(kvTop) && pair(kvPv) && new Set([...kvTop, ...kvPv].map((e) => e.id)).size === 4 ? ok('wrangler: production ids differ from preview ids (four distinct namespaces)') : bad('wrangler: a production id equals a preview id (or ids not distinct)');
  idMatches.length === 4 ? ok('wrangler: exactly four namespace ids in the file (two per environment)') : bad(`wrangler: ${idMatches.length} id fields (expected 4)`);
  JSON.stringify(w).split(LOG_BINDING).length === 3 && JSON.stringify(w).split(MEMBERS_BINDING).length === 3 ? ok(`wrangler: ${LOG_BINDING} and ${MEMBERS_BINDING} each appear twice (top level + env.preview)`) : bad(`wrangler: ${LOG_BINDING} and ${MEMBERS_BINDING} must each appear exactly twice`);
  w.ai && w.ai.binding === 'AI' ? ok('wrangler: top-level AI binding kept') : bad('wrangler: top-level AI binding missing');
  pv.ai && pv.ai.binding === 'AI' ? ok('wrangler: env.preview repeats the AI binding (Pages does not inherit bindings)') : bad('wrangler: env.preview AI binding missing');
  const kinds = new Set([...Object.keys(w), ...Object.keys(pv)]);
  const extra = ['d1_databases', 'r2_buckets', 'durable_objects', 'services', 'queues', 'secrets'].filter((k) => kinds.has(k));   // go-live (b): 'vars' is allowed ONLY as the one exact top-level var checked below
  const LINK_FLAG = (await import(pathToFileURL(path.join(HERE, '..', 'shared', 'zp-mail.js')).href)).ZP_MAIL.linkOriginEnvFlag;
  const varsOk = !!w.vars && typeof w.vars === 'object' && !Array.isArray(w.vars) && Object.keys(w.vars).length === 1 && Object.keys(w.vars)[0] === LINK_FLAG && w.vars[LINK_FLAG] === '1' && pv.vars === undefined;
  varsOk ? ok(`wrangler: top-level vars is exactly { ${LINK_FLAG}: "1" } (production link origin on the live domain); env.preview has no vars`) : bad(`wrangler: top-level vars must be exactly one key ${LINK_FLAG} = "1" and env.preview must have no vars`);
  extra.length === 0 && Object.keys(w).sort().join() === 'ai,compatibility_date,env,kv_namespaces,name,pages_build_output_dir,vars' && Object.keys(pv).sort().join() === 'ai,kv_namespaces' && Object.keys(w.env || {}).join() === 'preview' ? ok('wrangler: no other bindings, no secrets, no other vars (exact key sets)') : bad(`wrangler: unexpected keys ${extra.join(', ')} / key set`);
} catch (e) {
  bad(`wrangler.jsonc not readable as JSON: ${String(e && e.message).split('\n')[0]}`);
}

console.log(fails.length ? `FAIL zp-chat stage verify (${fails.length} failing)` : 'PASS zp-chat stage verify');
process.exit(fails.length ? 1 : 0);
