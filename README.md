# Marquee

> *Your Mac, on display.*

A macOS micro-app that turns your desktop and lock screen into a scrolling letter marquee. Customize the text from the menubar; see it animate on every screen; lock your Mac and the message stays.

## Status

Pre-alpha. Scaffolded 2026-05-12. PRD: [`work/prds/2026-05-12_marquee-app.md`](../../work/prds/2026-05-12_marquee-app.md) in PAIOS.

## What it does

| Surface | Behavior |
|---|---|
| Desktop wallpaper | Animated scrolling marquee, behind icons, click-through |
| Lock screen | Static frame of latest marquee state (refreshed every 60s) |
| Screensaver | Same render engine, activates on idle |
| Menubar | Click to edit displayed text |

## How it works

Three subsystems:

1. **Render core** — a Vite + React + Tailwind app that renders the scrolling marquee. Loaded into a WKWebView.
2. **AppKit shell** — borderless transparent NSWindow per NSScreen, pinned below desktop icons, mouse pass-through. Hosts the WKWebView.
3. **Snapshot pipeline** — every 60 seconds, captures the WKWebView frame, atomically writes PNG, registers as desktop wallpaper image. `loginwindow` reads that PNG at lock time.

## Roadmap

- [ ] **v0.1** — single-display wallpaper, custom text, menubar config, lock-screen probe
- [ ] **v0.5** — multi-display, persistence, launch-at-login
- [ ] **v1.0** — signed app, Gumroad release, marquee.app landing page
- [ ] **v1.x** — additional themes, scroll-speed config, font choices
- [ ] **v2.0** — App Store distribution (requires removing private-selector App Nap fix)

## Build

```bash
# Render core
cd render-core
bun install
bun run dev          # browser dev mode
bun run build        # static bundle in dist/

# Swift app (after Xcode project exists)
open Marquee.xcodeproj
# or via SwiftPM:
swift build
```

## Distribution plan (v1)

Direct download from `marquee.app`. Gumroad checkout. $4.99 one-time. Developer ID signed, notarized. App Store later.

## Credits

Inspired by [WordSaver by Daniel Paiva](https://github.com/danielcspaiva/word-saver) — see [ATTRIBUTION.md](./ATTRIBUTION.md).

## License

MIT — see [LICENSE](./LICENSE).
