import { describe, expect, it } from "vitest";
import { resolveBoot, STORAGE_KEY } from "./boot";
import { DEFAULT_SETTINGS, parseSettings, THEMES, withColor, withTheme, type Settings } from "./model";
import { decodeShareToken, encodeShareToken, readHashToken, shareUrl } from "./share";

const custom: Settings = {
  v: 1,
  theme: "custom",
  colors: { lit: "#ffcc88", dim: "rgb(255 204 136 / 8%)", bg: "#101418" },
  glow: 0.35,
  scale: 0.42,
  align: "right",
  spacing: 0.6,
  weight: 900,
  minuteDots: false,
  nightDim: { enabled: true, from: 23, to: 6, level: 0.2 },
  burnInShift: true,
};

describe("parseSettings", () => {
  it("defaults to the ember look the contract documents", () => {
    const s = parseSettings(undefined);
    expect(s.theme).toBe("ember");
    expect(s.colors).toEqual({ lit: "#f5f3ef", dim: "rgba(255,255,255,0.06)", bg: "#000000" });
    expect(s).toEqual(DEFAULT_SETTINGS);
  });

  it.each([null, 42, "ember", [], true, () => 1])("returns defaults for garbage input %#", (input) => {
    expect(parseSettings(input)).toEqual(DEFAULT_SETTINGS);
  });

  it("clamps every number into its range", () => {
    const s = parseSettings({
      glow: 5,
      scale: 0.01,
      spacing: 9,
      weight: 1200,
      nightDim: { from: -4, to: 99, level: 0 },
    });
    expect(s.glow).toBe(1);
    expect(s.scale).toBe(0.3);
    expect(s.spacing).toBe(0.6);
    expect(s.weight).toBe(900);
    expect(s.nightDim).toMatchObject({ from: 0, to: 23, level: 0.1 });
    expect(parseSettings({ glow: -1, scale: 3, weight: 1 })).toMatchObject({ glow: 0, scale: 1, weight: 300 });
  });

  it("rounds weight and hours to whole numbers", () => {
    const s = parseSettings({ weight: 650.4, nightDim: { from: 21.6, to: 6.2 } });
    expect(s.weight).toBe(650);
    expect(s.nightDim.from).toBe(22);
    expect(s.nightDim.to).toBe(6);
  });

  it("falls back field by field instead of rejecting the whole object", () => {
    const s = parseSettings({ glow: "bright", scale: 0.5, align: "diagonal", spacing: NaN, weight: Infinity });
    expect(s.scale).toBe(0.5);
    expect(s.glow).toBe(DEFAULT_SETTINGS.glow);
    expect(s.align).toBe(DEFAULT_SETTINGS.align);
    expect(s.spacing).toBe(DEFAULT_SETTINGS.spacing);
    expect(s.weight).toBe(DEFAULT_SETTINGS.weight);
  });

  it("does not coerce strings or numbers into booleans and numbers", () => {
    const s = parseSettings({ scale: "0.5", minuteDots: 0, burnInShift: "true", nightDim: { enabled: 1 } });
    expect(s.scale).toBe(DEFAULT_SETTINGS.scale);
    expect(s.minuteDots).toBe(DEFAULT_SETTINGS.minuteDots);
    expect(s.burnInShift).toBe(DEFAULT_SETTINGS.burnInShift);
    expect(s.nightDim.enabled).toBe(DEFAULT_SETTINGS.nightDim.enabled);
  });

  it("fills partial night dim from defaults", () => {
    expect(parseSettings({ nightDim: { enabled: true } }).nightDim).toEqual({
      ...DEFAULT_SETTINGS.nightDim,
      enabled: true,
    });
  });

  it("ignores unknown keys", () => {
    const s = parseSettings({ scale: 0.5, text: "hello", colors: { lit: "#fff", accent: "#f00" } });
    expect(Object.keys(s).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort());
    expect(Object.keys(s.colors).sort()).toEqual(["bg", "dim", "lit"]);
  });

  it("lets a preset theme own its colors", () => {
    const s = parseSettings({ theme: "neon", colors: { lit: "#123456", dim: "#000", bg: "#fff" } });
    expect(s.colors).toEqual(THEMES.neon.colors);
  });

  it("keeps valid custom colors and falls back on each invalid one", () => {
    const s = parseSettings({
      theme: "custom",
      colors: { lit: "#123456", dim: "red; background: url(x)", bg: 5 },
    });
    expect(s.colors).toEqual({ lit: "#123456", dim: DEFAULT_SETTINGS.colors.dim, bg: DEFAULT_SETTINGS.colors.bg });
  });

  it.each(["#fff", "#ffff", "#a1b2c3", "#a1b2c3d4", "rgba(255,255,255,0.06)", "rgb(255 255 255 / 6%)", "hsl(30deg 50% 50%)", "oklch(0.7 0.1 200)", "transparent"])(
    "accepts the CSS color %s",
    (lit) => {
      expect(parseSettings({ theme: "custom", colors: { lit } }).colors.lit).toBe(lit);
    },
  );

  it.each(["", "#ggg", "#12345", "rgb(foo)", "red", "url(x)", "#fff;", `rgb(${"1,".repeat(40)}1)`])(
    "refuses the color %s",
    (lit) => {
      expect(parseSettings({ theme: "custom", colors: { lit } }).colors.lit).toBe(DEFAULT_SETTINGS.colors.lit);
    },
  );

  it("is idempotent", () => {
    expect(parseSettings(parseSettings(custom))).toEqual(custom);
    expect(parseSettings(custom)).toEqual(custom);
  });
});

