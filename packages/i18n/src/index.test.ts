import { describe, expect, it } from "vitest";
import { createTranslator, en } from "./index";

describe("translate", () => {
  const t = createTranslator("en");
  it("interpolates placeholders", () => {
    expect(t("signIn.codeSent", { email: "a@b.in" })).toBe(
      "We sent a code to a@b.in. It expires in 5 minutes.",
    );
  });
  it("keeps unknown placeholders visible instead of dropping them", () => {
    expect(t("members.expires")).toBe("Expires {date}");
  });
  it("has no empty messages", () => {
    for (const [k, v] of Object.entries(en)) expect(v.trim(), k).not.toBe("");
  });
});
