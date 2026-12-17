import type { NightDim, Settings } from "../settings/model";
import { GRID, WORDS } from "./core/layout/englishClassic";
import type { WordKey } from "./core/layout/types";
import { resolveTimeWords } from "./core/time/resolveTimeWords";

// Everything the board shows is a pure function of the current Date. The page
// never counts ticks, so sleep, lock and throttled timers self-correct.

export type Frame = {
  words: WordKey[];
  text: string; // "IT IS HALF PAST SEVEN"
  dots: number; // 0..4, minutes past the five-minute word
  dim: number; // 0.1..1 brightness from night dim
  shift: { x: number; y: number }; // burn-in offset in CSS px
};

export function frameAt(date: Date, settings: Settings): Frame {
  const words = resolveTimeWords(date);
  return {
    words,
    text: wordsText(words),
    dots: minuteDots(date),
    dim: nightDimLevel(date, settings.nightDim),
    shift: burnInOffset(date, settings.burnInShift),
  };
}

export function minuteDots(date: Date): number {
  return date.getMinutes() % 5;
}

export function wordsText(keys: readonly WordKey[]): string {
  return keys
    .map((key) => {
      const { row, start, end } = WORDS[key];
      return GRID[row]!.slice(start, end + 1);
    })
    .join(" ");
}

// Milliseconds from `nowMs` to the next local minute boundary, in (0, 60000].
export function msUntilNextMinute(nowMs: number): number {
  const now = new Date(nowMs);
  return 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds());
}

// The window is [from, to) in local hours and may wrap midnight. from === to
// is an empty window.
export function nightDimLevel(date: Date, nightDim: NightDim): number {
  if (!nightDim.enabled) return 1;
  const { from, to } = nightDim;
  const hour = date.getHours();
  const inside = from < to ? hour >= from && hour < to : from > to && (hour >= from || hour < to);
  return inside ? nightDim.level : 1;
}

export const BURN_IN = { stepPx: 4, periodMs: 3 * 60_000 } as const;

// A ring around the origin, so each move is one step on each axis at most.
const ORBIT: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];

// Deterministic from wall-clock time, so every surface and every reload agree.
export function burnInOffset(date: Date, enabled: boolean): { x: number; y: number } {
  if (!enabled) return { x: 0, y: 0 };
  const slot = Math.floor(date.getTime() / BURN_IN.periodMs);
  const [dx, dy] = ORBIT[((slot % ORBIT.length) + ORBIT.length) % ORBIT.length]!;
  return { x: dx * BURN_IN.stepPx, y: dy * BURN_IN.stepPx };
}
