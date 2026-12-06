# Backups and recovery

**Owner:** founder (passphrase) · engineering (scripts) · ADR-043 · Last updated 2026-12-06

## What protects the data

| Layer | Covers | How far back | Cost |
|---|---|---|---|
| Neon instant restore | Mistakes noticed quickly (a bad deploy, a wrong delete) | Last **6 hours** (free plan) | ₹0 |
| Nightly encrypted backup (`.github/workflows/backup.yml`) | Anything older; losing the Neon project | **30 days**, one copy per night | ₹0 |
| Recovery drill (same workflow, every night) | Proves each backup actually restores | — | ₹0 |

Every night at 03:13 IST GitHub Actions:
1. dumps the production database (`pg_dump`, all tables, no passwords or roles),
2. encrypts it with AES-256 using your passphrase (`BACKUP_PASSPHRASE`) — the file is useless without it,
3. keeps it as a downloadable artifact for 30 days (named `mds-backup-<run>`),
4. restores it into a throwaway PostGIS database and checks: every table present with exactly the row counts
   recorded at backup time, migrations recorded, PostGIS working, no slot over capacity, attendee counts matching
   bookings, row-level security policies present. A failure emails you (GitHub's own notification).

## Founder setup (once, about 3 minutes)

1. Make a long passphrase (e.g. five random words) and **save it in your password manager**. If it is lost, the
   backups cannot be opened by anyone, including us.
2. GitHub → repository → **Settings → Secrets and variables → Actions → New repository secret**:
   name `BACKUP_PASSPHRASE`, value the passphrase **on one line** (words separated by spaces; gpg uses only the first line, so the scripts refuse a multi-line value).
3. The database address is already there as `FORECAST_DATABASE_URL`; the backup uses it. (To use a separate
   read-only user instead, add it as `BACKUP_DATABASE_URL`.)
4. **Actions → Database backup → Run workflow** once. It should end green with "Restore check passed".

## Restoring

**A mistake in the last 6 hours:** Neon console → your project → **Backup & restore** → choose a time just before
the mistake → restore to a **new branch** first, check it, then restore the main branch.

**Anything older (or the project is gone):**
1. GitHub → **Actions → Database backup** → open the night you want → download the `mds-backup-…` artifact (unzip).
2. Create an empty database (a new Neon project or branch with no tables).
3. On any computer with PostgreSQL client tools and gpg:
   ```bash
   TARGET_DATABASE_URL='postgres://…new empty database…' BACKUP_PASSPHRASE='…' \
     scripts/backup/restore-check.sh path/to/unzipped-folder
   ```
   It refuses a database that already has tables, restores, and prints "Restore check passed".
4. Point Render's `DATABASE_URL` (and the GitHub secrets) at the new database and redeploy.

Ask engineering to do steps 2–4 with you; never paste the passphrase or database address in chat.

## What is not in the backup

Valkey (cache, rate-limit counters, live signals — all rebuilt automatically) and the outbox's already-sent
emails. Photos are links to Wikimedia Commons, not stored files.
