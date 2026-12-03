# One image for the API, website and console of the private review site (ADR-021 note in docs/DEPLOY_REVIEW.md).
# Built on the server itself; works on Arm (Oracle Ampere) and x86.
FROM node:24-bookworm-slim

ENV CI=true \
    NEXT_TELEMETRY_DISABLED=1 \
    TURBO_TELEMETRY_DISABLED=1 \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH
RUN corepack enable

WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile

# Public addresses are baked into the browser bundles at build time.
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_WEB_URL
ARG NEXT_PUBLIC_CONTACT_EMAIL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_WEB_URL=$NEXT_PUBLIC_WEB_URL \
    NEXT_PUBLIC_CONTACT_EMAIL=$NEXT_PUBLIC_CONTACT_EMAIL
RUN pnpm turbo run build --env-mode=loose --filter=@mds/api --filter=@mds/web --filter=@mds/console

ENV NODE_ENV=production
# Next.js writes its page cache at runtime.
RUN chown -R node:node apps/web/.next apps/console/.next
USER node
# The service decides what runs: see compose.yml.
CMD ["node", "apps/api/dist/main.js"]
