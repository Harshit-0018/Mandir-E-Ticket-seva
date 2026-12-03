# Demo script (about 15 minutes)

For showing Mandir Darshan Seva to a reviewer, a temple or an advisor. Use the private review site. Everything on demo temples is fictional and labelled; say so at the start.

**Before you start (2 minutes)**
1. Open the website, enter the review username and password.
2. In another tab, open the console and sign in with your own email (the code arrives in your inbox). You are a platform administrator and a temple administrator of the three demo temples.
3. On your phone, open the website too (for the QR pass).

## 1. A devotee plans a visit (4 minutes)
1. Home page: "Plan a calm, well-prepared temple visit". Point out *Browse by state* and the three honesty promises at the bottom.
2. Search **kashi** → open **Shri Kashi Vishwanath Temple**. Show: timings, rules, directions, "Source · Last verified" under each section, and **Book on the official website** — we never resell official tickets.
3. Click **हिन्दी** at the top: the same page in Hindi. Temple text stays English (marked), the interface is Hindi. Switch back.

## 2. Smart darshan on a demo temple (4 minutes)
1. Open **Demo Ganesh Mandir, Pune**. Point out the yellow *demonstration* banner.
2. **Crowd right now**: every figure says where it comes from — *Simulated demo data*, time, age, confidence.
3. **Usual waiting time by day and hour**: the heatmap; lighter is quieter.
4. **Suggested times on this day**: three quieter slots with reasons.

## 3. Book and enter (4 minutes)
1. Pick tomorrow → a slot → **Book** → sign in with an email code → choose 2 people → **Hold places** (10-minute timer) → names → **Confirm booking**.
2. Show the confirmation email and the **QR entry pass** on the booking page (on the phone if possible).
3. Console → *Demo Ganesh Mandir* → **Scan passes** → scan the phone's QR (or type the reference) → set *People entering now* to 1 → **Admit** → scan again: one person is still to enter.
4. Console → **Bookings**: the booking with its *Entered* count.

## 4. Temple operations (3 minutes)
1. **Today at a glance**: tiles, current crowd.
2. **Crowd** → record a queue length (for example 120) for a gate. Switch to the website tab: the crowd panel updates on its own, now *Reported by temple staff*.
3. **Today** → **Pause bookings** with a reason → the website hides Book buttons immediately → **Resume**.
4. **Reports**: daily totals and **Download CSV**.

## 5. Trust and privacy (1 minute)
1. Website → **My account**: download my data; delete account (explain, don't press during a demo).
2. Console → **System status** (platform staff): services, background jobs, errors.

## If something goes wrong
- Website shows "information isn't available right now": check **System status**; the API may be restarting after a deploy (wait one minute).
- No sign-in email: check spam; Gmail limits about 500 emails a day.
- Crowd panel says *Out of date*: the background jobs are late — see **System status → Background jobs**.
