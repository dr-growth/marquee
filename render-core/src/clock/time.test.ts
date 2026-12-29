import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../settings/model";
import { GRID, WORDS } from "./core/layout/marqueeGrid";
import { resolveActiveCells } from "./core/layout/resolveActiveCells";
import type { WordKey } from "./core/layout/types";
import { SAFETY_INTERVAL_MS, startTimeEngine } from "./scheduler";
import { BURN_IN, burnInOffset, frameAt, minuteDots, msUntilNextMinute, nightDimLevel, wordsText } from "./time";

const at = (hours: number, minutes: number, seconds = 0, ms = 0) => new Date(2026, 11, 16, hours, minutes, seconds, ms);
const say = (hours: number, minutes: number) => wordsText(frameAt(at(hours, minutes), DEFAULT_SETTINGS).words);

describe("time words", () => {
  it.each([
    [0, "IT IS SEVEN OCLOCK"],
    [5, "IT IS FIVE PAST SEVEN"],
    [10, "IT IS TEN PAST SEVEN"],
    [15, "IT IS A QUARTER PAST SEVEN"],
    [20, "IT IS TWENTY PAST SEVEN"],
    [25, "IT IS TWENTY FIVE PAST SEVEN"],
    [30, "IT IS HALF PAST SEVEN"],
    [35, "IT IS TWENTY FIVE TO EIGHT"],
    [40, "IT IS TWENTY TO EIGHT"],
    [45, "IT IS A QUARTER TO EIGHT"],
    [50, "IT IS TEN TO EIGHT"],
    [55, "IT IS FIVE TO EIGHT"],
  ])("7:%i reads %s", (minutes, expected) => {
    expect(say(7, minutes)).toBe(expected);
  });

  it("holds the bucket for all five minutes inside it", () => {
    for (const minutes of [30, 31, 32, 33, 34]) expect(say(19, minutes)).toBe("IT IS HALF PAST SEVEN");
    expect(say(19, 59)).toBe("IT IS FIVE TO EIGHT");
  });

  it.each([
    [0, 0, "IT IS TWELVE OCLOCK"],
    [0, 5, "IT IS FIVE PAST TWELVE"],
    [11, 35, "IT IS TWENTY FIVE TO TWELVE"],
    [12, 0, "IT IS TWELVE OCLOCK"],
    [12, 30, "IT IS HALF PAST TWELVE"],
    [12, 35, "IT IS TWENTY FIVE TO ONE"],
    [12, 55, "IT IS FIVE TO ONE"],
    [13, 0, "IT IS ONE OCLOCK"],
    [23, 55, "IT IS FIVE TO TWELVE"],
  ])("rolls %i:%i over to %s", (hours, minutes, expected) => {
    expect(say(hours, minutes)).toBe(expected);
  });

  it("lights its words in reading order at every five minutes of the day", () => {
    for (let m = 0; m < 24 * 60; m += 5) {
      const { words } = frameAt(at(Math.floor(m / 60), m % 60), DEFAULT_SETTINGS);
      const starts = words.map((key) => WORDS[key].row * 100 + WORDS[key].start);
      expect(starts).toEqual([...starts].sort((x, y) => x - y));
    }
  });

  it("lights exactly the letters of each word on the grid", () => {
    for (const [key, placement] of Object.entries(WORDS) as [WordKey, (typeof WORDS)[WordKey]][]) {
      const cells = [...resolveActiveCells([key], WORDS)];
      const letters = cells.map((id) => {
        const [row, col] = id.split(":").map(Number);
        return GRID[row!]![col!];
      });
      expect(letters.join("")).toBe(GRID[placement.row]!.slice(placement.start, placement.end + 1));
      expect(cells).toHaveLength(placement.end - placement.start + 1);
    }
  });
});

describe("minute dots", () => {
  it.each([
    [0, 0],
    [1, 1],
    [2, 2],
    [3, 3],
    [4, 4],
    [5, 0],
    [42, 2],
    [59, 4],
  ])("minute %i lights %i dots", (minutes, dots) => {
    expect(minuteDots(at(9, minutes))).toBe(dots);
  });
});

describe("delay to the next minute", () => {
  it.each([
    [0, 0, 60_000],
    [30, 250, 29_750],
    [59, 500, 500],
    [59, 999, 1],
  ])("from :%is %ims waits %ims", (seconds, ms, delay) => {
    expect(msUntilNextMinute(at(7, 4, seconds, ms).getTime())).toBe(delay);
  });
});