describe("theme and color edits", () => {
  it("picking a preset fills its colors and glow", () => {
    const s = withTheme(custom, "paper");
    expect(s.theme).toBe("paper");
    expect(s.colors).toEqual(THEMES.paper.colors);
    expect(s.glow).toBe(THEMES.paper.glow);
  });

  it("picking custom keeps the current colors", () => {
    const s = withTheme(withTheme(DEFAULT_SETTINGS, "mint"), "custom");
    expect(s.colors).toEqual(THEMES.mint.colors);
  });

  it("editing a color switches to custom and survives a parse", () => {
    const s = withColor(DEFAULT_SETTINGS, "bg", "#101418");
    expect(s.theme).toBe("custom");
    expect(parseSettings(s).colors.bg).toBe("#101418");
  });
});

describe("share links", () => {
  it.each([
    ["defaults", DEFAULT_SETTINGS],
    ["custom", custom],
  ])("round-trips %s through the hash", (_name, settings) => {
    const url = shareUrl("https://example.test/marquee/#old", settings);
    expect(url.startsWith("https://example.test/marquee/#s=")).toBe(true);
    const token = readHashToken(new URL(url).hash);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(parseSettings(decodeShareToken(token!))).toEqual(settings);
  });

  // "bm90IGpzb24" is valid base64url for the text "not json".
  it.each(["", "!!!", "%%%", "e30=garbage", "bm90IGpzb24", "_-_-"])("decodes the malformed token %j to undefined", (token) => {
    expect(decodeShareToken(token)).toBeUndefined();
  });

  it("reads the s parameter among others", () => {
    expect(readHashToken("#s=abc")).toBe("abc");
    expect(readHashToken("#x=1&s=abc")).toBe("abc");
    expect(readHashToken("")).toBeUndefined();
    expect(readHashToken("#")).toBeUndefined();
  });
});

describe("where settings come from", () => {
  const hashFor = (s: Settings) => `#s=${encodeShareToken(s)}`;
  const paper = withTheme(DEFAULT_SETTINGS, "paper");
  const neon = withTheme(DEFAULT_SETTINGS, "neon");
  const mint = withTheme(DEFAULT_SETTINGS, "mint");

  it("uses the host injection first, and its host decides the mode", () => {
    const boot = resolveBoot({
      injected: { settings: paper, host: "screensaver" },
      hash: hashFor(neon),
      stored: JSON.stringify(mint),
    });
    expect(boot).toEqual({ mode: "screensaver", settings: paper, origin: "host" });
  });

  it("does not merge layers: injected settings missing a field use defaults, not the hash", () => {
    const boot = resolveBoot({ injected: { host: "wallpaper", settings: { scale: 0.5 } }, hash: hashFor(neon), stored: null });
    expect(boot.settings).toEqual({ ...DEFAULT_SETTINGS, scale: 0.5 });
  });

  it("runs an injection with an unknown host as a plain browser page", () => {
    expect(resolveBoot({ injected: { settings: paper, host: "fridge" }, hash: "", stored: null })).toEqual({
      mode: "browser",
      settings: paper,
      origin: "host",
    });
  });

  it("uses the hash before localStorage", () => {
    expect(resolveBoot({ injected: undefined, hash: hashFor(neon), stored: JSON.stringify(mint) })).toEqual({
      mode: "browser",
      settings: neon,
      origin: "hash",
    });
  });

  it("skips a garbage hash and uses localStorage", () => {
    const boot = resolveBoot({ injected: undefined, hash: "#s=!!!", stored: JSON.stringify(mint) });
    expect(boot).toEqual({ mode: "browser", settings: mint, origin: "storage" });
  });

  it("falls back to defaults when storage is garbage", () => {
    expect(resolveBoot({ injected: undefined, hash: "", stored: "{not json" })).toEqual({
      mode: "browser",
      settings: DEFAULT_SETTINGS,
      origin: "default",
    });
  });

  it("stores under the documented key", () => {
    expect(STORAGE_KEY).toBe("marquee.settings");
  });
});
