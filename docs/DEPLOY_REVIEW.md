# Private review site (Oracle Always Free)

**Status:** infrastructure built 2026-12-03; first deploy pending the founder's setup steps below.
**Approved by the founder** on 2026-12-03 as a private review deployment (not a public release). Implements the zero-cost plan in ADR-021 / `COST_PLAN.md`.

## What it is
One free Oracle Cloud Arm VM running everything with Docker Compose (`deploy/review/`):

| Service | What runs | Public address |
|---|---|---|
| caddy | HTTPS (Let's Encrypt), password, `noindex` | — |
| web | Next.js website | `https://<domain>` (password) |
| console | Next.js temple/platform console | `https://console.<domain>` (password) |
| api | NestJS API + background jobs in-process (`RUN_OUTBOX_WORKER=true`) | `https://api.<domain>` (no second password — see below) |
| postgres | PostgreSQL 17 + PostGIS 3, built for Arm | private |
| valkey | Valkey 8 (cache/pub-sub only, no persistence) | private |
| backup | nightly `pg_dump` to `/opt/mds-data/backups`, kept 14 days | private |

`<domain>` is a free DuckDNS name (e.g. `mandirseva.duckdns.org`). DuckDNS answers every sub-name (`api.`, `console.`) with the same IP, and `duckdns.org` is a public suffix, so the three hosts are one "site" for cookies, exactly like `localhost:3000/3001/4000` in development.

## Privacy and safety
- Website and console sit behind a username/password (HTTP basic auth over HTTPS). Every host sends `X-Robots-Tag: noindex` and serves `robots.txt` → `Disallow: /`.
- The API has no basic auth because the browser calls it from the two sites (credentialed CORS, live updates over SSE). It is unlinked, origin-checked for state-changing calls, rate-limited, and sign-in still needs an emailed code. Swagger UI is off.
- The API reaches the website's revalidation hook over the private Docker network (`WEB_INTERNAL_URL=http://web:3000`), so it never needs the review password.
- Server-only secrets (`AUTH_SECRET`, database password, revalidation secret, pass-signing key) are generated on the server on the first deploy and kept in `/opt/mds-data/secrets.env` (mode 600). They never pass through GitHub or chat.
- Founder-provided values live only in GitHub Actions secrets; they are copied to the server for each deploy and the copy is deleted after reading.
- Email is sent through the founder's Gmail with an app password (free; a free Resend account cannot verify a DuckDNS domain). Fine for a handful of reviewers; Gmail limits sending to roughly 500 messages a day.
- Data shown: the 15 founder-verified temples and the 3 demo temples whose crowd data is labelled **SIMULATED**. No real bookings or payments exist.

## How a deploy runs
`.github/workflows/deploy-review.yml` runs after CI passes on `main`, or by hand (Actions → "Deploy review site" → Run workflow). It skips quietly until `DEPLOY_HOST` is set. It SSHes to the VM, checks out the exact commit into `/opt/mds`, and runs `deploy/review/deploy.sh`, which is idempotent:
1. First run only: installs Docker, opens ports 80/443 in Ubuntu's iptables, adds swap on small machines, generates server secrets.
2. Writes `deploy/review/.env`, validates the Caddyfile, builds images (10–20 min the first time; later builds use the cache).
3. Applies migrations, grants `platform_admin` to `ADMIN_EMAIL`, loads the real and demo temples (skips anything already present).
4. Starts everything and checks `/v1/health/ready`, then tries the HTTPS addresses.

## GitHub secrets (Settings → Secrets and variables → Actions)
| Name | Value |
|---|---|
| `DEPLOY_HOST` | VM public IP |
| `DEPLOY_SSH_KEY` | the private key file downloaded when creating the VM (whole file) |
| `SITE_DOMAIN` | e.g. `mandirseva.duckdns.org` |
| `REVIEW_USERNAME` | login name for reviewers (letters/digits) |
| `REVIEW_PASSWORD` | at least 10 characters |
| `GMAIL_ADDRESS` | Gmail address that sends sign-in codes |
| `GMAIL_APP_PASSWORD` | 16-letter Google app password |
| `ADMIN_EMAIL` | founder email that gets platform-admin rights (also the Let's Encrypt contact) |
| `DEPLOY_USER` (optional) | SSH user, default `ubuntu` |

## Operating it
- SSH: `ssh -i <key> ubuntu@<ip>`; then `cd /opt/mds/deploy/review && sudo docker compose ps` / `sudo docker compose logs -f api`.
- Restore a backup: `gunzip -c /opt/mds-data/backups/mds-YYYY-MM-DD.sql.gz | sudo docker compose exec -T postgres psql -U mds -d mds` (into an empty database).
- Keep `/opt/mds-data/secrets.env`: losing it means new sessions and a new pass-signing key (old passes stop verifying).
- Limits: no SLA; Oracle may reclaim Always Free VMs that stay almost idle for a week; Let's Encrypt allows 50 certificates per registered domain per week (DuckDNS subdomains are their own registered domain under the public suffix).

## Monitoring (M8)
- **Uptime:** `.github/workflows/uptime-review.yml` checks the API, website, Hindi website and console every 30 minutes (and HTTPS certificate expiry). A failed run appears in the Actions tab and GitHub emails the repository owner. It uses the same secrets; nothing extra to set up.
- **Status page:** console → *System status* (platform staff): database, PostGIS and Valkey checks with latency, each background job's last run (On time / Late / Not run), outgoing-message backlog and failures, server errors in the last 24 hours, totals. Shows the deployed commit (`APP_VERSION`).
- **Logs:** `sudo docker compose logs -f api` on the server (JSON, request ids, secrets redacted; rotated at 3 × 10 MB per service).
- **Limits:** the API allows 1,200 reads and 240 writes a minute per IP address (`API_RATE_LIMIT=true`).

## Demo access
Each deploy makes `ADMIN_EMAIL` a temple administrator of the three fictional demo temples (`demo-access` CLI; never real temples), so the founder can run `DEMO_SCRIPT.md`. The footer shows `GMAIL_ADDRESS` as the contact address for questions and data-protection requests.

## Moving to a real domain later
Change `SITE_DOMAIN`, point the domain's `@`, `api` and `console` records at the VM, run the workflow. A public launch (removing the password) is a separate founder decision.
