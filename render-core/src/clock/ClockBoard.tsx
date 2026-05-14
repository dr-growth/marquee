import { GRID, WORDS } from "./core/layout/englishClassic";
import { resolveActiveCells } from "./core/layout/resolveActiveCells";
import type { CellId } from "./core/layout/types";
import { useCurrentTime } from "./hooks/useCurrentTime";

// Full-screen QLOCKTWO-style word clock.
// Reuses upstream's 11x10 grid + time→words logic verbatim (MIT, attributed).

const COLS = 11;
const ROWS = 10;

const ACTIVE_COLOR = "#f5f3ef"; // warm off-white, less clinical than pure #fff
const FILLER_COLOR = "rgba(255,255,255,0.06)";

const ACTIVE_GLOW = [
  "0 0 4px rgba(255,250,235,0.85)",
  "0 0 14px rgba(255,245,220,0.55)",
  "0 0 32px rgba(255,235,200,0.30)",
  "0 0 64px rgba(255,225,180,0.18)",
].join(", ");

export function ClockBoard() {
  const words = useCurrentTime();
  const activeCells = resolveActiveCells(words, WORDS);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background:
          "radial-gradient(ellipse at center, #0a0a0b 0%, #050506 35%, #000 100%)",
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${COLS}, 1fr)`,
          gridTemplateRows: `repeat(${ROWS}, 1fr)`,
          width: "78vmin",
          height: "78vmin",
          fontFamily: "'Geist Mono', ui-monospace, SFMono-Regular, monospace",
          fontWeight: 700,
          letterSpacing: "0.25em",
          textTransform: "uppercase",
          lineHeight: 1,
          fontSize: "6.2vmin",
          userSelect: "none",
          pointerEvents: "none",
        }}
      >
        {GRID.map((row, rowIdx) =>
          row.split("").map((char, colIdx) => {
            const id = `${rowIdx}:${colIdx}` as CellId;
            const active = activeCells.has(id);
            return (
              <span
                key={`${rowIdx}:${colIdx}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: active ? ACTIVE_COLOR : FILLER_COLOR,
                  textShadow: active ? ACTIVE_GLOW : "none",
                  transition:
                    "color 700ms cubic-bezier(0.22, 1, 0.36, 1), text-shadow 700ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              >
                {char}
              </span>
            );
          }),
        )}
      </div>
    </div>
  );
}
