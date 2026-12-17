import { toRgba, withAlpha } from "../clock/color";
import {
  ALIGNS,
  RANGES,
  THEME_IDS,
  THEMES,
  withColor,
  withTheme,
  type Colors,
  type Range,
  type Settings,
} from "../settings/model";

// Every row of the customiser, as data. The panel renders a row per control,
// and a TV remote drives every kind the same way: Up/Down moves between rows,
// Left/Right steps the value, Enter activates.

type Row = { id: string; label: string; visible?: (s: Settings) => boolean };

export type SliderControl = Row & {
  kind: "slider";
  range: Range;
  wrap?: boolean;
  format: (value: number) => string;
  get: (s: Settings) => number;
  set: (s: Settings, value: number) => Settings;
};

export type ChoiceOption = { value: string; label: string; swatch?: (s: Settings) => Colors };

export type ChoiceControl = Row & {
  kind: "choice";
  options: readonly ChoiceOption[];
  get: (s: Settings) => string;
  set: (s: Settings, value: string) => Settings;
};

export type ToggleControl = Row & {
  kind: "toggle";
  get: (s: Settings) => boolean;
  set: (s: Settings, value: boolean) => Settings;
};

export type ColorControl = Row & {
  kind: "color";
  field: keyof Colors;
  palette: (s: Settings) => readonly string[];
  matches: (candidate: string, current: string) => boolean;
};

export type ActionControl = Row & { kind: "action"; action: "share" };

export type Control = SliderControl | ChoiceControl | ToggleControl | ColorControl | ActionControl;

export type Section = { title: string; controls: readonly Control[] };

const percent = (value: number) => `${Math.round(value * 100)}%`;
const hour = (value: number) => `${String(value).padStart(2, "0")}:00`;

const themeOptions: ChoiceOption[] = THEME_IDS.map((id) =>
  id === "custom"
    ? { value: id, label: "Custom", swatch: (s) => s.colors }
    : { value: id, label: THEMES[id].label, swatch: () => THEMES[id].colors },
);

const LIT_PALETTE = ["#f5f3ef", "#ffffff", "#ffd59a", "#ff9a62", "#ff4f9a", "#a6f4d2", "#8fd0ff", "#1d1c1a"];
const BG_PALETTE = ["#000000", "#0e0e0f", "#0b1016", "#140f0a", "#08040b", "#03100b", "#ece8e1", "#ffffff"];
// Includes every preset's unlit opacity, so each preset has its swatch.
const DIM_ALPHAS = [0, 0.04, 0.06, 0.09, 0.12, 0.18, 0.25];

// Unlit letters are the lit color at low opacity. A lit color outside hex and
// rgb() would fade through color-mix, which settings refuse, so fade white.
function dimPalette(s: Settings): string[] {
  const base = toRgba(s.colors.lit) ? s.colors.lit : "#ffffff";
  return DIM_ALPHAS.map((a) => withAlpha(base, a));
}

export const SECTIONS: readonly Section[] = [
  {
    title: "Look",
    controls: [
      { id: "theme", kind: "choice", label: "Theme", options: themeOptions, get: (s) => s.theme, set: (s, v) => withTheme(s, THEME_IDS.find((id) => id === v) ?? s.theme) },
      { id: "lit", kind: "color", label: "Letters", field: "lit", palette: () => LIT_PALETTE, matches: sameColor },
      { id: "dim", kind: "color", label: "Unlit letters", field: "dim", palette: dimPalette, matches: sameOpacity },
      { id: "bg", kind: "color", label: "Background", field: "bg", palette: () => BG_PALETTE, matches: sameColor },
      { id: "glow", kind: "slider", label: "Glow", range: RANGES.glow, format: percent, get: (s) => s.glow, set: (s, v) => ({ ...s, glow: v }) },
    ],
  },
  {
    title: "Layout",
    controls: [
      { id: "scale", kind: "slider", label: "Size", range: RANGES.scale, format: percent, get: (s) => s.scale, set: (s, v) => ({ ...s, scale: v }) },
      {
        id: "align",
        kind: "choice",
        label: "Position",
        options: ALIGNS.map((a) => ({ value: a, label: a[0]!.toUpperCase() + a.slice(1) })),
        get: (s) => s.align,
        set: (s, v) => ({ ...s, align: ALIGNS.find((a) => a === v) ?? s.align }),
      },
      { id: "spacing", kind: "slider", label: "Spacing", range: RANGES.spacing, format: (v) => `${v.toFixed(2)} em`, get: (s) => s.spacing, set: (s, v) => ({ ...s, spacing: v }) },
      { id: "weight", kind: "slider", label: "Weight", range: RANGES.weight, format: String, get: (s) => s.weight, set: (s, v) => ({ ...s, weight: v }) },
    ],
  },
  {
    title: "Time",
    controls: [
      { id: "minuteDots", kind: "toggle", label: "Minute dots", get: (s) => s.minuteDots, set: (s, v) => ({ ...s, minuteDots: v }) },
      { id: "nightDim", kind: "toggle", label: "Night dim", get: (s) => s.nightDim.enabled, set: (s, v) => ({ ...s, nightDim: { ...s.nightDim, enabled: v } }) },
      ...nightRows(),
      { id: "burnInShift", kind: "toggle", label: "Burn-in shift", get: (s) => s.burnInShift, set: (s, v) => ({ ...s, burnInShift: v }) },
    ],
  },
  { title: "Share", controls: [{ id: "share", kind: "action", label: "Copy share link", action: "share" }] },
];

