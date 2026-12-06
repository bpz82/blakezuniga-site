#!/usr/bin/env node
// tools/zp-invite.mjs (t716u, Blake t716u: admin "invite by email"; t717u: --send runs the SAME send core as the endpoint).
// RETIRED Dec 6 2026 (Blake "finish and launch ZP"): --send now exits 3 ('retired: approve from the owner email (Email 2)'); the dry run and --out stay.
// It uses the SAME list rules as the endpoint (shared/zp-invite-list.js), the SAME renderer and the SAME send path
// (shared/zp-deliver.js deliverInvites -> shared/zp-mail.js sendMail). The only env reads are in the --send path (process.env,
// via sendReady). Dry run is the default.
//
// usage:
//   node tools/zp-invite.mjs --emails "a@x.com,b@y.com"
//   node tools/zp-invite.mjs --file list.txt
//   cat list.txt | node tools/zp-invite.mjs
//   options:  --note "one line from Blake"      (sanitised, capped the same way as the endpoint's note)
//             --out DIR                          (writes DIR/<n>-invite.html for each would-invite address; the link is a placeholder)
//             --send                             (sends, only when ZP_MAIL.sending is true AND the provider key and token secret are
//                                                 in the environment; otherwise exit 3 with one reason line, nothing sent)
// exit: 0 ok | 1 the list is unusable, or a send failed | 2 usage | 3 --send refused (not wired / sending off / missing key)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkInviteList, ZP_INVITE_CONFIG, LIST_COPY } from '../shared/zp-invite-list.js';
import { ZP_MAIL } from '../shared/zp-mail.js';
import { sendReady, deliverInvites } from '../shared/zp-deliver.js';
import { buildAccessEmail } from '../emails/zp-24h-access.render.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_FILE = path.join(HERE, '..', 'emails', 'zp-24h-access.html');   // the one email layout, read from disk (the CLI has no ASSETS binding)
const USAGE = 'usage: node tools/zp-invite.mjs (--emails "a@x.com,b@y.com" | --file list.txt | < list.txt) [--note "..."] [--out DIR] [--send]';

function parseArgs(argv) {
  const o = { emails: null, file: null, note: '', out: null, send: false, help: false, bad: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => { if (i + 1 >= argv.length) { o.bad = a + ' needs a value'; return ''; } i++; return argv[i]; };
    if (a === '--emails') o.emails = val();
    else if (a === '--file') o.file = val();
    else if (a === '--note') o.note = val();
    else if (a === '--out') o.out = val();
    else if (a === '--send') o.send = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else o.bad = 'unknown option ' + a;
  }
  return o;
}

// read the list: --emails, or --file, or stdin when neither is given (and stdin is not a terminal)
function readList(o) {
  if (o.emails !== null) return o.emails;
  if (o.file !== null) return fs.readFileSync(o.file, 'utf8');
  if (process.stdin.isTTY) return null;
  return fs.readFileSync(0, 'utf8');
}

function pad(s, n) { s = String(s); return s.length >= n ? s : s + ' '.repeat(n - s.length); }

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) { console.log(USAGE); return 0; }
  if (o.bad) { console.error(o.bad); console.error(USAGE); return 2; }
  // Blake Dec 6 2026: the 24-hour invite send is RETIRED. Email 2 goes out only from the owner's Approve (functions/api/zp-approve.js).
  if (o.send) { console.error('retired: approve from the owner email (Email 2)'); return 3; }
  if (o.send && !ZP_MAIL.sending) { console.error('not wired: sending is off (ZP_MAIL.sending is false in shared/zp-mail.js)'); return 3; }
  if (o.send && !sendReady(process.env)) { console.error('missing key: the provider key or the token secret is not set in the environment (values are never printed)'); return 3; }

  let raw;
  try { raw = readList(o); } catch (e) { console.error('could not read the list: ' + (e && e.code ? e.code : 'read error')); return 1; }
  if (raw === null) { console.error(USAGE); return 2; }

  const list = checkInviteList(raw);
  if (!list.ok) {
    console.error(list.tooMany ? `${LIST_COPY.tooMany} (max ${ZP_INVITE_CONFIG.maxEmails})` : (list.error || LIST_COPY.noEmails));
    return 1;
  }

  const rows = list.results.map((r, i) => {
    const note = r.status === 'would-invite' ? 'would-invite' : 'rejected';
    const why = r.status === 'would-invite' ? '' : (r.suggestion ? `${r.reason}: did you mean ${r.suggestion}?` : `${r.reason}`);
    return { n: i + 1, status: note, email: r.email, why };
  });
  console.log(pad('#', 4) + pad('status', 14) + pad('email', 36) + 'reason / did you mean');
  for (const r of rows) console.log(pad(r.n, 4) + pad(r.status, 14) + pad(r.email, 36) + r.why);
  const invited = rows.filter((r) => r.status === 'would-invite').length;
  if (!o.send) console.log(`\n${invited} would be invited, ${rows.length - invited} rejected. Dry run: nothing was sent.`);

  if (o.send) {
    // the SAME send core as the endpoint. Live mode (ZP_MAIL.live true, shipped since t640u) mails each listed address from ZP_MAIL.fromLive; test mode (live false) mails only ZP_MAIL.testRecipients[0].
    const template = fs.readFileSync(TEMPLATE_FILE, 'utf8');
    const sent = await deliverInvites({ entries: list.results, note: o.note, env: process.env, template });
    console.log('');
    console.log(pad('#', 4) + pad('status', 14) + pad('email', 36) + 'reason');
    sent.forEach((r, i) => console.log(pad(i + 1, 4) + pad(r.status, 14) + pad(r.email, 36) + (r.reason || '')));
    const failed = sent.filter((r) => r.status === 'failed').length;
    console.log(`\n${sent.filter((r) => r.status === 'sent').length} sent, ${failed} failed, ${sent.filter((r) => r.status === 'rejected').length} rejected.`);
    if (failed) return 1;
  }

  if (o.out !== null) {
    const template = fs.readFileSync(TEMPLATE_FILE, 'utf8');
    fs.mkdirSync(o.out, { recursive: true });
    let n = 0;
    for (const r of list.results) {
      if (r.status !== 'would-invite') continue;
      n++;
      const html = buildAccessEmail(template, 'invite', { email: r.email }, { note: o.note });
      fs.writeFileSync(path.join(o.out, `${n}-invite.html`), html);
    }
    console.log(`wrote ${n} invite preview file(s) to ${o.out} (placeholder link, not real)`);
  }
  return 0;
}

process.exitCode = await main();
