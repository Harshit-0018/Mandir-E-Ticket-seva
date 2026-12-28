#!/usr/bin/env bash
# Recovery drill (ADR-043, docs/BACKUP_RESTORE.md): decrypts a backup, restores it into an EMPTY database and
# checks row count floors, migrations
# recorded, PostGIS working and the core invariants holding.
#
#   RESTORE_TARGET_NAME=... RESTORE_PROVISION_TENANT=yes TARGET_DATABASE_URL=...  BACKUP_PASSPHRASE=...  scripts/backup/restore-check.sh <backup-dir>
#
# Never point TARGET_DATABASE_URL at production: the script refuses a database that already has tables.
set -euo pipefail
umask 077
here="$(cd "$(dirname "$0")" && pwd)"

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

# Require an explicit, distinct recovery database. No source credentials are used during restoration.
: "${RESTORE_TARGET_NAME:?Confirm the empty recovery database name}"
if [[ "$TARGET_DATABASE_URL" == "${DATABASE_URL:-}" || "$(psql "$TARGET_DATABASE_URL" -XAtc 'select current_database()')" != "$RESTORE_TARGET_NAME" ]]; then
  echo "Refusing mismatched recovery target." >&2; exit 1
fi
unset DATABASE_URL
[[ "${RESTORE_PROVISION_TENANT:-}" == yes ]] || { echo "Confirm isolated cluster with RESTORE_PROVISION_TENANT=yes"; exit 1; }

# Tables that belong to an extension (e.g. PostGIS's spatial_ref_sys in a PostGIS image) do not count.
existing="$(psql "$TARGET_DATABASE_URL" -XAtc "
  select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname !~ '^pg_' and n.nspname <> 'information_schema' and c.relkind in ('r', 'p', 'S', 'v', 'm', 'f')
     and not exists (select 1 from pg_depend d where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e')")"
if [[ "$existing" != 0 ]]; then
  echo "Refusing to restore: the target database is not empty ($existing tables)." >&2
  exit 1
fi

decrypt() {
  gpg --batch --quiet --no-symkey-cache --pinentry-mode loopback --passphrase-fd 3 \
    --decrypt --output "$2" "$1" 3<<<"$BACKUP_PASSPHRASE"
}
if [[ -f "$dir/manifest.json.gpg" ]]; then
  decrypt "$dir/manifest.json.gpg" "$work/manifest.json"
  digest="$(sha256sum "$dir/mds-backup.dump.gpg" | cut -d ' ' -f1)"
  python3 - "$work/manifest.json" "$digest" <<'PY'
import json, sys
manifest = json.load(open(sys.argv[1]))
if manifest.get("format") != 2 or manifest.get("encryptedDumpSha256") != sys.argv[2]:
    sys.exit("Archive and manifest do not match.")
PY
elif [[ "${ALLOW_LEGACY_BACKUP:-}" == yes ]]; then
  cp "$dir/manifest.json" "$work/manifest.json"
  echo "Legacy archive: no encrypted manifest binding available." >&2
else
  echo "Missing encrypted manifest. For trusted legacy backups see BACKUP_RESTORE.md." >&2
  exit 1
fi
decrypt "$dir/mds-backup.dump.gpg" "$work/db.dump"
unset BACKUP_PASSPHRASE
pg_restore --list "$work/db.dump" >/dev/null
# Never print SQL or row values from the archive to a shared job log.
if ! pg_restore --single-transaction --no-owner --no-privileges --dbname="$TARGET_DATABASE_URL" "$work/db.dump" 2>"$work/restore.log"; then
  echo "Transactional restore failed. Check client version, extensions and target permissions." >&2
  exit 1
fi


python3 - "$work/manifest.json" "$TARGET_DATABASE_URL" <<'PY'
import json, re, subprocess, sys
manifest = json.load(open(sys.argv[1]))
url = sys.argv[2]
def q(sql):
    return subprocess.run(["psql", url, "-XAtc", sql], check=True, capture_output=True, text=True).stdout.strip()
problems = []
if not manifest.get("tables"):
    sys.exit("Empty backup manifest")
for table, expected in sorted(manifest["tables"].items()):
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", table) or type(expected) is not int or expected < 0:
        sys.exit("Invalid table manifest")
    try:
        got = int(q(f'select count(*) from public."{table}"'))
    except subprocess.CalledProcessError:
        problems.append(f"{table}: missing")
        continue
    # Counts are taken just before pg_dump on a live database, so a few new rows (e.g. audit events) may land
    # in the dump. Investigate any decrease, including concurrent deletions.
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
    except subprocess.CalledProcessError:
        problems.append(f"check errored: {name}")
if "policies" in manifest:
    if manifest["policies"] < 32:
        problems.append("Below the 32-policy recovery baseline")
if problems:
    print("RESTORE CHECK FAILED", *problems, sep="\n  ")
    sys.exit(1)
print("Data checks passed.")
PY
psql "$TARGET_DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -f "$here/restore-access.sql"
echo "Tenant access and recovery checks passed."
