// Settings v1, as docs/CONTRACT.md defines them. parseSettings is the only
// boundary: everything else in the page trusts the Settings type.

export const THEME_IDS = ["ember", "paper", "mono", "neon", "mint", "custom"] as const;
export type ThemeId = (typeof THEME_IDS)[number];
export type PresetId = Exclude<ThemeId, "custom">;

export const ALIGNS = ["left", "center", "right"] as const;
export type Align = (typeof ALIGNS)[number];

export type Colors = { lit: string; dim: string; bg: string };
export type NightDim = { enabled: boolean; from: number; to: number; level: number };

export type Settings = {
  v: 1;
  theme: ThemeId;
  colors: Colors;
  glow: number;
  scale: number;
  align: Align;
  spacing: number;
  weight: number;
  minuteDots: boolean;
  nightDim: NightDim;
  burnInShift: boolean;
};

// A preset owns its colors. `glow` is the preset's suggestion, applied when the
// user picks the preset in the panel; parsing never touches glow by theme.
export type Theme = { label: string; colors: Colors; glow: number };

export const THEMES: Record<PresetId, Theme> = {
  ember: { label: "Ember", glow: 0.6, colors: { lit: "#f5f3ef", dim: "rgba(255,255,255,0.06)", bg: "#000000" } },
  paper: { label: "Paper", glow: 0, colors: { lit: "#1d1c1a", dim: "rgba(29,28,26,0.12)", bg: "#ece8e1" } },
  mono: { label: "Mono", glow: 0.25, colors: { lit: "#e8e8e8", dim: "rgba(255,255,255,0.09)", bg: "#0e0e0f" } },
  neon: { label: "Neon", glow: 1, colors: { lit: "#ff4f9a", dim: "rgba(255,79,154,0.09)", bg: "#08040b" } },
  mint: { label: "Mint", glow: 0.5, colors: { lit: "#a6f4d2", dim: "rgba(166,244,210,0.06)", bg: "#03100b" } },
};

export type Range = { min: number; max: number; step: number };

// Numeric bounds, shared by parseSettings and the panel's controls.
export const RANGES = {
  glow: { min: 0, max: 1, step: 0.05 },
  scale: { min: 0.3, max: 1, step: 0.01 },
  spacing: { min: 0, max: 0.6, step: 0.02 },
  weight: { min: 300, max: 900, step: 100 },
  hour: { min: 0, max: 23, step: 1 },
  level: { min: 0.1, max: 1, step: 0.05 },
} as const satisfies Record<string, Range>;

export const DEFAULT_SETTINGS: Settings = {
  v: 1,
  theme: "ember",
  colors: THEMES.ember.colors,
  glow: THEMES.ember.glow,
  scale: 0.86,
  align: "center",
  spacing: 0.25,
  weight: 700,
  minuteDots: true,
  nightDim: { enabled: false, from: 22, to: 7, level: 0.35 },
  burnInShift: false,
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNCTIONAL =
  /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*(?:(?:[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?(?:%|deg|rad|grad|turn)?|none)\s*[,/]?\s*){3,4}\)$/i;

// Hex, the CSS color functions, and `transparent`. Named colors are refused so
// a typo can never render as an invisible inherited color.
export function isCssColor(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 64 &&
    (HEX.test(value) || FUNCTIONAL.test(value) || value === "transparent")
  );
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function num(value: unknown, range: Range, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(range.max, Math.max(range.min, value));
}

function int(value: unknown, range: Range, fallback: number): number {
  return Math.round(num(value, range, fallback));
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function color(value: unknown, fallback: string): string {
  return isCssColor(value) ? value : fallback;
}

export function parseSettings(input: unknown): Settings {
  const raw = isRecord(input) ? input : {};
  const rawColors = isRecord(raw.colors) ? raw.colors : {};
  const rawNight = isRecord(raw.nightDim) ? raw.nightDim : {};
  const d = DEFAULT_SETTINGS;
  const theme = pick(raw.theme, THEME_IDS, d.theme);
  return {
    v: 1,
    theme,
    colors:
      theme === "custom"
        ? {
            lit: color(rawColors.lit, d.colors.lit),
            dim: color(rawColors.dim, d.colors.dim),
            bg: color(rawColors.bg, d.colors.bg),
          }
        : { ...THEMES[theme].colors },
    glow: num(raw.glow, RANGES.glow, d.glow),
    scale: num(raw.scale, RANGES.scale, d.scale),
    align: pick(raw.align, ALIGNS, d.align),
    spacing: num(raw.spacing, RANGES.spacing, d.spacing),
    weight: int(raw.weight, RANGES.weight, d.weight),
    minuteDots: bool(raw.minuteDots, d.minuteDots),
    nightDim: {
      enabled: bool(rawNight.enabled, d.nightDim.enabled),
      from: int(rawNight.from, RANGES.hour, d.nightDim.from),
      to: int(rawNight.to, RANGES.hour, d.nightDim.to),
      level: num(rawNight.level, RANGES.level, d.nightDim.level),
    },
    burnInShift: bool(raw.burnInShift, d.burnInShift),
  };
}

// Picking a preset fills its colors and its suggested glow.
export function withTheme(settings: Settings, theme: ThemeId): Settings {
  if (theme === "custom") return { ...settings, theme };
  const preset = THEMES[theme];
  return { ...settings, theme, colors: { ...preset.colors }, glow: preset.glow };
}

// Editing any color makes the colors authoritative.
export function withColor(settings: Settings, field: keyof Colors, value: string): Settings {
  return { ...settings, theme: "custom", colors: { ...settings.colors, [field]: value } };
}
