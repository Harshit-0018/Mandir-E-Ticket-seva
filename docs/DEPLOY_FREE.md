# Going live for free — no credit card (ADR-038)

## Review database usage (ADR-098)

Confirm NODE_ENV=production, DEPLOYMENT_STAGE=staging and RUN_OUTBOX_WORKER=true on the **private single-instance review service only**. REVIEW_IDLE defaults to true. Set it to false to return to continuous polling. Never relabel a production environment to enable this feature. Keep database health checks and authorisation checks enabled.

Use /v1/health/live for routine keep-awake requests. The readiness endpoint checks the database and can wake compute. Review the Neon usage graph after a quiet hour. Include external forecasts, readiness probes and real traffic when evaluating idle time. A ReviewIdle warning in Render logs means check usage and connectivity. It cannot tell you the exact balance. A monthly compute suspension requires waiting for renewal or an approved plan change. After renewal verify /v1/health/ready, deploy the latest main if the previous deployment failed, then check /v1/health/live against the merge SHA and review pending jobs.

Check Render logs for "Review idle policy enabled" at API startup. After a quiet period look for "Review polling paused" and then "Review polling resumed" on activity. These describe the application workers only. Verify actual compute suspension separately in Neon. A 53000 startup message indicates resource pressure. Check compute and transfer limits before investigating other causes. No retry bypasses the database preflight.

## Hosted deployment checklist (ADR-092)

1. Local development uses NODE_ENV=development and a local database/cache. Keep the private review service on NODE_ENV=production with DEPLOYMENT_STAGE=staging. A real deployment uses NODE_ENV=production and DEPLOYMENT_STAGE=production. An omitted hosted stage disallows demo commands. The Render blueprint describes review. Check existing dashboard overrides independently.
2. Provision separate databases, cache instances, secrets, signing keys, allowed origins and application URLs before creating another environment. Stage labels cannot identify a misconfigured database. Keep review credentials out of production. Do not copy personal data into test environments.
3. **Before merging a release containing migrations**, rehearse against a disposable copy with synthetic data. Check recovery, approve the target and use the reviewed release build from apps/api with a direct migration connection to run `node dist/db/migrate.main.js` once through an authorised operator. Keep changes backward compatible. Existing deployments at migration 0027 require no migration for Phase 13. The startup check reads journal timestamps and requires the tenant role, gate access and at least 32 forced policies. It does not verify every schema definition.
4. Hosted startup no longer runs seeds, administrator provisioning or migrations. On a new installation, run the reviewed administrator and catalogue CLIs explicitly with authorised credentials. Only use demo seed and demo access commands in local development or isolated staging. Never place them in the production start command. Existing demo schedules and capacity should be checked before demonstrations.
5. Validate the deployed commit on /v1/health/live and dependency status on /v1/health/ready. If preflight fails, retain the previous healthy instance and investigate. Do not bypass tenant checks. Older builds may re-run startup seeds, so review their start command before rollback.

Tenant transaction defaults in milliseconds are DB_TENANT_LOCK_MS=3000, DB_TENANT_STATEMENT_MS=15000 and DB_SLOW_SCOPE_MS=1500. Lock timeout must be shorter than statement timeout. Slow warnings include pool wait and application time. They do not measure individual SQL latency. Retain DB_POOL_MAX=5 on review pending workload measurements.

To reproduce the local profile, run `psql -X -h 127.0.0.1 -p 55313 -U mds -d mds_test -f scripts/profile-bookings.sql` against a disposable migrated local cluster. The profile uses temporary tables and rolls back. At 60,000 synthetic bookings, 1,000 result rows used 223,864 versus 120,000 bytes of composite row data and sort memory fell from 358 to 208 kB. Both plans used the temple/date index and took about 3 ms. This does not measure network throughput or production capacity.

## Optional Narad ji interpretation (ADR-061)

