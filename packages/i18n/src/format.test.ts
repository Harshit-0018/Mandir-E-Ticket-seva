import { describe, expect, it } from "vitest";
import { formatRupees } from "./format";

describe("formatRupees (ADR-047)", () => {
  it("formats paise as rupees with Indian grouping", () => {
    expect(formatRupees(30000)).toBe("₹300");
    expect(formatRupees(9950)).toBe("₹99.50");
    expect(formatRupees(12_345_600)).toBe("₹1,23,456");
  });
});
