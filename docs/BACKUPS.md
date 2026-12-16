# Backup & restore runbook

## Backups

Run `scripts/backup.sh` on a schedule (cron, GitHub Action, or Render job):

```bash
# One-off
./scripts/backup.sh

# Nightly at 02:00, keep 30 days
0 2 * * * cd /path/to/ShopTenants && KEEP=30 ./scripts/backup.sh >> backups/backup.log 2>&1
```

- Output: `backups/shopcredit-YYYYMMDD-HHMMSS.dump` (pg_dump custom format, compressed).
- The script fails loudly if the dump is empty or unreadable, prunes all but
  the newest `KEEP` dumps (default 14), and never leaves a partial file
  behind if `pg_dump` fails.
- `backups/` is gitignored — dumps must never be committed.
- Rehearsed end to end: dump → restore into an empty database reproduced the
  live row counts exactly (User 20, Shop 11, Customer 27, CreditAccount 15,
  CreditApplication 31, Payment 17, 19 tables).
- Copy `backups/` off the machine (S3, gdrive, another host). A backup on the
  same disk as the database is not a backup.

CI alternative: a scheduled GitHub Action that runs `pg_dump` and uploads the
artifact (see `.github/workflows/ci.yml` for the Postgres service pattern).

## Restore

```bash
# Full restore into an EMPTY database (drop/create first if it exists)
createdb shopcredit_restore
pg_restore --dbname=shopcredit_restore --no-owner backups/shopcredit-20261215-020000.dump

# Restore over the live database (DANGER - take a fresh backup first!)
pg_restore --dbname="$DATABASE_URL" --clean --if-exists backups/shopcredit-20261215-020000.dump
```

> **`?schema=public`:** Prisma appends that query parameter to `DATABASE_URL`,
> and libpq (`pg_dump` / `pg_restore`) rejects it as invalid. Strip everything
> from `?` (or just the `schema=` pair) before passing the URL to the
> postgres tools. `scripts/backup.sh` does this automatically for `pg_dump`.
> The equivalent connection flags avoid the issue entirely:
> `pg_restore -h HOST -p PORT -U USER -d DATABASE backups/....dump`.

After any restore, verify:

```bash
cd backend && npx prisma migrate status   # schema must report "up to date"
curl -s http://localhost:4000/api/v1/health
```

## What is NOT in a backup

- `backend/.env` (secrets) - store separately in your secret manager.
- Sessions are database rows, so restored sessions are valid again; run
  `DELETE FROM "Session";` after a restore if you want everyone signed out.
