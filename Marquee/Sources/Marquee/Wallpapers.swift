import AppKit
import MarqueeCore
import PageHost

/// Keeps exactly one wallpaper window on every enabled screen, whatever the displays do.
///
/// Every trigger funnels into `requestReconcile`. A reconcile reads the screens and windows that
/// exist right now, asks the planner for the difference, and applies it, so running it again is
/// always safe. AppKit's screen list is unreliable for a moment after a display change, so each
/// request runs three passes: once things go quiet, then again at +1.5 s and +5 s.
final class Wallpapers {
    static let settleDelays: [TimeInterval] = [0.25, 1.75, 5.25]
    static let watchdogInterval: TimeInterval = 30
    static let staleAfter: TimeInterval = 150

    private let store: SettingsStore
    private let pageURL: URL
    private var windows: [DisplayKey: WallpaperWindow] = [:]
    private var passes: [DispatchWorkItem] = []
    private var watchdog: Timer?
    private var lastWatchdogCheck = Date()
    private let log = Log.logger("wallpaper")

    init(store: SettingsStore, pageURL: URL) {
        self.store = store
        self.pageURL = pageURL
    }

    func start() {
        requestReconcile("launch")
        let timer = Timer(timeInterval: Self.watchdogInterval, repeats: true) { [weak self] _ in self?.checkHeartbeats() }
        timer.tolerance = 5
        RunLoop.main.add(timer, forMode: .common)
        watchdog = timer
    }

    /// Longest a burst of triggers can hold back the first pass. A MacBook display posts screen
    /// parameter changes at its refresh rate (about 120 a second) while its brightness ramps after
    /// the lid opens, for up to 6 s. Waiting for quiet left the built-in screen blank that long.
    static let maxFirstPassWait: TimeInterval = 0.5

    private var burstStart: Date?
    private var repeatedTriggers = 0
    private var lastReason: String?

    func requestReconcile(_ reason: String) {
        let now = Date()
        if reason == lastReason, burstStart != nil {
            repeatedTriggers += 1
        } else {
            log.notice("trigger: \(reason, privacy: .public)")
            lastReason = reason
        }
        let start = burstStart ?? now
        burstStart = start
        let firstDelay = max(0, min(Self.settleDelays[0], start.timeIntervalSince(now) + Self.maxFirstPassWait))
        let delays = [firstDelay] + Self.settleDelays.dropFirst()
        passes.forEach { $0.cancel() }
        passes = delays.enumerated().map { index, delay in
            let item = DispatchWorkItem { [weak self] in
                guard let self else { return }
                if index == 0 {
                    if self.repeatedTriggers > 0 {
                        self.log.notice("trigger: \(reason, privacy: .public) repeated \(self.repeatedTriggers) more times")
                    }
                    self.burstStart = nil
                    self.repeatedTriggers = 0
                    self.lastReason = nil
                }
                self.reconcile(reason: reason, pass: index + 1)
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: item)
            return item
        }
    }

    /// The machine woke, unlocked or came back to this session. Pages could not tick while it was
    /// away, so restart their staleness clocks before judging them, then re-check the displays.
    func resume(_ reason: String) {
        resetHeartbeats()
        requestReconcile(reason)
    }

    func apply(_ settings: SettingsJSON) {
        windows.values.forEach { $0.page.apply(settings) }
    }

    func removeAll() {
        passes.forEach { $0.cancel() }
        for key in windows.keys.sorted() { remove(key) }
    }

    /// Debug: shove every window off its screen, so a reconcile must put it back.
    func displaceAll() {
        for (key, window) in windows {
            let wrong = window.frame.offsetBy(dx: 240, dy: 160)
            log.notice("debug: displaced \(key, privacy: .public) to \(Self.describe(wrong), privacy: .public)")
            window.setFrame(wrong, display: true)
        }
    }

    private func reconcile(reason: String, pass: Int) {
        let screens = Screens.current()
        let hidden = store.paused ? Set(screens.map(\.key)) : store.disabled
        let watching = Session.watchdogActive
        let now = Date()
        let current = windows.mapValues { window in
            HostedWindow(
                frame: window.frame,
                alive: !watching || now.timeIntervalSince(window.page.heartbeat) < Self.staleAfter
            )
        }
        let plan = planWindows(windows: current, screens: screens, hidden: hidden)
        let tag = "pass \(pass)/\(Self.settleDelays.count) [\(reason)]"
        let seen = screens.map { "\($0.key) id=\($0.displayID) \(Self.describe($0.frame))" }.joined(separator: ", ")

        switch plan {
        case .wait:
            log.notice("\(tag, privacy: .public): AppKit reports no screens, waiting for the next pass")
            return
        case .apply(let actions):
            log.notice("\(tag, privacy: .public): screens [\(seen, privacy: .public)] windows=\(self.windows.count) actions=\(actions.count)")
            actions.forEach(execute)
        }
        for window in windows.values {
            window.level = WallpaperWindow.desktopLevel
            window.orderFrontRegardless()
        }
    }

