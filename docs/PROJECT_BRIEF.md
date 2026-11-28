# Mandir Darshan Seva — Project Brief

**Document purpose:** Product source of truth for Claude and the development team  
**Product status:** Product definition and planning  
**Primary market:** India  
**Platforms:** Web, Android, iOS, temple administration portal, platform administration portal

> Copied from the claude.ai Project (`Mandir_Darshan_Seva_PROJECT_BRIEF.md`) at M0, 2026-11-28. The founder owns this document.

---

## 1. Product vision

Mandir Darshan Seva is a smart pilgrimage platform intended to make temple visits more predictable, informed, accessible, and better organized.

A devotee should be able to discover a temple, understand its darshan arrangements, see trustworthy information about crowd conditions, choose a suitable visit time, make an authorized booking where supported, receive a ticket or confirmation, and get practical guidance for the visit.

The long-term ambition is to build a connected digital pilgrimage ecosystem for temples across India—not merely a temple directory or ticket-booking website.

## 2. The problem to solve

Temple visitors may face:

- Long or unpredictable queues, particularly during peak periods and festivals.
- Limited visibility into crowd conditions and expected waiting times before travelling to or entering a temple.
- Booking and information scattered across different temple websites, apps, counters, and sources.
- Confusion about darshan timings, entry gates, rules, facilities, and available booking types.
- Difficulty planning visits for families, elderly devotees, people with disabilities, and visitors unfamiliar with a temple.

Temple administrations may also need better ways to coordinate slot capacity, reservations, check-ins, queue information, announcements, and operational reporting.

The product should address these problems without assuming that every temple has the same rules, booking process, technology, or administrative structure.

## 3. Core product proposition

Bring together five connected capabilities:

1. **Temple discovery and verified guidance** — useful, current, clearly sourced information about temples and visits.
2. **Darshan planning and authorized booking** — schedules, available slots, reservations, confirmations, and QR tickets where the temple permits them.
3. **Crowd and queue intelligence** — crowd status, estimated waiting times, historical patterns, and recommendations, with clear indication of data freshness and confidence.
4. **Pilgrimage assistance** — practical visit planning, directions, facilities, notifications, and eventually multi-temple itineraries.
5. **Temple operations tools** — administration of schedules, capacity, bookings, check-ins, announcements, crowd observations, and reports.

The strongest product distinction should be the combination of darshan planning, reliable crowd intelligence, queue management, and useful pilgrimage guidance.

## 4. Users and their needs

### 4.1 Devotees and visitors

Need to:
- Find temples and understand how to visit them.
- Check darshan timings, rules, facilities, and available booking options.
- Understand crowd conditions and approximate waiting times before choosing a visit time.
- Book an available, officially supported slot and retrieve the booking later.
- Receive clear directions, reminders, and changes to visit arrangements.
- Use the service comfortably on mobile devices, including on slower connections.

### 4.2 Families, elderly devotees, and visitors requiring assistance

Need to:
- Understand walking, queue, accessibility, and facility information.
- Plan visits with companions where booking rules permit.
- Read simple instructions in a language they understand.
- Avoid misleading promises about priority access or guaranteed waiting times.

### 4.3 Temple administrators and authorized staff

May need to:
- Maintain temple information and darshan schedules.
- Configure capacity and slot availability according to temple policy.
- Review bookings and validate tickets.
- Record or receive queue and crowd observations.
- Publish announcements and temporary changes.
- Review operational summaries and audit records.

### 4.4 Platform administrators and content reviewers

Need to:
- Manage temple records and onboarding workflows.
- Review and update information with provenance.
- Manage platform users, roles, permissions, and support cases.
- Monitor integrations, data quality, and system health.

## 5. Product capability map

The following is the long-term capability vision. It is not a requirement to build every capability in the first release.

### A. Public website and devotee application

- Premium, responsive homepage.
- Temple search, discovery, categories, filters, and location-based discovery where permitted.
- Temple profile pages with images, location, timings, rituals, darshan types, rules, facilities, and source/update information.
- Darshan schedule and availability display.
- Authorized slot booking and booking confirmation.
- QR-based ticket or pass generation where supported by the relevant temple process.
- User profile, booking history, ticket retrieval, and notifications.
- Family/group booking where temple rules allow it.
- Cancellation, refunds, and waitlists only where supported by the applicable policy and payment flow.
- Multilingual experience and accessible, mobile-first design.
- Pilgrimage guidance, directions, nearby facilities, and visit preparation.

