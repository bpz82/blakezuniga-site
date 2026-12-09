/*
 * GET /api/vault/record (t921u, piece 2). Thin wire: shared/vault-community.js summary decides; functions/_lib/vault-wire.js owns the HTTP shape
 * (same-origin Origin, application/json, capped body, no-store) and the record id list. Any failure is a clean 503 JSON; the static Vinyl Vault never depends on it.
 */
import { summary } from '../../../shared/vault-community.js';
import { handle, methodNotAllowed } from '../../_lib/vault-wire.js';

export const onRequestGet = (context) => handle(context, summary, { post: false, query: { record_key: 'r', cursor: 'cursor' } });
export const onRequest = () => methodNotAllowed('GET');
