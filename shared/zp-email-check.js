/*
 * shared/zp-email-check.js (t715u, Blake t715u: "we need to make it so people can't mess up and put .con or something like that").
 * Pure: no DOM, no network, no side effects. Imported by the apply form (shared/zp-apply-form.js, through zp-apply-validate.js)
 * AND by the Pages Function (functions/api/zp-apply.js), so a hand-crafted POST cannot bypass the client.
 *
 * checkEmail(raw) -> { ok, email, suggestion, reason }
 *   ok          true only when the address is usable as typed (no typo, no shape or TLD problem)
 *   email       the trimmed address with the domain lower-cased; the LOCAL PART IS NEVER CHANGED
 *   suggestion  the corrected full address when a known typo was found (e.g. 'alex@gmail.com'), else null
 *   reason      null when ok; 'typo' (a known slip, has a suggestion: hard block until fixed); 'tld' (invalid or reserved ending,
 *               no suggestion); 'shape' (not an address: no @, spaces, empty or over-long parts, bad dots or labels)
 *
 * The typo tables below are the ONLY copy in the repo. Next step (not built): a server-side MX lookup (Cloudflare DNS-over-HTTPS)
 * before any send. This file deliberately ships no full IANA TLD list.
 */

// Known domain slips -> the domain they mean. Keys are the whole domain (after any TLD fix, see TLD_FIX).
const DOMAIN_FIX = Object.freeze({
  'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmil.com': 'gmail.com', 'gnail.com': 'gmail.com',
  'gmail.co': 'gmail.com', 'gamil.com': 'gmail.com', 'gmaill.com': 'gmail.com',
  'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'yhoo.com': 'yahoo.com', 'ayhoo.com': 'yahoo.com',
  'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'hotnail.com': 'hotmail.com', 'homail.com': 'hotmail.com',
  'outlok.com': 'outlook.com', 'outllook.com': 'outlook.com', 'outlookk.com': 'outlook.com',
  'iclod.com': 'icloud.com', 'iclould.com': 'icloud.com',
  'aoll.com': 'aol.com', 'aol.co': 'aol.com',
  'comcat.net': 'comcast.net', 'comcas.net': 'comcast.net', 'comcst.net': 'comcast.net',
  'mns.com': 'msn.com', 'msnn.com': 'msn.com',
  'gmail.om': 'gmail.com', 'yahoo.om': 'yahoo.com', 'hotmail.om': 'hotmail.com', 'outlook.om': 'outlook.com', 'icloud.om': 'icloud.com',   // .om is Oman's real ending: only the big mail slips are fixed
  'protonmai.com': 'protonmail.com', 'protonmal.com': 'protonmail.com', 'protonmial.com': 'protonmail.com',
});

// Known ending slips -> the ending they mean. Applied to the last label, then the domain in DOMAIN_FIX is looked up.
const TLD_FIX = Object.freeze({
  con: 'com', cmo: 'com', ocm: 'com', vom: 'com', xom: 'com', cim: 'com', c0m: 'com', comm: 'com', coom: 'com', cpm: 'com', 'co,m': 'com',
  nte: 'net', ent: 'net', ogr: 'org', orf: 'org', eud: 'edu', edi: 'edu',
});

// Endings that are never sent to (nonsense or reserved). A typo ending that is also listed above gets a suggestion first.
const RESERVED_TLDS = Object.freeze(['invalid', 'test', 'example', 'localhost', 'local', 'lan', 'internal']);

export const EMAIL_TYPOS = Object.freeze({ domain: DOMAIN_FIX, tld: TLD_FIX, reserved: RESERVED_TLDS });

const LOCAL_RE = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;   // RFC 5322 dot-atom
const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD_OK_RE = /^(?:[a-z]{2,}|xn--[a-z0-9-]+)$/;

// domain problem for a lower-cased domain: 'shape' | 'tld' | null
function domainProblem(d) {
  if (!d || d.length > 253) return 'shape';
  if (d.indexOf('.') < 0) return 'shape';
  if (d.startsWith('.') || d.endsWith('.') || d.indexOf('..') >= 0) return 'shape';
  const labels = d.split('.');
  if (!labels.every((l) => LABEL_RE.test(l))) return 'shape';
  const tld = labels[labels.length - 1];
  if (RESERVED_TLDS.includes(tld)) return 'tld';
  if (!TLD_OK_RE.test(tld)) return 'tld';
  return null;
}

// the domain with known slips fixed (TLD first, then the whole domain). Returns the input when nothing is known.
function fixedDomain(d) {
  const dot = d.lastIndexOf('.');
  let cand = d;
  if (dot >= 0 && Object.prototype.hasOwnProperty.call(TLD_FIX, d.slice(dot + 1))) cand = d.slice(0, dot) + '.' + TLD_FIX[d.slice(dot + 1)];
  if (Object.prototype.hasOwnProperty.call(DOMAIN_FIX, cand)) cand = DOMAIN_FIX[cand];
  return cand;
}

export function checkEmail(raw) {
  const out = (ok, email, reason, suggestion) => ({ ok, email, suggestion, reason });
  if (typeof raw !== 'string') return out(false, '', 'shape', null);
  const s = raw.trim();
  if (!s || s.length > 254 || /\s/.test(s) || /[\u0000-\u001f\u007f]/.test(s)) return out(false, s, 'shape', null);
  const at = s.indexOf('@');
  if (at < 0 || s.indexOf('@', at + 1) >= 0) return out(false, s, 'shape', null);
  const local = s.slice(0, at);
  const domain = s.slice(at + 1).toLowerCase();
  const email = local + '@' + domain;
  if (!local || local.length > 64 || !LOCAL_RE.test(local)) return out(false, email, 'shape', null);

  // a known slip with a valid result is a typo (hard block until the suggestion is taken)
  const cand = fixedDomain(domain);
  if (cand !== domain && domainProblem(cand) === null) return out(false, email, 'typo', local + '@' + cand);

  const problem = domainProblem(domain);
  if (problem) return out(false, email, problem, null);
  return out(true, email, null, null);
}
