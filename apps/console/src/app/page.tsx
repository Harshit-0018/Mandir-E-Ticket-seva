import { SystemStatus } from "@/components/system-status";

const areas = [
  {
    title: "Temple workspace",
    body: "Darshan schedules, slot capacity, bookings, check-in, crowd observations and announcements.",
    milestone: "M2–M6",
  },
  {
    title: "Gate scanner",
    body: "Fast QR pass validation for gate staff on a phone, with clear valid / invalid results.",
    milestone: "M5",
  },
  {
    title: "Platform administration",
    body: "Temple onboarding, content review, data sources, users and roles, audit log.",
    milestone: "M1–M2",
  },
];

export default function ConsoleHome() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col justify-center gap-10 px-6 py-16">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-semibold uppercase tracking-widest text-info">Development build</p>
        <h1 className="text-3xl font-semibold">Mandir Darshan Seva Console</h1>
        <p className="text-text-muted">
          Operations workspace for temple administrators and staff, and administration for the platform team.
          Sign-in arrives in milestone M1.
        </p>
      </header>

      <section aria-labelledby="areas-heading">
        <h2 id="areas-heading" className="sr-only">
          Planned areas
        </h2>
        <ul className="grid gap-4 md:grid-cols-3">
          {areas.map((a) => (
            <li key={a.title} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-5">
              <h3 className="font-semibold">{a.title}</h3>
              <p className="text-sm text-text-muted">{a.body}</p>
              <p className="mt-auto text-xs font-medium text-text-muted">Planned: {a.milestone}</p>
            </li>
          ))}
        </ul>
      </section>

      <footer className="border-t border-border pt-6">
        <SystemStatus />
      </footer>
    </main>
  );
}
