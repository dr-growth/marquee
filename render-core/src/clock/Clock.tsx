import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { Settings } from "../settings/model";
import { glowShadow, withAlpha } from "./color";
import { GRID, WORDS } from "./core/layout/marqueeGrid";
import { resolveActiveCells } from "./core/layout/resolveActiveCells";
import type { CellId } from "./core/layout/types";
import { computeLayout, fitTransform, type BoardLayout, type Rect } from "./layout";
import { drawHalo } from "./halo";
import { frameAt } from "./time";

const CELLS = GRID.flatMap((row, r) => row.split("").map((char, c) => ({ id: `${r}:${c}` as CellId, char })));

// Minute dots sit in one centred row under the letters and light left to right.
const DOTS = [0, 1, 2, 3] as const;
const DOT_PITCH = 3; // centre to centre, in dot widths

type ClockProps = {
  settings: Settings;
  now: number; // epoch ms, minute resolution is enough
  region?: Rect; // the part of the stage left visible, e.g. beside a panel
};

export function Clock({ settings, now, region }: ClockProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(stageRef);
  const frame = useMemo(() => frameAt(new Date(now), settings), [now, settings]);
  const lit = useMemo(() => resolveActiveCells(frame.words, WORDS), [frame.words]);
  const layout = size ? computeLayout(size.w, size.h, settings) : undefined;
  const { lit: litColor, dim, bg } = settings.colors;

  const style = {
    "--lit": litColor,
    "--dim": dim,
    "--bg": bg,
    "--glow": glowShadow(litColor, settings.glow),
    // Unlit dots get more ink than unlit letters: a dot is tiny, so at the letters' alpha it
    // vanishes and one lit dot reads as a stray light instead of "one of four".
    "--dot-dim": withAlpha(litColor, 0.2),
    "--dot-glow": settings.glow > 0 && layout ? `0 0 ${layout.dotSize * 1.6}px ${withAlpha(litColor, 0.8 * settings.glow)}` : "none",
  } as CSSProperties;

  return (
    <div className="stage" ref={stageRef} style={style}>
      {layout && <Board layout={layout} settings={settings} frame={frame} lit={lit} region={region} />}
      <div className="night" style={{ opacity: 1 - frame.dim }} />
    </div>
  );
}

type BoardProps = {
  layout: BoardLayout;
  settings: Settings;
  frame: ReturnType<typeof frameAt>;
  lit: Set<CellId>;
  region?: Rect;
};

function Board({ layout, settings, frame, lit, region }: BoardProps) {
  const fit = region ? fitTransform(layout, region, settings) : { x: 0, y: 0, k: 1 };
  const centerX = layout.x + fit.x + (layout.edge * fit.k) / 2;
  const centerY = layout.y + fit.y + (layout.edge * fit.k) / 2;
  // Whole pixels, and no transform when there is nothing to transform: a fractional offset or
  // a composited layer softens every glyph on a 1x display.
  const inset = Math.round(layout.inset);
  const grid = layout.edge - 2 * inset;
  const moved = fit.x !== 0 || fit.y !== 0 || fit.k !== 1;
  const shifted = frame.shift.x !== 0 || frame.shift.y !== 0;
  // Pixel stops only: percentages follow the farthest corner, which on a 32:9
  // screen lands past the last stop and leaves a hard ring.
  const reach = layout.edge * fit.k;
  return (
    <>
      <Halo cx={centerX} cy={centerY} reach={reach} />
      <div
        className="board"
        role="img"
        aria-label={frame.text}
        style={{
          left: layout.x,
          top: layout.y,
          width: layout.edge,
          height: layout.edge,
          transform: moved ? `translate(${fit.x}px, ${fit.y}px) scale(${fit.k})` : "none",
        }}
      >
        <div className="shift" style={{ transform: shifted ? `translate(${Math.round(frame.shift.x)}px, ${Math.round(frame.shift.y)}px)` : "none" }}>
          <div
            className="letters"
            aria-hidden="true"
            style={{
              left: inset,
              top: inset,
              width: grid,
              height: grid,
              fontSize: layout.fontSize,
              fontWeight: settings.weight,
            }}
          >
            {CELLS.map(({ id, char }) => (
              <span key={id} className={lit.has(id) ? "cell on" : "cell"}>
                {char}
              </span>
            ))}
          </div>
          {settings.minuteDots &&
            DOTS.map((i) => (
              <span
                key={i}
                className={i < frame.dots ? "dot on" : "dot"}
                style={{
                  left: Math.round(layout.edge / 2 + (i - 1.5) * DOT_PITCH * layout.dotSize),
                  top: Math.round(layout.edge - inset / 2),
                  width: layout.dotSize,
                  height: layout.dotSize,
                }}
              />
            ))}
        </div>
      </div>
    </>
  );
}

function Halo({ cx, cy, reach }: { cx: number; cy: number; reach: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const size = useElementSize(ref);
  useEffect(() => {
    if (ref.current && size) drawHalo(ref.current, size.w, size.h, cx, cy, reach);
  }, [cx, cy, reach, size?.w, size?.h]);
  return <canvas className="halo" ref={ref} />;
}

function useElementSize(ref: RefObject<HTMLElement | null>): { w: number; h: number } | undefined {
  const [size, setSize] = useState<{ w: number; h: number }>();
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const w = element.clientWidth;
      const h = element.clientHeight;
      setSize((previous) => (w > 0 && h > 0 ? (previous?.w === w && previous.h === h ? previous : { w, h }) : undefined));
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}
