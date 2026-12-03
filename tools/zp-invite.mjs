#!/usr/bin/env node
// tools/zp-invite.mjs (t716u, Blake t716u: admin "invite by email", DRY RUN). Node only. No network, no env reads, no secrets.
// It uses the SAME list rules as the endpoint (shared/zp-invite-list.js) and the SAME renderer (emails/zp-24h-access.render.mjs).
//
// usage:
//   node tools/zp-invite.mjs --emails "a@x.com,b@y.com"
//   node tools/zp-invite.mjs --file list.txt
//   cat list.txt | node tools/zp-invite.mjs
//   options:  --note "one line from Blake"      (sanitised, capped the same way as the endpoint's note)
//             --out DIR                          (writes DIR/<n>-invite.html for each would-invite address; the link is a placeholder)
//             --send                             (refuses: nothing is sent by this tool; exit 3)
// exit: 0 ok | 1 the list is unusable (none, too many, unreadable file) | 2 usage | 3 --send refused
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkInviteList, ZP_INVITE_CONFIG, LIST_COPY } from '../shared/zp-invite-list.js';
import { buildAccessEmail } from '../emails/zp-24h-access.render.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const USAGE = 'usage: node tools/zp-invite.mjs (--emails "a@x.com,b@y.com" | --file list.txt | < list.txt) [--note "..."] [--out DIR]';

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

function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) { console.log(USAGE); return 0; }
  if (o.bad) { console.error(o.bad); console.error(USAGE); return 2; }
  if (o.send) { console.error('not wired: Resend sending is not built yet'); return 3; }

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
  console.log(`\n${invited} would be invited, ${rows.length - invited} rejected. Dry run: nothing was sent.`);

  if (o.out !== null) {
    const template = fs.readFileSync(path.join(HERE, '..', 'emails', 'zp-24h-access.html'), 'utf8');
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

process.exitCode = main();
