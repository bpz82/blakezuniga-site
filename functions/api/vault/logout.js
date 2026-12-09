/*
 * POST /api/vault/logout (t921u). Thin wire: shared/vault-account.js logout deletes the session row and clears the cookie; functions/_lib/vault-wire.js
 * owns the HTTP shape (same-origin Origin, no-store). No body is read. Any failure is a clean 503 JSON.
 */
import { logout } from '../../../shared/vault-account.js';
import { handle, methodNotAllowed } from '../../_lib/vault-wire.js';

export const onRequestPost = (context) => handle(context, logout, { body: false });
export const onRequest = () => methodNotAllowed('POST');
