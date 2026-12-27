// shared/zp-library-private.js — the ONE owner of Blake's separate private-library overlay (t1303u).
// Callers must authorize with shared/zp-master.js BEFORE calling these functions. No result is cached at module scope:
// a master response can never contaminate a later customer request in the same isolate.
import {
  applyLibraryOverlay,
  applyRetrievalOverlay,
  publishEdit,
  publishedLibrary,
  publishedRetrieval,
  readEditLog,
} from './zp-library-overlay.js';

export const LIBRARY_PRIVATE_KEY = 'lib:private';
const OPTIONS = Object.freeze({ key: LIBRARY_PRIVATE_KEY, private: true });

export async function readPrivateLog(env) {
  return readEditLog(env, LIBRARY_PRIVATE_KEY);
}

// Compose only inside an already master-authorized request. The public overlay remains the base; private entries never
// enter lib:edits, bundled data, static indexes, or another caller's response.
export async function mergePrivateLibrary(publicLibrary, env) {
  return applyLibraryOverlay(publicLibrary, await readPrivateLog(env));
}

export async function masterLibrary(library, env) {
  return mergePrivateLibrary(await publishedLibrary(library, env), env);
}

export async function mergePrivateRetrieval(publicIndex, publicVectors, env) {
  return applyRetrievalOverlay(publicIndex, publicVectors, await readPrivateLog(env));
}

export async function masterRetrieval(index, vectors, env) {
  const publicResult = await publishedRetrieval(index, vectors, env);
  return mergePrivateRetrieval(publicResult.index, publicResult.vectors, env);
}

export async function publishPrivateEdit(env, library, input) {
  return publishEdit(env, library, input, OPTIONS);
}