function nightRows(): SliderControl[] {
  const visible = (s: Settings) => s.nightDim.enabled;
  return [
    { id: "nightFrom", kind: "slider", label: "From", visible, wrap: true, range: RANGES.hour, format: hour, get: (s) => s.nightDim.from, set: (s, v) => ({ ...s, nightDim: { ...s.nightDim, from: v } }) },
    { id: "nightTo", kind: "slider", label: "Until", visible, wrap: true, range: RANGES.hour, format: hour, get: (s) => s.nightDim.to, set: (s, v) => ({ ...s, nightDim: { ...s.nightDim, to: v } }) },
    { id: "nightLevel", kind: "slider", label: "Brightness", visible, range: RANGES.level, format: percent, get: (s) => s.nightDim.level, set: (s, v) => ({ ...s, nightDim: { ...s.nightDim, level: v } }) },
  ];
}

export const CONTROLS: ReadonlyMap<string, Control> = new Map(
  SECTIONS.flatMap((section) => section.controls.map((control) => [control.id, control] as const)),
);

export type Direction = -1 | 1;

function snap(value: number, range: Range): number {
  return Number((Math.round((value - range.min) / range.step) * range.step + range.min).toFixed(4));
}

// The next grid point in `direction`, so an off-grid value moves to its
// neighbour rather than skipping past it.
function nextOnGrid(value: number, range: Range, direction: Direction): number {
  const position = (value - range.min) / range.step;
  const next = direction === 1 ? Math.floor(position + 1e-6) + 1 : Math.ceil(position - 1e-6) - 1;
  return Number((next * range.step + range.min).toFixed(4));
}

function clampIndex(index: number, length: number): number {
  return Math.min(length - 1, Math.max(0, index));
}

// Unlit swatches differ only in opacity, so a near hue at the same opacity
// counts: ember's white 6% is the 6% swatch of its warm white letters.
function sameOpacity(candidate: string, current: string): boolean {
  const a = toRgba(candidate);
  const b = toRgba(current);
  if (!a || !b) return sameColor(candidate, current);
  return Math.abs(a[3] - b[3]) < 0.005 && [0, 1, 2].every((i) => Math.abs(a[i]! - b[i]!) <= 24);
}

export function sameColor(a: string, b: string): boolean {
  return a.replace(/\s+/g, "").toLowerCase() === b.replace(/\s+/g, "").toLowerCase();
}

// Left/Right on a focused row.
export function stepControl(control: Control, s: Settings, direction: Direction): Settings {
  switch (control.kind) {
    case "slider": {
      const { min, max } = control.range;
      const next = nextOnGrid(control.get(s), control.range, direction);
      if (control.wrap) return control.set(s, next > max ? min : next < min ? max : next);
      return control.set(s, Math.min(max, Math.max(min, next)));
    }
    case "choice": {
      const index = control.options.findIndex((o) => o.value === control.get(s));
      return control.set(s, control.options[clampIndex(index + direction, control.options.length)]!.value);
    }
    case "toggle":
      return control.set(s, direction === 1);
    case "color": {
      const palette = control.palette(s);
      const index = palette.findIndex((c) => control.matches(c, s.colors[control.field]));
      const next = index < 0 ? (direction === 1 ? 0 : palette.length - 1) : clampIndex(index + direction, palette.length);
      return withColor(s, control.field, palette[next]!);
    }
    case "action":
      return s;
  }
}

// Enter on a focused row. Actions and the native color picker are the
// panel's job, so they leave settings unchanged here.
export function activateControl(control: Control, s: Settings): Settings {
  switch (control.kind) {
    case "toggle":
      return control.set(s, !control.get(s));
    case "choice": {
      const index = control.options.findIndex((o) => o.value === control.get(s));
      return control.set(s, control.options[(index + 1) % control.options.length]!.value);
    }
    default:
      return s;
  }
}

// A slider value from a pointer position along the track, 0..1.
export function sliderValueAt(control: SliderControl, fraction: number): number {
  const { min, max } = control.range;
  return Math.min(max, Math.max(min, snap(min + Math.min(1, Math.max(0, fraction)) * (max - min), control.range)));
}
