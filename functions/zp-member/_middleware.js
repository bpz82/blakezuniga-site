/*
 * functions/zp-member/_middleware.js (Job 4 Step 2). Runs for /zp-member/* only. A thin call into shared/zp-accept-gate.js (the one
 * acceptance gate: no token / bad token -> the by-invitation page, 403). Nothing is decided here.
 */
import { gateRequest } from '../../shared/zp-accept-gate.js';

export const onRequest = (context) => gateRequest(context);
