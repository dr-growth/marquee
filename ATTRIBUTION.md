# Attribution

Marquee's aesthetic DNA (Geist Mono typography, black-on-glow palette, monospaced letter-grid feel) was inspired by and originally studied from:

- **WordSaver** by Daniel Paiva (`danielcspaiva`)
  - Repository: https://github.com/danielcspaiva/word-saver
  - Author site: https://dcsp.dev
  - License: MIT (Copyright (c) 2026 Daniel Paiva)

WordSaver is a word-clock screensaver for macOS. Marquee is a separate product (scrolling text marquee with live wallpaper + lock-screen surfaces) that learned from WordSaver's:

1. WKWebView + ScreenSaverView wrapping pattern
2. App Nap mitigation via `_setWindowOcclusionDetectionEnabled:` private selector (Apple FB13094564)
3. Geist Mono typography choice
4. Black background + glow rendering of mono characters

A clone of WordSaver lives at `upstream-reference/` in this repository for study purposes only. None of WordSaver's source code is incorporated into Marquee's shipping binary.

If Daniel wishes attribution adjusted, removed, or expanded, contact: david@ronenventures.com.
