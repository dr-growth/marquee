import AppKit
import WebKit

// A borderless transparent NSWindow pinned just below desktop icons,
// hosting a WKWebView that renders the marquee.

final class WallpaperWindow: NSWindow {
    init(screen: NSScreen) {
        let frame = screen.frame
        super.init(
            contentRect: frame,
            styleMask: [.borderless],
            backing: .buffered,
            defer: false
        )
        self.setFrame(frame, display: true)
        self.isOpaque = false
        self.backgroundColor = .clear
        self.hasShadow = false
        self.ignoresMouseEvents = true
        self.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
        self.isReleasedWhenClosed = false
        // Sit just below desktop icons so icons remain visible and clickable.
        self.level = .init(Int(CGWindowLevelForKey(.desktopIconWindow)) - 1)
    }

    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}
