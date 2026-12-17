import { parseSettings, type Settings } from "../settings/model";

// Page-to-host messages, exactly as docs/CONTRACT.md lists them.
export type HostMessage =
  | { type: "ready" }
  | { type: "tick"; at: number; words: string }
  | { type: "settings"; settings: Settings };

declare global {
  interface Window {
    __MARQUEE__?: unknown;
    marquee?: { apply: (settings: unknown) => void };
    webkit?: { messageHandlers?: { marquee?: { postMessage: (message: unknown) => void } } };
  }
}

// A plain browser has no handler, so this is a no-op there.
export function postToHost(message: HostMessage): void {
  try {
    window.webkit?.messageHandlers?.marquee?.postMessage(message);
  } catch {
    // The host tore down its handler; the page keeps running.
  }
}

let listener: ((settings: Settings) => void) | undefined;
let pending: Settings | undefined;

// window.marquee.apply exists from the first script run, so a host that calls
// it before React mounts is not lost: the latest call waits for a listener.
export function installHostApi(): void {
  window.marquee = {
    apply(raw) {
      const settings = parseSettings(raw);
      if (listener) listener(settings);
      else pending = settings;
    },
  };
}

export function onHostApply(callback: (settings: Settings) => void): () => void {
  listener = callback;
  if (pending) {
    callback(pending);
    pending = undefined;
  }
  return () => {
    if (listener === callback) listener = undefined;
  };
}

// Fires once fonts are ready and a frame has painted. A hidden or occluded
// web view may never run animation frames, so a timeout backs it up.
export function afterFirstPaint(callback: () => void): () => void {
  let done = false;
  let frame = 0;
  const fire = () => {
    if (done) return;
    done = true;
    clearTimeout(fallback);
    callback();
  };
  const fallback = setTimeout(fire, 1500);
  const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
  fonts.then(() => {
    if (done) return;
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(fire);
    });
  });
  return () => {
    done = true;
    clearTimeout(fallback);
    cancelAnimationFrame(frame);
  };
}
