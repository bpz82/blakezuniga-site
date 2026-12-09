-- migrations/vault/0001_accounts.sql (t921u, Vinyl Vault community phase 1, piece 1). Cloudflare D1, binding VAULT_DB. ADDITIVE ONLY: new tables and indexes,
-- nothing existing is altered or dropped. Times are Unix milliseconds. Rollback: migrations/vault/0001_accounts.ROLLBACK.md (a .md so wrangler never applies it).
-- Owner of every row below: shared/vault-account.js (accounts, codes, sessions, log, outbox) and shared/rate-limit.js (rate_limits). Nothing else writes here.

-- a person. id is permanent and never reused (usr_ + 26 random base32 chars). email is the sign-in identity (lower-cased). username is lower-cased
-- [a-z0-9_.] 3-20, NULL until claimed; UNIQUE + NOCASE makes the DATABASE the authority on "one name, one person" (a race loses on the constraint).
-- role: 'member' for everyone now; Blake's own account becomes 'owner' later for moderation. Unused in piece 1.
CREATE TABLE users (
  id          TEXT PRIMARY KEY,
  email       TEXT NOT NULL UNIQUE,
  username    TEXT UNIQUE COLLATE NOCASE,
  role        TEXT NOT NULL DEFAULT 'member',
  created_at  INTEGER NOT NULL
);

-- a signed-in browser. Only a keyed hash of the random 32-byte session id is stored (the cookie holds the id). Deleted on logout (sessions are not logs).
CREATE TABLE sessions (
  id_hash     TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user    ON sessions (user_id);
CREATE INDEX idx_sessions_expires ON sessions (expires_at);

-- a 6-digit email code. ONLY an HMAC of it is stored. Single use (used_at), 5 tries (tries), 10 minutes (expires_at), superseded by a newer request
-- for the same email (superseded_at). username_wanted: the name typed at sign-up, claimed only after the email is proven.
CREATE TABLE login_codes (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  email_hash       TEXT NOT NULL,
  code_hmac        TEXT NOT NULL,
  username_wanted  TEXT,
  created_at       INTEGER NOT NULL,
  expires_at       INTEGER NOT NULL,
  tries            INTEGER NOT NULL DEFAULT 0,
  used_at          INTEGER,
  superseded_at    INTEGER
);
CREATE INDEX idx_login_codes_email   ON login_codes (email_hash, id);
CREATE INDEX idx_login_codes_expires ON login_codes (expires_at);

-- APPEND-ONLY record of every consequential action. Code only ever INSERTs; the two triggers make UPDATE and DELETE fail in the database too.
-- email_hash / ip_hash are keyed hashes, never the address or the IP. detail: a short fixed word (never a code, a token or a name typed by a stranger).
CREATE TABLE auth_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  at          INTEGER NOT NULL,
  event       TEXT NOT NULL,
  email_hash  TEXT,
  user_id     TEXT,
  ip_hash     TEXT,
  detail      TEXT
);
CREATE INDEX idx_auth_log_at    ON auth_log (at);
CREATE INDEX idx_auth_log_email ON auth_log (email_hash, at);
CREATE TRIGGER auth_log_no_update BEFORE UPDATE ON auth_log BEGIN SELECT RAISE(ABORT, 'auth_log is append-only'); END;
CREATE TRIGGER auth_log_no_delete BEFORE DELETE ON auth_log BEGIN SELECT RAISE(ABORT, 'auth_log is append-only'); END;

-- sliding-window counters (shared/rate-limit.js createD1Store): one row per hit, k = rule bucket + keyed hash. Counters, not logs: expired rows are deleted.
CREATE TABLE rate_limits (
  k   TEXT NOT NULL,
  at  INTEGER NOT NULL
);
CREATE INDEX idx_rate_limits_k ON rate_limits (k, at);

-- PREVIEW ONLY: the mail the preview project would have sent. Written only when env VAULT_PREVIEW = '1' AND VAULT_MAIL_OUTBOX = '1'; NO HTTP route reads it
-- (the operator reads it with `wrangler d1 execute`). Stays empty in production.
CREATE TABLE mail_outbox (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  to_addr   TEXT NOT NULL,
  subject   TEXT NOT NULL,
  body      TEXT NOT NULL,
  at        INTEGER NOT NULL
);
