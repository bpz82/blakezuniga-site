/*
 * POST /api/vault/username (t921u). Thin wire: shared/vault-account.js claimUsername decides; functions/_lib/vault-wire.js owns the HTTP shape
 * (same-origin Origin, application/json, capped body, no-store). Any failure is a clean 503 JSON; the static Vinyl Vault never depends on it.
 */
import { claimUsername } from '../../../shared/vault-account.js';
import { handle, methodNotAllowed } from '../../_lib/vault-wire.js';

export const onRequestPost = (context) => handle(context, claimUsername);
export const onRequest = () => methodNotAllowed('POST');
