import { test } from "node:test";
import assert from "node:assert/strict";
import { targets, probe } from "./monitor.mjs";
import { notify } from "./founder-alert.mjs";
const run = (target, fn) => probe(target, fn, async () => {});
test("rejects generic success pages, wrong language and failed dependencies", async () => {
  for (const t of targets)
    assert.notEqual((await run(t, async () => new Response("maintenance"))).result, "OK");
  assert.equal(targets[1][2]('<html lang="en"><title>मंदिर दर्शन सेवा</title></html>'), false);
  for (const key of ["database", "cache", "postgis"]) {
    const data = { status: "ready", checks: { database: "up", cache: "up", postgis: "up" } };
    assert.ok(targets[4][2](JSON.stringify(data)));
    data.checks[key] = "down";
    assert.equal(targets[4][2](JSON.stringify(data)), false);
  }
});
test("recovers on retry and fails bounded outages", async () => {
  let count = 0;
  const r = await run(targets[3], async () => {
    if (++count === 1) throw Error("timeout");
    return Response.json({ service: "mds-api", status: "ok" });
  });
  assert.equal(r.result, "OK");
  assert.equal(r.attempt, 2);
  const down = await run(targets[3], async () => new Response("", { status: 503 }));
  assert.equal(down.result, "HTTP 503");
  assert.equal(down.attempt, 3);
});
const env = {
  MONITOR_BREVO_KEY: "fake",
  MONITOR_FROM: "sender@example.invalid",
  MONITOR_TO: "owner@example.invalid",
  STATE: "failure",
};
function simulate(states, accepted = true) {
  const sent = [];
  async function request(url, opts) {
    if (url.includes("/workflows/")) return Response.json({ workflow_runs: states.map((_, id) => ({ id })) });
    if (url.endsWith("/jobs")) {
      const [check, mail = "success"] = states[Number(url.split("/").at(-2))];
      return Response.json({
        jobs: [
          {
            name: "Production checks",
            steps: [
              { name: "Check service health", conclusion: check },
              { name: "Founder notification", conclusion: mail },
            ],
          },
        ],
      });
    }
    assert.equal(url, "https://api.brevo.com/v3/smtp/email");
    sent.push(JSON.parse(opts.body).subject);
    return new Response("", { status: accepted ? 201 : 400 });
  }
  return { request, sent };
}
test("alerts once per outage and on recovery", async () => {
  for (const [state, prior, expected] of [
    ["failure", "success", "failed"],
    ["success", "failure", "recovered"],
    ["failure", "failure", null],
    ["success", "success", null],
  ]) {
    const { request, sent } = simulate([[prior]]);
    await notify({ ...env, STATE: state }, request);
    assert.equal(sent.length, expected ? 1 : 0);
    if (expected) assert.ok(sent[0].endsWith(expected));
  }
});
test("requires explicit setup and retries a rejected notification", async () => {
  const { request, sent } = simulate([["failure", "failure"], ["success"]]);
  await notify({}, request);
  assert.equal(sent.length, 0);
  await assert.rejects(notify({ ...env, MONITOR_TO: "" }, request));
  await assert.rejects(notify(env, simulate([], false).request));
  await notify(env, request);
  assert.equal(sent.length, 1);
});
