// shared/vault-capture/ocr.js : cover-text reader for the Vinyl Vault recognizer (t947u). tesseract.js (open source, runs on-device) behind the recognizer's ocr(cropImage) -> text contract.
// `tesseract` (the imported module) and `encode` (RGBA crop -> something tesseract accepts: a canvas/Blob in the browser, a PNG Buffer in Node) are INJECTED; this file has no imports and no globals.
// OCR is OFF the hot path: the recognizer calls it only for a sleeve the image match could not place (unknown / weak), never for confident matches.
// Language data loads from tesseract.js's default free CDN (or a self-hosted langPath). The cover pixels go only into the OCR worker; only the recognised TEXT may later be used in a catalog query.

export async function createTesseractOcr({ tesseract, encode, lang = 'eng', langPath, cachePath } = {}) {
  if (!tesseract || !encode) throw new Error('createTesseractOcr needs { tesseract, encode }');
  const opts = {}; if (langPath) opts.langPath = langPath; if (cachePath) opts.cachePath = cachePath;
  const worker = await tesseract.createWorker(lang, 1, opts);
  await worker.setParameters({ tessedit_pageseg_mode: '11' });   // sparse text: cover lettering is scattered, not a paragraph
  const ocr = async (crop) => { const { data } = await worker.recognize(await encode(crop)); return String(data.text || '').trim(); };
  ocr.terminate = () => worker.terminate();
  return ocr;
}
