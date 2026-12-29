import type { Align, Settings } from "../settings/model";

export const COLS = 12;
export const ROWS = 11;

// Geist Mono, measured in Chromium at weights 300, 700 and 900: every glyph
// advances 0.60 em, caps stand 0.71 em, ink stays inside the advance, and Q's
// tail drops 0.12 em, so a line box of 1 em holds every letter.
export const FONT = { advance: 0.6, cap: 0.71, line: 1 } as const;

// Spacing adds to this minimum gap between neighbouring letters, in em.
const BASE_GAP_EM = 0.3;
// The row of minute dots sits in this margin, under the letters.
const DOT_MARGIN = 0.06;

export type Rect = { x: number; y: number; w: number; h: number };

export type BoardLayout = {
  x: number; // board square, in stage px
  y: number;
  edge: number;
  inset: number; // letters start this far inside the board
  cellW: number;
  cellH: number;
  fontSize: number;
  dotSize: number;
};

// Horizontal position for each alignment. Left and right keep the same margin
// the short axis has, so the board sits in a square on wide screens.
const ALIGN_X: Record<Align, (width: number, edge: number, margin: number) => number> = {
  left: (_width, _edge, margin) => margin,
  center: (width, edge) => (width - edge) / 2,
  right: (width, edge, margin) => width - edge - margin,
};

export function computeLayout(
  width: number,
  height: number,
  settings: Pick<Settings, "scale" | "align" | "spacing">,
): BoardLayout {
  const short = Math.min(width, height);
  const edge = Math.round(short * settings.scale);
  const margin = (short - edge) / 2;
  const inset = edge * DOT_MARGIN;
  const cellW = (edge - 2 * inset) / COLS;
  const cellH = (edge - 2 * inset) / ROWS;
  const gap = BASE_GAP_EM + settings.spacing;
  const fontSize = Math.min(cellW / (FONT.advance + gap), cellH / (FONT.cap + gap), cellH / FONT.line);
  return {
    x: Math.round(ALIGN_X[settings.align](width, edge, margin)),
    y: Math.round((height - edge) / 2),
    edge,
    inset,
    cellW,
    cellH,
    fontSize,
    dotSize: Math.max(2, fontSize * 0.16),
  };
}

// The transform that moves a board laid out for the whole stage to where it
// would sit if the stage were only `region`, for example beside an open panel.
// Animating a transform keeps the letters' layout untouched.
export function fitTransform(
  full: BoardLayout,
  region: Rect,
  settings: Pick<Settings, "scale" | "align" | "spacing">,
): { x: number; y: number; k: number } {
  const target = computeLayout(region.w, region.h, settings);
  return { x: region.x + target.x - full.x, y: region.y + target.y - full.y, k: target.edge / full.edge };
}
