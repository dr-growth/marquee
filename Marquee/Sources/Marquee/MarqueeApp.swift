import AppKit

// Marquee: macOS live wallpaper micro-app.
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
    private var menubarController: MenubarController?
    private var screenObserver: ScreenObserver?
    private var activity: NSObjectProtocol?

    func applicationDidFinishLaunching(_ notification: Notification) {
        // App Nap mitigation: keep the process active so WKWebView animations don't get throttled.
        activity = ProcessInfo.processInfo.beginActivity(
            options: [.userInitiated, .idleSystemSleepDisabled],
            reason: "Marquee live wallpaper render"
        )

        wallpaperController = WallpaperWindowController()
        wallpaperController?.installOnAllScreens()

        menubarController = MenubarController()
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
        wallpaperController?.removeAll()
    }
}
