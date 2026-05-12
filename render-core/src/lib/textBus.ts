// Text bus: bridge between Swift host app and the marquee render.
// Swift can update displayed text by:
//   1. Loading URL with ?text=... query param (initial)
//   2. Calling window.setText("...") via evaluateJavaScript at runtime
// Either path triggers React state update via subscribeToText listeners.

const DEFAULT_TEXT = "HI WORLD I'M DAVID'S MAC";

type Listener = (text: string) => void;
const listeners = new Set<Listener>();

declare global {
  interface Window {
    setText: (text: string) => void;
  }
}

window.setText = (text: string) => {
  const normalized = (text ?? "").toString();
  for (const l of listeners) l(normalized);
};

export function readInitialText(): string {
  const params = new URLSearchParams(window.location.search);
  const t = params.get("text");
  return t && t.length > 0 ? t : DEFAULT_TEXT;
}

export function subscribeToText(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
