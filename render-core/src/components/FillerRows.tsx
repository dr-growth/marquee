import { useMemo } from "react";

// Dimmed mono-character rows surrounding the marquee.
// Provides visual texture (the "letter field" feel) without competing with the active text.
// Each row is a deterministic pseudo-random string of A-Z chars, slowly drifting.

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const ROW_COUNT = 14;
const CHARS_PER_ROW = 80;

function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function FillerRows() {
  const rows = useMemo(() => {
    return Array.from({ length: ROW_COUNT }, (_, rowIdx) => {
      const rand = seededRandom(rowIdx * 31 + 7);
      return Array.from({ length: CHARS_PER_ROW }, () =>
        ALPHABET[Math.floor(rand() * ALPHABET.length)]
      ).join("");
    });
  }, []);

  return (
    <div
      className="absolute inset-0 z-0 flex flex-col justify-between"
      style={{
        fontFamily: "'Geist Mono', ui-monospace, SFMono-Regular, monospace",
        color: "rgba(255,255,255,0.06)",
        fontSize: "min(3vh, 32px)",
        letterSpacing: "0.3em",
        textTransform: "uppercase",
        userSelect: "none",
        pointerEvents: "none",
      }}
    >
      {rows.map((row, i) => (
        <div
          key={i}
          className="whitespace-nowrap will-change-transform"
          style={{
            animation: `filler-drift-${i % 2} ${80 + i * 7}s linear infinite`,
          }}
        >
          {row}
        </div>
      ))}
      <style>{`
        @keyframes filler-drift-0 {
          0%   { transform: translateX(0); }
          100% { transform: translateX(-25%); }
        }
        @keyframes filler-drift-1 {
          0%   { transform: translateX(-25%); }
          100% { transform: translateX(0); }
        }
      `}</style>
    </div>
  );
}
