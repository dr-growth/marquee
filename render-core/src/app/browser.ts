import { useEffect } from "react";

// Plain-browser behaviours: remote keys, fullscreen, wake lock, clipboard.

export type NavKey = "up" | "down" | "left" | "right" | "enter" | "back";

const KEYS: Record<string, NavKey> = {
  ArrowUp: "up",
  Up: "up",
  ArrowDown: "down",
  Down: "down",
  ArrowLeft: "left",
  Left: "left",
  ArrowRight: "right",
  Right: "right",
  Enter: "enter",
  " ": "enter",
  Escape: "back",
  Esc: "back",
  GoBack: "back",
  BrowserBack: "back",
  Backspace: "back",
};

// webOS and Tizen remotes send their Back button as these key codes.
const BACK_KEY_CODES = new Set([461, 10009]);

export function navKey(event: KeyboardEvent): NavKey | undefined {
  if (BACK_KEY_CODES.has(event.keyCode)) return "back";
  return KEYS[event.key];
}

type FullscreenDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => void };

export function toggleFullscreen(): void {
  const doc = document as FullscreenDocument;
  const root = document.documentElement as FullscreenElement;
  const ignore = () => undefined;
  if (doc.fullscreenElement || doc.webkitFullscreenElement) {
    if (doc.exitFullscreen) doc.exitFullscreen().catch(ignore);
    else doc.webkitExitFullscreen?.();
  } else if (root.requestFullscreen) {
    root.requestFullscreen().catch(ignore);
  } else {
    root.webkitRequestFullscreen?.();
  }
}

// Keeps the screen awake where the Screen Wake Lock API exists. The lock drops
// whenever the page is hidden, so it is re-requested on visibilitychange, and
// on the first tap for browsers that want a user gesture.
export function useWakeLock(): void {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | undefined;
    let disposed = false;
    const request = () => {
      if (disposed || document.visibilityState !== "visible" || (sentinel && !sentinel.released)) return;
      navigator.wakeLock.request("screen").then(
        (lock) => {
          if (disposed) lock.release().catch(() => undefined);
          else sentinel = lock;
        },
        () => undefined,
      );
    };
    request();
    document.addEventListener("visibilitychange", request);
    window.addEventListener("pointerdown", request);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", request);
      window.removeEventListener("pointerdown", request);
      sentinel?.release().catch(() => undefined);
    };
  }, []);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // No async clipboard here (file://, some web views); try the old way.
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    return copied;
  } catch {
    return false;
  }
}
