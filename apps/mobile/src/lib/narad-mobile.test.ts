import { expect, it } from "vitest";
import { templeChoices, sourceLink } from "./narad-mobile";

const rows = [
  { slug: "kashi", name: "काशी", city: "वाराणसी", deities: ["Shiva"] },
  { slug: "pune", name: "Ganesh Mandir", city: "Pune", deities: ["Ganesh"] },
];
it("prioritises saved choices without changing the directory", () => {
  expect(templeChoices(rows, ["pune", "missing"], "").map((t) => t.slug)).toEqual(["pune", "kashi"]);
  expect(rows[0]?.slug).toBe("kashi");
});
it("filters by local name, city, slug and deity even when another temple is saved", () => {
  for (const term of ["वाराणसी", "काशी", " KASHI ", "shiva"])
    expect(templeChoices(rows, ["pune"], term)).toEqual([rows[0]]);
  expect(templeChoices(rows, [], "unlisted")).toEqual([]);
});
it("only opens secure source URLs without credentials", () => {
  expect(sourceLink("https://example.org/a?b=2")).toBe("https://example.org/a?b=2");
  for (const value of [
    null,
    "http://example.org",
    "https://",
    "javascript:void(0)",
    "file:///path",
    "https://user@example.org",
  ])
    expect(sourceLink(value)).toBeNull();
});
