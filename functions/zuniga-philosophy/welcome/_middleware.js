/*
 * functions/zuniga-philosophy/welcome/_middleware.js (Job 4 Step 2). Runs for /zuniga-philosophy/welcome/* only (not the cover).
 * A thin call into shared/zp-accept-gate.js (the one acceptance gate). Nothing is decided here.
 */
import { gateRequest } from '../../../shared/zp-accept-gate.js';

export const onRequest = (context) => gateRequest(context);
