#!/usr/bin/env node
// tools/zp-chat-stage-data.mjs <stage-zp-chat-data-dir> <books.clean.json> [<generated-data-dir>] (t737u)
// Called by tools/stage-zp-chat-preview.sh. Writes the private files the functions import into <stage>/zp-chat-data/
// (file names: shared/zp-chat-retrieval.js DATA_FILES). Never under site/. Prints counts only.
//  - With <generated-data-dir> (tools/zp-chat-deploy-data.mjs output): copies its index + vectors + calibration +
//    suggestions (index and vectors MUST come together: the vectors are bound to that index by idsHash), and generates
//    notes-vectors.js (export default '<base64>') from notes-vectors.bin.
//  - Without it: builds the index from the books file (tools/build-zp-notes-index.mjs) and writes the EMPTY pop-out files:
//    notes-vectors.js exports '', calibration.json is {}, suggestions.json has an empty pool -> BM25 only, no suggestions.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const imp = (rel) => import(pathToFileURL(path.join(HERE, '..', rel)).href);
const { DATA_FILES } = await imp('shared/zp-chat-retrieval.js');
const { vectorsModuleSource, unpackVectors } = await imp('shared/zp-chat-embed.js');
const { buildIndex } = await import(pathToFileURL(path.join(HERE, 'build-zp-notes-index.mjs')).href);

const [dest, books, gen] = process.argv.slice(2);
if (!dest || !books) { console.error('usage: zp-chat-stage-data.mjs <stage-zp-chat-data-dir> <books.clean.json> [<generated-data-dir>]'); process.exit(2); }
fs.mkdirSync(dest, { recursive: true });
const out = (f) => path.join(dest, f);

if (gen) {
  const src = (f) => path.join(gen, f);
  for (const f of [DATA_FILES.index, DATA_FILES.vectorsBin]) {
    if (!fs.existsSync(src(f))) { console.error(`FAIL generated data dir has no ${f}`); process.exit(2); }
  }
  fs.copyFileSync(src(DATA_FILES.index), out(DATA_FILES.index));
  fs.copyFileSync(src(DATA_FILES.vectorsBin), out(DATA_FILES.vectorsBin));
  for (const f of [DATA_FILES.calibration, DATA_FILES.suggestions]) {
    if (fs.existsSync(src(f))) fs.copyFileSync(src(f), out(f));
  }
  const bin = new Uint8Array(fs.readFileSync(out(DATA_FILES.vectorsBin)));
  const v = unpackVectors(bin);
  if (!v) { console.error('FAIL notes-vectors.bin does not unpack'); process.exit(1); }
  fs.writeFileSync(out(DATA_FILES.vectorsModule), vectorsModuleSource(bin));
  // t759u: the anchors (probe vectors for the meaning rule) travel as their own generated module, beside the notes vectors
  if (fs.existsSync(src(DATA_FILES.anchorsBin))) {
    fs.copyFileSync(src(DATA_FILES.anchorsBin), out(DATA_FILES.anchorsBin));
    fs.writeFileSync(out(DATA_FILES.anchorsModule), vectorsModuleSource(new Uint8Array(fs.readFileSync(out(DATA_FILES.anchorsBin)))));
  } else {
    fs.writeFileSync(out(DATA_FILES.anchorsModule), vectorsModuleSource(null));
  }
  console.log(`zp-chat stage data: from generated dir, vectors=${v.count}x${v.dims}`);
} else {
  const { index, counts } = buildIndex(JSON.parse(fs.readFileSync(books, 'utf8')));
  fs.writeFileSync(out(DATA_FILES.index), JSON.stringify(index));
  fs.writeFileSync(out(DATA_FILES.vectorsModule), vectorsModuleSource(null));
  fs.writeFileSync(out(DATA_FILES.anchorsModule), vectorsModuleSource(null));
  console.log(`zp-chat index: books=${index.books.length} passages=${counts.passages} quotes=${counts.quotes} blurbs=${counts.blurbs} notes=${counts.notes} journalExcluded=${counts.journalExcluded}`);
  console.log('zp-chat stage data: no generated dir -> no vectors (BM25 only), no suggestions');
}
if (!fs.existsSync(out(DATA_FILES.calibration))) fs.writeFileSync(out(DATA_FILES.calibration), '{}');
if (!fs.existsSync(out(DATA_FILES.suggestions))) fs.writeFileSync(out(DATA_FILES.suggestions), JSON.stringify({ pool: [] }));
