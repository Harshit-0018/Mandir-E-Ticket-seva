#!/usr/bin/env bash
# Run ONLY inside a dedicated disposable PostGIS container with no network.
set -euo pipefail
umask 077
[[ -f /.dockerenv && ! -e /sys/class/net/eth0 && -f /sql/meta/_journal.json ]] || exit 1
unset PGSERVICE PGOPTIONS PGPASSWORD PGDATABASE
export PGHOST=/var/run/postgresql PGUSER=drill
cd "$(dirname "$0")"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
export GNUPGHOME="$work/keys"
mkdir "$GNUPGHOME"
export DATABASE_URL="postgresql:///fixture_$$" TARGET_DATABASE_URL="postgresql:///recovery_$$"
export RESTORE_TARGET_NAME="recovery_$$" RESTORE_PROVISION_TENANT=yes
export BACKUP_PASSPHRASE="$(python3 -c 'import secrets;print(secrets.token_hex(32))')"
createdb "fixture_$$"
createdb -T template_postgis "$RESTORE_TARGET_NAME"
python3 - > "$work/init.sql" <<'PY'
import hashlib, json, pathlib
print("CREATE SCHEMA drizzle; CREATE TABLE drizzle.__drizzle_migrations(id serial primary key, hash text not null, created_at bigint);")
for entry in json.load(open('/sql/meta/_journal.json'))['entries']:
    path = pathlib.Path('/sql', entry['tag'] + '.sql')
    print(path.read_text())
    print(f"INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('{hashlib.sha256(path.read_bytes()).hexdigest()}',{int(entry['when'])});")
PY
psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -f "$work/init.sql" >/dev/null
psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO temples(slug,name,booking_mode) VALUES ('north-drill','North','DEMO'),('south-drill','South','DEMO');
INSERT INTO temple_gates(temple_id,key,name) SELECT id,'front','Front' FROM temples;
SQL
SECONDS=0
bash backup.sh "$work/good"
[[ $(ls -A "$work/good" | wc -l) == 2 ]]
reject() {
  if bash restore-check.sh "$work/$1" >"$work/check.log" 2>&1; then echo "Unexpected success: $2"; exit 1; fi
  grep -qi "$2" "$work/check.log" || { cat "$work/check.log"; exit 1; }
}
RESTORE_TARGET_NAME=wrong reject good mismatched
BACKUP_PASSPHRASE=incorrect-key-for-this-test reject good 'decryption failed'
cp -r "$work/good" "$work/bad"
printf x >> "$work/bad/mds-backup.dump.gpg"
reject bad 'do not match'
bash restore-check.sh "$work/good"
reject good 'not empty'
psql "$TARGET_DATABASE_URL" -Xq -v ON_ERROR_STOP=1 <<'SQL'
BEGIN;
SET LOCAL ROLE mds_tenant;
DO $$
DECLARE north uuid := (SELECT id FROM temples WHERE slug='north-drill');
BEGIN
  IF north IS NULL OR (SELECT count(*) FROM temple_gates) <> 2 THEN RAISE EXCEPTION 'Missing gates'; END IF;
  PERFORM set_config('app.temple_id',north::text,true);
  IF (SELECT count(*) FROM temple_gates) <> 1 OR NOT EXISTS (SELECT FROM temple_gates WHERE temple_id=north)
    THEN RAISE EXCEPTION 'Wrong scope'; END IF;
END $$;
ROLLBACK;
SQL
mkdir "$work/legacy"
cp "$work/good/mds-backup.dump.gpg" "$work/legacy/"
gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 --decrypt "$work/good/manifest.json.gpg" 3<<<"$BACKUP_PASSPHRASE" |
  python3 -c 'import json,sys; m=json.load(sys.stdin); del m["format"],m["encryptedDumpSha256"];print(json.dumps(m))' > "$work/legacy/manifest.json"
export RESTORE_TARGET_NAME="legacy_$$" TARGET_DATABASE_URL="postgresql:///legacy_$$"
createdb "$RESTORE_TARGET_NAME"
reject legacy 'Missing encrypted manifest'
ALLOW_LEGACY_BACKUP=yes bash restore-check.sh "$work/legacy"
python3 -B - <<'PY'
from freshness import check, datetime, timezone, timedelta
now = datetime.now(timezone.utc)
run = dict(id=1, run_attempt=2, created_at=now.isoformat())
jobs = [dict(steps=[dict(name="Recovery drill", conclusion="success")])]
artifacts = [dict(name="mds-backup-1-2", expired=False, size_in_bytes=10)]
check(run, jobs, artifacts, now)
for args in [(jobs, artifacts, now + timedelta(hours=37)), ([], artifacts, now),
             (jobs, [], now), (jobs, [dict(artifacts[0], expired=True)], now),
             (jobs, [dict(artifacts[0], name="mds-backup-1-1")], now)]:
    try:
        check(run, *args)
    except SystemExit:
        continue
    raise AssertionError("Freshness check accepted invalid metadata")
PY
echo "Synthetic backup, recovery, isolation and rejection checks passed in $SECONDS seconds."
