// The same color at a lower opacity. Hex and rgb() are converted directly so
// older TV browsers get plain rgba(); other CSS colors fall back to color-mix.
export function withAlpha(color: string, alpha: number): string {
  const rgba = toRgba(color);
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 1000) / 1000;
  if (rgba) return `rgba(${rgba[0]},${rgba[1]},${rgba[2]},${Math.round(rgba[3] * a * 1000) / 1000})`;
  return `color-mix(in srgb, ${color} ${a * 100}%, transparent)`;
}

export function toRgba(color: string): [number, number, number, number] | undefined {
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(color)?.[1];
  if (hex) {
    const full = hex.length <= 4 ? [...hex].map((c) => c + c).join("") : hex;
    const channel = (i: number) => parseInt(full.slice(i * 2, i * 2 + 2), 16);
    return [channel(0), channel(1), channel(2), full.length === 8 ? channel(3) / 255 : 1];
  }
  const rgb = /^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(color);
  if (rgb) {
    const channel = (token: string) => Math.round(token.endsWith("%") ? parseFloat(token) * 2.55 : parseFloat(token));
    const alpha = rgb[4] === undefined ? 1 : rgb[4].endsWith("%") ? parseFloat(rgb[4]) / 100 : parseFloat(rgb[4]);
    return [channel(rgb[1]!), channel(rgb[2]!), channel(rgb[3]!), alpha];
  }
  return undefined;
}

export function toHex(color: string): string | undefined {
  const rgba = toRgba(color);
  if (!rgba) return undefined;
  return `#${rgba.slice(0, 3).map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
}

// Four stacked halos whose radii scale with the letters. At glow 0.6 this is
// the original ember look.
const HALO: readonly (readonly [radiusEm: number, alphaPerGlow: number])[] = [
  [0.06, 1.4],
  [0.21, 0.92],
  [0.48, 0.5],
  [0.96, 0.3],
];

export function glowShadow(color: string, glow: number): string {
  if (glow <= 0) return "none";
  return HALO.map(([radius, alpha]) => `0 0 ${radius}em ${withAlpha(color, alpha * glow)}`).join(", ");
}
