import { expect, it, vi } from "vitest";
import { faces, loadLanguageFonts } from "./language-fonts";
const loadAsync = vi.hoisted(() => vi.fn());
vi.mock("expo-font", () => ({ loadAsync }));
it("loads only selected typefaces and keeps all languages available offline", async () => {
  expect(Object.values(faces).map((x) => Object.keys(x).length)).toEqual([7, 7, 3, 0]);
  expect(Object.keys(faces.en).every((k) => /^(Newsreader|DMSans)/.test(k))).toBe(true);
  expect(Object.keys(faces.hi).every((k) => /^(Hind|NotoSerifDevanagari)/.test(k))).toBe(true);
  expect(Object.keys(faces.ta).every((k) => k.startsWith("NotoSerifTamil"))).toBe(true);
  await Promise.all([loadLanguageFonts("en"), loadLanguageFonts("en")]);
  expect(loadAsync).toHaveBeenCalledOnce();
  loadAsync.mockRejectedValueOnce(new Error("failed"));
  expect(await loadLanguageFonts("hi")).toBe(false);
  expect(await loadLanguageFonts("hi")).toBe(true);
});
