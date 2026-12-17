import { describe, expect, it } from "vitest";
import { ALIGNS, DEFAULT_SETTINGS, RANGES } from "../settings/model";
import { glowShadow, toHex, withAlpha } from "./color";
import { COLS, computeLayout, FONT, fitTransform, ROWS } from "./layout";

const SCREENS = {
  phone: [390, 844],
  ipad: [1024, 1366],
  tv: [1920, 1080],
  laptop: [1512, 982],
  ultrawide: [5120, 1440],
} as const;

const EXTREMES = [RANGES.scale.min, DEFAULT_SETTINGS.scale, RANGES.scale.max].flatMap((scale) =>
  [RANGES.spacing.min, DEFAULT_SETTINGS.spacing, RANGES.spacing.max].flatMap((spacing) =>
    ALIGNS.map((align) => ({ scale, spacing, align })),
  ),
);

describe("layout", () => {
  it.each(Object.entries(SCREENS))("keeps the board on screen and every letter inside its cell on %s", (_name, [w, h]) => {
    for (const settings of EXTREMES) {
      const l = computeLayout(w, h, settings);
      expect(l.x).toBeGreaterThanOrEqual(0);
      expect(l.y).toBeGreaterThanOrEqual(0);
      expect(l.x + l.edge).toBeLessThanOrEqual(w);
      expect(l.y + l.edge).toBeLessThanOrEqual(h);
      expect(l.fontSize * FONT.advance).toBeLessThanOrEqual(l.cellW);
      expect(l.fontSize * FONT.line).toBeLessThanOrEqual(l.cellH);
      expect(l.inset * 2 + l.cellW * COLS).toBeCloseTo(l.edge);
      expect(l.inset * 2 + l.cellH * ROWS).toBeCloseTo(l.edge);
    }
  });

  it("sizes the board as a fraction of the short side", () => {
    expect(computeLayout(5120, 1440, { ...DEFAULT_SETTINGS, scale: 0.5 }).edge).toBe(720);
    expect(computeLayout(390, 844, { ...DEFAULT_SETTINGS, scale: 0.5 }).edge).toBe(195);
  });

  it("sizes letters from the board, not the viewport", () => {
    const square = computeLayout(1000, 1000, DEFAULT_SETTINGS);
    const wide = computeLayout(4000, 1000, DEFAULT_SETTINGS);
    expect(wide.fontSize).toBe(square.fontSize);
  });

  it("shrinks letters as spacing grows, so the gap between letters widens", () => {
    const gap = (spacing: number) => {
      const l = computeLayout(1920, 1080, { ...DEFAULT_SETTINGS, spacing });
      return { font: l.fontSize, gap: l.cellW - l.fontSize * FONT.advance };
    };
    const tight = gap(0);
    const airy = gap(0.6);
    expect(airy.font).toBeLessThan(tight.font);
    expect(airy.gap).toBeGreaterThan(tight.gap);
    expect(tight.gap).toBeGreaterThan(0);
  });

  it("aligns left and right with the same margin as top and bottom", () => {
    const settings = { ...DEFAULT_SETTINGS, scale: 0.8 };
    const left = computeLayout(5120, 1440, { ...settings, align: "left" });
    const center = computeLayout(5120, 1440, { ...settings, align: "center" });
    const right = computeLayout(5120, 1440, { ...settings, align: "right" });
    expect(left.x).toBe(left.y);
    expect(5120 - (right.x + right.edge)).toBe(right.y);
    expect(center.x).toBe((5120 - center.edge) / 2);
  });

  it("ignores alignment on a portrait screen, where there is no spare width", () => {
    const xs = ALIGNS.map((align) => computeLayout(390, 844, { ...DEFAULT_SETTINGS, align }).x);
    expect(new Set(xs).size).toBe(1);
  });

  it("fits the board into the part of the screen a panel leaves visible", () => {
    const full = computeLayout(1920, 1080, DEFAULT_SETTINGS);
    const region = { x: 0, y: 0, w: 1400, h: 1080 };
    const t = fitTransform(full, region, DEFAULT_SETTINGS);
    const right = full.x + t.x + full.edge * t.k;
    expect(full.x + t.x).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(region.w);
    expect(Math.abs((full.x + t.x + right) / 2 - region.w / 2)).toBeLessThanOrEqual(1);
    expect(fitTransform(full, { x: 0, y: 0, w: 1920, h: 1080 }, DEFAULT_SETTINGS)).toEqual({ x: 0, y: 0, k: 1 });
  });
});

describe("colors", () => {
  it("fades hex and rgb colors to plain rgba", () => {
    expect(withAlpha("#f5f3ef", 0.5)).toBe("rgba(245,243,239,0.5)");
    expect(withAlpha("#fff", 0.25)).toBe("rgba(255,255,255,0.25)");
    expect(withAlpha("#ffffff80", 0.5)).toBe("rgba(255,255,255,0.251)");
    expect(withAlpha("rgba(255,255,255,0.06)", 0.5)).toBe("rgba(255,255,255,0.03)");
    expect(withAlpha("rgb(100% 0% 0% / 50%)", 1)).toBe("rgba(255,0,0,0.5)");
  });

  it("falls back to color-mix for other CSS colors", () => {
    expect(withAlpha("oklch(0.7 0.1 200)", 0.5)).toBe("color-mix(in srgb, oklch(0.7 0.1 200) 50%, transparent)");
  });

  it("gives the color picker a hex value", () => {
    expect(toHex("#abc")).toBe("#aabbcc");
    expect(toHex("rgba(255,79,154,0.09)")).toBe("#ff4f9a");
    expect(toHex("hsl(30deg 50% 50%)")).toBeUndefined();
  });

  it("turns glow off at zero and reproduces the ember halo at 0.6", () => {
    expect(glowShadow("#f5f3ef", 0)).toBe("none");
    expect(glowShadow("#f5f3ef", 0.6)).toBe(
      "0 0 0.06em rgba(245,243,239,0.84), 0 0 0.21em rgba(245,243,239,0.552), 0 0 0.48em rgba(245,243,239,0.3), 0 0 0.96em rgba(245,243,239,0.18)",
    );
  });
});