    private func execute(_ action: WindowAction) {
        switch action {
        case .create(let key, let frame):
            log.notice("create \(key, privacy: .public) at \(Self.describe(frame), privacy: .public)")
            let page = Page(pageURL: pageURL, kind: .wallpaper, settings: store.settings, label: key.description)
            let window = WallpaperWindow(frame: frame, page: page)
            windows[key] = window
            window.orderFrontRegardless()
        case .move(let key, let frame):
            guard let window = windows[key] else { return }
            log.notice("move \(key, privacy: .public) from \(Self.describe(window.frame), privacy: .public) to \(Self.describe(frame), privacy: .public)")
            window.setFrame(frame, display: true)
        case .remove(let key):
            remove(key)
        case .restart(let key):
            windows[key]?.page.restart(reason: "no heartbeat for \(Int(Self.staleAfter))s")
        }
    }

    private func remove(_ key: DisplayKey) {
        guard let window = windows.removeValue(forKey: key) else { return }
        log.notice("remove \(key, privacy: .public)")
        window.page.close()
        window.orderOut(nil)
        window.close()
    }

    private func checkHeartbeats() {
        let now = Date()
        let gap = now.timeIntervalSince(lastWatchdogCheck)
        lastWatchdogCheck = now
        // A late timer means this process was suspended or the Mac slept. The pages were frozen too,
        // so their silence proves nothing yet.
        if gap > Self.watchdogInterval * 3 {
            log.notice("watchdog: \(Int(gap))s since the last check, restarting heartbeat clocks")
            resetHeartbeats()
            return
        }
        guard Session.watchdogActive else { return }
        let stale = windows.filter { now.timeIntervalSince($0.value.page.heartbeat) >= Self.staleAfter }
        guard !stale.isEmpty else { return }
        for key in stale.keys.sorted() {
            let age = Int(now.timeIntervalSince(stale[key]!.page.heartbeat))
            log.notice("watchdog: \(key, privacy: .public) silent for \(age)s")
        }
        requestReconcile("watchdog")
    }

    private func resetHeartbeats() {
        lastWatchdogCheck = Date()
        windows.values.forEach { $0.page.resetHeartbeat() }
    }

    static func describe(_ rect: CGRect) -> String {
        "(\(Int(rect.minX)),\(Int(rect.minY)) \(Int(rect.width))x\(Int(rect.height)))"
    }
}

/// A borderless, click-through window between the desktop picture and the desktop icons.
final class WallpaperWindow: NSWindow {
    static let desktopLevel = NSWindow.Level(Int(CGWindowLevelForKey(.desktopIconWindow)) - 1)
    let page: Page

    init(frame: CGRect, page: Page) {
        self.page = page
        super.init(contentRect: frame, styleMask: [.borderless], backing: .buffered, defer: false)
        isOpaque = false
        backgroundColor = .clear
        hasShadow = false
        ignoresMouseEvents = true
        isReleasedWhenClosed = false
        collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
        level = Self.desktopLevel
        contentView = page.webView
        setFrame(frame, display: true)
    }

    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

enum Screens {
    static func current() -> [Screen] {
        NSScreen.screens.compactMap { nsScreen in
            guard let (key, id) = identity(of: nsScreen) else { return nil }
            return Screen(key: key, displayID: id, frame: nsScreen.frame)
        }
    }

    /// The display UUID, or nil while CoreGraphics has not caught up with AppKit.
    static func identity(of screen: NSScreen) -> (DisplayKey, CGDirectDisplayID)? {
        guard let id = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? CGDirectDisplayID,
              let uuid = CGDisplayCreateUUIDFromDisplayID(id)?.takeRetainedValue()
        else { return nil }
        return (DisplayKey(CFUUIDCreateString(nil, uuid) as String), id)
    }
}

enum Session {
    /// A page is expected to tick only while someone could be looking at it: the screen unlocked,
    /// this user's session in front, and the main display awake.
    static var watchdogActive: Bool {
        let info = CGSessionCopyCurrentDictionary() as? [String: Any] ?? [:]
        let locked = info["CGSSessionScreenIsLocked"] as? Bool ?? false
        let onConsole = info["kCGSSessionOnConsoleKey"] as? Bool ?? true
        return !locked && onConsole && CGDisplayIsAsleep(CGMainDisplayID()) == 0
    }
}
