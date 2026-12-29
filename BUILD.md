# Build Guide

## Layout

```
marquee/
├── render-core/        The web page: one self-contained index.html (see docs/CONTRACT.md).
├── Marquee/            Swift package for the Mac hosts.
│   ├── Sources/MarqueeCore/   Pure display planner. No AppKit. Unit tested.
│   ├── Sources/PageHost/      WKWebView bridge shared by the app and the screensaver.
│   ├── Sources/Marquee/       Menu bar app: wallpaper windows, settings window, menu.
│   ├── Sources/MarqueeSaver/  The screensaver view.
│   ├── Support/               Info.plists for the two bundles.
│   └── Tests/                 Planner tests (swift-testing).
├── scripts/            build.sh, install.sh, test.sh.
└── probe/              saver-harness.swift: runs the screensaver without installing it.
```

## Requirements

macOS 14 or later, the Swift 6 toolchain (Command Line Tools are enough, no Xcode), and `bun` to
build the page. A plain build is for your Mac only; `MARQUEE_UNIVERSAL=1` covers Apple silicon
and Intel.

## Build, test, install

```bash
scripts/build.sh        # build/Marquee.app and build/Marquee.saver, ad-hoc signed
scripts/test.sh         # planner tests
scripts/install.sh      # ~/Applications/Marquee.app and ~/Library/Screen Savers/Marquee.saver
```

`build.sh` builds `render-core` first if `render-core/dist/index.html` is missing, and refuses a
page that loads scripts or stylesheets from other files, since the hosts load one file.
`MARQUEE_PAGE=/path/to/index.html scripts/build.sh` bundles any other page.

`install.sh` refuses to run while Marquee is running. It stops any `legacyScreenSaver` process so
the new screensaver loads. After installing, choose Marquee in System Settings > Screen Saver, or
use Install Screen Saver in the Marquee menu.

To try a build without installing: `open build/Marquee.app`. Launch at Login needs the installed
copy in `~/Applications`.

To run the screensaver without installing it:

```bash
swift probe/saver-harness.swift build/Marquee.saver /tmp/saver.png
```

It loads the bundle the way legacyScreenSaver does, starts it in a small window, broadcasts
`com.apple.screensaver.willstop`, and checks that every instance tears down. It cannot reproduce
the sandbox, so the real screensaver still needs the checklist below.

## Release

```bash
export MARQUEE_IDENTITY="Developer ID Application: Your Name (TEAMID)"
export MARQUEE_NOTARY_PROFILE=marquee
scripts/release.sh      # build/Marquee-<version>.dmg, signed, notarized, stapled
```

This needs a paid Apple Developer account and two things set up once on the Mac that releases:

1. A Developer ID Application certificate in the login keychain. `security find-identity -v -p codesigning`
   prints its full name.
2. Notary credentials: `xcrun notarytool store-credentials marquee`, which asks for an Apple ID, the
   team ID and an app-specific password, and keeps them in the keychain.

Set the version in both files in `Marquee/Support/` first. Release only from a commit that passed
the hardware checklist below.

A customer reporting a bug can use Copy Problem Report in the Marquee menu. It puts versions,
displays and the app's log on the clipboard, and sends nothing.

## How the wallpaper stays up

- One window per display, keyed by the display's UUID. `CGDirectDisplayID` can change when the lid
  closes or a display reconnects; the UUID does not.
- Every trigger calls one reconcile: display reconfiguration, screen parameter changes, wake,
  screens waking, unlock, session switch, Space change. A reconcile compares the windows that exist
  with the screens that exist and applies the difference (`MarqueeCore/DisplayPlan.swift`). It
  runs 0.25 s after the last trigger, then again at +1.5 s and +5 s, because AppKit's screen list
  lags a display change. An empty screen list mid-transition changes nothing.
- If the web content process dies, the page reloads itself after 1 s, backing off to 60 s if it
  keeps dying before it ticks.
- The page posts a `tick` at least once a minute. If a page stays silent for 150 s while the
  screen is unlocked and awake, its web content process is replaced.
