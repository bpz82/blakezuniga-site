// tools/zp-chat-eval-questions.mjs (t754u) — SINGLE OWNER of the loader for the notes-chat EVAL questions
// (checks/fixtures/zp-chat-eval/part-*.json, written by hand; questions only, no note text). Used by
// checks/t754u-zp-chat-eval.mjs (the scorer) and tools/zp-chat-deploy-data.mjs (embeds them so the scorer runs offline).
// t756u: questions about excluded books / their only authors are rejected (shared/zp-library-exclusions.js).
// The eval is HELD OUT from the calibration: no question may equal a probe / check question of
// shared/zp-chat-calibration-probes.js (this loader throws when one does).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// t756u: no question may be about a book on the ONE exclusion list or a person who only wrote such a book
const { excludedRuleFor, ZP_EXCLUDED_NAMES, normalizeTitle } = await import(pathToFileURL(path.join(HERE, '..', 'shared', 'zp-library-exclusions.js')).href);
export const EVAL_DIR = path.join(HERE, '..', 'checks', 'fixtures', 'zp-chat-eval');
export const KINDS = Object.freeze(['theme', 'author', 'book', 'offtopic', 'edge']);
export const TOPICAL_KINDS = Object.freeze(['theme', 'author', 'book']);
export const EXPECTS = Object.freeze(['answer', 'none']);
export const MAX_Q = 300;

async function calibrationQuestions() {
  const P = await import(pathToFileURL(path.join(HERE, '..', 'shared', 'zp-chat-calibration-probes.js')).href);
  return new Set([...P.TOPICAL_PROBES, ...P.OFF_TOPIC_PROBES, ...P.CHECK_QUESTIONS.map((c) => c.q), ...P.NAMED_CHECK_QUESTIONS.map((c) => c.q)].map((q) => q.toLowerCase()));
}

export async function loadEvalQuestions(dir = EVAL_DIR) {
  const files = fs.readdirSync(dir).filter((f) => /^part-.*\.json$/.test(f)).sort();
  if (!files.length) throw new Error(`eval: no part-*.json in ${dir}`);
  const calib = await calibrationQuestions();
  const ids = new Set();
  const texts = new Set();
  const out = [];
  for (const f of files) {
    let arr;
    try { arr = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { throw new Error(`eval: ${f} is not valid JSON`); }
    if (!Array.isArray(arr)) throw new Error(`eval: ${f} must be a JSON array`);
    arr.forEach((r, k) => {
      const where = `${f}[${k}]${r && r.id ? ' ' + r.id : ''}`;
      if (!r || typeof r !== 'object') throw new Error(`eval: ${where} is not an object`);
      if (typeof r.id !== 'string' || !r.id) throw new Error(`eval: ${where} needs a string id`);
      if (typeof r.q !== 'string' || r.q.length < 1 || r.q.length > MAX_Q) throw new Error(`eval: ${where} q must be a string of length 1..${MAX_Q}`);
      if (!KINDS.includes(r.kind)) throw new Error(`eval: ${where} kind must be one of ${KINDS.join('/')}`);
      if (!EXPECTS.includes(r.expect)) throw new Error(`eval: ${where} expect must be answer or none`);
      if ((r.kind === 'offtopic' || r.kind === 'edge') !== (r.expect === 'none')) throw new Error(`eval: ${where} kind ${r.kind} does not fit expect ${r.expect}`);
      for (const k2 of ['stem', 'author', 'title']) if (r[k2] !== undefined && (typeof r[k2] !== 'string' || !r[k2])) throw new Error(`eval: ${where} ${k2} must be a non-empty string`);
      if (r.kind === 'author' && !r.author) throw new Error(`eval: ${where} author question needs author`);
      if (r.kind === 'book' && !r.title) throw new Error(`eval: ${where} book question needs title`);
      if (r.title !== undefined && excludedRuleFor({ title: r.title })) throw new Error(`eval: ${where} title is an EXCLUDED book (rule ${excludedRuleFor({ title: r.title })}; shared/zp-library-exclusions.js): remove the question`);
      if (r.author !== undefined) {
        const a = normalizeTitle(r.author);
        const hit = ZP_EXCLUDED_NAMES.find((x) => normalizeTitle(x.name) === a);
        if (hit) throw new Error(`eval: ${where} author belongs only to an EXCLUDED book (rule ${hit.rule}; shared/zp-library-exclusions.js): remove the question`);
      }
      if (ids.has(r.id)) throw new Error(`eval: duplicate id ${r.id}`);
      const low = r.q.toLowerCase();
      if (texts.has(low)) throw new Error(`eval: duplicate question text (${r.id})`);
      if (calib.has(low)) throw new Error(`eval: ${r.id} equals a calibration probe/check question (the eval must be held out)`);
      ids.add(r.id);
      texts.add(low);
      out.push(r);
    });
  }
  return out;
}

// FNV-1a 32 bit of the id: no randomness at all, same split on every run and machine.
export function hashId(id) {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

// Deterministic ~2/3 dev / ~1/3 holdout, stratified by kind: inside each kind the questions are ordered by (hash(id), id)
// and the first round(2n/3) are dev. Returns {dev, holdout} (each in the input order).
export function splitDevHoldout(list) {
  const byKind = new Map();
  for (const r of list) { if (!byKind.has(r.kind)) byKind.set(r.kind, []); byKind.get(r.kind).push(r); }
  const dev = new Set();
  for (const rows of byKind.values()) {
    const ordered = [...rows].sort((a, b) => hashId(a.id) - hashId(b.id) || (a.id < b.id ? -1 : 1));
    ordered.slice(0, Math.round((2 * rows.length) / 3)).forEach((r) => dev.add(r.id));
  }
  return { dev: list.filter((r) => dev.has(r.id)), holdout: list.filter((r) => !dev.has(r.id)) };
}