1. Verify a dedicated [Workers Free account](https://developers.cloudflare.com/workers-ai/platform/pricing/).
   Stop if a card or upgrade is requested. Never use Workers Paid. Cloudflare enforces the free cutoff.
   The app cannot check billing status. Its flag records the operator's confirmation.
2. Follow the [Workers AI REST guide](https://developers.cloudflare.com/workers-ai/get-started/rest-api/)
   for an account ID and token scoped to this one account with Workers AI Read and Edit.
3. Set `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_TOKEN`, `NARAD_AI_DAILY_LIMIT=50` and
   `NARAD_AI_FREE_ONLY=true` in the Render API service environment. Save and deploy. Keep the token out
   of chat, Git, logs and frontend settings. No gateway, separate Worker or migration is required.
4. Check `GET /v1/assistant/capabilities` for cloudflare true. This proves configuration only.
   Run `node scripts/evaluate-narad.mjs --review` during a quiet minute for up to six synthetic calls.
   Omit --review for localhost. Check translations and links before broader rollout. This evaluates the
   combined assistant, not standalone model accuracy. Standard tests need no real token.
5. Check System status for daily UTC counts. Accepted means valid format. Tokens cover metered calls only.
   Check account-wide neuron usage in Cloudflare. Valkey resets can lose app counters. To disable, set
   `NARAD_AI_FREE_ONLY=false` and redeploy.

Replaces the Oracle plan for now (`DEPLOY_REVIEW.md` stays for later). Every service below has a free plan
that does not ask for a card, and you sign in to each with your GitHub account.

| Part | Service (free plan) | What it runs |
|---|---|---|
| Database | **Neon** — Postgres with PostGIS, 1 GB, no expiry | all data |
| Cache | **Upstash Redis** — 256 MB, 500,000 commands/month | rate limits, live updates, job status |
| API + background jobs | **Render** free web service (Singapore) | `apps/api` via `render.yaml` |
| Website and console | **Vercel** Hobby | `apps/web`, `apps/console` |
| Email | **Brevo** — 300 emails/day over HTTPS | sign-in codes, booking emails |

**What "free" costs you (honest limits)**
- The API sleeps after 15 minutes without visitors; the next visit waits about **1 minute** while it wakes.
  Background jobs (emails, waitlist offers, expiry) run only while it is awake.
- Email is sent "from" your Gmail through Brevo, so the first emails may land in **Spam** — mark them "Not spam".
- Vercel's free plan is for **non-commercial** use: fine for now; a paid plan or our own server is needed
  before charging money or running ads.
- The website calls the API through itself (`/backend`), so every visitor appears to come from a few Vercel
  addresses; rate limits are shared. Fine for review; revisit with a custom domain before public launch.
- If Render ever asks you for a card, stop and tell me — I'll move the API to another no-card host.

---

## Steps (about 30 minutes; keep a notepad open)

**1. Neon (database)**
1. Go to neon.com → **Sign up** → *Continue with GitHub*.
2. Create project: name `mandir-darshan-seva`, region **AWS Asia Pacific (Singapore)**.
3. On the dashboard click **Connect**, turn **Connection pooling off**, copy the connection string
   (starts with `postgresql://…`). → notepad as **DATABASE_URL**.

**2. Upstash (cache)**
1. Go to console.upstash.com → sign in with GitHub → **Create database** → name `mandir`, region
   **ap-southeast-1 (Singapore)**, plan **Free**.
2. In the database page, under **Connect**, choose **TCP** and copy the URL that starts with `rediss://`.
   → notepad as **REDIS_URL**.

**3. Brevo (email)**
1. Go to brevo.com → sign up with the Gmail you want emails to come from.
2. **Senders, domains & IPs → Senders → Add a sender**: your name + that Gmail; click the link Brevo emails you.
3. **SMTP & API → API keys → Generate a new API key** → copy it. → notepad as **BREVO_API_KEY**.

**4. Render (API)**
1. Go to render.com → sign up with GitHub (choose the free plan; it should not ask for a card).
2. **New → Blueprint** → pick `Harshit-0018/Mandir-E-Ticket-seva` → Render reads `render.yaml`.
3. Fill in the boxes it asks for:
   - `DATABASE_URL`, `REDIS_URL`, `BREVO_API_KEY` — from your notepad;
   - `EMAIL_FROM` — `Mandir Darshan Seva <your.gmail@gmail.com>` (the sender you verified);
   - `ADMIN_EMAIL` — the email you will use to sign in to the console;
   - `WEB_URL` — `https://mandir-darshan-seva.vercel.app`;
   - `CONSOLE_URL` — `https://mandir-darshan-seva-console.vercel.app`;
   - `CORS_ORIGINS` — both of those, separated by a comma, no spaces.
4. Click **Apply**. The first build takes ~10 minutes. When it shows **Live**, copy the service address
   (like `https://mandir-darshan-seva-api.onrender.com`). → notepad as **API**.
5. In the service → **Environment**, copy the value of `WEB_REVALIDATE_SECRET`. → notepad.
6. Check: open `API/v1/health/ready` in your browser — it should say `"status":"ready"`.

**5. Vercel (website)**
1. Go to vercel.com → sign up with GitHub → plan **Hobby**.
2. **Add New → Project** → import `Mandir-E-Ticket-seva`.
3. Project name `mandir-darshan-seva`, **Root Directory** `apps/web`.
4. **Environment Variables** — add:
   - `NEXT_PUBLIC_API_URL` = `/backend`
   - `API_PROXY_TARGET` = your **API** address
   - `API_INTERNAL_URL` = your **API** address
   - `NEXT_PUBLIC_SITE_URL` = `https://mandir-darshan-seva.vercel.app`
   - `NEXT_PUBLIC_CONTACT_EMAIL` = the email visitors may write to
   - `REVALIDATE_SECRET` = the `WEB_REVALIDATE_SECRET` from Render
   - *(to keep it private while you review)* `SITE_USERNAME` and `SITE_PASSWORD` = any name and a strong password
5. **Deploy.** If Vercel gives a different address (name taken), note it and use it in step 7.

**6. Vercel (console)** — **Add New → Project** again, same repository:
- Project name `mandir-darshan-seva-console`, **Root Directory** `apps/console`;
- variables: `NEXT_PUBLIC_API_URL` = `/backend`, `API_PROXY_TARGET` = your **API** address,
  `NEXT_PUBLIC_WEB_URL` = the website address, and the same `SITE_USERNAME` / `SITE_PASSWORD` if you use them.
- **Deploy.**

**7. Finish**
- If either Vercel address differs from step 4, update `WEB_URL`, `CONSOLE_URL` and `CORS_ORIGINS` in
  Render → **Environment** → **Save** (it redeploys).
- Open the website — you should see the 15 temples with photos (the first visit may take a minute).
- Open the console, sign in with `ADMIN_EMAIL` and the emailed code (check Spam the first time).

From now on, every change I merge to `main` redeploys Render and Vercel automatically.

**Never paste these values into chat** — they go only into the Render and Vercel dashboards.

## Optional: hourly crowd forecast started by the API (ADR-058)

GitHub's hourly schedule for the forecast often skips runs. To have the API start it instead:
1. GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token. Repository access: only
   `Mandir-E-Ticket-seva`. Permissions: **Actions: Read and write** (nothing else). Pick the longest expiry
   you are comfortable with and note the date.
2. Render → the API service → Environment → add `FORECAST_DISPATCH_TOKEN` = the token → Save (it redeploys).
3. Within about 10 minutes System status shows the forecast "On time". The repository secret
   `FORECAST_DATABASE_URL` must already be set (it is what the workflow uses).

The API also keeps itself awake (pings its own address every 10 minutes); nothing to set for that.

## Optional: "Continue with Google"
Free. Without these two values the Google button stays hidden and email codes work as before.
1. console.cloud.google.com → create a project → **Google Auth Platform → Get started**: app name *Mandir Darshan Seva*, your support email, audience **External**, your contact email → Create.
2. **Branding**: home page = your website, privacy policy = `<website>/privacy`, terms = `<website>/terms`.
3. **Data access**: add only `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`.
4. **Clients → Create client** → type **Web application**. Authorised JavaScript origin = your website address. Authorised redirect URI = `<website>/backend/v1/auth/callback/google` (for example `https://mandir-darshan-seva.vercel.app/backend/v1/auth/callback/google`). Create → copy the Client ID and Client secret.
5. Render → API service → **Environment** → add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` → **Save** (it redeploys).
6. **Audience**: while it says *Testing*, only the test users you add there can sign in; click **Publish app** to open it to everyone (name/email scopes need no Google review).

## Optional: paid darshan in Razorpay test mode
Free and no real money. Without these values paid darshan cannot be booked (the pages say so).
1. razorpay.com → **Sign up** (test mode works before KYC). Stay in **Test Mode** (switch at the top of the dashboard).
2. **Account & Settings → API Keys → Generate Key** (test mode). Keep the Key ID (starts `rzp_test_`) and the Key Secret (shown once).
3. **Account & Settings → Webhooks → Add New Webhook** (test mode): URL `https://<your-api>.onrender.com/v1/payments/webhook`, a secret you make up (long and random), events `payment.captured`, `payment.failed`, `order.paid`, `refund.processed` → Save.
4. Check that payments are captured automatically (Razorpay's payment capture setting); refunds need captured payments.
5. Render → API service → **Environment**: add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` → **Save** (it redeploys).
6. Try it: Demo Ganesh Mandir → *Special Darshan (paid)* → hold → pay with the test card or UPI shown in Razorpay's window → the booking appears; cancel it → the refund shows. Live keys (`rzp_live_`) are refused by the server until live payments are approved.

## Optional: book darshan and ask Narad ji on WhatsApp
Free while you only reply to people who message you (Meta's service messages). Without these four values WhatsApp stays off.
1. **A phone number** for the business that is **not** already on WhatsApp or WhatsApp Business (a new SIM is fine; it must receive one SMS or call).
2. business.facebook.com → create a **Meta Business portfolio** (business name, your name, email). Later, **Security Center → Start verification** with business documents (needed to talk to more people and for a green tick; testing works before it).
3. developers.facebook.com → **My Apps → Create app** → use case **"Connect with customers through WhatsApp"** → pick your business portfolio.
4. In the app: **WhatsApp → API Setup → Add phone number** → enter the number from step 1, display name "Mandir Darshan Seva", verify with the code. Copy the **Phone number ID** (a long number).
5. Permanent token: business.facebook.com → **Settings → Users → System users → Add** (Admin) → **Assign assets** → your app (full control) and your WhatsApp account → **Generate new token** → app = yours, expiry **Never**, permissions `whatsapp_business_messaging` and `whatsapp_business_management` → copy the token (shown once).
6. App secret: developers.facebook.com → your app → **App settings → Basic → App secret → Show** → copy.
7. Make up a verify token (any long random word, e.g. from a password generator).
8. Render → API service → **Environment**: add `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` → **Save** (it redeploys; wait until it is live).
9. Back in the app: **WhatsApp → Configuration → Webhook → Edit**: Callback URL `https://<your-api>.onrender.com/v1/whatsapp/webhook`, Verify token = the word from step 7 → **Verify and save**. Then **Webhook fields → messages → Subscribe**.
10. Publish the app (**App mode: Live**; needs a privacy policy URL: `https://<your-site>/privacy`).
11. Try it: send "hi" to the number on WhatsApp → **Book darshan** → link with your email code → book Demo Ganesh Mandir → the QR pass arrives. Ask "Somnath timings" for Narad ji. On Render's free plan the first message after a quiet spell can take up to a minute while the server wakes.

## Mobile app against this server
Use the Render address directly: `EXPO_PUBLIC_API_URL=<API>` and `EXPO_PUBLIC_WEB_URL=<website>` (`MOBILE.md`).

## Production monitoring and founder alerts (ADR-087)

Open Actions → Production monitoring → Run workflow on main. The public checks run at minutes 17 and 47 UTC every hour without secrets. GitHub can delay or drop schedules. Check the latest run before each shift. The separate optional private domain check uses the original review secrets. Keep-awake failures are also visible in Actions.

The summary covers English and Hindi landing pages, console shell, API identity, readiness (database, PostGIS and cache), and TLS expiry under 14 days. HTTP probes retry twice with a five-second pause. These are public availability checks, not login, booking, delivery or gate tests. Update scripts/monitor.mjs when URLs or titles change. Run node --test scripts/monitor.test.mjs for offline simulations and node scripts/monitor.mjs for read-only probes.

For direct founder email use only an existing free Brevo allowance with paid top-ups disabled. In repository Settings → Secrets and variables → Actions → New repository secret set all three individually. MONITOR_FROM is a verified Brevo sender address, MONITOR_TO is the founder inbox and MONITOR_BREVO_KEY is a separate Brevo transactional API key. Add the key last. Never paste values in chat or commits. Without all three configured, email is off. Partial configuration fails the notification step. GitHub Actions notification preferences are separate.

Direct email covers aggregate Production checks transitions only. One message on failure, another after all public checks recover. No healthy heartbeat emails. A failed send fails the step and is retried on the next sample if still relevant. The baseline uses up to ten previous completed main runs, so extended history gaps can cause repeated or missed messages. Provider acceptance does not guarantee inbox delivery. If the monitoring workflow itself stops, no direct email is possible. Check GitHub notifications as a second channel.

On failure, open the run summary, confirm the affected service, check the hosting dashboard and console System status, inform the shift lead and pause dependent operations until confirmed healthy. Re-run after remediation. Confirm the affected journey with staff before resuming. Never deliberately disrupt production to test an alert.
