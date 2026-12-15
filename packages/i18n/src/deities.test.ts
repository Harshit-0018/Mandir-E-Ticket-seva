import { describe, expect, it } from "vitest";
import { deityName } from "./deities";

describe("deityName", () => {
  it("translates known deities and keeps English and unknown names", () => {
    expect(deityName("Shiva", "hi")).toBe("शिव");
    expect(deityName("Murugan", "ta")).toBe("முருகன்");
    expect(deityName("Venkateswara", "te")).toBe("వేంకటేశ్వరుడు");
    expect(deityName("Shiva", "en")).toBe("Shiva");
    expect(deityName("Someone New", "hi")).toBe("Someone New");
  });
});
