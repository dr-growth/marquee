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
        // Add windows for new screens and resync frames for existing ones.
        // A screen rearrange (laptop opens with external connected, resolution change,
        // Space switch on multi-display) preserves displayID but mutates NSScreen.frame.
        // Without this resync the window keeps its old frame and the WKWebView reflows
        // to a stale viewport, briefly rendering at the wrong scale.
        for screen in NSScreen.screens {
            guard let id = screen.displayID else { continue }
            if let entry = entries[id] {
                if entry.window.frame != screen.frame {
                    entry.window.setFrame(screen.frame, display: true, animate: false)
                }
            } else {
                entries[id] = makeEntry(for: screen)
            }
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
        // Render-core bundle is copied into Resources/render-core-dist at build time
        // by `bun run build` (vite build + sync). SPM exposes it via Bundle.module.
        let candidateBundles: [Bundle] = [.module, .main]
        var foundURL: URL?
        for bundle in candidateBundles {
            if let u = bundle.url(forResource: "index", withExtension: "html", subdirectory: "render-core-dist") {
                foundURL = u
                break
            }
        }
        guard let htmlURL = foundURL else {
            NSLog("Marquee: render-core-dist/index.html not found in any bundle. Run `cd render-core && bun run build`.")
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
