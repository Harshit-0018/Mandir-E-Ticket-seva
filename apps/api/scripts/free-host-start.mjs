// Start command for free hosting (ADR-038), run from apps/api after `pnpm build`:
//   1. apply database migrations (fast, idempotent);
//   2. start the API with its background worker;
//   3. once per deployed commit, load the admin account and the temples (idempotent CLIs), in the
//      background so the first request is not delayed. A key in the cache remembers which commit was loaded.
import { spawn, spawnSync } from "node:child_process";
import { lookup } from "node:dns/promises";
import net from "node:net";
import tls from "node:tls";
import { Redis } from "ioredis";

// Render provides its commit; use it unless set explicitly. AUTH_BASE_URL is deliberately NOT taken from
// Render's own address: browsers sign in through the website's /backend (ADR-038), so the API defaults to
// WEB_URL/backend, which is also the Google redirect address (ADR-045).
if (!process.env.APP_VERSION && process.env.RENDER_GIT_COMMIT)
  process.env.APP_VERSION = process.env.RENDER_GIT_COMMIT.slice(0, 12);

// Same clean-up as the API's env parsing (normalizeRedisUrl): a pasted `redis-cli --tls -u <url>` works.
{
  const raw = process.env.REDIS_URL ?? "";
  const urls = raw.trim().match(/rediss?:\/\/[^\s'"]+/g);
  if (urls?.length) {
    let url = urls[urls.length - 1];
    if (url.startsWith("redis://") && (/--tls\b/.test(raw) || /\.upstash\.io(:\d+)?(\/|$)/.test(url)))
      url = `rediss://${url.slice("redis://".length)}`;
    process.env.REDIS_URL = url;
  }
}

const node = process.execPath;
const run = (args) => spawnSync(node, args, { stdio: "inherit", env: process.env }).status === 0;

if (!run(["dist/db/migrate.main.js"])) process.exit(1);

const server = spawn(node, ["dist/main.js"], { stdio: "inherit", env: process.env });
server.on("exit", (code) => process.exit(code ?? 1));
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => server.kill(sig));

const commit = process.env.RENDER_GIT_COMMIT ?? process.env.APP_VERSION ?? "local";
const admin = process.env.ADMIN_EMAIL;
const redis = new Redis(process.env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 2,
  connectTimeout: 10_000,
  family: 4, // free hosts have no outbound IPv6
});
try {
  await redis.connect();
  const key = `mds:seeded:${commit}`;
  if ((await redis.set(key, new Date().toISOString(), "EX", 60 * 60 * 24 * 365, "NX")) === "OK") {
    const steps = [
      ...(admin ? [["dist/cli/bootstrap-admin.main.js", admin]] : []),
      ["dist/cli/seed-temples.main.js"],
      ["dist/cli/seed-festivals.main.js"],
      ["dist/cli/seed-demo.main.js"],
      ...(admin ? [["dist/cli/demo-access.main.js", admin]] : []),
    ];
    const ok = steps.every((args) => run(args));
    if (!ok) await redis.del(key); // try again on the next start
    console.log(ok ? `Content loaded for ${commit}` : "Content loading failed; will retry on next start");
  }
} catch (err) {
  console.error("Could not check or load content:", err instanceof Error ? err.message : err);
  await diagnoseCache();
} finally {
  redis.disconnect();
}

/** Explains why the cache cannot be reached, step by step, without printing the password. */
async function diagnoseCache() {
  let url;
  try {
    url = new URL(process.env.REDIS_URL ?? "");
  } catch {
    console.error("[cache check] REDIS_URL is not a valid address.");
    return;
  }
  const host = url.hostname;
  const port = Number(url.port || 6379);
  console.error(
    `[cache check] scheme=${url.protocol} host=${host} port=${port} user=${url.username || "-"} password=${url.password ? `set (${url.password.length} chars)` : "MISSING"}`,
  );
  try {
    const addrs = await lookup(host, { all: true });
    console.error(`[cache check] DNS: ${addrs.map((a) => `${a.address} (IPv${a.family})`).join(", ")}`);
  } catch (e) {
    console.error(`[cache check] DNS failed: ${e.message}`);
    return;
  }
  const attempt = (label, open) =>
    new Promise((resolve) => {
      const started = Date.now();
      const sock = open();
      const done = (msg) => {
        console.error(`[cache check] ${label}: ${msg} after ${Date.now() - started} ms`);
        sock.destroy();
        resolve();
      };
      sock.setTimeout(8000, () => done("TIMED OUT"));
      sock.once("error", (e) => done(`error ${e.code ?? e.message}`));
      sock.once(label.startsWith("TLS") ? "secureConnect" : "connect", () => done("OK"));
    });
  await attempt(`TCP ${port}`, () => net.connect({ host, port, family: 4 }));
  await attempt(`TLS ${port}`, () => tls.connect({ host, port, family: 4, servername: host }));
  await attempt("TCP 443", () => net.connect({ host, port: 443, family: 4 }));
}
