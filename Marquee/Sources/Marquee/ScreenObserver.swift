import AppKit

// Observes screen configuration changes (display add/remove/resolution change/sleep wake)
// and invokes the supplied callback so WallpaperWindowController can resync windows.

final class ScreenObserver {
    private let onChange: () -> Void
    private var token: NSObjectProtocol?

    init(onChange: @escaping () -> Void) {
        self.onChange = onChange
    }

    func start() {
        token = NotificationCenter.default.addObserver(
            forName: NSApplication.didChangeScreenParametersNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.onChange()
        }
    }

    func stop() {
        if let token = token {
            NotificationCenter.default.removeObserver(token)
            self.token = nil
        }
    }

    deinit { stop() }
}
