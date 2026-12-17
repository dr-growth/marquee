import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { navKey, toggleFullscreen, useWakeLock } from "./app/browser";
import { Clock } from "./clock/Clock";
import { resolveTimeWords } from "./clock/core/time/resolveTimeWords";
import type { Rect } from "./clock/layout";
import { startTimeEngine } from "./clock/scheduler";
import { wordsText } from "./clock/time";
import { afterFirstPaint, onHostApply, postToHost } from "./host/bridge";
import { Panel } from "./panel/Panel";
import { STORAGE_KEY, type Boot } from "./settings/boot";
import type { Settings } from "./settings/model";
import { shareUrl } from "./settings/share";

// Where a copied share link points when the page itself is not on the web.
export const PUBLIC_URL = "https://dr-growth.github.io/marquee/";

const DOUBLE_TAP_MS = 320;
const PANEL_IDLE_MS = 10_000;
const CURSOR_IDLE_MS = 3_000;
const URL_WRITE_DELAY_MS = 400;

export function App({ boot }: { boot: Boot }) {
  const [settings, setSettings] = useState(boot.settings);
  const now = useNow();
  useEffect(() => onHostApply(setSettings), []);

  switch (boot.mode) {
    case "browser":
      return <BrowserView settings={settings} setSettings={setSettings} now={now} />;
    case "settings":
      return (
        <div className="settings-view">
          <main className="preview">
            <div className="screen">
              <Clock settings={settings} now={now} />
            </div>
          </main>
          <Panel
            docked
            settings={settings}
            shareBase={PUBLIC_URL}
            onChange={(next) => {
              setSettings(next);
              postToHost({ type: "settings", settings: next });
            }}
          />
        </div>
      );
    case "wallpaper":
    case "screensaver":
      return <Clock settings={settings} now={now} />;
  }
}

// The current time at minute resolution. After the first paint it posts
// `ready`, then every evaluation posts a `tick` heartbeat to the host.
function useNow(): number {
  const [now, setNow] = useState(() => floorToMinute(Date.now()));
  useEffect(() => {
    let stopEngine = () => {};
    const cancel = afterFirstPaint(() => {
      postToHost({ type: "ready" });
      stopEngine = startTimeEngine(() => {
        const at = Date.now();
        setNow(floorToMinute(at));
        postToHost({ type: "tick", at, words: wordsText(resolveTimeWords(new Date(at))) });
      });
    });
    return () => {
      cancel();
      stopEngine();
    };
  }, []);
  return now;
}

function floorToMinute(ms: number): number {
  return Math.floor(ms / 60_000) * 60_000;
}

type BrowserViewProps = { settings: Settings; setSettings: (settings: Settings) => void; now: number };

function BrowserView({ settings, setSettings, now }: BrowserViewProps) {
  const [open, setOpen] = useState(false);
  const [cursorHidden, setCursorHidden] = useState(false);
  const panelRef = useRef<HTMLElement | null>(null);
  const region = useVisibleRegion(panelRef, open);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const urlTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tap = useRef<{ at: number; timer?: ReturnType<typeof setTimeout> }>({ at: -Infinity });
  useWakeLock();

  // Opening pushes a history entry, so a TV remote's Back pops it and closes
  // the panel instead of leaving the page.
  const openPanel = useCallback(() => {
    if (open) return;
    history.pushState({ marqueePanel: true }, "");
    setOpen(true);
  }, [open]);

  const closePanel = useCallback(() => {
    if ((history.state as { marqueePanel?: boolean } | null)?.marqueePanel) history.back();
    else setOpen(false);
  }, []);

  const change = (next: Settings) => {
    setSettings(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage is off (private mode, file://); the URL still carries it.
    }
    clearTimeout(urlTimer.current);
    urlTimer.current = setTimeout(() => writeUrl(next), URL_WRITE_DELAY_MS);
  };

  useEffect(() => {
    const onPop = () => {
      setOpen(false);
      clearTimeout(urlTimer.current);
      writeUrl(settingsRef.current);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Any key opens the panel; Back is left to the browser while it is closed.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = navKey(event);
      if (!open) {
        if (key === "back") return;
        event.preventDefault();
        openPanel();
      } else if (key === "back") {
        event.preventDefault();
        closePanel();
      } else if (key) {
        event.preventDefault();
        panelRef.current?.querySelector<HTMLElement>("[data-row]")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, openPanel, closePanel]);

  // The panel closes after ten quiet seconds.
  useEffect(() => {
    if (!open) return;
    let timer = setTimeout(closePanel, PANEL_IDLE_MS);
    const restart = () => {
      clearTimeout(timer);
      timer = setTimeout(closePanel, PANEL_IDLE_MS);
    };
    const events = ["keydown", "pointerdown", "pointermove", "wheel", "input"] as const;
    events.forEach((name) => window.addEventListener(name, restart, true));
    return () => {
      clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, restart, true));
    };
  }, [open, closePanel, settings]);

  // The cursor hides after three still seconds while the panel is closed.
  useEffect(() => {
    let timer = setTimeout(() => setCursorHidden(true), CURSOR_IDLE_MS);
    const wake = () => {
      setCursorHidden(false);
      clearTimeout(timer);
      timer = setTimeout(() => setCursorHidden(true), CURSOR_IDLE_MS);
    };
    window.addEventListener("pointermove", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
    };
  }, []);

  // One tap toggles the panel, a second tap within 320 ms toggles fullscreen.
  const onStagePointerUp = (event: ReactPointerEvent) => {
    if (event.button !== 0) return;
    const at = event.timeStamp;
    clearTimeout(tap.current.timer);
    if (at - tap.current.at < DOUBLE_TAP_MS) {
      tap.current = { at: -Infinity };
      toggleFullscreen();
      return;
    }
    tap.current = { at, timer: setTimeout(() => (open ? closePanel() : openPanel()), DOUBLE_TAP_MS) };
  };

  return (
    <div className="browser" data-cursor={cursorHidden && !open ? "hidden" : undefined} data-panel={open ? "open" : undefined}>
      <div className="tap-layer" onPointerUp={onStagePointerUp}>
        <Clock settings={settings} now={now} region={open ? region : undefined} />
      </div>
      {open && (
        <Panel
          ref={panelRef}
          settings={settings}
          onChange={change}
          onClose={closePanel}
          shareBase={/^https?:$/.test(location.protocol) ? location.href : PUBLIC_URL}
        />
      )}
    </div>
  );
}

// Keeps the URL hash equal to the settings, so reloads and home-screen icons
// open the same clock. Debounced: browsers throttle rapid history writes.
function writeUrl(settings: Settings): void {
  try {
    history.replaceState(history.state, "", shareUrl(location.href, settings));
  } catch {
    // Some hosts refuse history writes; storage still has the settings.
  }
}

// The part of the screen the open panel leaves uncovered: left of a side
// sheet, or above a bottom sheet.
function useVisibleRegion(panelRef: RefObject<HTMLElement | null>, open: boolean): Rect | undefined {
  const [region, setRegion] = useState<Rect>();
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    const measure = () => {
      // offsetTop/Left ignore the slide-in transform.
      const w = window.innerWidth;
      const h = window.innerHeight;
      setRegion(panel.offsetTop > 1 ? { x: 0, y: 0, w, h: panel.offsetTop } : { x: 0, y: 0, w: panel.offsetLeft, h });
    };
    measure();
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    observer?.observe(panel);
    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [open, panelRef]);
  return region;
}
