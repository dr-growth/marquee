import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, parseSettings, THEMES, withTheme, type Settings } from "../settings/model";
import { activateControl, CONTROLS, SECTIONS, sliderValueAt, stepControl, type Control, type Direction, type SliderControl } from "./controls";

const control = (id: string): Control => {
  const found = CONTROLS.get(id);
  if (!found) throw new Error(`no control ${id}`);
  return found;
};
const right = (id: string, s: Settings = DEFAULT_SETTINGS) => stepControl(control(id), s, 1);
const left = (id: string, s: Settings = DEFAULT_SETTINGS) => stepControl(control(id), s, -1);

describe("remote control stepping", () => {
  it("steps sliders by their step and stops at the ends", () => {
    expect(right("glow", { ...DEFAULT_SETTINGS, glow: 0.6 }).glow).toBe(0.65);
    expect(left("glow", { ...DEFAULT_SETTINGS, glow: 0 }).glow).toBe(0);
    expect(right("weight", { ...DEFAULT_SETTINGS, weight: 700 }).weight).toBe(800);
    expect(right("weight", { ...DEFAULT_SETTINGS, weight: 900 }).weight).toBe(900);
  });

  it("moves an off-grid value to its neighbour, not past it", () => {
    expect(right("scale", { ...DEFAULT_SETTINGS, scale: 0.437 }).scale).toBe(0.44);
    expect(left("scale", { ...DEFAULT_SETTINGS, scale: 0.437 }).scale).toBe(0.43);
    expect(right("weight", { ...DEFAULT_SETTINGS, weight: 650 }).weight).toBe(700);
  });

  it("wraps the night hours around midnight", () => {
    const late = { ...DEFAULT_SETTINGS, nightDim: { ...DEFAULT_SETTINGS.nightDim, from: 23, to: 0 } };
    expect(right("nightFrom", late).nightDim.from).toBe(0);
    expect(left("nightTo", late).nightDim.to).toBe(23);
  });

  it("walks choices in order and stops at the last one", () => {
    expect(right("align").align).toBe("right");
    expect(right("align", { ...DEFAULT_SETTINGS, align: "right" }).align).toBe("right");
    expect(left("align").align).toBe("left");
  });

  it("applies a preset's colors when the theme changes", () => {
    const s = right("theme");
    expect(s.theme).toBe("paper");
    expect(s.colors).toEqual(THEMES.paper.colors);
  });

  it("turns toggles on with Right and off with Left", () => {
    expect(right("burnInShift").burnInShift).toBe(true);
    expect(left("burnInShift", { ...DEFAULT_SETTINGS, burnInShift: true }).burnInShift).toBe(false);
  });

  it("walks the color palette and switches to a custom theme", () => {
    const s = right("lit");
    expect(s.theme).toBe("custom");
    expect(s.colors.lit).toBe("#ffffff");
    expect(s.colors.bg).toBe(DEFAULT_SETTINGS.colors.bg);
  });

  it("starts an unknown color at the palette's edge", () => {
    const odd = { ...DEFAULT_SETTINGS, theme: "custom" as const, colors: { ...DEFAULT_SETTINGS.colors, bg: "#123456" } };
    expect(right("bg", odd).colors.bg).toBe("#000000");
    expect(left("bg", odd).colors.bg).toBe("#ffffff");
  });

  it("marks exactly one unlit swatch for every preset", () => {
    const dim = control("dim");
    if (dim.kind !== "color") throw new Error("dim is not a color control");
    for (const id of Object.keys(THEMES) as (keyof typeof THEMES)[]) {
      const s = withTheme(DEFAULT_SETTINGS, id);
      const marked = dim.palette(s).filter((c) => dim.matches(c, s.colors.dim));
      expect(marked, id).toHaveLength(1);
    }
  });

  it("steps the unlit opacity from a preset to the next swatch", () => {
    const s = right("dim");
    expect(s.colors.dim).toBe("rgba(245,243,239,0.09)");
  });

  it("flips toggles and cycles choices on Enter", () => {
    expect(activateControl(control("nightDim"), DEFAULT_SETTINGS).nightDim.enabled).toBe(true);
    expect(activateControl(control("align"), { ...DEFAULT_SETTINGS, align: "right" }).align).toBe("left");
  });

  it("maps a touch along the track onto the range", () => {
    const weight = control("weight") as SliderControl;
    expect(sliderValueAt(weight, 0)).toBe(300);
    expect(sliderValueAt(weight, 0.5)).toBe(600);
    expect(sliderValueAt(weight, 1.4)).toBe(900);
  });

  it("shows the night hours only while night dim is on", () => {
    const from = control("nightFrom");
    expect(from.visible?.(DEFAULT_SETTINGS)).toBe(false);
    expect(from.visible?.(activateControl(control("nightDim"), DEFAULT_SETTINGS))).toBe(true);
  });

  it("never produces settings the parse boundary would change", () => {
    const starts: Settings[] = [
      DEFAULT_SETTINGS,
      parseSettings({ glow: 1, scale: 1, spacing: 0.6, weight: 900, align: "right", nightDim: { enabled: true, from: 23, to: 0, level: 1 } }),
      parseSettings({ glow: 0, scale: 0.3, spacing: 0, weight: 300, align: "left", nightDim: { enabled: true, from: 0, to: 23, level: 0.1 } }),
      parseSettings({ theme: "custom", colors: { lit: "oklch(0.8 0.1 200)", dim: "#222", bg: "hsl(0 0% 5%)" } }),
    ];
    const ids = SECTIONS.flatMap((section) => section.controls.map((c) => c.id));
    for (const start of starts) {
      for (const id of ids) {
        for (const direction of [-1, 1] as Direction[]) {
          let s = start;
          for (let i = 0; i < 25; i++) s = stepControl(control(id), s, direction);
          expect(parseSettings(s), `${id} ${direction}`).toEqual(s);
        }
      }
    }
  });
});
