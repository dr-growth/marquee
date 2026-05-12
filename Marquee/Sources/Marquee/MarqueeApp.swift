import AppKit

// Marquee — macOS live wallpaper + lock-screen + screensaver micro-app.
// Entry point. Sets up the application delegate, suppresses Dock icon, kicks off subsystems.

@main
struct MarqueeMain {
    static func main() {
        let app = NSApplication.shared
        let delegate = AppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.accessory) // No Dock icon (also enforced via Info.plist LSUIElement=YES once bundled)
        app.run()
    }
}

// MARK: - AppDelegate

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var wallpaperController: WallpaperWindowController?
    private var snapshotManager: SnapshotManager?
    private var menubarController: MenubarController?
    private var screenObserver: ScreenObserver?
    private var activity: NSObjectProtocol?
    private var originalWallpapers: [CGDirectDisplayID: URL] = [:]

    func applicationDidFinishLaunching(_ notification: Notification) {
        // Snapshot the user's current wallpaper per screen so we can restore on quit (ISC 17).
        captureOriginalWallpapers()

        // App Nap mitigation: keep the process active so WKWebView animations don't get throttled.
        activity = ProcessInfo.processInfo.beginActivity(
            options: [.userInitiated, .idleSystemSleepDisabled],
            reason: "Marquee live wallpaper render"
        )

        let textConfig = TextConfig.shared
        wallpaperController = WallpaperWindowController(textConfig: textConfig)
        wallpaperController?.installOnAllScreens()

        snapshotManager = SnapshotManager(controller: wallpaperController!)
        snapshotManager?.start()

        menubarController = MenubarController(textConfig: textConfig, wallpaperController: wallpaperController!)
        menubarController?.install()

        screenObserver = ScreenObserver { [weak self] in
            self?.wallpaperController?.installOnAllScreens()
        }
        screenObserver?.start()
    }

    func applicationWillTerminate(_ notification: Notification) {
        if let activity = activity {
            ProcessInfo.processInfo.endActivity(activity)
        }
        snapshotManager?.stop()
        wallpaperController?.removeAll()
        restoreOriginalWallpapers()
    }

    private func captureOriginalWallpapers() {
        for screen in NSScreen.screens {
            guard
                let id = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? CGDirectDisplayID,
                let url = NSWorkspace.shared.desktopImageURL(for: screen)
            else { continue }
            originalWallpapers[id] = url
        }
    }

    private func restoreOriginalWallpapers() {
        for screen in NSScreen.screens {
            guard
                let id = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? CGDirectDisplayID,
                let url = originalWallpapers[id]
            else { continue }
            try? NSWorkspace.shared.setDesktopImageURL(url, for: screen, options: [:])
        }
    }
}
