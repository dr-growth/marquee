import AppKit
import PageHost

/// The customiser: the same page, in settings mode, in an ordinary window.
final class SettingsWindow: NSObject, NSWindowDelegate {
    var onChange: (SettingsJSON) -> Void = { _ in }

    private let store: SettingsStore
    private let pageURL: URL
    private var window: NSWindow?
    private var page: Page?

    init(store: SettingsStore, pageURL: URL) {
        self.store = store
        self.pageURL = pageURL
    }

    func show() {
        if window == nil {
            let page = Page(pageURL: pageURL, kind: .settings, settings: store.settings, label: "settings")
            page.onMessage = { [weak self] message in
                if case .settings(let settings) = message { self?.onChange(settings) }
            }
            let window = NSWindow(
                contentRect: NSRect(x: 0, y: 0, width: 1100, height: 720),
                styleMask: [.titled, .closable, .miniaturizable, .resizable],
                backing: .buffered,
                defer: false
            )
            window.title = "Marquee"
            window.backgroundColor = .black
            window.isReleasedWhenClosed = false
            window.contentView = page.webView
            window.delegate = self
            window.center()
            self.window = window
            self.page = page
        }
        NSApp.activate()
        window?.makeKeyAndOrderFront(nil)
    }

    func windowWillClose(_ notification: Notification) {
        page?.close()
        page = nil
        window = nil
    }
}
