#!/usr/bin/env bash
# Encrypted logical backup of the production database (ADR-043, docs/BACKUP_RESTORE.md).
#
#   DATABASE_URL=...  BACKUP_PASSPHRASE=...  scripts/backup/backup.sh <output-dir>
#
# Writes <output-dir>/mds-backup.dump.gpg (pg_dump custom format, AES-256 with the passphrase) and
# <output-dir>/manifest.json.gpg (row counts per table, server version, time) used by the restore check.
# Nothing unencrypted is left behind. Needs pg_dump/psql of the server's major version or newer, and gpg.
set -euo pipefail
umask 077

out="${1:?output directory}"
: "${DATABASE_URL:?DATABASE_URL is required}"
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is required}"
# gpg reads only the first line of a passphrase; a multi-line secret would silently be cut to its first line.
case "$BACKUP_PASSPHRASE" in *$'\n'*|*$'\r'*)
  echo "BACKUP_PASSPHRASE spans several lines; gpg would use only the first. Put all words on one line." >&2; exit 1;;
esac
if (( ${#BACKUP_PASSPHRASE} < 20 )); then echo "BACKUP_PASSPHRASE is too short (use 5+ words)." >&2; exit 1; fi
mkdir -p "$out"
if [[ -n "$(ls -A "$out")" ]]; then echo "Choose an empty output directory." >&2; exit 1; fi
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

server_num="$(psql "$DATABASE_URL" -XAtc 'show server_version_num')"
server_major=$((server_num / 10000))
client_major="$(pg_dump --version | grep -oE '[0-9]+' | head -1)"
if (( client_major < server_major )); then
  echo "pg_dump $client_major is older than the server ($server_major); install postgresql-client-$server_major" >&2
  exit 1
fi

# Exact row counts of every table we own, for the restore check (partitions counted through their parent).
psql "$DATABASE_URL" -XAt -v ON_ERROR_STOP=1 > "$work/counts.tsv" <<'SQL'
select c.relname, (xpath('/row/n/text()',
       query_to_xml(format('select count(*) as n from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
 order by 1;
SQL

# Row-level security policies at backup time, so the drill can prove they all came back.
policies="$(psql "$DATABASE_URL" -XAtc "select count(*) from pg_policies where schemaname = 'public'")"
rls_tables="$(psql "$DATABASE_URL" -XAtc "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relrowsecurity")"

pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges --compress=9 --file="$work/db.dump"
gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 3 \
  --no-symkey-cache --symmetric --cipher-algo AES256 --output "$out/mds-backup.dump.gpg" "$work/db.dump" 3<<<"$BACKUP_PASSPHRASE"

python3 - "$work/counts.tsv" "$server_num" "$policies" "$rls_tables" "$(sha256sum "$out/mds-backup.dump.gpg" | cut -d " " -f1)" > "$work/manifest.json" <<'PY'
import json, sys, datetime
rows = [l.split("|") for l in open(sys.argv[1]).read().splitlines() if l]
print(json.dumps({
    "format": 2, "encryptedDumpSha256": sys.argv[5],
    "createdAt": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
    "serverVersionNum": int(sys.argv[2]),
    "policies": int(sys.argv[3]),
    "rlsTables": int(sys.argv[4]),
    "tables": {name: int(n) for name, n in rows},
}, indent=1, sort_keys=True))
PY
gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 3 --no-symkey-cache \
  --symmetric --cipher-algo AES256 --output "$out/manifest.json.gpg" "$work/manifest.json" 3<<<"$BACKUP_PASSPHRASE"
echo "Encrypted database and matching encrypted manifest written."
