# Rollback for 0002_community.sql (t921u)

Nothing from 0001 was changed, so rolling back means dropping what 0002 added (triggers go with their table). Run it only against the Vinyl Vault D1
database (`vinyl-vault-preview`). Order matters (children first). Take an export first if anyone has posted:
`npx wrangler d1 export vinyl-vault-preview --remote --output vault-backup.sql`

```
npx wrangler d1 execute vinyl-vault-preview --remote --command "DROP TABLE IF EXISTS reports; DROP TABLE IF EXISTS mod_log; DROP TABLE IF EXISTS comments; DROP TABLE IF EXISTS ratings; DELETE FROM d1_migrations WHERE name = '0002_community.sql';"
```

The faster rollback is the code one: redeploy the previous Pages deployment (`wrangler pages deployment list --project-name vinyl-vault-preview`, then roll back in
the dashboard). The old code never reads these tables, and the popup shows no community section when `/api/vault/record` fails, so a code rollback alone is safe
and leaves the data in place.

What a rollback CANNOT undo: every rating, comment, report and moderation-log row is gone once the tables are dropped (export first). mod_log is append-only by
trigger, so the DROP is the only way to remove it.

## Operator: make Blake's own account the moderator (no HTTP path can do this)
Sign in once with Blake's email so the account exists, then run (replace the address; it is stored lower-cased):
```
npx wrangler d1 execute vinyl-vault-preview --remote --command "UPDATE users SET role = 'owner' WHERE email = 'blake@example.com'"
npx wrangler d1 execute vinyl-vault-preview --remote --command "SELECT id, username, role FROM users WHERE role = 'owner'"
```
To take it away: the same UPDATE with `role = 'member'`. Nothing in the site's code writes `users.role`.
