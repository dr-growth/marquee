import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { installHostApi } from "./host/bridge";
import { resolveBoot, STORAGE_KEY } from "./settings/boot";
import "./styles.css";

installHostApi();

const boot = resolveBoot({ injected: window.__MARQUEE__, hash: location.hash, stored: readStorage() });
document.documentElement.dataset.mode = boot.mode;
if (boot.mode === "browser") linkWebApp();

const root = document.getElementById("root");
if (!root) throw new Error("root element not found");

createRoot(root).render(
  <StrictMode>
    <App boot={boot} />
  </StrictMode>,
);

function readStorage(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

// The web deploy puts a manifest, icons and an offline worker beside index.html
// so a phone or tablet can add the clock to its home screen and open it with no
// connection. They are used only over http(s): the single file must load
// cleanly from file://, a .app and a .saver too.
function linkWebApp(): void {
  if (!/^https?:$/.test(location.protocol)) return;
  for (const [rel, href] of [
    ["manifest", "manifest.webmanifest"],
    ["apple-touch-icon", "apple-touch-icon.png"],
  ]) {
    const link = document.createElement("link");
    link.rel = rel!;
    link.href = href!;
    document.head.appendChild(link);
  }
  keepOffline();
}

// navigator.serviceWorker is missing on plain http and in some TV browsers, and
// sw.js is missing when the file is hosted alone; the clock runs without either.
function keepOffline(): void {
  navigator.serviceWorker?.register("sw.js").catch(() => undefined);
  // Asks the browser not to clear the saved copy when space runs low. Only for
  // an installed app: Firefox shows a prompt for this in a normal tab.
  const installed =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
  if (installed) navigator.storage?.persist?.().catch(() => undefined);
}
