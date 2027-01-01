# First temple rehearsal

Use a disposable local installation with a fictional DEMO temple, captured email and synthetic visitors. Keep the public site, real contact details, production credentials and payment providers out of this exercise.

## Run the rehearsal

Use Node 24, pnpm 10.28.0 and a clean checkout. Set DATABASE_URL and REDIS_URL to dedicated empty loopback PostGIS and Valkey services. Check those destinations before running anything. The test starts servers, applies migrations and creates fixture accounts. Keep ports 3000, 3001 and 4000 free. Set PW_NO_EXPO_SERVER=1 and PW_CHANNEL=chrome if using installed Chrome. Build the API, web and console with their dependencies. From the repository root run

```sh
pnpm exec playwright test checkin-m5 pilot-r4 demo-queue --project=desktop --workers=1
```

The check-in test follows one family across the same temple. The other two cover permission enforcement and queue token scanning independently. The camera reads a generated video. Offline mode disconnects a browser context. Scheduling, booking and crowd input use the real HTTP API. No test sends mail outside the capture mailbox. Treat local traces as sensitive because they can contain temporary sign-in codes and passes.

## Walkthrough for the founder

| Person | Action | Evidence to check |
| --- | --- | --- |
| Trustee | Send a request from For Temples and Administrators, with consent. | A single enquiry appears under the same temple name. |
| Founder | Review needs, record contact and agree a demonstration. | A saved follow-up note survives navigation. The enquiry itself grants no permissions. |
| Founder and administrator | Create the DEMO workspace separately. Publish the demo profile and accept the administrator invitation. | The administrator reaches the correct temple. |
| Administrator | Invite a separate gate operator and open a timed darshan with a fixed capacity. | The operator can scan but cannot see platform status or daily reports. |
| Family | Book two places together. | The booking page and captured email carry a demo QR pass. |
| Administrator and family | Record a wait and call the group after they join from their booking. | The public crowd reading matches. Calling a group leaves admissions at zero. Only eligible same-day bookings can join. |
| Gate operator | Scan the entry pass for one visitor. Save the list on the designated device. Disconnect, admit the second visitor by reference, reconnect and scan again. | One offline admission synchronises. The next scan refuses entry. |
| Administrator | Compare the daily report, booking list, CSV and family view. | One booking, two people, two admissions. The CSV omits attendee names. |
| Founder | Check system health and mark the enquiry onboarded only after reconciliation. | The temple remains in DEMO mode. |

For offline rehearsal, hand over to one scanner, stop other lanes and use a list less than 30 minutes old. Keep an independent headcount. Stop at ten pending people or sooner on a disputed entry, uncertain response or storage error.

If totals disagree, stop the exercise. Keep the designated scanner signed in until its pending admissions are settled. Record the affected slot, gate, count and time without copying personal details or QR tokens. Investigate before repeating the scan.

## Before a real pilot

Run during a same-day booking window. Late at night the next slot can be tomorrow, which exercises the unavailable queue path instead. Verify camera focus and network loss on the actual gate phone, brief staff on the manual fallback and assign a named shift lead. Use the [staff guide](../PILOT_GUIDE.md) for written permission and activation. A demo result cannot authorise native booking.
