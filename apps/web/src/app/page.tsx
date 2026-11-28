import { SystemStatus } from "@/components/system-status";

const principles = [
  {
    title: "Verified guidance",
    body: "Timings, rules and facilities shown with their source and the date they were last checked.",
  },
  {
    title: "Honest crowd information",
    body: "Every crowd or waiting-time figure is labelled as observed, estimated, historical, forecast or simulated.",
  },
  {
    title: "Authorised booking only",
    body: "Darshan slots are booked here only where the temple has authorised it. Otherwise we link to the official channel.",
  },
];

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-12 px-6 py-16">
      <header className="flex flex-col gap-4">
        <p className="text-sm font-semibold uppercase tracking-widest text-primary">Development build</p>
        <h1 className="font-serif text-3xl leading-tight sm:text-4xl">Mandir Darshan Seva</h1>
        <p className="text-lg text-text-muted">
          A calm, trustworthy way to plan temple visits: discover temples, understand darshan arrangements,
          see honestly labelled crowd information and book authorised slots.
        </p>
      </header>

      <section aria-labelledby="principles-heading" className="flex flex-col gap-4">
        <h2 id="principles-heading" className="text-xl font-semibold">
          What we are building
        </h2>
        <ul className="grid gap-4 sm:grid-cols-3">
          {principles.map((p) => (
            <li key={p.title} className="rounded-lg border border-border bg-surface p-5">
              <h3 className="font-semibold">{p.title}</h3>
              <p className="mt-2 text-sm text-text-muted">{p.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <footer className="flex flex-col gap-3 border-t border-border pt-6">
        <SystemStatus />
        <p className="text-sm text-text-muted">
          Release 1 is under construction. Temple information and booking will appear here as each feature is
          completed and tested.
        </p>
      </footer>
    </main>
  );
}
