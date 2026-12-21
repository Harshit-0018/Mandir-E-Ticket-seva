import type { CircleState, CirclePlan, NaradTrip } from "@mds/contracts";
type Circle = NonNullable<CircleState>;
export const invitePrefix = "mandirdarshan://circle?code=";
export function invitation(text: string) {
  const raw = text.trim().replace(/^mandirdarshan:\/\/\/?circle\?code=/i, "");
  return /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(raw) ? raw.toLowerCase() : "";
}
export function groupTrip(
  members: Pick<Circle["members"][number], "answer" | "rest">[],
  plan: CirclePlan,
): NaradTrip | undefined {
  const going = members.filter((x) => x.answer === "going");
  if (!going.length || !plan) return;
  return {
    family: true,
    temples: plan.temples,
    from: plan.date,
    ...(plan.to ? { to: plan.to } : {}),
    party: going.length,
    pace: going.some((x) => x.rest) ? "relaxed" : "calm",
    start: "06:00",
    end: "18:00",
  };
}
export function visitAlert(v: Circle["members"][number]["visit"], now: number) {
  if (!v || Date.parse(v.ends) <= now) return;
  if (v.queue === "CALLED" && v.deadline && Date.parse(v.deadline) > now) return "called";
  const left = Date.parse(v.starts) - now;
  return left > 0 && left <= 1800000 ? "soon" : undefined;
}
