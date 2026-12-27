import { appendFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { connect } from "node:tls";

export const web = "https://mandir-e-ticket-seva.vercel.app";
export const consoleSite = "https://mandir-e-ticket-seva-iw38.vercel.app";
export const api = "https://mandir-darshan-seva-api.onrender.com";
const page = (lang, title) => (body) =>
  body.includes('<html lang="' + lang + '"') &&
  body.includes("<title>" + title + "</title>") &&
  body.includes("</html>");
export const targets = [
  ["Website", web, page("en", "Mandir Darshan Seva")],
  ["Hindi website", web + "/hi", page("hi", "मंदिर दर्शन सेवा")],
  ["Console", consoleSite, page("en", "Console")],
  [
    "API liveness",
    api + "/v1/health/live",
    (body) => {
      const data = JSON.parse(body);
      return data.status === "ok" && data.service === "mds-api";
    },
  ],
  [
    "API readiness",
    api + "/v1/health/ready",
    (body) => {
      const data = JSON.parse(body);
      return (
        data.status === "ready" && ["database", "postgis", "cache"].every((k) => data.checks?.[k] === "up")
      );
    },
  ],
];

export function certificate(host) {
  return new Promise((resolve) => {
    const socket = connect({ host, servername: host, port: 443 }, () => {
      const remaining = Date.parse(socket.getPeerCertificate().valid_to) - Date.now();
      finish(remaining >= 14 * 86400000 ? "OK" : "expires within 14 days or invalid");
    });
    const timer = setTimeout(() => finish("timeout"), 15000);
    function finish(result) {
      clearTimeout(timer);
      socket.destroy();
      resolve(result);
    }
    socket.on("error", () => finish("TLS error"));
  });
}
export async function probe([name, url, valid], request = fetch, delay = sleep) {
  let result;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await request(url, { redirect: "error", signal: AbortSignal.timeout(35000) });
      result =
        response.status !== 200
          ? "HTTP " + response.status
          : valid(await response.text())
            ? "OK"
            : "unexpected content";
    } catch {
      result = "timeout, network or invalid response";
    }
    if (result === "OK" || attempt === 3) return { name, result, attempt };
    await delay(5000);
  }
}
export async function monitor() {
  const hosts = [...new Set(targets.map(([, url]) => new URL(url).hostname))];
  const rows = await Promise.all([
    ...targets.map((t) => probe(t)),
    ...hosts.map(async (host) => ({ name: "TLS " + host, result: await certificate(host) })),
  ]);
  const summary = rows
    .map(
      ({ name, result, attempt }) =>
        "- " + name + " — " + result + (attempt ? " (attempt " + attempt + ")" : ""),
    )
    .join("\n");
  process.stdout.write(summary + "\n");
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, "## Production monitoring\n" + summary + "\n");
  const failed = rows.filter((row) => row.result !== "OK").map((row) => row.name);
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT, "failed=" + failed.join(", ") + "\n");
  if (failed.length) process.exitCode = 1;
}
if (import.meta.main) await monitor();
