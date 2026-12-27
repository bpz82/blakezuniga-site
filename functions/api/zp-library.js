/*
 * GET /api/zp-library (t787u, preview only). The notes page's library (t803u: the shape the 58fa965 notebook UI loads, no adapter):
 * {v:2, books:[{id,title,author,toc_page,blurb?,notes:[{id,text,starred?,aside?,attribution?,session?:{label}}]}]} (tools/build-zp-library.mjs).
 * ACCESS = the SAME decision as the notes page (functions/zp-member/_middleware.js -> shared/zp-accept-gate.js): a valid acceptance cookie
 * (acceptanceOf: access / invite token, still inside its 24 h) OR a valid membership session (checkAccess). Anything else: 403
 * {"error":"forbidden"} (the same status the gate's by-invitation page answers; the page shows the by-invitation message). A membership
 * check that is MISCONFIGURED (503) with no acceptance cookie answers 503 {"error":"unavailable"} (fail closed, nothing served).
 * The data is private: tools/build-zp-library.mjs writes <stage>/zp-chat-data/notes-library.json (never under site/, never in git;
 * tools/stage-zp-chat-preview.sh). It is imported statically here and by the master write endpoint, like zp-chat.js imports notes-index.json.
 * Headers (functions/_lib/zp-pay-wire.js json()): Cache-Control: no-store, X-Robots-Tag: noindex, X-Content-Type-Options: nosniff, JSON.
 * Cache-Control is no-store (private: the body is member-only and must not sit in a shared cache).
 */
import LIBRARY from '../../zp-chat-data/notes-library.json' with { type: 'json' };
import { acceptanceOf } from '../../shared/zp-accept-gate.js';
import { checkAccess } from '../../shared/zp-membership.js';
import { publishedLibrary } from '../../shared/zp-library-overlay.js';
import { masterAccess } from '../../shared/zp-master.js';
import { masterLibrary } from '../../shared/zp-library-private.js';
import { fail, json, modeInvalid } from '../_lib/zp-pay-wire.js';

const PRIVATE = { 'Cache-Control': 'private, no-store' };

export function createHandler({ library = LIBRARY } = {}) {
  return async function handle(request, env) {
    if (modeInvalid(env)) return fail(env, 503);
    let allowed = (await acceptanceOf(request, env)).ok;
    if (!allowed) {
      const m = await checkAccess(request, env);
      if (m.ok) allowed = true;
      else if (m.status === 503) return fail(env, 503);
    }
    if (!allowed) return fail(env, 403);
    try {
      // Only the independently verified master session crosses into lib:private. The ordinary customer path below
      // remains the original public-overlay read and never calls the private KV key.
      const master = await masterAccess(request, env);
      const result = master ? await masterLibrary(library, env) : await publishedLibrary(library, env);
      return json(env, 200, result, PRIVATE);
    } catch (_) {
      return fail(env, 503);
    }
  };
}

const HANDLE = createHandler();
export async function onRequestGet({ request, env }) {
  return HANDLE(request, env);
}
