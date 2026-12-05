#!/usr/bin/env bash
# Sets up or updates the private review site on one Ubuntu server. Safe to run again (idempotent).
# Called by .github/workflows/deploy-review.yml as: sudo bash deploy/review/deploy.sh /tmp/mds-deploy.env
# The input file holds only the founder-provided values; it is deleted after reading.
set -euo pipefail

INPUT="${1:?usage: deploy.sh <input.env>}"
HERE="$(cd "$(dirname "$0")" && pwd)"
DATA=/opt/mds-data
SECRETS="$DATA/secrets.env"
log() { printf '\n==> %s\n' "$*"; }

# --- founder-provided values -------------------------------------------------------------------
set -a
# shellcheck disable=SC1090
. "$INPUT"
set +a
rm -f "$INPUT"
for v in SITE_DOMAIN REVIEW_USERNAME REVIEW_PASSWORD GMAIL_ADDRESS GMAIL_APP_PASSWORD ADMIN_EMAIL; do
  [ -n "${!v:-}" ] || { echo "Missing $v — add it under GitHub → Settings → Secrets → Actions." >&2; exit 1; }
done
SITE_DOMAIN="${SITE_DOMAIN#https://}"; SITE_DOMAIN="${SITE_DOMAIN#http://}"; SITE_DOMAIN="${SITE_DOMAIN%%/*}"
SITE_DOMAIN="$(echo "$SITE_DOMAIN" | tr '[:upper:]' '[:lower:]')"
GMAIL_APP_PASSWORD="$(echo "$GMAIL_APP_PASSWORD" | tr -d ' ')"
[[ "$REVIEW_USERNAME" =~ ^[A-Za-z0-9._-]{3,40}$ ]] || { echo "REVIEW_USERNAME: use 3–40 letters or digits, no spaces." >&2; exit 1; }
[[ "$SITE_DOMAIN" =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || { echo "SITE_DOMAIN looks wrong: $SITE_DOMAIN" >&2; exit 1; }
if [ ${#REVIEW_PASSWORD} -lt 10 ]; then echo "REVIEW_PASSWORD must be at least 10 characters." >&2; exit 1; fi

# --- server basics (first run only) -----------------------------------------------------------
if ! command -v docker >/dev/null 2>&1; then
  log "Installing Docker"
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker >/dev/null 2>&1 || true

# Oracle's Ubuntu images block everything except SSH in iptables; open web ports once.
if command -v iptables >/dev/null 2>&1 && iptables -S INPUT | grep -q -- "-j REJECT"; then
  for p in 80 443; do
    iptables -C INPUT -p tcp --dport "$p" -m state --state NEW -j ACCEPT 2>/dev/null \
      || { iptables -I INPUT 5 -p tcp --dport "$p" -m state --state NEW -j ACCEPT; log "Opened port $p"; }
  done
  iptables -C INPUT -p udp --dport 443 -j ACCEPT 2>/dev/null || iptables -I INPUT 5 -p udp --dport 443 -j ACCEPT
  command -v netfilter-persistent >/dev/null 2>&1 && netfilter-persistent save >/dev/null 2>&1 || true
fi

# Small servers need swap to build the website.
if [ "$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)" -lt 6000 ] && ! swapon --show | grep -q /swapfile; then
  log "Adding 4 GB swap"
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# --- server-only secrets (generated once, never leave the server) -----------------------------
mkdir -p "$DATA/backups"
chmod 700 "$DATA"
if [ ! -f "$SECRETS" ]; then
  log "Generating server secrets"
  rnd() { openssl rand -base64 64 | tr -d '\n/+=' | cut -c1-"$1"; }
  umask 077
  {
    echo "POSTGRES_PASSWORD=$(rnd 40)"
    echo "AUTH_SECRET=$(rnd 64)"
    echo "WEB_REVALIDATE_SECRET=$(rnd 48)"
    echo "TICKET_KEY_ID=k$(date +%Y%m%d)-$(openssl rand -hex 3)"
    echo "TICKET_SIGNING_KEY=$(openssl rand 32 | base64 | tr '+/' '-_' | tr -d '=\n')"
  } > "$SECRETS"
fi
# shellcheck disable=SC1090
. "$SECRETS"

# --- compose environment ----------------------------------------------------------------------
log "Writing configuration"
enc() { python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$1"; }
HASH="$(docker run --rm caddy:2 caddy hash-password --plaintext "$REVIEW_PASSWORD")"
umask 077
cat > "$HERE/.env" <<ENV
SITE_DOMAIN=$SITE_DOMAIN
ADMIN_EMAIL=$ADMIN_EMAIL
REVIEW_USERNAME=$REVIEW_USERNAME
REVIEW_PASSWORD_HASH='$HASH'
SMTP_URL='smtps://$(enc "$GMAIL_ADDRESS"):$(enc "$GMAIL_APP_PASSWORD")@smtp.gmail.com:465'
EMAIL_FROM='Mandir Darshan Seva <$GMAIL_ADDRESS>'
CONTACT_EMAIL=$GMAIL_ADDRESS
APP_VERSION=$(git -C "$HERE/../.." rev-parse --short HEAD 2>/dev/null || echo unknown)
POSTGRES_PASSWORD=$POSTGRES_PASSWORD
AUTH_SECRET=$AUTH_SECRET
WEB_REVALIDATE_SECRET=$WEB_REVALIDATE_SECRET
TICKET_KEY_ID=$TICKET_KEY_ID
TICKET_SIGNING_KEY=$TICKET_SIGNING_KEY
ENV

cd "$HERE"
dc() { docker compose --env-file .env -f compose.yml "$@"; }

log "Checking web server config"
docker run --rm -v "$HERE/Caddyfile:/etc/caddy/Caddyfile:ro" -e SITE_DOMAIN="$SITE_DOMAIN" -e ACME_EMAIL="$ADMIN_EMAIL" \
  -e REVIEW_USERNAME="$REVIEW_USERNAME" -e REVIEW_PASSWORD_HASH="$HASH" caddy:2 caddy validate --config /etc/caddy/Caddyfile >/dev/null

log "Building (first run takes 10–20 minutes)"
dc build postgres api

log "Starting database"
dc up -d postgres valkey
dc run --rm --no-deps api node apps/api/dist/db/migrate.main.js

log "Loading admin account and temple content (skips anything already there)"
dc run --rm --no-deps api node apps/api/dist/cli/bootstrap-admin.main.js "$ADMIN_EMAIL"
dc run --rm --no-deps api node apps/api/dist/cli/seed-temples.main.js
dc run --rm --no-deps api node apps/api/dist/cli/seed-festivals.main.js
dc run --rm --no-deps api node apps/api/dist/cli/seed-demo.main.js
# The founder administers the fictional demo temples, for demo walkthroughs (never real temples).
dc run --rm --no-deps api node apps/api/dist/cli/demo-access.main.js "$ADMIN_EMAIL"

log "Starting the site"
dc up -d --remove-orphans
docker image prune -f >/dev/null

log "Checking health"
ok=""
for _ in $(seq 1 60); do
  if dc exec -T api node -e "fetch('http://localhost:4000/v1/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then ok=1; break; fi
  sleep 3
done
[ -n "$ok" ] || { dc ps; dc logs --tail=80 api; echo "API did not become ready." >&2; exit 1; }
dc ps

for host in "api.$SITE_DOMAIN/v1/health/live" "$SITE_DOMAIN/robots.txt"; do
  if curl -fsS --max-time 20 -o /dev/null "https://$host"; then echo "HTTPS ok: https://$host"; else
    echo "Not reachable yet over HTTPS: https://$host (certificate may still be issuing; check DuckDNS IP and Oracle ports 80/443)"; fi
done
log "Done. Website: https://$SITE_DOMAIN  ·  Console: https://console.$SITE_DOMAIN"
