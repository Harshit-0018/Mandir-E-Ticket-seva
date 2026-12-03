# PostgreSQL 17 + PostGIS 3 for both Arm and x86 (the postgis/postgis image is x86-only).
FROM postgres:17-bookworm
RUN apt-get update \
 && apt-get install -y --no-install-recommends postgresql-17-postgis-3 \
 && rm -rf /var/lib/apt/lists/*
