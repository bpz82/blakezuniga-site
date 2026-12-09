/*
 * POST /api/vault/comment (t921u, piece 2). Thin wire: shared/vault-community.js comment decides; functions/_lib/vault-wire.js owns the HTTP shape
 * (same-origin Origin, application/json, capped body, no-store) and the record id list. Any failure is a clean 503 JSON; the static Vinyl Vault never depends on it.
 */
import { comment } from '../../../shared/vault-community.js';
import { handle, methodNotAllowed } from '../../_lib/vault-wire.js';

export const onRequestPost = (context) => handle(context, comment, { fields: { record_key: 'string', body: 'string' } });
export const onRequest = () => methodNotAllowed('POST');