- Marquee holds no sleep assertion. `NSAppSleepDisabled` keeps App Nap off instead.
- Settings live in the app's defaults. The app copies them to
  `~/Library/Containers/com.apple.ScreenSaver.Engine.legacyScreenSaver/Data/Library/Application Support/Marquee/settings.json`,
  the only place the sandboxed screensaver can read. Until the system has run a legacy screensaver
  once, that container does not exist and the screensaver uses defaults.

## Watching it

```bash
log stream --style compact --predicate 'subsystem == "com.davidronen.marquee"'
```

| Line | Meaning |
|---|---|
| `trigger: <reason>` | Something asked for a reconcile. |
| `pass 1/3 [<reason>]: screens [...] windows=N actions=M` | What AppKit reported and how many changes followed. |
| `create / move / remove <uuid8>` | A window change. |
| `<uuid8> ready, web content pid N` | The page loaded. N is the process to kill when testing recovery. |
| `web content process terminated` then `reload` | The page crashed and is coming back. |
| `watchdog: <uuid8> silent for Ns` | A page stopped ticking. A fresh process follows. |
| `dark: <reason>` | Lock, sleep, screens asleep or session switched out. The watchdog holds. |

Debug hooks: `kill -USR1 <pid>` runs a reconcile as a display change would. `kill -USR2 <pid>`
first pushes every window off its screen, so the reconcile has to put it back. The menu's
Re-sync Displays does the same as USR1. `MARQUEE_OPEN_SETTINGS=1` opens the settings window at
launch, and `MARQUEE_PAGE` points a build at another page (`open --env` passes both).

## Hardware checklist

These steps need a person: they close the lid, lock the screen and unplug cables. Run the
`log stream` command above in a terminal on the external display, then go down the list. A step
fails if a screen shows black or the wrong size, if `pass 3/3` still reports `actions` above 0, or
if a display that already had a window gets `create` instead of `move`. Copy the log lines on any
failure. `7DBB10A7` is the G95SC on the machine this was built on; yours will differ.

| # | Do | Expect in the log | Expect on screen |
|---|---|---|---|
| 1 | Lid closed, external only. Launch Marquee. | `create <external>`, then `ready`. | Clock across the external. |
| 2 | Open the lid. | `display N added` or `moved`, passes listing two screens, `create` for the built-in, `move <external>` if its origin changed, `pass 3/3 ... actions=0`. | Clock on both screens, each sized to its own screen. |
| 3 | Close the lid again. | `remove` for the built-in, `move <external>` if needed, no `create <external>`. | Clock across the external, no black. |
| 4 | Lock (Control-Command-Q), wait a minute, unlock. | `dark: screen locked`, then `trigger: screen unlocked` and passes with `actions=0`. | Current time within a minute of unlocking. |
| 5 | Apple menu > Sleep. Wait two minutes. Wake. | `dark: system will sleep`, `trigger: system woke`, maybe `web content process terminated`, `reload`, `ready`. | Current time, no black. |
| 6 | `pmset displaysleepnow`, then press a key. | `dark: screens slept`, `trigger: screens woke`. | Current time. |
| 7 | Lid open: unplug the external, then plug it back in. | `remove <external>`, then `create <external>` after replugging. The built-in keeps its window throughout. | Clock returns on the external. |
| 8 | Switch Spaces, open a full-screen app, come back. | `trigger: active space changed`, passes with `actions=0`. | Clock on every desktop Space. |
| 9 | Leave the Mac unlocked and idle for 10 minutes. | No `watchdog` lines. | Time keeps up. |
| 10 | `pmset -g assertions \| grep -i marquee` | Nothing. | The Mac sleeps on its normal schedule. |
| 11 | Install the screensaver, pick Marquee, start it from a hot corner, dismiss it. | `saver` lines: `init`, `start: settings loaded`, `ready`; on dismiss `stop (willstop)`; 65 s later `idle for 65s, exiting`. | The clock in your colors, then your desktop. `pgrep -x legacyScreenSaver` prints nothing after 65 s. |
| 12 | Let the screensaver start over the lock screen, then unlock. | Step 11's saver lines, then step 4's lines. | Clock while locked, wallpaper clock after unlocking. |
| 13 | Change a setting in Settings, then start the screensaver. | `settings saved`, `screensaver settings written`. | The screensaver uses the new setting. |
