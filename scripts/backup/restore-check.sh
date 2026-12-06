#!/usr/bin/env bash
# Recovery drill (ADR-043, docs/BACKUP_RESTORE.md): decrypts a backup, restores it into an EMPTY database and
# proves it is complete — every table present with the row counts recorded at backup time, migrations
# recorded, PostGIS working and the core invariants holding.
#
#   TARGET_DATABASE_URL=...  BACKUP_PASSPHRASE=...  scripts/backup/restore-check.sh <backup-dir>
#
# Never point TARGET_DATABASE_URL at production: the script refuses a database that already has tables.
set -euo pipefail

dir="${1:?backup directory}"
: "${TARGET_DATABASE_URL:?TARGET_DATABASE_URL is required}"
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is required}"
# gpg reads only the first line of a passphrase; a multi-line secret would silently be cut to its first line.
case "$BACKUP_PASSPHRASE" in *$'\n'*|*$'\r'*)
  echo "BACKUP_PASSPHRASE spans several lines; gpg would use only the first. Put all words on one line." >&2; exit 1;;
esac
if (( ${#BACKUP_PASSPHRASE} < 20 )); then echo "BACKUP_PASSPHRASE is too short (use 5+ words)." >&2; exit 1; fi
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Tables that belong to an extension (e.g. PostGIS's spatial_ref_sys in a PostGIS image) do not count.
existing="$(psql "$TARGET_DATABASE_URL" -XAtc "
  select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')")"
if (( existing > 0 )); then
  echo "Refusing to restore: the target database is not empty ($existing tables)." >&2
  exit 1
fi

gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 \
  --decrypt --output "$work/db.dump" "$dir/mds-backup.dump.gpg" 3<<<"$BACKUP_PASSPHRASE"
# Extensions first (a fresh database may lack them), then everything else.
psql "$TARGET_DATABASE_URL" -X -q -v ON_ERROR_STOP=1 \
  -c 'create extension if not exists postgis' -c 'create extension if not exists pg_trgm' \
  -c 'create extension if not exists unaccent' -c 'create extension if not exists btree_gist' \
  -c 'create extension if not exists pgcrypto'
# No --exit-on-error: that stops at the first harmless "already exists" and silently skips everything after it
# (indexes, constraints, policies). Restore everything, then fail on any error other than "already exists".
pg_restore --no-owner --no-privileges --dbname="$TARGET_DATABASE_URL" "$work/db.dump" 2> "$work/restore.log" || true
if grep -E '^pg_restore: (error|ERROR)|ERROR:' "$work/restore.log" | grep -vq 'already exists'; then
  echo "pg_restore reported errors:" >&2; grep -E 'error|ERROR' "$work/restore.log" | grep -v 'already exists' | head -40 >&2
  exit 1
fi

python3 - "$dir/manifest.json" "$TARGET_DATABASE_URL" <<'PY'
import json, subprocess, sys
manifest = json.load(open(sys.argv[1]))
url = sys.argv[2]
def q(sql):
    return subprocess.run(["psql", url, "-XAtc", sql], check=True, capture_output=True, text=True).stdout.strip()
problems = []
for table, expected in sorted(manifest["tables"].items()):
    try:
        got = int(q(f'select count(*) from only public."{table}"'))
    except subprocess.CalledProcessError as e:
        problems.append(f"{table}: missing ({e.stderr.strip()[:120]})")
        continue
    # Counts are taken just before pg_dump on a live database, so a few new rows (e.g. audit events) may land
    # in the dump; fewer rows than counted would mean data was lost.
    if got < expected:
        problems.append(f"{table}: {got} rows, backup recorded {expected}")
checks = {
    "migrations recorded": "select count(*) > 0 from drizzle.__drizzle_migrations",
    "PostGIS works": "select ST_DWithin('POINT(73.85 18.52)'::geography, 'POINT(73.86 18.52)'::geography, 2000)",
    "no slot over capacity": "select count(*) = 0 from slot_inventory where held + booked > capacity",
    "attendee counts match bookings": """select count(*) = 0 from bookings b
        where (select count(*) from booking_attendees a where a.booking_id = b.id) <> b.pax""",
}
# Every row-level security policy and RLS-enabled table that existed at backup time must be back.
if "policies" in manifest:
    checks["row-level security policies restored"] = (
        f"select count(*) = {int(manifest['policies'])} from pg_policies where schemaname = 'public'")
    checks["row-level security enabled on the same tables"] = (
        f"select count(*) = {int(manifest['rlsTables'])} from pg_class c join pg_namespace n on n.oid = c.relnamespace "
        "where n.nspname = 'public' and c.relrowsecurity")
for name, sql in checks.items():
    try:
        if q(sql) != "t":
            problems.append(f"check failed: {name}")
    except subprocess.CalledProcessError as e:
        problems.append(f"check errored: {name} ({e.stderr.strip()[:120]})")
total = sum(manifest["tables"].values())
if "policies" in manifest:
    print(f"Row-level security: {manifest['policies']} policies on {manifest['rlsTables']} tables at backup time.")
    if manifest["policies"] < 26:
        print("::warning::Production has fewer tenant-isolation policies than expected (26) - check System status.")
if problems:
    print("RESTORE CHECK FAILED", *problems, sep="\n  ")
    sys.exit(1)
print(f"Restore check passed: {len(manifest['tables'])} tables, {total} rows, backup of {manifest['createdAt']}.")
PY
