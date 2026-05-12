# Build Guide

## Layout

```
marquee/
├── render-core/           Vite + React + Tailwind. Produces dist/ static bundle.
├── Marquee/               Swift app (SPM scaffold). Sources/Marquee/ contains AppKit code.
├── upstream-reference/    Study-only clone of danielcspaiva/word-saver.
├── probe/                 Diagnostic scripts (lock-screen-probe.swift).
└── marketing/             Landing-page drafts, pricing, distribution.
```

## Local dev

### 1. Build render-core

```bash
cd render-core
bun install
bun run build              # outputs render-core/dist/
```

For browser dev (no Marquee app yet):

```bash
bun run dev                # http://localhost:5173 — defaults to "HI WORLD I'M DAVID'S MAC"
# Or pass custom text:
# open "http://localhost:5173/?text=HELLO%20FROM%20MARQUEE"
```

### 2. Wire render-core into Marquee/

```bash
cd Marquee/Sources/Marquee/Resources
ln -s ../../../../render-core/dist render-core-dist
```

### 3. Build the Swift app

Two paths:

**(a) SwiftPM CLI (fastest dev iteration, produces unbundled binary):**

```bash
cd Marquee
swift build
swift run Marquee
```

The binary won't have an `.app` bundle, but it'll launch and render. Useful for quick tests of window-level / WKWebView behavior.

**(b) Xcode (produces a real `Marquee.app` bundle, required for SMAppService launch-at-login + Developer ID signing):**

1. Open Xcode → File → New → Project → macOS App
2. Product Name: `Marquee`, Language: Swift, Interface: AppKit, Use Core Data: No
3. Save to `Marquee/` directory (let Xcode create `Marquee.xcodeproj`)
4. Delete the generated `AppDelegate.swift`, `ContentView.swift`, etc.
5. Drag `Sources/Marquee/*.swift` and `Info.plist` into the project navigator
6. In Target → General → set `LSUIElement = YES` in Info
7. In Target → Signing & Capabilities → set team to your personal Apple ID
8. Build & Run.

## Lock-screen probe (run once before relying on snapshot pipeline)

```bash
cd probe
swift lock-screen-probe.swift
# Then press Cmd+Ctrl+Q. Observe lock screen background.
# Red panel with text = WIN, snapshot pipeline is viable.
# Old wallpaper = FAIL, lock-screen sub-feature must be cut.
```

## ISC tracking

See [`work/prds/2026-05-12_marquee-app.md`](../../work/prds/2026-05-12_marquee-app.md) in PAIOS for the 24 ISC criteria and verification state.

## Next steps after scaffold

1. Run lock-screen probe → confirm or kill the lock-screen sub-feature.
2. `cd render-core && bun install && bun run build` to produce first dist/.
3. Symlink `render-core/dist` into `Marquee/Sources/Marquee/Resources/render-core-dist`.
4. Either `swift run Marquee` (quick test) or create Xcode project for full app bundle.
5. Tune marquee scroll speed, filler density, font size against actual desktop.
