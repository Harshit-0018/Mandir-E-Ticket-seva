import { expect, it } from "vitest";
import { clientMessages, LOCALES } from "./index";

it("ships dashboard and saved route labels to the browser", () => {
  for (const locale of LOCALES) {
    const messages = clientMessages(locale);
    for (const key of [
      "yatra.title",
      "yatra.saved",
      "journey.route",
      "journey.remove",
      "journey.open",
    ] as const) {
      expect(messages[key]).toBeTruthy();
    }
  }
});
