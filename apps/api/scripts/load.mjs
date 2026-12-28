// Launch only a child API with fixed loopback dependencies and no inherited service credentials.
import { fork, execFileSync } from "node:child_process";
import { once } from "node:events";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const env = {
  NODE_ENV: "test",
  LOG_LEVEL: "silent",
  AUTH_SECRET: randomUUID(),
  DATABASE_URL: "postgres://mds:mds@127.0.0.1:55482/mds_load",
  REDIS_URL: "redis://127.0.0.1:56482",
  EMAIL_TRANSPORT: "capture",
  PUSH_TRANSPORT: "capture",
  API_RATE_LIMIT: "true",
  // All virtual clients share one loopback address. Keep the Valkey middleware active.
  API_READS_PER_MINUTE: "100000",
  DB_POOL_MAX: "10",
};
if (process.send && process.argv[2] === "serve") {
  await import("reflect-metadata");
  const { createApp } = await import("../dist/app.factory.js");
  const app = await createApp({ silent: true });
  await app.listen(0, "127.0.0.1");
  process.on("disconnect", async () => {
    await app.close();
    process.exit(0);
  });
  process.send(app.getHttpServer().address().port);
} else if (import.meta.main) {
  if (process.argv.length > 3 || ![undefined, "sustain", "seed", "ceiling"].includes(process.argv[2]))
    throw Error("Expected seed, sustain, ceiling or no arguments. Remote targets are unsupported.");
  if (process.argv[2] === "seed") {
    for (const name of ["db/migrate", "cli/seed-temples", "cli/seed-demo"])
      execFileSync(process.execPath, ["dist/" + name + ".main.js"], { cwd, env, stdio: "inherit" });
  } else {
    const child = fork(fileURLToPath(import.meta.url), ["serve"], { cwd, env, execArgv: [] });
    try {
      const [port] = await Promise.race([
        once(child, "message"),
        once(child, "exit").then(() => {
          throw Error("Local API failed");
        }),
      ]);
      if (!Number.isInteger(port)) throw Error("Unexpected port");
      await measure(port);
    } finally {
      if (child.connected) child.disconnect();
    }
  }
}

export function summarize(samples, elapsed) {
  const sorted = samples.map((s) => s.ms).sort((a, b) => a - b);
  const quantile = (p) => Math.ceil(sorted[Math.ceil(p * sorted.length) - 1]);
  const errors = samples.filter((s) => !s.ok).length;
  return {
    requests: samples.length,
    errors,
    rps: Math.round(((samples.length - errors) * 1000) / elapsed),
    p50: quantile(0.5),
    p95: quantile(0.95),
    p99: quantile(0.99),
    pass: errors === 0 && quantile(0.95) <= 500,
  };
}

async function measure(port) {
  const url = "http://127.0.0.1:" + port + "/v1/catalog/";
  async function read(path) {
    const r = await fetch(url + path, { redirect: "error", signal: AbortSignal.timeout(5000) });
    if (r.status !== 200) throw Error("Unexpected status " + r.status);
    return r.json();
  }
  const list = await read("temples?pageSize=50");
  if (list.items.length < 33) throw Error("Seed the isolated load database first");
  const locales = ["en", "hi", "ta", "te"];
  const terms = ["shiva", "ganesh", "krishna", "kashi", "ram", "devi", "mandir", "temple"];
  const paths = Array.from({ length: 36 }, (_, i) => [
    "temples?locale=" + locales[i % 4],
    "temples?page=2&locale=" + locales[i % 4],
    "temples?q=" + terms[i % terms.length],
    "temples/" + list.items[i % list.items.length].slug,
  ]).flat();
  const expected = [];
  for (const path of paths) expected.push(await read(path));
  if (list.items.length !== 36 || !expected[2].items.length || !expected[3].slug)
    throw Error("Invalid fixtures");
  process.stdout.write(
    JSON.stringify({
      temples: list.total,
      fixture: createHash("sha256").update(JSON.stringify(expected)).digest("hex"),
    }) + "\n",
  );
  async function request(i, due) {
    const k = i % paths.length;
    let ok = false;
    try {
      const data = await read(paths[k]);
      ok =
        k % 4 === 3
          ? data.slug === expected[k].slug
          : data.total === expected[k].total &&
            data.items.length === expected[k].items.length &&
            data.items[0]?.slug === expected[k].items[0]?.slug;
    } catch {
      ok = false;
    }
    return { k, ok, ms: performance.now() - due };
  }
  for (let i = 0; i < 40; i++) await request(i, performance.now());
  const sustained = process.argv[2] === "sustain";
  const levels =
    process.argv[2] === "ceiling"
      ? [400, 800, 1000, 1200, 1600]
      : sustained
        ? [400, 800]
        : [50, 100, 200, 400, 800];
  for (const users of levels) {
    const samples = [];
    const start = performance.now();
    await Promise.all(
      Array.from({ length: users }, async (_, id) => {
        for (let round = 0; round < (sustained ? 30 : 10); round++) {
          const due = start + 2000 * (round + id / users);
          if (performance.now() - due > 2000) {
            samples.push({
              k: (id + round) % paths.length,
              ok: false,
              skipped: true,
              ms: performance.now() - due,
            });
            continue;
          }
          await pause(Math.max(0, due - performance.now()));
          samples.push(await request(id + round, due));
        }
      }),
    );
    const result = summarize(samples, performance.now() - start);
    result.missed = samples.filter((s) => s.skipped).length;
    result.endpointP95 = Array.from(
      { length: 4 },
      (_, k) =>
        summarize(
          samples.filter((s) => s.k % 4 === k),
          performance.now() - start,
        ).p95,
    );
    process.stdout.write(JSON.stringify({ users, ...result }) + "\n");
    if (!result.pass) break;
  }
  await pause(2000);
  const start = performance.now();
  const burst = await Promise.all(Array.from({ length: 100 }, () => request(0, start)));
  process.stdout.write(JSON.stringify({ burst: 100, ...summarize(burst, performance.now() - start) }) + "\n");
}
