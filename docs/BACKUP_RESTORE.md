# Backups and recovery

Founder owns the recovery key and approves any real restore or cutover. Engineering runs isolated checks. See ADR-043 and ADR-091.

## Before onboarding

- Verify a strong, single-line BACKUP_PASSPHRASE (at least 20 characters, preferably generated) is in GitHub Actions secrets and independently recoverable in the founder's password manager. Preserve previous keys for retained archives. Never share secrets in chat. Use a direct BACKUP_DATABASE_URL with complete read access. The existing FORECAST_DATABASE_URL fallback must cover the same database and data.
- Check Actions notifications for failures. The existing main workflow runs around 03:13 IST daily. Missing secrets now fail. Download only trusted main artifacts from Database backup. The requested retention is 30 days, subject to GitHub availability. Keep an independent encrypted copy offline under the same retention rules. Repository access loss can also remove access to artifacts.
- The dump and manifest are encrypted separately and the manifest identifies its encrypted dump by SHA-256. Upload precedes verification. A usable run needs a successful Recovery drill and the corresponding unexpired mds-backup-RUN-ATTEMPT artifact. Backup freshness checks GitHub metadata every six hours and fails above 36 hours. Review both workflows manually if Actions stops. The monitor shares that dependency.
- Target recovery point is within 24 hours under normal scheduling. Delays or failed checks increase possible loss. Record the actual snapshot age and full restoration time in each incident. No recovery time guarantee until a representative rehearsal includes application checks and cutover. No paid services required.

## Rehearse without live data

From the repository root in Bash with Docker, use only a new disposable container. Install tools before disconnecting. No host credentials, mounts or published ports are needed.

```bash
set -euo pipefail
id=$(docker run --rm -d --tmpfs /var/lib/postgresql/data -e POSTGRES_USER=drill -e POSTGRES_HOST_AUTH_METHOD=trust postgis/postgis:17-3.5 -c listen_addresses='')
trap 'docker stop "$id" >/dev/null' EXIT
docker exec "$id" bash -ec 'apt-get update -qq && apt-get install -y -qq python3 gnupg'
docker network disconnect bridge "$id"
docker cp apps/api/drizzle/. "$id:/sql/"
docker cp scripts/backup/. "$id:/work/"
docker exec "$id" bash /work/rehearse.sh
```

This uses the migration journal and synthetic gates. It exercises both archive formats, tenant isolation, refusal cases and freshness fixtures. Rehearse again after migrations or PostgreSQL upgrades. The nightly drill also tests role creation on a separate cluster.

## Incident checklist

1. Record incident time in UTC, affected temples, last known good commit and suspected bad writes. Get founder approval. Coordinate a write freeze including workers and scanners. Preserve pending offline scans on each device. Keep the original database intact.
2. Choose a recovery point before the incident. If provider point-in-time recovery is available within the existing free allowance, validate an isolated copy first. Otherwise use a trusted successful artifact and unzip privately. Do not upload decrypted files. Record the potential gap from the backup start.
3. Use a **separate, disposable cluster** with matching PostgreSQL and compatible PostGIS. Never use a shared or production server. Role creation and membership apply cluster-wide. Use a dedicated trusted shell with matching PostgreSQL tools, Python 3, GPG and sha256sum. Disable outbound integrations and workers. Set TARGET_DATABASE_URL and BACKUP_PASSPHRASE through private environment injection. Confirm the host separately, since the name check alone cannot distinguish servers.

   ```bash
   RESTORE_TARGET_NAME=mds_recovery RESTORE_PROVISION_TENANT=yes \
     bash scripts/backup/restore-check.sh /private/unzipped
   ```

   Substitute the actual empty database name. Only for a trusted older plaintext manifest add ALLOW_LEGACY_BACKUP=yes. Older schemas below the 32-policy baseline need manual review. The archive restores transactionally. Later verification or role setup can fail after commit. Quarantine failures and retry on a fresh target. Keep diagnostic data private.
4. Require the tenant checks to pass. Counts are pre-dump lower bounds. Investigate concurrent deletions and compare critical records independently. Verify migration history against the selected release, PostGIS, forced RLS, actual app login permissions and separate temple views. Review restored ownership, grants and provider-specific roles. Test booking lookup and pass validation privately without issuing tickets.
5. Reconcile bookings, cancellations, capacity, admissions, payments, privacy deletions and session revocations since the recovery point. Compare pending scanner entries before reconnecting. Suppress duplicate outbox sends and payment retries. Do not trust stale cache, rate limits or crowd signals. Rebuild them separately. The dump excludes external secrets, signing keys, provider settings, device-only data and external media.
6. Obtain explicit founder approval for any production switch. Record previous endpoints securely, coordinate all clients and jobs, verify health, permissions and counts before resuming writes, then monitor errors and confirm the next backup. If validation fails, keep writes paused. Return to the original only if safe and approved after reconciling divergent writes. Document impact, actual recovery time, lost interval and follow-up actions.
