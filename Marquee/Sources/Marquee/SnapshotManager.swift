import AppKit
import WebKit

// Periodically snapshots the primary wallpaper WKWebView, writes the frame as PNG,
// and registers it as the desktop wallpaper image. loginwindow then reads that PNG
// at lock time, giving us a custom lock-screen visual (static frame).

final class SnapshotManager {
    private let controller: WallpaperWindowController
    private let intervalSeconds: TimeInterval
    private var timer: Timer?
    private let outputURL: URL
    private let ioQueue = DispatchQueue(label: "com.davidronen.marquee.snapshot.io")

    init(controller: WallpaperWindowController, intervalSeconds: TimeInterval = 60) {
        self.controller = controller
        self.intervalSeconds = intervalSeconds

        let fm = FileManager.default
        let appSupport = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        let dir = appSupport.appendingPathComponent("Marquee", isDirectory: true)
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
        self.outputURL = dir.appendingPathComponent("lock.png")
    }

    func start() {
        stop()
        timer = Timer.scheduledTimer(withTimeInterval: intervalSeconds, repeats: true) { [weak self] _ in
            self?.captureAndPublish()
        }
        // Kick off an immediate first capture once the webview has loaded (give it 3s).
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in
            self?.captureAndPublish()
        }
    }

    func stop() {
        timer?.invalidate()
        timer = nil
    }

    // MARK: - Internal

    private func captureAndPublish() {
        guard let webView = controller.primaryWebView() else { return }
        let config = WKSnapshotConfiguration()
        config.afterScreenUpdates = true
        webView.takeSnapshot(with: config) { [weak self] image, error in
            guard let self = self, let image = image else {
                if let error = error {
                    NSLog("Marquee snapshot error: \(error.localizedDescription)")
                }
                return
            }
            self.ioQueue.async {
                self.writeAtomic(image: image)
                self.registerAsWallpaper()
            }
        }
    }

    private func writeAtomic(image: NSImage) {
        guard
            let tiff = image.tiffRepresentation,
            let bitmap = NSBitmapImageRep(data: tiff),
            let png = bitmap.representation(using: .png, properties: [:])
        else {
            NSLog("Marquee snapshot: PNG encode failed")
            return
        }
        do {
            try png.write(to: outputURL, options: .atomic)
        } catch {
            NSLog("Marquee snapshot write error: \(error.localizedDescription)")
        }
    }

    private func registerAsWallpaper() {
        DispatchQueue.main.async {
            for screen in NSScreen.screens {
                do {
                    try NSWorkspace.shared.setDesktopImageURL(self.outputURL, for: screen, options: [:])
                } catch {
                    NSLog("Marquee setDesktopImageURL error on \(screen.localizedName): \(error.localizedDescription)")
                }
            }
        }
    }
}
