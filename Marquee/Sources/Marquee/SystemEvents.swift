import AppKit
import PageHost

/// Turns every system signal that can move, wake or lock the displays into one of three calls.
final class SystemEvents {
    var displaysChanged: (String) -> Void = { _ in }
    var cameBack: (String) -> Void = { _ in }
    var wentDark: (String) -> Void = { _ in }

    private var tokens: [(NotificationCenter, NSObjectProtocol)] = []

    func start() {
        let app = NotificationCenter.default
        let workspace = NSWorkspace.shared.notificationCenter
        let distributed = DistributedNotificationCenter.default()

        observe(app, NSApplication.didChangeScreenParametersNotification) { $0.displaysChanged("screen parameters changed") }
        observe(workspace, NSWorkspace.activeSpaceDidChangeNotification) { $0.displaysChanged("active space changed") }

        observe(workspace, NSWorkspace.didWakeNotification) { $0.cameBack("system woke") }
        observe(workspace, NSWorkspace.screensDidWakeNotification) { $0.cameBack("screens woke") }
        observe(workspace, NSWorkspace.sessionDidBecomeActiveNotification) { $0.cameBack("session became active") }
        observe(distributed, Notification.Name("com.apple.screenIsUnlocked")) { $0.cameBack("screen unlocked") }

        observe(workspace, NSWorkspace.willSleepNotification) { $0.wentDark("system will sleep") }
        observe(workspace, NSWorkspace.screensDidSleepNotification) { $0.wentDark("screens slept") }
        observe(workspace, NSWorkspace.sessionDidResignActiveNotification) { $0.wentDark("session resigned active") }
        observe(distributed, Notification.Name("com.apple.screenIsLocked")) { $0.wentDark("screen locked") }

        CGDisplayRegisterReconfigurationCallback(displayReconfigured, Unmanaged.passUnretained(self).toOpaque())
    }

    private func observe(_ center: NotificationCenter, _ name: Notification.Name, _ handler: @escaping (SystemEvents) -> Void) {
        let token = center.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
            if let self { handler(self) }
        }
        tokens.append((center, token))
    }
}

/// CoreGraphics reports each display's change separately, before and after it happens. AppKit's
/// screen list can lag both, which is why reconcile re-checks after the burst ends.
private let displayReconfigured: CGDisplayReconfigurationCallBack = { display, flags, userInfo in
    guard let userInfo, !flags.contains(.beginConfigurationFlag) else { return }
    let events = Unmanaged<SystemEvents>.fromOpaque(userInfo).takeUnretainedValue()
    let names: [(CGDisplayChangeSummaryFlags, String)] = [
        (.addFlag, "added"), (.removeFlag, "removed"), (.movedFlag, "moved"), (.setMainFlag, "became main"),
        (.setModeFlag, "mode changed"), (.enabledFlag, "enabled"), (.disabledFlag, "disabled"),
        (.mirrorFlag, "mirrored"), (.unMirrorFlag, "unmirrored"), (.desktopShapeChangedFlag, "desktop shape changed"),
    ]
    let what = names.filter { flags.contains($0.0) }.map(\.1).joined(separator: ", ")
    DispatchQueue.main.async { events.displaysChanged("display \(display) \(what.isEmpty ? "reconfigured" : what)") }
}
