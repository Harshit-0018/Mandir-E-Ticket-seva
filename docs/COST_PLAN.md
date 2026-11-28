# Cost Plan: Zero-Cost Development Stage (v0.1)

**Status:** Proposed. Founder constraint (2026-11-28): spend ₹0 during the initial stage.
**Last updated:** 2026-11-28
Free-tier limits change often. Re-check every number on the provider's pricing page at signup.

---

## 1. Verdict
The whole software stack is free and open source. Only **hosted services** can cost money. Every paid item in the original plan has a free replacement that is good enough for development, demos and staging. The real spending points come later: a domain name when we go public, and the app-store fees when the mobile app is published (R2).

## 2. Software stack: all free (open source)

| Layer | Choice | Cost |
|---|---|---|
| Web / console | Next.js, React, TypeScript, Tailwind CSS, shadcn/ui | ₹0 (open source) |
| Mobile | React Native, Expo SDK | ₹0 (Expo SDK is MIT-licensed) |
| Backend | NestJS, Better Auth, Zod | ₹0 |
| Database | PostgreSQL, PostGIS, Drizzle (or Prisma ORM) | ₹0 |
| Cache / jobs | Valkey, BullMQ | ₹0 |
| Intelligence | Python, FastAPI, pandas, scikit-learn | ₹0 |
| Maps | MapLibre GL + OpenStreetMap data + "Open in Maps" deep links | ₹0 (no Google Maps API needed) |
| Testing | Vitest, Testcontainers, Playwright, k6, Maestro | ₹0 |
| Observability | OpenTelemetry, pino | ₹0 |
| Translation | Bhashini APIs (government platform) for draft translations | ₹0 |

## 3. Hosted services: paid plan vs free replacement

| Need | Original proposal (costs money) | Free replacement for now | Free-tier limits / catches |
|---|---|---|---|
| Local development | — | Docker Compose on your laptop (Postgres+PostGIS, Valkey, Mailpit for email) | ₹0. **All of R1 can be built and tested this way.** |
| Code hosting & CI | GitHub (paid tiers) | GitHub Free: private repos + Actions free minutes (unlimited minutes for public repos) | Monthly Actions minutes cap on private repos; keep CI lean |
| App server (staging/demo) | AWS Mumbai (ECS, RDS, ElastiCache) | **Oracle Cloud Always Free** Arm VM running everything with Docker Compose | Card needed for identity verification (reports say some RuPay cards are rejected); Ampere allowance reportedly halved to **2 OCPU / 12 GB** in mid-2026; Mumbai capacity often scarce, Hyderabad better; home region can't be changed later; no SLA |
| Managed Postgres (alternative) | AWS RDS | **Neon Free** (PostGIS supported) | 1 GB storage and 100 CU-hours per project per month; scales to zero; no card needed |
| Object storage (images, map tiles) | AWS S3 + CloudFront | **Cloudflare R2 free** (10 GB, zero egress fees) or Oracle Object Storage (Always Free) | R2 asks for a payment method to verify the account |
| Transactional email | Amazon SES | **Resend Free** (3,000/month, max 100/day), Mailpit locally | 100/day cap; fine for demos |
| Login OTP | SMS (DLT registration fee + per-SMS charges) | **Email OTP only** | Phone OTP waits until a registered entity and budget exist |
| Error tracking | Sentry paid | Sentry's free developer tier, or self-hosted GlitchTip on the VM | Small event quotas; verify at signup |
| Domain & HTTPS | Paid domain | Free subdomain (e.g., DuckDNS) + Let's Encrypt, or a Cloudflare Tunnel URL | A real domain (~₹1,000/year) is the first spend worth making before a public launch |
| Mobile builds | EAS paid | **EAS Free**: ~15 Android + 15 iOS low-priority builds/month, or build locally for free | Long queues on the free tier |
| App-store publishing (R2) | — | Android: share APK / internal testing for free | **Google Play one-time registration fee and Apple Developer annual fee cannot be avoided** for public store listings |
| Payments (R4) | Razorpay | No setup fee; per-transaction fees only once money moves | Not needed until R4 |
| AI assistant (R5) | Paid LLM APIs | Defer; later evaluate open models or free tiers | Not in R1–R4 |
| Hosting the Next.js apps | Vercel Pro | Self-host on the Oracle VM | Vercel Hobby is limited to non-commercial personal use, so we avoid relying on it for a product meant to become commercial |

## 4. Recommended zero-cost setup by phase

| Phase | Setup | Cost |
|---|---|---|
| M0–M7 (building R1) | Laptop + Docker Compose; GitHub Free (private repo); Mailpit | ₹0 |
| M8 (staging/demo online) | Oracle Always Free VM (api, worker, web, console, Postgres+PostGIS, Valkey, Caddy for HTTPS) + R2 for images/tiles + Resend Free + free subdomain + GitHub Actions deploy | ₹0 (card needed for verification only) |
| R2 (mobile) | EAS Free or local builds; Android APK for testers | ₹0 until store publishing |
| Real pilot / public launch | Re-evaluate: domain, backups, paid managed DB, SMS OTP | Small monthly cost; founder approval required |

## 5. What this changes in the architecture
Nothing in the code architecture changes. The application stays cloud-portable (containers + Postgres + S3-compatible storage + SMTP/API email), so moving from the free VM to AWS or GCP later is a configuration change.
- **ADR-021 (hosting):** zero-cost staging on Oracle Always Free; AWS Mumbai deferred until there is a budget.
- **ADR-020 (notifications):** email via Resend Free / SMTP adapter; SMS deferred.
- **ADR-011 (auth):** email OTP is the only login method in R1.

## 6. Risks of the free setup (accepted for the demo stage)
- One VM is a single point of failure, with no SLA. Acceptable for a demo, not for a real temple pilot.
- Free tiers can change without notice (Oracle cut its Arm allowance in 2026). Mitigation: everything is portable via Docker and kept as infrastructure-as-code.
- Backups are our responsibility on the VM. Mitigation: nightly `pg_dump` to R2 (still within the free tier for small databases).
