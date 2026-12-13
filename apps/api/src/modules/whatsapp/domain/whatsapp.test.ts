import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { metaSignatureValid } from "../application/graph.client.js";
import { clip, detectLocale, wa } from "./messages.js";

describe("WhatsApp helpers (ADR-048)", () => {
  it("checks Meta's signature over the exact bytes", () => {
    const raw = Buffer.from('{"a":1}');
    const good = `sha256=${createHmac("sha256", "s3cret").update(raw).digest("hex")}`;
    expect(metaSignatureValid(raw, good, "s3cret")).toBe(true);
    expect(metaSignatureValid(Buffer.from('{"a":2}'), good, "s3cret")).toBe(false);
    expect(metaSignatureValid(raw, good, "other")).toBe(false);
    expect(metaSignatureValid(raw, undefined, "s3cret")).toBe(false);
    expect(metaSignatureValid(raw, "sha256=abc", "s3cret")).toBe(false);
  });

  it("follows the script the person writes in", () => {
    expect(detectLocale("सोमनाथ कब खुलता है", "en")).toBe("hi");
    expect(detectLocale("மீனாட்சி நேரம்", "en")).toBe("ta");
    expect(detectLocale("timings please", "hi")).toBe("hi");
    expect(detectLocale("English", "ta")).toBe("en");
    expect(detectLocale("తిరుమల సమయాలు", "en")).toBe("te");
    expect(detectLocale("Telugu", "hi")).toBe("te");
  });

  it("fills placeholders and keeps WhatsApp's length limits", () => {
    expect(wa("en", "linkCodeSent", { email: "a@b.in" })).toContain("a@b.in");
    expect(clip("x".repeat(30), 24)).toHaveLength(24);
  });
});
