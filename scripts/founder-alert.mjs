// The last successfully processed sample is the notification baseline.
// A failed mail step is ignored so the next scheduled run retries the transition.
export function baseline(jobs) {
  const steps = jobs.find((j) => j.name === "Production checks")?.steps ?? [];
  if (!steps.some((s) => s.name === "Founder notification" && s.conclusion === "success")) return;
  const result = steps.find((s) => s.name === "Check service health")?.conclusion;
  if (["success", "failure"].includes(result)) return result;
}
async function previous(env, request) {
  const base = "https://api.github.com/repos/" + env.GITHUB_REPOSITORY + "/actions/";
  async function read(path) {
    const response = await request(base + path, {
      headers: { Authorization: "Bearer " + env.GH_TOKEN },
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    });
    if (!response.ok) throw Error("Cannot read monitoring history");
    return response.json();
  }
  const { workflow_runs: runs } = await read(
    "workflows/uptime-review.yml/runs?branch=main&status=completed&per_page=10",
  );
  for (const run of runs) {
    if (String(run.id) === env.GITHUB_RUN_ID) continue;
    const state = baseline((await read("runs/" + run.id + "/jobs")).jobs);
    if (state) return state;
  }
}
export async function notify(env, request = fetch) {
  const { MONITOR_BREVO_KEY: key, MONITOR_FROM: from, MONITOR_TO: to, STATE: state } = env;
  if (!key && !from && !to) return "Direct email off. GitHub Actions records failures.";
  if (!key || !from || !to) throw Error("Configure all three monitor email secrets");
  if (!["success", "failure"].includes(state)) throw Error("Unknown probe state");
  const last = await previous(env, request);
  if (state === last || (!last && state === "success")) return "No change";
  const title = state === "success" ? "Service checks recovered" : "Service checks failed";
  const url = "https://github.com/" + env.GITHUB_REPOSITORY + "/actions/runs/" + env.GITHUB_RUN_ID;
  const response = await request("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: { "api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      sender: { email: from },
      to: [{ email: to }],
      subject: "Mandir Darshan Seva | " + title,
      textContent: [title, env.FAILED || "", url].join("\n"),
    }),
  });
  if (!response.ok) throw Error("Email provider did not accept notification");
  return "Notification accepted";
}
if (import.meta.main) process.stdout.write((await notify(process.env)) + "\n");
