/*
 * functions/_lib/zp-notes-data.js (WB-38, preview only). SAMPLE notes payload: 3 short invented placeholder notes, NOT real book
 * highlights or quotes (Blake's 2521 highlights are later content). Imported ONLY by functions/api/zp-notes.js, behind checkAccess.
 * Not a route (functions/_lib/ exports no onRequest*). ZP_NOTES_SENTINEL is a unique marker the proofs search for: it must never
 * appear in a static file (checks/proof-zp-pay.mjs).
 */
export const ZP_NOTES_SENTINEL = 'zpn-sample-sentinel-7d41c09e';

export const ZP_NOTES_SAMPLE = Object.freeze({
  sample: true,
  notes: Object.freeze([
    Object.freeze({ id: 'sample-1', book: 'Sample Book One', text: 'SAMPLE NOTE. Placeholder text standing in for a highlight. ' + ZP_NOTES_SENTINEL }),
    Object.freeze({ id: 'sample-2', book: 'Sample Book Two', text: 'SAMPLE NOTE. A second placeholder, kept short on purpose. ' + ZP_NOTES_SENTINEL }),
    Object.freeze({ id: 'sample-3', book: 'Sample Book Three', text: 'SAMPLE NOTE. The real notes replace these three. ' + ZP_NOTES_SENTINEL }),
  ]),
});
