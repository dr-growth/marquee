# Attribution

Marquee began as a study of **WordSaver** by Daniel Paiva, a word-clock screensaver for macOS.

- Repository: https://github.com/danielcspaiva/word-saver
- Author site: https://dcsp.dev
- License: MIT, Copyright (c) 2026 Daniel Paiva

What Marquee takes from it:

1. Code: the rules that turn a time into words, and the lookup from words to lit letters
   (`render-core/src/clock/core/`, apart from `marqueeGrid.ts`).
2. Techniques: a WKWebView inside a ScreenSaverView, and turning off WebKit's window occlusion
   detection (Apple FB13094564).
3. Look: Geist Mono on black with a glow.

The letter grid, themes, settings, wallpaper host, display handling and screensaver host are
Marquee's own.

WordSaver's license, and those of React and Geist Mono, are in
[THIRD-PARTY-NOTICES.txt](./THIRD-PARTY-NOTICES.txt), which ships inside the app and the
screensaver. The MIT license requires that notice in every copy, so keep it there.
