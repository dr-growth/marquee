import { useMemo } from "react";

interface MarqueeProps {
  text: string;
  durationSeconds?: number;
}

// Repeats the text enough times to fill at least 2x viewport width,
// then translateX -50% loops seamlessly via keyframes injected below.
export function Marquee({ text, durationSeconds = 30 }: MarqueeProps) {
  const display = useMemo(() => {
    const normalized = text.trim() || " ";
    const padded = `${normalized}  ·  `;
    // Repeat enough times so a single track ≥ 2x viewport. Cheap: 12 reps.
    return Array.from({ length: 12 }).map(() => padded).join("");
  }, [text]);

  return (
    <div className="relative z-10 w-full overflow-hidden">
      <div
        className="whitespace-nowrap will-change-transform"
        style={{
          fontFamily: "'Geist Mono', ui-monospace, SFMono-Regular, monospace",
          fontSize: "clamp(60px, 12vw, 220px)",
          letterSpacing: "0.08em",
          color: "#ffffff",
          textShadow: "0 0 12px rgba(255,255,255,0.55), 0 0 24px rgba(255,255,255,0.25)",
          fontWeight: 700,
          textTransform: "uppercase",
          animation: `marquee-scroll ${durationSeconds}s linear infinite`,
        }}
      >
        {display}
      </div>
      <style>{`
        @keyframes marquee-scroll {
          0%   { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
    </div>
  );
}
