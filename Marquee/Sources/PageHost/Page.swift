import AppKit
import WebKit

/// Which surface hosts the page. The page hides its customiser for wallpaper and screensaver.
public enum HostKind: String {
    case wallpaper, screensaver, settings
}

/// Settings as the page defines them (docs/CONTRACT.md): a JSON object. Hosts store and forward it
/// without interpreting it; the page's parseSettings is the only place that knows the fields.
public struct SettingsJSON: Equatable {
    public let data: Data

    /// Accepts only a JSON object. Anything else is rejected at the boundary.
    public init?(data: Data) {
        guard (try? JSONSerialization.jsonObject(with: data)) is [String: Any] else { return nil }
        self.data = data
    }

    init?(object: Any) {
        guard object is [String: Any],
              let data = try? JSONSerialization.data(withJSONObject: object, options: [.sortedKeys])
        else { return nil }
        self.data = data
    }

    var javaScript: String { String(decoding: data, as: UTF8.self) }
}

public enum PageMessage {
    case ready
    case tick
    case settings(SettingsJSON)
}

/// One WKWebView running the Marquee page.
///
/// It injects `window.__MARQUEE__` before the page's scripts run, relays the page's messages,
/// records a heartbeat, and reloads itself when its web content process dies.
public final class Page: NSObject {
    public let webView: WKWebView
    /// The last moment the page proved it was alive: a load starting, a tick, or a resume.
    public private(set) var heartbeat = Date()
    public var onMessage: ((PageMessage) -> Void)?

    private let html: String
    private let baseURL: URL
    private let kind: HostKind
    private let label: String
    private let log = Log.logger("page")
    private var settings: SettingsJSON?
    private var crashesSinceTick = 0
    private var pendingReload: DispatchWorkItem?

    /// - Parameters:
    ///   - pageURL: the single-file page, `index.html`.
    ///   - label: names this page in log lines, such as a display UUID prefix.
    public init(pageURL: URL, kind: HostKind, settings: SettingsJSON?, label: String) {
        self.kind = kind
        self.label = label
        self.settings = settings
        self.baseURL = pageURL
        do {
            html = try String(contentsOf: pageURL, encoding: .utf8)
        } catch {
            log.error("\(label, privacy: .public) page unreadable at \(pageURL.path, privacy: .public): \(error.localizedDescription, privacy: .public)")
            html = "<body style='background:#000;color:#f55;font:20px -apple-system;padding:40px'>Marquee could not read its page: \(pageURL.path)</body>"
        }

        let config = WKWebViewConfiguration()
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()

        config.userContentController.add(WeakMessageHandler(self), name: "marquee")
        installUserScript()
        webView.navigationDelegate = self
        webView.autoresizingMask = [.width, .height]
        webView.setValue(false, forKey: "drawsBackground")
        webView.allowsMagnification = false
        webView.isInspectable = true

        // WebKit stops rendering a view whose window it believes is occluded. A wallpaper window is
        // always "occluded" by the user's windows, so turn that detection off. Private selector,
        // Apple FB13094564; lifted from danielcspaiva/word-saver.
        let occlusion = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
        // The selector takes a BOOL, so perform(_:with:) (which passes an object) does nothing.
        // Call the implementation with the C signature, then log what WebKit reports.
        if let imp = webView.method(for: occlusion), webView.responds(to: occlusion) {
            typealias SetBool = @convention(c) (AnyObject, Selector, Bool) -> Void
            unsafeBitCast(imp, to: SetBool.self)(webView, occlusion, false)
        }
        log.notice("\(self.label, privacy: .public) occlusion detection \(String(describing: self.webView.value(forKey: "_windowOcclusionDetectionEnabled")), privacy: .public)")
        load()
    }

    /// Hands the page new settings without a reload, and keeps them for any later reload.
    public func apply(_ settings: SettingsJSON) {
        self.settings = settings
        installUserScript()
        webView.evaluateJavaScript("window.marquee && window.marquee.apply(\(settings.javaScript))")
    }

