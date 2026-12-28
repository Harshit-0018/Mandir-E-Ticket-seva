import { expect, it } from "vitest";
import { maskAccountEmail } from "./identity.js";
it("masks account identifiers without displaying invalid addresses", () => {
  expect(maskAccountEmail("visitor@example.invalid")).toBe("v•••@e•••");
  expect(maskAccountEmail("")).toBe("");
  expect(maskAccountEmail("unexpected")).toBe("•••");
});
