import { describe, expect, it } from "vitest";
import { z } from "zod";
import { deriveDataClass, provenanced } from "./provenance.js";

describe("deriveDataClass (taint propagation)", () => {
  it("keeps the nominal class when no input is simulated", () => {
    expect(deriveDataClass("ESTIMATED", ["OBSERVED", "HISTORICAL"])).toBe("ESTIMATED");
  });

  it("forces SIMULATED when any input is simulated", () => {
    expect(deriveDataClass("ESTIMATED", ["OBSERVED", "SIMULATED"])).toBe("SIMULATED");
    expect(deriveDataClass("FORECAST", ["SIMULATED"])).toBe("SIMULATED");
  });
});

describe("provenanced schema", () => {
  const schema = provenanced(z.enum(["LOW", "HIGH"]));
  const base = { value: "LOW", asOf: "2026-11-28T10:00:00Z", sourceIds: ["src_1"], stale: false };

  it("accepts an observed value without confidence", () => {
    expect(schema.safeParse({ ...base, dataClass: "OBSERVED" }).success).toBe(true);
  });

  it("rejects an estimated value without confidence", () => {
    const r = schema.safeParse({ ...base, dataClass: "ESTIMATED" });
    expect(r.success).toBe(false);
  });

  it("rejects values without any source", () => {
    const r = schema.safeParse({ ...base, dataClass: "OBSERVED", sourceIds: [] });
    expect(r.success).toBe(false);
  });

  it("rejects confidence outside 0..1", () => {
    const r = schema.safeParse({ ...base, dataClass: "SIMULATED", confidence: 1.5 });
    expect(r.success).toBe(false);
  });
});
