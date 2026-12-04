import { describe, expect, it } from "vitest";
import commonsLoader, { commonsWidth } from "./image-loader";

const thumb =
  "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Tirumala_090615.jpg/1280px-Tirumala_090615.jpg";

describe("Commons image loader", () => {
  it("asks Commons for the smallest standard width that covers the request", () => {
    expect(commonsWidth(256)).toBe(330);
    expect(commonsWidth(640)).toBe(960);
    expect(commonsWidth(3840)).toBe(1280);
    expect(commonsLoader({ src: thumb, width: 640 })).toBe(
      "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Tirumala_090615.jpg/960px-Tirumala_090615.jpg",
    );
  });

  it("keys on the file name even when it contains encoded commas and brackets", () => {
    const src =
      "https://upload.wikimedia.org/wikipedia/commons/thumb/7/75/Mahakaleshwar_Temple%2C_Ujjain.jpg/1280px-Mahakaleshwar_Temple%2C_Ujjain.jpg";
    expect(commonsLoader({ src, width: 384 })).toBe(src.replace("1280px-", "500px-"));
  });

  it("serves small originals unchanged", () => {
    const src = "https://upload.wikimedia.org/wikipedia/commons/f/ff/Kashi_Vishwanath.jpg";
    expect(commonsLoader({ src, width: 1080 })).toBe(src);
  });
});
