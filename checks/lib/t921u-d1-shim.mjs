// checks/lib/t921u-d1-shim.mjs (t921u). NOT a check: a Cloudflare D1 stand-in for the Node checks, built on node:sqlite (DatabaseSync) with the REAL migration
// file applied. Same surface the shared/ modules use: prepare(sql).bind(...).run() / first() / all(), meta.changes. Every call is async like D1.
// `down` makes every call throw (a D1 outage). `raw` is the DatabaseSync for the check's own inspection.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

class Stmt {
  constructor(shim, sql, args = []) { this.shim = shim; this.sql = sql; this.args = args; }
  bind(...args) { return new Stmt(this.shim, this.sql, args); }
  async run() {
    this.shim.guard();
    const r = this.shim.raw.prepare(this.sql).run(...this.args);
    return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
  async first() {
    this.shim.guard();
    const row = this.shim.raw.prepare(this.sql).get(...this.args);
    return row ? { ...row } : null;
  }
  async all() {
    this.shim.guard();
    return { success: true, results: this.shim.raw.prepare(this.sql).all(...this.args).map((r) => ({ ...r })), meta: {} };
  }
}

// migrationPath: one migration file, or an array of them applied in order (piece 2 passes 0001 then 0002).
export function createD1Shim(migrationPath) {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  for (const m of Array.isArray(migrationPath) ? migrationPath : [migrationPath]) raw.exec(readFileSync(m, 'utf8'));
  const shim = {
    raw,
    down: false,
    guard() { if (shim.down) throw new Error('D1 unavailable'); },
    prepare(sql) { return new Stmt(shim, sql); },
    // D1 batch: the statements run in order inside ONE transaction; any failure rolls ALL of them back and throws. Returns one result per statement.
    async batch(stmts) {
      shim.guard();
      raw.exec('BEGIN');
      try {
        const out = [];
        for (const st of stmts) { const r = raw.prepare(st.sql).run(...st.args); out.push({ success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }); }
        raw.exec('COMMIT');
        return out;
      } catch (e) { try { raw.exec('ROLLBACK'); } catch (_) { /* already rolled back */ } throw e; }
    },
    all(sql, ...args) { return raw.prepare(sql).all(...args).map((r) => ({ ...r })); },   // sync, for the check's own reads
  };
  return shim;
}
