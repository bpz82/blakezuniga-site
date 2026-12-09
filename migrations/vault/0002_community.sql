-- migrations/vault/0002_community.sql (t921u, Vinyl Vault community phase 1, piece 2: ratings, comments, reports, moderation log). Cloudflare D1, binding VAULT_DB.
-- ADDITIVE ONLY: new tables and indexes; nothing from 0001 is altered or dropped. Times are Unix milliseconds. Rollback: migrations/vault/0002_community.ROLLBACK.md.
-- Owner of every row below: shared/vault-community.js. Nothing else writes here. Code never issues a SQL DELETE against ratings, comments or reports
-- (a comment is hidden by a state change, never removed); mod_log is append-only in the database itself (the two triggers).
-- record_key is one of the ids in apps/vinyl-vault/records.json; the server checks it against that file (functions/_lib/vault-wire.js), the table cannot.

-- one score per person per record (1..10). Changing your mind updates the row.
CREATE TABLE ratings (
  record_key  TEXT NOT NULL,
  user_id     TEXT NOT NULL REFERENCES users(id),
  score       INTEGER NOT NULL CHECK (score BETWEEN 1 AND 10),
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (record_key, user_id)
);

-- a comment. id is permanent (cmt_ + random hex). state: 'visible' to everyone; 'held' = new/risky, shown only to its author and the owner until approved;
-- 'hidden' = removed from view (by its author, by the owner, or automatically after 3 reports). The body is never edited.
CREATE TABLE comments (
  id          TEXT PRIMARY KEY,
  record_key  TEXT NOT NULL,
  user_id     TEXT NOT NULL REFERENCES users(id),
  body        TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  state       TEXT NOT NULL CHECK (state IN ('visible', 'held', 'hidden'))
);
CREATE INDEX idx_comments_record ON comments (record_key, created_at, id);
CREATE INDEX idx_comments_user   ON comments (user_id, created_at);

-- one report per person per comment. reason is optional short plain text.
CREATE TABLE reports (
  id           TEXT PRIMARY KEY,
  comment_id   TEXT NOT NULL REFERENCES comments(id),
  reporter_id  TEXT NOT NULL REFERENCES users(id),
  reason       TEXT,
  at           INTEGER NOT NULL,
  UNIQUE (comment_id, reporter_id)
);

-- APPEND-ONLY record of every comment state change, written in the SAME D1 batch as the change. actor is a user id, or 'auto' for the 3-reports rule.
-- action: create | approve | hide | restore | delete_own | auto_hide. from_state is NULL for create.
CREATE TABLE mod_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  at          INTEGER NOT NULL,
  comment_id  TEXT NOT NULL,
  actor       TEXT NOT NULL,
  action      TEXT NOT NULL,
  from_state  TEXT,
  to_state    TEXT NOT NULL,
  detail      TEXT
);
CREATE INDEX idx_mod_log_comment ON mod_log (comment_id, id);
CREATE TRIGGER mod_log_no_update BEFORE UPDATE ON mod_log BEGIN SELECT RAISE(ABORT, 'mod_log is append-only'); END;
CREATE TRIGGER mod_log_no_delete BEFORE DELETE ON mod_log BEGIN SELECT RAISE(ABORT, 'mod_log is append-only'); END;