### B. Crowd intelligence and queue management

- Crowd status by temple, zone, queue, or time period where data is available.
- Historical crowd patterns and peak-period information.
- Estimated waiting time with an explanation of freshness and confidence.
- Less-crowded time recommendations based on available evidence.
- Crowd trend charts, alerts, and heat-map-style views where data supports them.
- Data ingestion from authorized entry/exit counters, staff observations, booking/check-in data, or other approved sources.
- Optional camera/computer-vision analysis only with explicit authorization, privacy safeguards, and applicable legal review.

### C. Temple administration portal

- Temple profile and content management.
- Darshan types, schedules, special-event dates, and slot configuration.
- Capacity management and booking overview.
- QR validation and check-in workflows.
- Staff accounts and role-based permissions.
- Crowd observations and queue-status updates.
- Announcements and temporary operational changes.
- Reports, audit history, and operational analytics.
- Emergency pause or capacity-change controls subject to temple authorization and procedures.

### D. Platform administration

- Multi-temple onboarding and configuration.
- Tenant separation and role/permission management.
- Content review and verification workflows.
- Data-source and integration management.
- Platform support, moderation, reporting, and operational monitoring.
- Audit trails for sensitive administrative actions.

### E. Pilgrimage assistant and ecosystem capabilities

Potential later capabilities include:
- A multilingual temple information assistant grounded in verified sources.
- Natural-language temple search and FAQs.
- Personalized, crowd-aware visit planning.
- Multi-temple itineraries and route planning.
- Festival and event information.
- Authorized integrations for maps, travel, accommodation, payments, notifications, and official temple systems.
- Prasad, donation, pooja, or other services only where the relevant temple or authorized provider supports them.

## 6. Crowd data integrity: a foundational product rule

Crowd information is a core differentiator, but it must be trustworthy.

The product must distinguish these data categories in the UI and API:

- **Live/observed:** Recently received from an identified, authorized data source.
- **Estimated:** Calculated from observations, booking/check-in activity, queue measurements, or other documented inputs.
- **Historical:** Based on past observations for comparable periods or events.
- **Simulated/demo:** Artificial data used for development, testing, or demonstrations.

Every crowd or waiting-time display should show an appropriate update time, source/data status, and confidence or uncertainty where possible.

Do not display simulated data as live. Do not infer internal temple crowd solely from a user's GPS location. Do not promise an exact waiting time when the available data supports only an estimate.

Possible data sources include authorized entry/exit counters, official booking and check-in data, staff-entered observations, queue sensors, and camera analytics only when expressly permitted. If reliable data is unavailable, show that limitation clearly instead of inventing a live status.

## 7. Booking and authorization principles

- Temple authorities retain control over their official darshan rules, schedules, capacity, pricing, and entry policies.
- The platform must not imply that a booking is official unless the necessary authorization and operational integration exist.
- A demo booking flow may use clearly labelled sample temples and test data.
- Production booking must enforce capacity and prevent overbooking under concurrent requests.
- Booking creation, temporary holds, payment status, confirmation, cancellation, refunds, QR validation, and check-in must have explicit states and auditable transitions.
- QR codes must be securely validated; displaying or scanning a QR image alone must not be treated as sufficient proof without server-side validation.
- Any payment, donation, special-darshan, or convenience-fee workflow must follow the applicable temple policy and provider requirements.

## 8. Product experience and design direction

The product should feel:
- Calm, respectful, trustworthy, and premium.
- Modern and easy to use, without looking like a generic template.
- Visually clear for users of different ages and technical abilities.
- Consistent across website, mobile app, and administration tools.

Design priorities:
- Clear hierarchy and readable typography.
- High-quality, appropriately licensed temple imagery.
- Responsive layouts and accessible contrast.
- Simple booking and guidance flows.
- Helpful loading, empty, success, and error states.
- Support for Indian languages over time.
- Good performance on slower devices and networks.

## 9. Delivery strategy

