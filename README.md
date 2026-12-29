# Marquee

> *Your Mac, on display.*

A word clock that lives on your desktop. It runs as your Mac's wallpaper, as your Mac's
screensaver, and in any browser, so a tablet or a TV can show it too.

## Status

Pre-release. Built and tested on macOS 26; signing and notarization are not set up yet.

## What it does

| Surface | Behavior |
|---|---|
| Desktop wallpaper | The clock on every display, behind your icons, click-through. Survives lid open and close, display changes, sleep and lock. |
| Screensaver | The same clock, with the same settings, when the Mac idles or locks. |
| Browser | The same page, full screen on a phone, a tablet or a TV. Add it to the home screen, open it once online, and it opens with no connection after that. |
| Menu bar | Settings, per-display on and off, pause, launch at login, install the screensaver. |

## How it works

One web page renders the clock (`render-core/`). Every surface hosts that page and never draws
anything itself. The page and its hosts share one contract: [`docs/CONTRACT.md`](docs/CONTRACT.md).

On the Mac, a menu bar app keeps one click-through window per display, each running the page in a
WKWebView. A screensaver bundle runs the same page inside macOS's screensaver host. Details, and
the checklist for testing display changes, are in [`BUILD.md`](BUILD.md).

## Build

```bash
scripts/build.sh     # build/Marquee.app and build/Marquee.saver
scripts/install.sh   # into ~/Applications and ~/Library/Screen Savers
```

## Distribution plan (v1)

Direct download from `marquee.app`. Gumroad checkout. $4.99 one-time. Developer ID signed,
notarized. App Store later; that needs the private WebKit calls removed.

## Credits

Inspired by [WordSaver by Daniel Paiva](https://github.com/danielcspaiva/word-saver). See [ATTRIBUTION.md](./ATTRIBUTION.md).

## License

MIT. See [LICENSE](./LICENSE).
