import { describe, expect, it } from "vitest";
import { createTranslator, en, hi, isLocale, type MessageKey, ta, te, WEBSITE_PREFIXES } from "./index";

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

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
    for (const [k, v] of Object.entries(hi)) expect(v.trim(), k).not.toBe("");
  });
  it("translates to Hindi and falls back to English for console-only keys", () => {
    const th = createTranslator("hi");
    expect(th("bookings.people", { count: 3 })).toBe("3 लोग");
    expect(th("members.expires")).toBe(en["members.expires"]);
  });
  it("recognises supported locales only", () => {
    expect(isLocale("hi")).toBe(true);
    expect(isLocale("fr")).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });
});

describe("Hindi catalogue", () => {
  it("only contains keys that exist in English, with the same placeholders", () => {
    for (const [k, v] of Object.entries(hi)) {
      expect(k in en, `unknown key ${k}`).toBe(true);
      expect(placeholders(v), k).toEqual(placeholders(en[k as MessageKey]));
    }
  });
  it("covers every message shown on the website", () => {
    const missing = Object.keys(en).filter(
      (k) => WEBSITE_PREFIXES.some((p) => k.startsWith(p)) && !(k in hi),
    );
    expect(missing).toEqual([]);
  });
});

describe("Tamil catalogue", () => {
  it("only contains keys that exist in English, with the same placeholders", () => {
    for (const [k, v] of Object.entries(ta)) {
      expect(k in en, `unknown key ${k}`).toBe(true);
      expect(placeholders(v), k).toEqual(placeholders(en[k as MessageKey]));
      expect(v.trim(), k).not.toBe("");
    }
  });
  it("covers every message shown on the website and app", () => {
    const missing = Object.keys(en).filter(
      (k) => WEBSITE_PREFIXES.some((p) => k.startsWith(p)) && !(k in ta),
    );
    expect(missing).toEqual([]);
  });
  it("translates to Tamil", () => {
    expect(createTranslator("ta")("bookings.people", { count: 3 })).toBe("3 பேர்");
    expect(isLocale("ta")).toBe(true);
  });
});

describe("Telugu catalogue", () => {
  it("only contains keys that exist in English, with the same placeholders", () => {
    for (const [k, v] of Object.entries(te)) {
      expect(k in en, `unknown key ${k}`).toBe(true);
      expect(placeholders(v), k).toEqual(placeholders(en[k as MessageKey]));
      expect(v.trim(), k).not.toBe("");
    }
  });
  it("covers every message shown on the website and app", () => {
    const missing = Object.keys(en).filter(
      (k) => WEBSITE_PREFIXES.some((p) => k.startsWith(p)) && !(k in te),
    );
    expect(missing).toEqual([]);
  });
  it("translates to Telugu", () => {
    expect(createTranslator("te")("bookings.people", { count: 3 })).toBe("3 మంది");
    expect(isLocale("te")).toBe(true);
  });
});
