/*
 * POST /api/vault/rate (t921u, piece 2). Thin wire: shared/vault-community.js rate decides; functions/_lib/vault-wire.js owns the HTTP shape
 * (same-origin Origin, application/json, capped body, no-store) and the record id list. Any failure is a clean 503 JSON; the static Vinyl Vault never depends on it.
 */
import { rate } from '../../../shared/vault-community.js';
import { handle, methodNotAllowed } from '../../_lib/vault-wire.js';

export const onRequestPost = (context) => handle(context, rate, { fields: { record_key: 'string', score: 'number' } });
export const onRequest = () => methodNotAllowed('POST');