describe("night dim", () => {
  const night = { enabled: true, from: 22, to: 7, level: 0.3 };

  it.each([
    [21, 1],
    [22, 0.3],
    [23, 0.3],
    [0, 0.3],
    [6, 0.3],
    [7, 1],
    [12, 1],
  ])("across midnight, hour %i has brightness %f", (hour, level) => {
    expect(nightDimLevel(at(hour, 30), night)).toBe(level);
  });

  it("works for a window that does not wrap", () => {
    const nap = { enabled: true, from: 13, to: 15, level: 0.5 };
    expect(nightDimLevel(at(12, 59), nap)).toBe(1);
    expect(nightDimLevel(at(13, 0), nap)).toBe(0.5);
    expect(nightDimLevel(at(14, 59), nap)).toBe(0.5);
    expect(nightDimLevel(at(15, 0), nap)).toBe(1);
  });

  it("never dims when disabled or when the window is empty", () => {
    expect(nightDimLevel(at(23, 0), { ...night, enabled: false })).toBe(1);
    for (const hour of [0, 9, 22, 23]) expect(nightDimLevel(at(hour, 0), { ...night, from: 9, to: 9 })).toBe(1);
  });
});

describe("burn-in shift", () => {
  const slotStart = (n: number) => new Date(n * BURN_IN.periodMs);

  it("stays still when disabled", () => {
    expect(burnInOffset(at(3, 3), false)).toEqual({ x: 0, y: 0 });
  });

  it("agrees for any two moments in the same period, so reloads agree", () => {
    const base = 9_876_543;
    expect(burnInOffset(new Date(slotStart(base).getTime() + 1), true)).toEqual(
      burnInOffset(new Date(slotStart(base + 1).getTime() - 1), true),
    );
  });

  it("moves a few px at most per period and visits nine places", () => {
    const seen = new Set<string>();
    let previous = burnInOffset(slotStart(1_000_000), true);
    for (let n = 1_000_001; n <= 1_000_018; n++) {
      const next = burnInOffset(slotStart(n), true);
      expect(Math.abs(next.x - previous.x)).toBeLessThanOrEqual(BURN_IN.stepPx);
      expect(Math.abs(next.y - previous.y)).toBeLessThanOrEqual(BURN_IN.stepPx);
      expect(Math.max(Math.abs(next.x), Math.abs(next.y))).toBeLessThanOrEqual(BURN_IN.stepPx);
      seen.add(`${next.x},${next.y}`);
      previous = next;
    }
    expect(seen.size).toBe(9);
  });
});

describe("time engine", () => {
  let calls: number[];
  let win: EventTarget;
  let doc: EventTarget;
  let stop: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(at(7, 4, 58));
    calls = [];
    win = new EventTarget();
    doc = new EventTarget();
    stop = startTimeEngine(() => calls.push(Date.now()), { window: win, document: doc });
  });

  afterEach(() => {
    stop();
    vi.useRealTimers();
  });

  it("evaluates immediately and again just after the minute boundary", () => {
    expect(calls).toHaveLength(1);
    vi.advanceTimersByTime(1_999);
    expect(calls).toHaveLength(1);
    vi.advanceTimersByTime(100);
    expect(calls).toHaveLength(2);
    expect(say(new Date(calls[1]!).getHours(), new Date(calls[1]!).getMinutes())).toBe("IT IS FIVE PAST SEVEN");
  });

  it("re-evaluates on visibilitychange, pageshow and focus", () => {
    doc.dispatchEvent(new Event("visibilitychange"));
    win.dispatchEvent(new Event("pageshow"));
    win.dispatchEvent(new Event("focus"));
    expect(calls).toHaveLength(4);
  });

  it("never goes longer than the safety interval without evaluating", () => {
    vi.advanceTimersByTime(5 * 60_000);
    const gaps = calls.slice(1).map((t, i) => t - calls[i]!);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(SAFETY_INTERVAL_MS);
  });

  it("stops cleanly", () => {
    stop();
    vi.advanceTimersByTime(5 * 60_000);
    win.dispatchEvent(new Event("focus"));
    expect(calls).toHaveLength(1);
  });
});