    /// Gives a silent page a new web content process. Reloading in place is not enough: a hung
    /// process takes the reload and stays hung. Killing it hands recovery to the crash path below.
    public func restart(reason: String) {
        let pid = webContentPID
        log.notice("\(self.label, privacy: .public) restart: \(reason, privacy: .public); killing web content pid \(pid)")
        if pid > 0, Self.isWebContent(pid_t(pid)) {
            kill(pid_t(pid), SIGKILL)
        } else {
            load()
        }
    }

    /// Guards the kill above against a PID the system has already handed to another process.
    private static func isWebContent(_ pid: pid_t) -> Bool {
        var path = [CChar](repeating: 0, count: 4096)
        guard proc_pidpath(pid, &path, UInt32(path.count)) > 0 else { return false }
        return String(cString: path).contains("WebContent")
    }

    /// Starts the staleness clock over, for when the page could not tick (sleep, lock).
    public func resetHeartbeat() {
        heartbeat = Date()
    }

    /// Stops the page and breaks the web view's strong hold on its handler.
    public func close() {
        pendingReload?.cancel()
        webView.navigationDelegate = nil
        webView.configuration.userContentController.removeScriptMessageHandler(forName: "marquee")
        webView.configuration.userContentController.removeAllUserScripts()
        webView.stopLoading()
        webView.removeFromSuperview()
    }

    private func load() {
        pendingReload?.cancel()
        pendingReload = nil
        heartbeat = Date()
        webView.loadHTMLString(html, baseURL: baseURL)
    }

    /// The web content process behind this view, for log lines and for restart. Private WebKit property.
    private var webContentPID: Int {
        guard webView.responds(to: NSSelectorFromString("_webProcessIdentifier")) else { return 0 }
        return webView.value(forKey: "_webProcessIdentifier") as? Int ?? 0
    }

    private func installUserScript() {
        let source = "window.__MARQUEE__ = { settings: \(settings?.javaScript ?? "null"), host: \"\(kind.rawValue)\" };"
        let controller = webView.configuration.userContentController
        controller.removeAllUserScripts()
        controller.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    fileprivate func receive(_ body: Any) {
        guard let message = body as? [String: Any], let type = message["type"] as? String else { return }
        switch type {
        case "ready":
            heartbeat = Date()
            log.notice("\(self.label, privacy: .public) ready, web content pid \(self.webContentPID)")
            onMessage?(.ready)
        case "tick":
            heartbeat = Date()
            crashesSinceTick = 0
            log.debug("\(self.label, privacy: .public) tick \(message["words"] as? String ?? "", privacy: .public)")
            onMessage?(.tick)
        case "settings" where kind == .settings:
            guard let settings = message["settings"].flatMap(SettingsJSON.init(object:)) else {
                log.error("\(self.label, privacy: .public) ignored settings that are not a JSON object")
                return
            }
            onMessage?(.settings(settings))
        default:
            break
        }
    }
}

extension Page: WKNavigationDelegate {
    /// The web content process dies across sleep, under memory pressure, or when killed. Without
    /// this the view stays black or frozen forever. Back off if it keeps dying before a tick.
    public func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        crashesSinceTick += 1
        let delay = min(60, 1 << min(crashesSinceTick - 1, 6))
        log.error("\(self.label, privacy: .public) web content process terminated (\(self.crashesSinceTick) since last tick); reload in \(delay)s")
        let item = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.log.notice("\(self.label, privacy: .public) reload after web content process terminated")
            self.load()
        }
        pendingReload?.cancel()
        pendingReload = item
        DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(delay), execute: item)
    }

    public func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        log.error("\(self.label, privacy: .public) navigation failed: \(error.localizedDescription, privacy: .public)")
    }

    public func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        log.error("\(self.label, privacy: .public) load failed: \(error.localizedDescription, privacy: .public)")
    }
}

/// WKUserContentController retains its handlers. Holding the page weakly lets it deallocate.
private final class WeakMessageHandler: NSObject, WKScriptMessageHandler {
    weak var page: Page?
    init(_ page: Page) { self.page = page }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        page?.receive(message.body)
    }
}
