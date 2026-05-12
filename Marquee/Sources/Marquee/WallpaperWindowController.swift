import AppKit
import WebKit

// Owns one WallpaperWindow per NSScreen.
// Bridges TextConfig changes to the WKWebView via window.setText() JS calls.

final class WallpaperWindowController: NSObject {
    private struct ScreenEntry {
        let window: WallpaperWindow
        let webView: WKWebView
    }

    private var entries: [CGDirectDisplayID: ScreenEntry] = [:]
    private let textConfig: TextConfig
    private var textObserver: NSObjectProtocol?

    init(textConfig: TextConfig) {
        self.textConfig = textConfig
        super.init()
        textObserver = NotificationCenter.default.addObserver(
            forName: TextConfig.textDidChangeNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.broadcastText()
        }
    }

    deinit {
        if let textObserver = textObserver {
            NotificationCenter.default.removeObserver(textObserver)
        }
    }

    func installOnAllScreens() {
        let currentIDs = Set(NSScreen.screens.compactMap { $0.displayID })
        // Tear down windows for screens that disappeared.
        for id in entries.keys where !currentIDs.contains(id) {
            entries[id]?.window.orderOut(nil)
            entries.removeValue(forKey: id)
        }
        // Add windows for new screens.
        for screen in NSScreen.screens {
            guard let id = screen.displayID, entries[id] == nil else { continue }
            entries[id] = makeEntry(for: screen)
        }
    }

    func removeAll() {
        for entry in entries.values { entry.window.orderOut(nil) }
        entries.removeAll()
    }

    /// First entry suitable for snapshot pipeline (primary screen).
    func primaryWebView() -> WKWebView? {
        guard let main = NSScreen.main, let id = main.displayID else {
            return entries.values.first?.webView
        }
        return entries[id]?.webView ?? entries.values.first?.webView
    }

    // MARK: - Internal

    private func makeEntry(for screen: NSScreen) -> ScreenEntry {
        let window = WallpaperWindow(screen: screen)

        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        let webView = WKWebView(frame: window.contentLayoutRect, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.setValue(true, forKey: "drawsTransparentBackground")
        webView.layer?.backgroundColor = NSColor.black.cgColor

        // App Nap mitigation lifted from danielcspaiva/word-saver:
        // private selector disables window-occlusion detection so WKWebView
        // keeps rendering when occluded by user windows. (Apple FB13094564.)
        let sel = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
        if webView.responds(to: sel) {
            webView.perform(sel, with: false)
        }

        window.contentView = webView
        loadHTML(into: webView)
        window.orderFront(nil)

        return ScreenEntry(window: window, webView: webView)
    }

    private func loadHTML(into webView: WKWebView) {
        // Render-core bundle is copied into the app's Resources/render-core-dist directory at build time.
        guard let htmlURL = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "render-core-dist") else {
            // Dev fallback: try a hard-coded path during scaffolding.
            let devPath = "\(FileManager.default.currentDirectoryPath)/../render-core/dist/index.html"
            let url = URL(fileURLWithPath: devPath)
            let dir = url.deletingLastPathComponent()
            webView.loadFileURL(url, allowingReadAccessTo: dir)
            return
        }
        let resourceDir = htmlURL.deletingLastPathComponent()
        let urlWithText = URL(string: "\(htmlURL.absoluteString)?text=\(encode(textConfig.text))")!
        webView.loadFileURL(urlWithText, allowingReadAccessTo: resourceDir)
    }

    private func broadcastText() {
        let safe = textConfig.text.replacingOccurrences(of: "\"", with: "\\\"")
        let js = "window.setText && window.setText(\"\(safe)\");"
        for entry in entries.values {
            entry.webView.evaluateJavaScript(js, completionHandler: nil)
        }
    }

    private func encode(_ s: String) -> String {
        s.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? s
    }
}

private extension NSScreen {
    var displayID: CGDirectDisplayID? {
        deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? CGDirectDisplayID
    }
}
