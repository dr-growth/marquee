# Marquee contract

One web page renders the clock. Every surface hosts that same page: the Mac wallpaper windows,
the Mac screensaver, a browser on a tablet, a browser on a TV. Hosts never draw. They hand the
page its settings and watch that it is alive.

## Build output

`render-core` builds to ONE self-contained file, `render-core/dist/index.html`: JS, CSS and the
Geist Mono font inlined (font as a base64 data URL). No module script tags, no `crossorigin`, no
sibling assets. Reason: WKWebView refuses `type=module crossorigin` scripts over `file://`, and a
single file loads the same way from a `.app`, a `.saver`, GitHub Pages and a TV browser.

The web deploy (GitHub Pages) may add `manifest.webmanifest`, icons and `sw.js` next to it. The page
must still work when those are missing.

`sw.js` makes the web app open with no connection. Only a plain browser over http(s) registers it,
never a host. It asks the network first, so a deploy shows on the next open; the saved copy answers
when the network fails, returns an error or takes over 2.5 s. A file added to `render-core/pwa/`
that must work offline goes in its `EXTRAS` list.

## Settings (version 1)

```ts
type Settings = {
  v: 1;
  theme: ThemeId;                 // preset that fills colors; "custom" means colors are authoritative
  colors: {
    lit: string;                  // CSS color of lit letters
    dim: string;                  // CSS color of unlit letters (usually low alpha)
    bg: string;                   // CSS color of the background
  };
  glow: number;                   // 0..1, strength of the lit-letter halo
  scale: number;                  // 0.3..1.0, clock edge as a fraction of the screen's short side
  align: "left" | "center" | "right";  // horizontal placement, matters on wide screens
  spacing: number;                // 0..0.6 em, letter spacing
  weight: number;                 // 300..900, font weight of lit letters
  minuteDots: boolean;            // four corner dots show minutes 1-4 past the 5-minute word
  nightDim: { enabled: boolean; from: number; to: number; level: number }; // hours 0-23, level 0.1..1
  burnInShift: boolean;           // drift the board a few px every few minutes (TVs, OLED)
};
```

`ThemeId` is one of `"ember" | "paper" | "mono" | "neon" | "mint" | "custom"`. `ember` is the
current look (warm off-white `#f5f3ef`, filler `rgba(255,255,255,0.06)`, black background) and is
the default.

Parsing is a boundary: `parseSettings(unknown): Settings` never throws, clamps every number,
falls back field by field to the default, and ignores unknown keys. Everything inside the page
trusts the parsed type.

## Where the page gets settings (first match wins, later layers do not merge)

1. A host injects `window.__MARQUEE__ = { settings, host }` before page scripts run
   (WKUserScript at document start). `host` is `"wallpaper" | "screensaver" | "settings"`.
2. URL hash `#s=<base64url(JSON)>`. A customised web link is shareable this way.
3. `localStorage["marquee.settings"]` (web only).
4. Defaults.

At runtime a host may call `window.marquee.apply(settings)` with a new object. The page applies
it without a reload.

## Page to host messages

When `window.webkit?.messageHandlers?.marquee` exists, the page posts plain objects:

- `{ type: "ready" }` once, after the first paint.
- `{ type: "tick", at: <epoch ms>, words: string }` every time it re-evaluates the time, which is
  at least once a minute while the page is running. The host uses it as a heartbeat.
- `{ type: "settings", settings }` only in `host === "settings"` mode, whenever the user changes a
  control. The host persists it and pushes it to every other surface.

## Modes

- No host (plain browser): full-screen clock. A click, tap, or any key (TV remote OK/arrows) opens
  the customiser panel; Escape/Back or 10 s idle closes it. Requests a screen wake lock when
  supported, re-requests on `visibilitychange`. Double-click/tap toggles fullscreen.
- `host: "wallpaper" | "screensaver"`: clock only, no panel, no cursor, no wake lock.
- `host: "settings"`: customiser panel always open beside a live preview, posts `settings`.

## Time

The displayed words are a pure function of the current `Date`. The page never counts ticks. It
re-evaluates (a) on a timer aimed at the next minute boundary, (b) on `visibilitychange`,
`pageshow`, `focus`, and (c) on a 20 s safety interval. Sleep, lock, throttled timers and a
suspended web process therefore self-correct the moment the page runs again.
