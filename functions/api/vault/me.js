/*
 * GET /api/vault/me (t921u). Thin wire: shared/vault-account.js me decides. 200 {ok, signedIn, username, sitekey} when the service is usable, 503 when
 * it is not (the client then shows nothing new). No-store.
 */
import { me } from '../../../shared/vault-account.js';
import { handle, methodNotAllowed } from '../../_lib/vault-wire.js';

export const onRequestGet = (context) => handle(context, me, { post: false });
export const onRequest = () => methodNotAllowed('GET');
