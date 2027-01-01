import { expect, it } from "vitest";
import { preflightFailure } from "./hosted.js";
it("identifies resource errors without disclosing database details", () => {
  const failure = { code: "53000", message: "private detail" };
  for (const error of [failure, { cause: failure }]) {
    expect(preflightFailure(error)).toContain("53000");
    expect(preflightFailure(error)).not.toContain(failure.message);
  }
  expect(preflightFailure(new Error("private detail"))).toMatch(
    /^Database preflight failed\. Check connectivity/,
  );
});
