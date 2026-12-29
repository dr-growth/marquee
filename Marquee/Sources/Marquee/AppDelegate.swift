import AppKit
import MarqueeCore
import PageHost
import ServiceManagement

final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate {
    private let log = Log.logger("app")
    private let store = SettingsStore()
    private let events = SystemEvents()
    private var wallpapers: Wallpapers!
    private var settingsWindow: SettingsWindow!
    private var statusItem: NSStatusItem!
    private var signalSources: [DispatchSourceSignal] = []

    func applicationDidFinishLaunching(_ notification: Notification) {
        let pageURL = Self.pageURL
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "dev"
        log.notice("launch \(version, privacy: .public) pid=\(ProcessInfo.processInfo.processIdentifier) page=\(pageURL.path, privacy: .public)")

        wallpapers = Wallpapers(store: store, pageURL: pageURL)
        settingsWindow = SettingsWindow(store: store, pageURL: pageURL)
        settingsWindow.onChange = { [weak self] settings in
            self?.store.save(settings)
            self?.wallpapers.apply(settings)
        }

        events.displaysChanged = { [weak self] reason in self?.wallpapers.requestReconcile(reason) }
        events.cameBack = { [weak self] reason in self?.wallpapers.resume(reason); self?.store.syncSaverFile() }
        events.wentDark = { [weak self] reason in self?.log.notice("dark: \(reason, privacy: .public)"); self?.store.syncSaverFile() }
        events.start()

        installStatusItem()
        installSignals()
        store.syncSaverFile()
        wallpapers.start()
        if ProcessInfo.processInfo.environment["MARQUEE_OPEN_SETTINGS"] != nil { settingsWindow.show() }
    }

    func applicationWillTerminate(_ notification: Notification) {
        log.notice("quit")
        wallpapers.removeAll()
    }

    /// `MARQUEE_PAGE` points a development build at any page; a bundled app uses its own copy.
    private static var pageURL: URL {
        if let path = ProcessInfo.processInfo.environment["MARQUEE_PAGE"] {
            return URL(fileURLWithPath: path)
        }
        return Bundle.main.resourceURL!.appendingPathComponent("index.html")
    }

    // MARK: Menu bar

    private func installStatusItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        statusItem.button?.image = NSImage(systemSymbolName: "clock", accessibilityDescription: "Marquee")
        let menu = NSMenu()
        menu.delegate = self
        statusItem.menu = menu
    }

    /// Opening Marquee again (Finder, Spotlight, the Dock) while it runs opens Settings. The menu
    /// bar icon is easy to lose in a full menu bar; this is the way back in.
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        settingsWindow.show()
        return false
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        store.syncSaverFile()
        menu.removeAllItems()
        menu.addItem(ActionItem("Settings…", key: ",") { [weak self] in self?.settingsWindow.show() })
        menu.addItem(.separator())

        menu.addItem(.sectionHeader(title: "Show on"))
        for screen in NSScreen.screens {
            guard let (key, _) = Screens.identity(of: screen) else { continue }
            let on = !store.disabled.contains(key)
            menu.addItem(ActionItem(screen.localizedName, state: on) { [weak self] in
                guard let self else { return }
                if on { self.store.disabled.insert(key) } else { self.store.disabled.remove(key) }
                self.wallpapers.requestReconcile("menu: \(screen.localizedName) \(on ? "off" : "on")")
            })
        }
        menu.addItem(ActionItem("Pause", state: store.paused) { [weak self] in
            guard let self else { return }
            self.store.paused.toggle()
            self.wallpapers.requestReconcile(self.store.paused ? "menu: paused" : "menu: resumed")
        })
        menu.addItem(.separator())

        let inApp = Bundle.main.bundleURL.pathExtension == "app"
        let login = SMAppService.mainApp
        menu.addItem(ActionItem("Launch at Login", state: login.status == .enabled, enabled: inApp) { [weak self] in
            self?.toggleLaunchAtLogin()
        })
        let saver = Bundle.main.url(forResource: "Marquee", withExtension: "saver")
        menu.addItem(ActionItem("Install Screen Saver…", enabled: saver != nil) {
            if let saver { NSWorkspace.shared.open(saver) }
        })
        menu.addItem(ActionItem("Screen Saver Settings…") {
            NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.ScreenSaver-Settings.extension")!)
        })
        menu.addItem(.separator())
        menu.addItem(ActionItem("Re-sync Displays") { [weak self] in
            self?.wallpapers.requestReconcile("menu: re-sync displays")
        })
        menu.addItem(ActionItem("Copy Problem Report") { [weak self] in
            guard let self else { return }
            ProblemReport.copyToClipboard(paused: self.store.paused, displaysOff: self.store.disabled.count)
        })
        menu.addItem(ActionItem("Quit Marquee", key: "q") { NSApp.terminate(nil) })
    }

    private func toggleLaunchAtLogin() {
        let login = SMAppService.mainApp
        do {
            if login.status == .enabled { try login.unregister() } else { try login.register() }
        } catch {
            log.error("launch at login: \(error.localizedDescription, privacy: .public)")
        }
        log.notice("launch at login status=\(login.status.rawValue)")
        if login.status == .requiresApproval { SMAppService.openSystemSettingsLoginItems() }
    }

    // MARK: Signals

    /// `kill -USR1 <pid>` runs a reconcile, as a display change would.
    /// `kill -USR2 <pid>` first shoves every window off its screen, so the reconcile must repair it.
    private func installSignals() {
        let handlers: [(Int32, () -> Void)] = [
            (SIGUSR1, { [weak self] in self?.wallpapers.requestReconcile("signal USR1") }),
            (SIGUSR2, { [weak self] in
                self?.wallpapers.displaceAll()
                self?.wallpapers.requestReconcile("signal USR2 after displacing windows")
            }),
        ]
        for (number, handler) in handlers {
            signal(number, SIG_IGN)
            let source = DispatchSource.makeSignalSource(signal: number, queue: .main)
            source.setEventHandler(handler: handler)
            source.resume()
            signalSources.append(source)
        }
    }
}

/// A menu item that runs a closure.
private final class ActionItem: NSMenuItem {
    private let handler: () -> Void

    init(_ title: String, key: String = "", state: Bool? = nil, enabled: Bool = true, handler: @escaping () -> Void) {
        self.handler = handler
        super.init(title: title, action: #selector(fire), keyEquivalent: key)
        target = self
        isEnabled = enabled
        if let state { self.state = state ? .on : .off }
    }

    @available(*, unavailable)
    required init(coder: NSCoder) { fatalError("unused") }

    @objc private func fire() { handler() }
}
