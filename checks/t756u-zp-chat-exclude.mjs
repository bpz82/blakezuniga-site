#!/usr/bin/env node
// t756u-zp-chat-exclude: Blake t756u, books that must NOT be in the ZP library: "Born of This Land", "The Dream of Solomelo"
// (data title "The Dream of Solomeo": both spellings), "Ogilvy Unpublished", "Scientific Advertising", any "Founders Notes".
// ONE list: shared/zp-library-exclusions.js. Applied by tools/build-zp-notes-index.mjs (index), tools/zp-chat-deploy-data.mjs
// (stored vectors FILTERED by subset reuse, never re-embedded; guard exit 5), tools/zp-chat-eval-questions.mjs (loader rejects).
//
// UNIT rows (invented books / notes, stub embedder, NO network, nothing private):
//   rule matching (both spellings, Founders Notes variants, near misses NOT matched, ids), filterExcludedBooks, buildIndex per-book
//   counts + journal rule kept, subset reuse selects the stored rows byte for byte with 0 passage embeddings, a changed passage is
//   embedded, a non-subset embeds everything, --no-network subset, --no-eval-queries, guard exit 5, loader rejects, repo fixtures clean.
// REAL rows (private data; SKIP when absent): the regenerated dir (env ZP_CHAT_DATA_DIR_T756U, default <repo>/../zp-chat-data-t756u)
//   against the previous data (<repo>/zp-chat-data): no excluded book, rows byte identical to the stored rows of the same id.
// Prints counts / ids / titles only, never note text. Usage: node checks/t756u-zp-chat-exclude.mjs  (exit 0 PASS, 1 FAIL)
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const rel = (p) => pathToFileURL(path.join(ROOT, p)).href;

