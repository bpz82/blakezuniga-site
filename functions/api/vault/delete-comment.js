/*
 * POST /api/vault/delete-comment (t921u, piece 2). Thin wire: shared/vault-community.js deleteOwn decides; functions/_lib/vault-wire.js owns the HTTP shape
 * (same-origin Origin, application/json, capped body, no-store) and the record id list. Any failure is a clean 503 JSON; the static Vinyl Vault never depends on it.
 */
import { deleteOwn } from '../../../shared/vault-community.js';
import { handle, methodNotAllowed } from '../../_lib/vault-wire.js';

export const onRequestPost = (context) => handle(context, deleteOwn, { fields: { comment_id: 'string' } });
export const onRequest = () => methodNotAllowed('POST');
