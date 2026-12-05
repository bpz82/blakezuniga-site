#!/usr/bin/env node
// tools/zp-mint-member-token.mjs (t839u; a local PREVIEW-TESTING tool, not deployed code). Mints ONE signed member (or trial) access token with the
// repo's own issueAccessToken (shared/zp-membership.js), so a preview deploy can be tested with a real session cookie and no real money.
// The secret comes ONLY from the environment (the token-secret var named by ENV_NAMES.tokenSecret in shared/zp-pay-config.js, 32+ chars; ZP_PAY_MODE 'mock' | 'stripe' must equal the deploy's); it is never printed.
// usage: <token-secret var>=... ZP_PAY_MODE=mock node tools/zp-mint-member-token.mjs [--kind member|trial] [--plan monthly|lifetime] [--email a@b.test] [--pwv N] [--sub cus_x]
// prints the token on stdout, then (stderr) the cookie line:  zp_access=<token>   (paste into DevTools > Application > Cookies, or send as 'Authorization: Bearer <token>').
// A token for an account the preview KV has never seen is accepted by the gate (no record = no deny); a canceled cus: record or a newer pwVersion denies it.
import { issueAccessToken } from '../shared/zp-membership.js';
import { COOKIE_NAME, ENV_NAMES } from '../shared/zp-pay-config.js';

const a = process.argv.slice(2);
const opt = (n, d) => { const i = a.indexOf('--' + n); return i >= 0 && a[i + 1] ? a[i + 1] : d; };
const SECRET_VAR = ENV_NAMES.tokenSecret;   // the ONE name (owner: shared/zp-pay-config.js)
const env = { [SECRET_VAR]: process.env[SECRET_VAR], ZP_PAY_MODE: process.env.ZP_PAY_MODE };
if (!env[SECRET_VAR] || env[SECRET_VAR].length < 32 || !['mock', 'stripe'].includes(env.ZP_PAY_MODE)) {
  console.error('set ' + SECRET_VAR + ' (32+ chars) and ZP_PAY_MODE (mock|stripe) in the environment'); process.exit(2);
}
const kind = opt('kind', 'member');
const pwv = Number(opt('pwv', '0'));
try {
  const token = await issueAccessToken(env, { kind, plan: kind === 'member' ? opt('plan', 'monthly') : undefined, email: opt('email', 'delivered@resend.dev'), sub: opt('sub', undefined), ...(pwv > 0 ? { pwv } : {}) });
  console.log(token);
  console.error(`${COOKIE_NAME}=${token}`);
} catch (e) { console.error('mint failed: ' + (e && e.message ? e.message : 'error')); process.exit(1); }