let pass = 0;
const failures = [];
function expect(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); } else { failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`); }
}
// a row whose body may throw (missing module / export in the "before" state): a throw is a FAIL, not a crash
async function row(id, fn) {
  try { const r = await fn(); expect(id, r === true || (r && r.ok === true), r && r.detail); } catch (e) { expect(id, false, 'threw: ' + String(e && e.message).split('\n')[0]); }
}
const skip = (id, why) => console.log(`SKIP ${id} (${why})`);
const tryImport = async (p) => { try { return await import(rel(p)); } catch (_) { return null; } };

const X = await tryImport('shared/zp-library-exclusions.js');   // null before the change
const E = await import(rel('shared/zp-chat-embed.js'));
const R = await import(rel('shared/zp-chat-retrieval.js'));
const B = await import(rel('tools/build-zp-notes-index.mjs'));
const T = await import(rel('tools/zp-chat-deploy-data.mjs'));
const L = await import(rel('tools/zp-chat-eval-questions.mjs'));
const { DATA_FILES } = R;

// ---------------------------------------------------------------- the list and its matching ---------------------------------
await row('module shared/zp-library-exclusions.js exports the frozen list, isExcludedBook, excludedRuleFor, filterExcludedBooks', () =>
  X && Object.isFrozen(X.ZP_EXCLUDED_BOOKS) && X.ZP_EXCLUDED_BOOKS.every((r) => Object.isFrozen(r) && r.id && r.label)
  && ['isExcludedBook', 'excludedRuleFor', 'filterExcludedBooks'].every((n) => typeof X[n] === 'function'));
await row('module is dependency free (no import statement) so node tools and the browser can load it', () =>
  !/^\s*import\s/m.test(fs.readFileSync(path.join(ROOT, 'shared/zp-library-exclusions.js'), 'utf8')));
const ex = (title, id = 'x') => (X ? X.excludedRuleFor({ id, title }) : undefined);
await row('"Born of This Land" matches, with its subtitle, any case, curly or straight', () =>
  ['Born of this Land: Chung Ju Yung', 'Born of This Land', 'BORN OF THIS LAND', 'born  of this land - a life'].every((t) => ex(t) === 'born-of-this-land'));
await row('BOTH spellings Solomeo and Solomelo match (title), and the id the-dream-of-solomelo matches', () =>
  ex('The Dream of Solomeo') === 'dream-of-solomeo' && ex('The Dream of Solomelo') === 'dream-of-solomeo' && ex('the dream of solomelo: a life') === 'dream-of-solomeo'
  && ex('Some other title', 'the-dream-of-solomelo') === 'dream-of-solomeo');
await row('"Ogilvy Unpublished" and "Scientific Advertising" match (at the start, subtitle ok)', () =>
  ex('Ogilvy Unpublished') === 'ogilvy-unpublished' && ex('Scientific Advertising') === 'scientific-advertising' && ex('Scientific Advertising: My Life in Advertising') === 'scientific-advertising');
await row('"Founders Notes" matches as a contains rule: Founders Notes, Founder\'s Notes, Founders\' Notes, curly apostrophes, inside a longer title', () =>
  ['Founders Notes', "Founder's Notes", "Founders' Notes", 'Founder’s Notes', 'Founders’ Notes', 'The Founders Notes, Vol. 2', 'Collected FOUNDERS NOTES'].every((t) => ex(t) === 'founders-notes'));
await row('near misses are NOT matched (Advertising, Ogilvy on Advertising, Unpublished Ogilvy, The Dream of Solomon, Founders, Notes from the Founders, Born Free, Scientific Advertisingly, Scientific American)', () =>
  ['Advertising', 'Ogilvy on Advertising', 'Confessions of an Advertising Man', 'Unpublished Ogilvy', 'The Dream of Solomon', 'The Dream', 'Founders', 'Notes from the Founders', 'The Founder', 'Born Free', 'Born of This', 'Scientific Advertisingly', 'Scientific American', 'Meditations', '', undefined]
    .every((t) => ex(t) === null));
await row('a title that merely CONTAINS an at-start phrase later is not matched (A Tribute to Scientific Advertising)', () => ex('A Tribute to Scientific Advertising') === null);
await row('filterExcludedBooks: kept / removed{id,title,rule}, input order and input unchanged', () => {
  const books = [{ id: 'a', title: 'Meditations' }, { id: 'b', title: 'Scientific Advertising' }, { id: 'c', title: 'Advertising' }, { id: 'd', title: "Founder's Notes" }];
  const snap = JSON.stringify(books);
  const r = X.filterExcludedBooks(books);
  return JSON.stringify(r.kept.map((b) => b.id)) === '["a","c"]' && JSON.stringify(r.removed) === JSON.stringify([{ id: 'b', title: 'Scientific Advertising', rule: 'scientific-advertising' }, { id: 'd', title: "Founder's Notes", rule: 'founders-notes' }]) && JSON.stringify(books) === snap
    && X.filterExcludedBooks(undefined).kept.length === 0;
});
await row('isExcludedBook agrees with excludedRuleFor', () => X.isExcludedBook({ title: 'Ogilvy Unpublished' }) === true && X.isExcludedBook({ title: 'Meditations' }) === false);

// ---------------------------------------------------------------- fixture books --------------------------------------------
const note = (id, text, extra = {}) => ({ id, text, kind: 'quote', ...extra });
const mk = (id, title, author, n, tag) => ({ id, title, author, notes: Array.from({ length: n }, (_, i) => note(`${id}-q${i + 1}`, `${tag} passage number ${i + 1} about the ${tag}ing of stones and rivers`)) });
const K1 = mk('k-one', 'Meditations', 'Marcus Aurelius', 5, 'lantern');
K1.notes.push(note('k-one-b', 'a blurb of the book', { kind: 'note', role: 'blurb' }), note('k-one-j', 'a journal aside', { kind: 'note', session: '2026-01-01' }));
const K2 = mk('k-two', 'Letters', 'Seneca', 4, 'orchard');
const SPARE = mk('k-spare', 'Spare Book', 'Pat Smith', 3, 'ferry');
const XS = mk('the-dream-of-solomelo', 'The Dream of Solomeo', 'Brunello Cucinelli', 4, 'solomeo');
const XA = mk('scientific-advertising', 'Scientific Advertising', 'Claude C. Hopkins', 3, 'advert');
const XB = mk('born-of-this-land-chung-ju-yung', 'Born of this Land: Chung Ju Yung', '', 2, 'born');
const source = (books) => ({ source: 'fixture', books });
const FULL = source([K1, XS, K2, XA, SPARE, XB]);
const COUNT_FULL_NOTES = FULL.books.reduce((n, b) => n + b.notes.length, 0);

await row('buildIndex drops the excluded books before any passage: no excluded book, no passage of one, authors derive from kept books', () => {
  const { index } = B.buildIndex(FULL);
  const ids = new Set(index.books.map((b) => b.id));
  return JSON.stringify([...ids]) === '["k-one","k-two","k-spare"]' && index.passages.every((p) => ids.has(p.bookId)) && index.passages.length === 6 + 4 + 3
    && !index.books.some((b) => /Hopkins|Cucinelli/.test(b.author));
});
await row('buildIndex keeps every old behaviour: journal aside excluded, blurb + quotes kept, counts are the KEPT books only', () => {
  const { counts } = B.buildIndex(FULL);
  return counts.passages === 13 && counts.quotes === 12 && counts.blurbs === 1 && counts.notes === 0 && counts.journalExcluded === 1;
});
await row('buildIndex reports per excluded book {id,title,rule,notesRemoved,passagesRemoved} and the kept totals', () => {
  const ex2 = B.buildIndex(FULL).counts.exclusion;
  const by = Object.fromEntries(ex2.books.map((b) => [b.id, b]));
  return ex2.booksRemoved === 3 && ex2.notesRemoved === 9 && ex2.passagesRemoved === 9
    && by['the-dream-of-solomelo'].rule === 'dream-of-solomeo' && by['the-dream-of-solomelo'].notesRemoved === 4 && by['the-dream-of-solomelo'].passagesRemoved === 4
    && by['scientific-advertising'].rule === 'scientific-advertising' && by['scientific-advertising'].title === 'Scientific Advertising'
    && by['born-of-this-land-chung-ju-yung'].rule === 'born-of-this-land' && by['born-of-this-land-chung-ju-yung'].notesRemoved === 2
    && ex2.kept.books === 3 && ex2.kept.notes === COUNT_FULL_NOTES - 9 && ex2.kept.quotes === 12
    && B.exclusionReport(ex2).length === 4;
});
await row('buildIndex with no excluded book removes nothing (same index as the books alone)', () => {
  const a = B.buildIndex(source([K1, K2])).counts.exclusion;
  return a.booksRemoved === 0 && a.passagesRemoved === 0 && a.books.length === 0;
});

// ---------------------------------------------------------------- the deploy tool: subset reuse ----------------------------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't756u-excl-'));
const STUB = path.join(tmp, 'stub.mjs');
fs.writeFileSync(STUB, `import { EMBED, fakeEmbed } from ${JSON.stringify(rel('shared/zp-chat-embed.js'))};
import { tokenize } from ${JSON.stringify(rel('shared/zp-chat-retrieval.js'))};
globalThis.__t756u = globalThis.__t756u || { texts: [], batches: 0 };
export const model = 'stub-t756u';
export default async (texts) => { globalThis.__t756u.batches++; globalThis.__t756u.texts.push(...texts); return texts.map((t) => fakeEmbed(t, { dims: EMBED.dims, tokenize })); };
`);
const EVAL1 = path.join(tmp, 'eval');
fs.mkdirSync(EVAL1);
fs.writeFileSync(path.join(EVAL1, 'part-1.json'), JSON.stringify([{ id: 'e-1', q: 'a held out question about nothing at all', kind: 'offtopic', expect: 'none' }]));
const write = (dir, name, obj) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name), typeof obj === 'string' || obj instanceof Uint8Array ? obj : JSON.stringify(obj)); };
const wsrc = (name, obj) => { const f = path.join(tmp, name + '.json'); fs.writeFileSync(f, JSON.stringify(obj)); return f; };
const stubVec = async (texts) => (await import(pathToFileURL(STUB).href)).default(texts);
// a PREVIOUS run that still holds the excluded books (what zp-chat-data/ is today), hand built: index + stub vectors + model
async function mkPrev(name, srcObj, { withQueries = null, mutate = null } = {}) {
  const dir = path.join(tmp, name);
  const { index } = B.buildIndex({ books: srcObj.books.map((b) => ({ ...b, title: b.title })) }, { includeJournal: false });
  // re-add the books the exclusion list would drop
  const all = srcObj.books.filter((b) => !index.books.some((x) => x.id === b.id));
  for (const b of all) {
    index.books.push({ id: b.id, title: b.title, author: b.author });
    b.notes.forEach((n) => index.passages.push({ id: n.id, bookId: b.id, text: n.text }));
  }
  if (mutate) mutate(index);
  const byId = new Map(index.books.map((b) => [b.id, b]));
  const texts = index.passages.map((p) => T.passageEmbedText(p, byId.get(p.bookId)));
  const vecs = await stubVec(texts);
  write(dir, DATA_FILES.index, index);
  write(dir, DATA_FILES.vectorsBin, E.packVectors(vecs, { ids: index.passages.map((p) => p.id) }));
  write(dir, DATA_FILES.calibration, { model: 'stub-t756u' });
  if (withQueries) fs.copyFileSync(withQueries, path.join(dir, DATA_FILES.queryVectors));
  return { dir, index, texts };
}
async function deploy(srcFile, outName, extra = []) {
  globalThis.__t756u = { texts: [], batches: 0 };
  const lines = [];
  let code;
  try { code = await T.run([srcFile, path.join(tmp, outName), '--embed-stub', STUB, ...extra], { log: (l) => lines.push(String(l)), evalDir: EVAL1 }); } catch (e) { code = -1; lines.push('THROW ' + String(e.message).split('\n')[0]); }
  return { code, lines, texts: [...globalThis.__t756u.texts], out: path.join(tmp, outName) };
}
async function deployOffline(srcFile, outName, reuseDir, extra = []) {
  const lines = [];
  let code;
  try { code = await T.run([srcFile, path.join(tmp, outName), '--reuse', reuseDir, '--no-network', ...extra], { log: (l) => lines.push(String(l)), evalDir: EVAL1 }); } catch (e) { code = -1; lines.push('THROW ' + String(e.message).split('\n')[0]); }
  return { code, lines, out: path.join(tmp, outName) };
}
const readBin = (dir) => new Uint8Array(fs.readFileSync(path.join(dir, DATA_FILES.vectorsBin)));
const rowBytes = (bin, k) => { const dims = new DataView(bin.buffer, bin.byteOffset).getUint16(6, true); const rec = 4 + dims; return Buffer.from(bin.subarray(16 + k * rec, 16 + (k + 1) * rec)).toString('hex'); };
const idsOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, DATA_FILES.index), 'utf8')).passages.map((p) => p.id);
const rowMap = (dir, ids) => { const b = readBin(dir); return new Map(ids.map((id, k) => [id, rowBytes(b, k)])); };

const srcFull = wsrc('full', FULL);
const prev = await mkPrev('prev', FULL);
const prevIds = prev.index.passages.map((p) => p.id);
const prevRows = rowMap(prev.dir, prevIds);
const runA = await deploy(srcFull, 'outA', ['--reuse', prev.dir]);
const newIds = runA.code === 0 ? idsOf(runA.out) : [];
await row('subset reuse: exit 0 and the new index holds no excluded book / passage (13 passages of 22 stored)', () => runA.code === 0 && newIds.length === 13 && prevIds.length === 22 && !newIds.some((i) => /^(the-dream|scientific|born)/.test(i)), runA.lines.join(' | ').slice(0, 300));
const aBin = runA.code === 0 ? readBin(runA.out) : null;
await row('subset reuse: ZERO passage embeddings (no passage embed text was sent to the embedder) and the log says SUBSET', () => {
  if (runA.code !== 0) return false;
  const passTexts = new Set(prev.texts);
  return !runA.texts.some((t) => passTexts.has(t)) && runA.lines.some((l) => /SUBSET: 13 stored rows selected, 0 to re-embed/.test(l)) && runA.lines.some((l) => /vectors: count=13 dims=768/.test(l));
}, runA.lines.filter((l) => /reuse|vectors/.test(l)).join(' | '));
await row('subset reuse: every row of the new .bin is BYTE-IDENTICAL to the stored row of the same id, in the new order', () => {
  const nm = rowMap(runA.out, newIds);
  return newIds.every((id) => nm.get(id) === prevRows.get(id));
});
await row('subset reuse: header count + idsHash recomputed, the file unpacks and is bound to the new index', () => {
  const v = E.unpackVectors(aBin);
  return v && v.count === 13 && v.dims === 768 && v.idsHash === E.idsHash(newIds) && v.idsHash !== E.idsHash(prevIds) && aBin.length === 16 + 13 * (4 + 768);
});
await row('subset reuse: all five output files are written, the embedded: line reports 13 reused passages', () =>
  Object.values(DATA_FILES).filter((f) => /\.(json|bin)$/.test(f)).filter((f) => [DATA_FILES.index, DATA_FILES.vectorsBin, DATA_FILES.calibration, DATA_FILES.suggestions, DATA_FILES.queryVectors].includes(f)).every((f) => fs.existsSync(path.join(runA.out, f)))
  && runA.lines.some((l) => /reused passages 13/.test(l)));

// a changed passage text -> that one is embedded, the rest selected
const FULL2 = JSON.parse(JSON.stringify(FULL));
FULL2.books[0].notes[1].text = 'a rewritten passage about quite different things entirely';
const runB = await deploy(wsrc('changed', FULL2), 'outB', ['--reuse', prev.dir]);
await row('changed passage text: exactly that passage is re-embedded (reported), the other 12 are selected byte for byte', () => {
  if (runB.code !== 0) return { ok: false, detail: runB.lines.join(' | ').slice(0, 300) };
  const ids = idsOf(runB.out);
  const nm = rowMap(runB.out, ids);
  const changedId = 'k-one-q2';
  const passTexts = new Set(prev.texts);
  const sentPass = runB.texts.filter((t) => /rewritten passage/.test(t));
  return sentPass.length === 1 && !runB.texts.some((t) => passTexts.has(t))
    && runB.lines.some((l) => /SUBSET: 12 stored rows selected, 1 to re-embed/.test(l))
    && ids.filter((i) => i !== changedId).every((i) => nm.get(i) === prevRows.get(i)) && nm.get(changedId) !== prevRows.get(changedId)
    && E.unpackVectors(readBin(runB.out)).count === 13;
});
// a changed BOOK title changes the embed text of its passages -> they are embedded too
const FULL3 = JSON.parse(JSON.stringify(FULL));
FULL3.books[2].title = 'Letters, Retitled';
const runC = await deploy(wsrc('retitled', FULL3), 'outC', ['--reuse', prev.dir]);
await row('changed book title (embed text of its passages): those 4 passages are re-embedded, never silently reused', () =>
  runC.code === 0 && runC.lines.some((l) => /SUBSET: 9 stored rows selected, 4 to re-embed/.test(l)) && runC.texts.filter((t) => /Letters, Retitled by Seneca/.test(t)).length === 4);
// not a subset: a NEW passage id -> the old behaviour (everything embedded)
const FULL4 = JSON.parse(JSON.stringify(FULL));
FULL4.books[0].notes.push(note('k-one-new', 'a passage the previous run never had'));
const runD = await deploy(wsrc('notsubset', FULL4), 'outD', ['--reuse', prev.dir]);
await row('not a subset (a new passage id): the old behaviour applies, all 14 passages are embedded and the reason is printed', () =>
  runD.code === 0 && runD.lines.some((l) => /not a subset: 1 passage id/.test(l)) && runD.lines.some((l) => /vectors: count=14/.test(l) && !/subset/.test(l))
  && prev.texts.filter((t) => !/solomeo|advert|born/i.test(t)).every((t) => runD.texts.includes(t)));
// model differs -> no reuse of rows
const prevOtherModel = await mkPrev('prevm', FULL);
write(prevOtherModel.dir, DATA_FILES.calibration, { model: 'another-model' });
const runE = await deploy(srcFull, 'outE', ['--reuse', prevOtherModel.dir]);
await row('previous model differs: nothing is selected, everything is embedded', () => runE.code === 0 && runE.lines.some((l) => /model differs/.test(l)) && prevOtherModel.texts.filter((t) => !/solomeo|advert|born/i.test(t)).every((t) => runE.texts.includes(t)));
// previous vectors not bound to the previous index
const prevBad = await mkPrev('prevbad', FULL);
{
  const b = readBin(prevBad.dir);
  new DataView(b.buffer, b.byteOffset).setUint32(12, 123456, true);
  fs.writeFileSync(path.join(prevBad.dir, DATA_FILES.vectorsBin), b);
}
const runF = await deploy(srcFull, 'outF', ['--reuse', prevBad.dir]);
await row('previous vectors not bound to the previous index (idsHash): not reused', () => runF.code === 0 && runF.lines.some((l) => /not bound to previous index/.test(l)) && prevBad.texts.filter((t) => !/solomeo|advert|born/i.test(t)).every((t) => runF.texts.includes(t)));
// identical index (no excluded book anywhere) still uses the old byte-copy path
const srcNoX = wsrc('nox', source([K1, K2, SPARE]));
const prevNoX = await mkPrev('prevnox', source([K1, K2, SPARE]));
const runG = await deploy(srcNoX, 'outG', ['--reuse', prevNoX.dir]);
await row('identical index: the original byte-copy reuse still applies (REUSED)', () => runG.code === 0 && runG.lines.some((l) => /passages REUSED \(13\)/.test(l)) && Buffer.compare(readBin(runG.out), readBin(prevNoX.dir)) === 0);

// offline: --no-network
const prevQ = await mkPrev('prevq', FULL, { withQueries: path.join(runA.out, DATA_FILES.queryVectors) });
const runH = await deployOffline(srcFull, 'outH', prevQ.dir);
await row('--no-network with the query vectors stored and a SUBSET of passages: exit 0, no embedding at all, rows byte-identical', () => {
  if (runH.code !== 0) return { ok: false, detail: runH.lines.join(' | ').slice(0, 300) };
  const ids = idsOf(runH.out);
  const nm = rowMap(runH.out, ids);
  return ids.length === 13 && ids.every((i) => nm.get(i) === prevRows.get(i)) && runH.lines.some((l) => /requests=0 .*neurons~0/.test(l));
});
const runI = await deployOffline(srcFull, 'outI', prev.dir);
await row('--no-network when queries are NOT stored: fails closed, exit 4, nothing written', () => runI.code === 4 && !fs.existsSync(path.join(runI.out, DATA_FILES.index)) && runI.lines.some((l) => /FAIL --no-network/.test(l)), runI.lines.join(' | ').slice(0, 200));
const runI2 = await deployOffline(wsrc('changed2', FULL2), 'outI2', prevQ.dir);
await row('--no-network with a CHANGED passage: fails closed (exit 4, 1 passage would need embedding), nothing written', () => runI2.code === 4 && /1 passages and/.test(runI2.lines.join(' ')) && !fs.existsSync(path.join(runI2.out, DATA_FILES.index)));

// --no-eval-queries
const EVALQ = 'a held out question about nothing at all';
const qlist = (dir) => JSON.parse(fs.readFileSync(path.join(dir, DATA_FILES.queryVectors), 'utf8')).queries;
const runJ = await deploy(srcFull, 'outJ', ['--reuse', prev.dir, '--no-eval-queries']);
await row('--no-eval-queries: the eval question is neither embedded nor stored; without the flag it is stored (and nothing else differs in count)', () =>
  runJ.code === 0 && !runJ.texts.includes(EVALQ) && !qlist(runJ.out).includes(EVALQ) && qlist(runA.out).includes(EVALQ) && qlist(runA.out).length === qlist(runJ.out).length + 1
  && runJ.lines.some((l) => /eval questions: SKIPPED/.test(l)));

// --skip-unstored-candidates: only with --no-network; reports what it dropped (the fixture mines no pool candidates: dropped 0)
await row('--skip-unstored-candidates needs --no-network (usage exit 2); with it the run reports "dropped N" and still exits 0 when everything else is stored', async () => {
  const bad = await T.run([srcFull, path.join(tmp, 'outS0'), '--embed-stub', STUB, '--skip-unstored-candidates'], { log: () => {}, evalDir: EVAL1 });
  const r = await deployOffline(srcFull, 'outS2', prevQ.dir, ['--skip-unstored-candidates']);
  return bad === 2 && r.code === 0 && r.lines.some((l) => /--skip-unstored-candidates: dropped 0 pool candidate/.test(l));
});
// guard
await row('guard terms: titles, rule phrases, and people with NO kept book (full name + surname >= 5 letters); a kept author is exempt', () => {
  const { counts, index } = B.buildIndex(FULL);
  const terms = T.exclusionGuardTerms(counts.exclusion.books, index.books);
  const has = (t) => terms.includes(t);
  return ['scientific advertising', 'the dream of solomeo', 'claude c hopkins', 'hopkins', 'brunello cucinelli', 'cucinelli', 'chung ju yung', 'founders notes', 'ogilvy', 'david ogilvy'].every(has) && !has('marcus aurelius') && !has('advertising');
});
await row('guard violations: word matching only ("advertising" as a theme is fine, "Hopkins" as a person is not, "Hopkinsville" is not)', () => {
  const { counts, index } = B.buildIndex(FULL);
  const terms = T.exclusionGuardTerms(counts.exclusion.books, index.books);
  const v = T.guardViolations(['What do the notes say about advertising?', 'What did Claude Hopkins say about testing?', 'trip to Hopkinsville', 'Ogilvy on copy', 'What is The Dream of Solomelo about?', 'discipline'], terms);
  return JSON.stringify(v.map((x) => x.q)) === JSON.stringify(['What did Claude Hopkins say about testing?', 'Ogilvy on copy', 'What is The Dream of Solomelo about?']);
});
// an end-to-end slip: a KEPT book whose title contains an excluded title makes the pool name it -> exit 5, nothing written
const SLIP = source([K1, K2, mk('k-slip', 'Notes on Scientific Advertising Today', 'Pat Smith', 4, 'slipping')]);
const runK = await deploy(wsrc('slip', SLIP), 'outK');
await row('guard: a pool / calibration question naming an excluded title fails the run with exit 5 and writes NOTHING', () =>
  runK.code === 5 && !fs.existsSync(path.join(runK.out, DATA_FILES.index)) && !fs.existsSync(path.join(runK.out, DATA_FILES.suggestions)) && runK.lines.some((l) => /FAIL exclusion guard/.test(l)),
  `exit ${runK.code}: ${runK.lines.slice(-3).join(' | ').slice(0, 300)}`);
await row('guard: a clean run prints the guard line (questions checked, none named)', () => runA.lines.some((l) => /exclusion guard: \d+ pool \+ \d+ calibration\/check questions checked against \d+ terms: none named/.test(l)));

// ---------------------------------------------------------------- the eval loader ------------------------------------------
async function loaderErr(name, rows) {
  const d = path.join(tmp, 'ld-' + name);
  fs.mkdirSync(d);
  fs.writeFileSync(path.join(d, 'part-a.json'), JSON.stringify(rows));
  try { await L.loadEvalQuestions(d); return null; } catch (e) { return String(e.message); }
}
await row('loader rejects a book question whose title is an excluded book (all five titles, both spellings), with a clear error', async () => {
  const titles = ['Born of this Land: Chung Ju Yung', 'The Dream of Solomeo', 'The Dream of Solomelo', 'Ogilvy Unpublished', 'Scientific Advertising', "Founder's Notes"];
  const errs = await Promise.all(titles.map((t, i) => loaderErr('t' + i, [{ id: 'b-1', q: `a question number ${i} about it`, kind: 'book', expect: 'answer', title: t }])));
  return errs.every((m) => m && /EXCLUDED book/.test(m) && /b-1/.test(m));
});
await row('loader rejects an author question whose author belongs only to excluded books (Ogilvy, Hopkins, Cucinelli, Chung Ju Yung)', async () => {
  const names = ['David Ogilvy', 'Claude C. Hopkins', 'Brunello Cucinelli', 'Chung Ju Yung'];
  const errs = await Promise.all(names.map((a, i) => loaderErr('a' + i, [{ id: 'a-1', q: `what did person ${i} say`, kind: 'author', expect: 'answer', author: a }])));
  return errs.every((m) => m && /EXCLUDED book/.test(m));
});
await row('loader still accepts a normal author / book question and a THEME question that only mentions advertising', async () =>
  (await loaderErr('ok', [{ id: 'a-1', q: 'what did Seneca say about time', kind: 'author', expect: 'answer', author: 'Seneca' }, { id: 'b-1', q: 'what is Letters about', kind: 'book', expect: 'answer', title: 'Letters' }, { id: 't-1', q: 'advertising and honesty', kind: 'theme', expect: 'answer' }])) === null);
const fixtures = L.loadEvalQuestions ? await L.loadEvalQuestions() : [];
await row('repo eval fixtures: no author / book question names an excluded book or person (14 removed, the rest and their ids kept)', () => {
  const names = X ? X.ZP_EXCLUDED_NAMES.map((n) => n.name) : ['David Ogilvy'];
  const bad = fixtures.filter((r) => (r.title && ex(r.title)) || (r.author && names.includes(r.author)) || (r.title && /solome|ogilvy|scientific advertising|born of this land/i.test(r.title)) || (r.author && /ogilvy|hopkins|cucinelli/i.test(r.author)));
  return { ok: bad.length === 0, detail: `${bad.length} offending: ${bad.map((r) => r.id).join(',')}` };
});
await row('repo eval fixtures: no question TEXT names an excluded title or person (word match: Ogilvy, Hopkins, Cucinelli, Solomeo/Solomelo, Chung Ju Yung, Born of this Land, Scientific Advertising, Ogilvy Unpublished)', () => {
  const re = /\b(ogilvy|hopkins|cucinelli|solome[lo]|chung ju yung|born of this land|scientific advertising|founders?'?s? notes)\b/i;
  const bad = fixtures.filter((r) => re.test(r.q));
  return { ok: bad.length === 0, detail: bad.map((r) => r.id).join(',') };
});
await row('repo eval fixtures: still >= 300 questions, unique ids, ids not renumbered (the per-book >= 2 rule is in t754u-zp-chat-eval)', () => {
  const ids = fixtures.map((r) => r.id);
  return fixtures.length >= 300 && new Set(ids).size === ids.length && ids.includes('au-048') && ids.includes('bk-050') && !ids.includes('au-049') && !ids.includes('bk-071');
});

// ---------------------------------------------------------------- REAL data -------------------------------------------------
const NEW = process.env.ZP_CHAT_DATA_DIR_T756U || path.join(ROOT, '..', 'zp-chat-data-t756u');
const OLD = path.join(ROOT, DATA_FILES.dir);
const rj = (d, f) => { try { return JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); } catch (_) { return null; } };
const nIndex = rj(NEW, DATA_FILES.index);
const oIndex = rj(OLD, DATA_FILES.index);
if (!nIndex || !oIndex || !fs.existsSync(path.join(NEW, DATA_FILES.vectorsBin)) || !fs.existsSync(path.join(OLD, DATA_FILES.vectorsBin))) {
  skip('real rows (regenerated private data vs the previous data)', `private data absent: new ${path.basename(NEW)} / old ${DATA_FILES.dir}`);
} else {
  const nBin = new Uint8Array(fs.readFileSync(path.join(NEW, DATA_FILES.vectorsBin)));
  const oBin = new Uint8Array(fs.readFileSync(path.join(OLD, DATA_FILES.vectorsBin)));
  const nv = E.unpackVectors(nBin);
  const ov = E.unpackVectors(oBin);
  const sha = (u8) => crypto.createHash('sha256').update(u8).digest('hex');
  const rowSha = (bin, v, k) => sha(bin.subarray(16 + k * (4 + v.dims), 16 + (k + 1) * (4 + v.dims)));
  const filt = X ? X.filterExcludedBooks(oIndex.books) : { kept: oIndex.books, removed: [] };
  const exIds = new Set(filt.removed.map((b) => b.id));
  const oKeptPassages = oIndex.passages.filter((p) => !exIds.has(p.bookId));
  console.log(`info old index: books=${oIndex.books.length} passages=${oIndex.passages.length}; new index: books=${nIndex.books.length} passages=${nIndex.passages.length}; removed books: ${filt.removed.map((b) => `${b.id} [${b.rule}]`).join(', ')}`);
  expect(`real: the new index has no excluded book and no passage of one (${nIndex.books.length} books)`, nIndex.books.every((b) => X && !X.isExcludedBook(b)) && nIndex.passages.every((p) => !exIds.has(p.bookId)));
  expect(`real: new passages = old passages minus the excluded books' (${oIndex.passages.length} - ${oIndex.passages.length - oKeptPassages.length} = ${nIndex.passages.length})`, nIndex.passages.length === oKeptPassages.length && nIndex.passages.every((p, k) => p.id === oKeptPassages[k].id && p.text === oKeptPassages[k].text));
  expect(`real: vectors ${nv && nv.count} x ${nv && nv.dims} bound to the new index (count + idsHash)`, nv && nv.count === nIndex.passages.length && nv.dims === 768 && nv.idsHash === E.idsHash(nIndex.passages.map((p) => p.id)));
  const oAt = new Map(oIndex.passages.map((p, k) => [p.id, k]));
  const same = nv && ov ? nIndex.passages.filter((p, k) => rowSha(nBin, nv, k) === rowSha(oBin, ov, oAt.get(p.id))).length : -1;
  expect(`real: every new row is byte-identical to the stored row of the same id (${same}/${nIndex.passages.length})`, same === nIndex.passages.length);
  const cal = rj(NEW, DATA_FILES.calibration);
  expect('real: calibration.json written for the filtered library (model, dims 768, minCosine a number)', cal && cal.model === E.EMBED.model && cal.dims === 768 && typeof cal.minCosine === 'number');
  console.log(`info calibration: minCosine=${cal && cal.minCosine} offTopicMax=${cal && cal.offTopicMax} topicalMin=${cal && cal.topicalMin} overlap=${cal && cal.overlap}`);
  const sug = rj(NEW, DATA_FILES.suggestions);
  expect(`real: pool written (${sug && sug.pool.length} questions, kinds ${sug && JSON.stringify(sug.kinds)})`, sug && Array.isArray(sug.pool) && sug.pool.length >= 20);
  {
    const authorsKept = nIndex.books.map((b) => b.author);
    const removedBooks = filt.removed.map((r) => ({ ...r, author: (oIndex.books.find((b) => b.id === r.id) || {}).author || '' }));
    const terms = T.exclusionGuardTerms(removedBooks, nIndex.books);
    const bad = T.guardViolations(sug.pool.map((p) => p.q), terms);
    expect(`real: no pool question names an excluded title or person (${sug.pool.length} checked against ${terms.length} terms; ${authorsKept.length} kept books)`, bad.length === 0, bad.slice(0, 3).map((b) => b.term).join(','));
  }
  const qf = rj(NEW, DATA_FILES.queryVectors);
  expect('real: query-vectors.json written for this model', qf && qf.model === E.EMBED.model && Array.isArray(qf.queries) && qf.queries.length > 0);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${failures.length ? 'FAIL' : 'PASS'} t756u-zp-chat-exclude ${pass} PASS ${failures.length} FAIL`);
process.exit(failures.length ? 1 : 0);
