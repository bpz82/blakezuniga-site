/*
 * POST /api/vault/report (t921u, piece 2). Thin wire: shared/vault-community.js report decides; functions/_lib/vault-wire.js owns the HTTP shape
 * (same-origin Origin, application/json, capped body, no-store) and the record id list. Any failure is a clean 503 JSON; the static Vinyl Vault never depends on it.
 */
import { report } from '../../../shared/vault-community.js';
import { handle, methodNotAllowed } from '../../_lib/vault-wire.js';

export const onRequestPost = (context) => handle(context, report, { fields: { comment_id: 'string', reason: 'string' } });
export const onRequest = () => methodNotAllowed('POST');
