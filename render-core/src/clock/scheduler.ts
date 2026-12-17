import { msUntilNextMinute } from "./time";

export const SAFETY_INTERVAL_MS = 20_000;
const BOUNDARY_SLACK_MS = 30;

type Target = Pick<EventTarget, "addEventListener" | "removeEventListener">;

// Calls `evaluate` now, on a timer aimed at the next minute boundary, on
// visibilitychange, pageshow and focus, and every 20 s as a safety net.
// Each call re-aims the minute timer from the real clock. Returns a stop.
export function startTimeEngine(
  evaluate: () => void,
  targets: { window: Target; document: Target } = { window, document },
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    clearTimeout(timer);
    evaluate();
    timer = setTimeout(run, msUntilNextMinute(Date.now()) + BOUNDARY_SLACK_MS);
  };
  const safety = setInterval(run, SAFETY_INTERVAL_MS);
  targets.document.addEventListener("visibilitychange", run);
  targets.window.addEventListener("pageshow", run);
  targets.window.addEventListener("focus", run);
  run();
  return () => {
    clearTimeout(timer);
    clearInterval(safety);
    targets.document.removeEventListener("visibilitychange", run);
    targets.window.removeEventListener("pageshow", run);
    targets.window.removeEventListener("focus", run);
  };
}
