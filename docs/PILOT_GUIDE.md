# Pilot guide for temple staff

**Who this is for:** the temple's administrator, managers and gate staff during a pilot of Mandir Darshan Seva.
**Last updated:** 2026-12-09 · Decisions: ADR-046.

Everything here happens in the **temple console** (the console address the platform team gives you) and, for gate staff, also in the **Mandir Darshan Seva app** on a phone. Sign in with your email address; you get a 6-digit code by email, no password.

---

## 0. Before the pilot starts (platform team)

1. The temple asks to join (website → *For temples*) or we meet in person.
2. The platform team creates the temple as **information only** and invites the temple's administrator by email.
3. The temple gives **written permission** for online booking (a signed letter from someone authorised: trustee, executive officer or manager). The platform team records it in the console under *Temples → Permissions* (who signed, their role, the date, an end date if any, and where the letter is kept). The letter itself is not uploaded.
4. Only then does the platform team **switch online booking on**. The platform refuses to switch it on without an active permission, and new bookings stop by themselves if the permission's end date passes.

The temple can ask to stop at any time. Switching online booking off stops new bookings; bookings already made stay valid.

## 1. Administrator: invite your staff

*Members* → enter the person's email and choose a role:

| Role | Can do |
|---|---|
| Temple administrator | Everything, including staff and settings |
| Temple manager | Schedules, bookings, gate scanning, crowd reports, pauses, announcements, reports |
| Operations officer | Bookings, gate scanning, crowd reports, pauses, reports |
| Gate staff | Gate scanning and crowd reports |
| Content editor | Temple information only |
| Viewer | Read only |

Give each person the smallest role they need. Suspend people who leave (*Members → Suspend*); every change is recorded in the *Audit log*.

## 2. Manager: set up darshan and time slots

1. *Schedule* → **New darshan type**: name (English, and Hindi/Tamil if you like), typical darshan duration, maximum group size, how many days ahead people can book, and until when they can cancel. **Create darshan type**.
2. Open it (**Manage**) and add **weekly time windows**: the days, start and end time, slot length (for example 30 minutes) and **how many people per slot**. This number is never exceeded, even when many people book at once.
3. Add **special dates** for festivals or closures (closed, or a different capacity or timing).
4. **Activate and generate slots**. Slots appear on the temple's page for devotees straight away.

You can change windows later; slots that already have bookings are never deleted or shrunk. They are flagged for you to review instead.

## 3. Gate staff: check passes

Each devotee has a QR pass (by email and in the app). It contains no names.

1. Console → *Scan passes* (or the app → *Scan passes at the gate*). Choose your **gate**.
2. **Start camera** and hold the QR about 20 cm away, or type the **booking reference**.
3. Read the result. **Valid** shows how many people the pass is for. Choose **People entering now** and press **Admit**. Nobody is admitted until you press Admit.
4. Other results mean do not admit: *already used*, *cancelled*, *too early*, *too late*, *another temple*, *not valid*.

**No network?** Stop all lanes and tell the shift lead. Use the following procedure only if the lead confirms the current count, permissions, absence of a closure and the safety of continuing.

1. Designate one scanner at one gate. Pause all other entry, including online lanes. Keep one tab open on the designated device. Confirm the handover on screen. Two disconnected devices can still accept the same pass.
2. Use a saved list less than 30 minutes old. Check the pass and admit only after the scanner records the entry. Keep an independent headcount. Stop after ten pending people, a storage error, uncertain response or a disputed entry. Never clear storage or switch devices with pending entries.
3. Reconnect on the same device and send outstanding entries. Reauthenticate if needed. Check every refusal with the lead against the physical count and server record before acknowledging it. Acknowledging does not change the server count. For older entries without a temple label, verify the origin with the lead first.
4. End handover. Verify zero pending entries, a fresh list, agreement with the physical count and supervisor approval before resuming other lanes. If any disagreement remains keep entry paused.

## 4. Gate and operations staff: report the crowd

*Crowd* → **Record what you see**: queue length (people), waiting time (minutes) or crowd level (1–4), for a gate or the whole temple. Takes ten seconds; every 15–30 minutes at busy times is ideal.

- Devotees see your report as **"Reported by temple staff"** with its time. After 30 minutes it is marked *out of date*; after 6 hours it is no longer shown. We never invent a figure when there is no recent report.
- With a few weeks of reports, the temple page shows the usual busy hours, calmer times to visit and forecasts, and the console sends Green/Yellow/Orange/Red crowd alerts.
- People counters or turnstiles can send counts automatically (set up under *Crowd*). Ask the platform team.

## 5. Manager: pauses and announcements

- *Today* → **Pause bookings** (all darshan types or one) with a reason that devotees see, and an optional time to resume automatically. Existing bookings are not affected.
- *Announcements*: draft, publish and withdraw notices (Information / Advisory / Urgent), shown on the temple's page.

## 6. Reports

*Reports* → choose dates (up to 92 days) → slots, bookings, people, cancellations, entries, no-shows and crowd reports per day. **Download CSV** for Excel. No devotee names are included.

## 7. Help

- Something wrong or unclear: email the platform team (address in the website footer).
- Mistakes are safe to report: every change is in the *Audit log*, and nothing a devotee booked is ever deleted.

## Pilot checklist

- [ ] Temple asked to join / met in person
- [ ] Temple created (information only) and administrator invited
- [ ] Written permission signed and recorded in *Permissions*
- [ ] Staff invited with the right roles
- [ ] Darshan types, weekly windows and festival dates set; slots generated
- [ ] Online booking switched on by the platform team
- [ ] Gate staff trained on a test booking (scan, admit, already used)
- [ ] Crowd reporting routine agreed (who, how often)
- [ ] Review after 2 weeks: bookings, no-shows, crowd reports, staff feedback
