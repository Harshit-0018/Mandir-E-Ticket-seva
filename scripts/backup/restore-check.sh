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
pg_restore --no-owner --no-privileges --exit-on-error --dbname="$TARGET_DATABASE_URL" "$work/db.dump" 2> "$work/restore.log" || {
  # Re-creating extensions that already exist is the only error we accept.
  if grep -v 'already exists' "$work/restore.log" | grep -q 'ERROR'; then cat "$work/restore.log" >&2; exit 1; fi
}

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
    if got != expected:
        problems.append(f"{table}: {got} rows, backup recorded {expected}")
checks = {
    "migrations recorded": "select count(*) > 0 from drizzle.__drizzle_migrations",
    "PostGIS works": "select ST_DWithin('POINT(73.85 18.52)'::geography, 'POINT(73.86 18.52)'::geography, 2000)",
    "no slot over capacity": "select count(*) = 0 from slot_inventory where held + booked > capacity",
    "attendee counts match bookings": """select count(*) = 0 from bookings b
        where (select count(*) from booking_attendees a where a.booking_id = b.id) <> b.pax""",
    "row-level security policies": "select count(*) >= 20 from pg_policies where policyname = 'tenant_scope'",
}
for name, sql in checks.items():
    try:
        if q(sql) != "t":
            problems.append(f"check failed: {name}")
    except subprocess.CalledProcessError as e:
        problems.append(f"check errored: {name} ({e.stderr.strip()[:120]})")
total = sum(manifest["tables"].values())
if problems:
    print("RESTORE CHECK FAILED", *problems, sep="\n  ")
    sys.exit(1)
print(f"Restore check passed: {len(manifest['tables'])} tables, {total} rows, backup of {manifest['createdAt']}.")
PY