Build the long-term platform progressively. A sensible initial release should prove one complete, reliable user journey before expanding the feature set.

### Foundation and definition
- Review source documents and competitor research.
- Confirm target users, user journeys, scope, assumptions, and product requirements.
- Evaluate and approve the technology stack and architecture.
- Produce HLD, LLD, data model, API contracts, security design, and design system.

### First end-to-end product release
- Build a polished public website and responsive devotee experience.
- Add a temple catalogue with clearly sourced sample/verified information.
- Build a working backend, authentication, database, and admin tools.
- Implement a complete booking lifecycle against test temples and test capacity.
- Implement QR generation and server-side test validation.
- Build a crowd dashboard using clearly labelled simulated or historical data until reliable real sources are available.
- Add automated tests, error monitoring, and a staging deployment.

### Subsequent releases
- Add the mobile application using the same backend and API contracts.
- Add real crowd-data ingestion and improve prediction quality.
- Pilot authorized integrations with a willing temple.
- Expand temple coverage, languages, administrative features, and pilgrimage services based on user feedback and verified data.

The release order should be finalized after requirements and technical dependencies are reviewed.

## 10. Quality attributes and engineering expectations

The product should be engineered for:
- Correctness and reliability, especially for booking and capacity.
- Security, privacy, and least-privilege access.
- Accessibility and usability.
- Performance on mobile and low-bandwidth connections.
- Maintainability, observability, and automated testing.
- Clear API and data contracts.
- Backups, recovery, and safe deployment practices.
- Extensibility to multiple temples with different operating rules.
- Responsible use of analytics and AI.

Technology choices are not fixed by this brief. They must be evaluated against product requirements, current ecosystem maturity, operational complexity, cost, and maintainability, then recorded in architecture decision records.

## 11. Out of scope for the immediate first release

These may be considered later, but should not delay proving the core experience:
- Nationwide onboarding of many temples before one pilot is validated.
- Unverified live crowd tracking.
- Camera-based crowd analytics without authorization and safeguards.
- Complex AI models before collecting enough reliable data.
- Unofficial ticket resale or bypassing temple booking rules.
- Large travel-commerce, accommodation, or marketplace features before the core product works.
- Premature microservices or infrastructure complexity without measurable need.

## 12. Key assumptions and open questions

The following are not yet confirmed and must be investigated rather than treated as facts:

- Which temple will be the first real-world pilot, and whether its administration will participate.
- Which temples offer official digital booking or capacity-controlled slots, and the exact scope of those systems.
- Whether official booking APIs or operational data feeds are available for any target temple.
- Which crowd-data sources can be accessed lawfully and reliably.
- Which languages should be included in the first release.
- Whether payments are needed in the first release, and who is authorized to collect them.
- Which hosting, mapping, notification, identity, and storage providers best fit the approved architecture and budget.
- The exact first-release feature scope and acceptance criteria.

Claude should maintain these questions in `OPEN_DECISIONS.md` and distinguish verified facts from assumptions.

## 13. Source material and interpretation

This brief is based on the founder's existing materials:

- `Complete_Mandir_Darshan_Business_Plan.txt`
- `Mandir_Online_Ticketing_Startup_Idea.txt`
- `Expanded_Temple_ETicketing_Competitors.xlsx`

It also incorporates the founder's later clarification that the immediate priority is to build the website, mobile app, backend, smart crowd features, and administration capabilities as a serious technical product before treating it primarily as a business.

The original documents proposed a broad temple directory, time-slot booking, QR entry, live updates, temple dashboards, donations, prasad delivery, and a phased pilot. The current product direction puts greater emphasis on crowd-density visibility, waiting-time estimation, and recommending suitable visit times.

The competitor spreadsheet should be independently inspected when accessible. This brief does not claim that every listed competitor capability has been verified or that the product's differentiation has already been validated.

---

## 14. Definition of a successful product

Mandir Darshan Seva is successful as a first serious release when a user can complete a coherent end-to-end journey using a polished interface; the backend reliably enforces the rules; administrators can manage the relevant test operations; crowd information is honestly labelled according to its source; and the whole system is tested, observable, documented, and deployable.

The long-term success is a trusted pilgrimage platform whose real-world capabilities grow through verified information, responsible technology, and authorized temple participation.
