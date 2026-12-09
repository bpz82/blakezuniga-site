# Rollback for 0001_accounts.sql (t921u)

Nothing existing was changed by this migration, so rolling back means dropping what it added. Run it only against the Vinyl Vault D1 database
(`vinyl-vault-preview`), never against anything else. Order matters (children first).

```
npx wrangler d1 execute vinyl-vault-preview --remote --command "DROP TABLE IF EXISTS mail_outbox; DROP TABLE IF EXISTS rate_limits; DROP TABLE IF EXISTS auth_log; DROP TABLE IF EXISTS login_codes; DROP TABLE IF EXISTS sessions; DROP TABLE IF EXISTS users; DELETE FROM d1_migrations WHERE name = '0001_accounts.sql';"
```

The faster rollback is the code one: redeploy the previous Pages deployment (`wrangler pages deployment list --project-name vinyl-vault-preview`, then roll back in
the dashboard) or deploy an older commit. The static Vinyl Vault never depended on the tables, so it keeps working either way.

What a rollback CANNOT undo: accounts, sessions and the auth_log rows already written are gone once the tables are dropped (take an export first:
`npx wrangler d1 export vinyl-vault-preview --remote --output vault-backup.sql`); sign-in codes already emailed stay in people's inboxes (they die with the
tables); sessions cookies already in browsers just stop working. auth_log is append-only by trigger, so the only way to remove it is this DROP.
