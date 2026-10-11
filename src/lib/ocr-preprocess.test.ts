import { describe, expect, it } from "vitest";
import { preprocessForOcr } from "./ocr-preprocess";

const px = (r: number, g: number, b: number) => [r, g, b, 255];
const image = (pixels: number[][]) => new Uint8ClampedArray(pixels.flat());
const grey = (out: Uint8ClampedArray, i: number) => out[i * 4];

describe("preprocessForOcr", () => {
  it("makes red text dark against a light background (plain grayscale would not)", () => {
    const red = px(200, 30, 30);
    const paper = px(235, 240, 245);
    const out = preprocessForOcr(image([red, paper, paper, paper]), 4, 1);
    expect(grey(out, 0)).toBeLessThan(40);
    expect(grey(out, 1)).toBeGreaterThan(215);
  });

  it("makes white text on a red banner stand out from the banner", () => {
    const banner = px(190, 20, 25);
    const white = px(250, 250, 250);
    const out = preprocessForOcr(image([banner, banner, white, white]), 4, 1);
    expect(grey(out, 2) - grey(out, 0)).toBeGreaterThan(180);
  });

  it("stretches a washed-out, low-contrast photo to the full range", () => {
    const dim = px(120, 120, 120);
    const bright = px(160, 160, 160);
    const out = preprocessForOcr(image([dim, bright, dim, bright]), 4, 1);
    expect(Math.min(...[0, 1, 2, 3].map((i) => grey(out, i)))).toBe(0);
    expect(Math.max(...[0, 1, 2, 3].map((i) => grey(out, i)))).toBe(255);
  });

  it("handles a flat image without dividing by zero and returns opaque grey RGBA", () => {
    const flat = preprocessForOcr(image([px(100, 100, 100), px(100, 100, 100)]), 2, 1);
    expect(flat).toHaveLength(8);
    expect(flat[3]).toBe(255);
    expect(Number.isNaN(flat[0])).toBe(false);
    expect(flat[0]).toBe(flat[1]);
  });
});
