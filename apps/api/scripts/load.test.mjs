import assert from "node:assert/strict";
import test from "node:test";
import { summarize } from "./load.mjs";
test("nearest rank latency includes slow responses and any error fails the stage", () => {
  const samples = Array.from({ length: 100 }, (_, i) => ({ ms: (i + 1) * 5, ok: true }));
  assert.deepEqual(summarize(samples, 2000), {
    requests: 100,
    errors: 0,
    rps: 50,
    p50: 250,
    p95: 475,
    p99: 495,
    pass: true,
  });
  samples[0].ok = false;
  assert.equal(summarize(samples, 2000).pass, false);
  assert.equal(summarize([{ ok: true, ms: 501 }], 1000).pass, false);
});
