import AppKit
import PageHost
import ScreenSaver

/// The Marquee page as a screensaver.
///
/// macOS 14 and later host savers in legacyScreenSaver, which breaks the documented lifecycle:
/// stopAnimation is called only for the System Settings preview, every activation creates a new
/// view while the old ones live on, and the process never exits. So this view:
/// - builds its web view in startAnimation, never in init, and treats preview and full screen alike;
/// - tears it down on stopAnimation or on the `com.apple.screensaver.willstop` broadcast;
/// - retires for good on willstop, so a later start on a stale instance does nothing;
/// - exits the process after 65 s with nothing running, so stale instances cannot pile up.
/// Source: https://wadetregaskis.com/how-to-make-a-macos-screen-saver/
@objc(MarqueeSaverView)
public final class MarqueeSaverView: ScreenSaverView {
    private static let log = Log.logger("saver")
    private static let idleExitDelay: TimeInterval = 65
    private static var running = 0
    private static var idleExit: DispatchWorkItem?

    private var page: Page?
    private var retired = false

    public override init?(frame: NSRect, isPreview: Bool) {
        super.init(frame: frame, isPreview: isPreview)
        animationTimeInterval = 3600
        DistributedNotificationCenter.default().addObserver(
            self, selector: #selector(willStop), name: Notification.Name("com.apple.screensaver.willstop"), object: nil
        )
        Self.log.notice("init preview=\(isPreview) frame=\(Int(frame.width))x\(Int(frame.height)) pid=\(ProcessInfo.processInfo.processIdentifier)")
    }

    public required init?(coder: NSCoder) {
        super.init(coder: coder)
    }

    public override func draw(_ rect: NSRect) {
        NSColor.black.setFill()
        rect.fill()
    }

    public override func startAnimation() {
        super.startAnimation()
        guard !retired, page == nil else { return }
        Self.idleExit?.cancel()
        Self.running += 1

        let bundle = Bundle(for: MarqueeSaverView.self)
        let pageURL = bundle.url(forResource: "index", withExtension: "html")
            ?? bundle.bundleURL.appendingPathComponent("Contents/Resources/index.html")
        let settings = SaverSettingsFile.read()
        let page = Page(pageURL: pageURL, kind: .screensaver, settings: settings, label: isPreview ? "saver-preview" : "saver")
        page.webView.frame = bounds
        addSubview(page.webView)
        self.page = page
        Self.log.notice("start: settings \(settings == nil ? "missing, using defaults" : "loaded", privacy: .public)")
    }

    public override func stopAnimation() {
        super.stopAnimation()
        teardown("stopAnimation")
    }

    public override func animateOneFrame() {}

    @objc private func willStop() {
        retired = true
        DistributedNotificationCenter.default().removeObserver(self)
        teardown("willstop")
    }

    private func teardown(_ reason: String) {
        guard let page else { return }
        page.close()
        self.page = nil
        Self.running -= 1
        Self.log.notice("stop (\(reason, privacy: .public)), \(Self.running) still running")
        guard Self.running == 0 else { return }
        let exit = DispatchWorkItem {
            Self.log.notice("idle for \(Int(Self.idleExitDelay))s, exiting")
            Darwin.exit(0)
        }
        Self.idleExit = exit
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.idleExitDelay, execute: exit)
    }
}
