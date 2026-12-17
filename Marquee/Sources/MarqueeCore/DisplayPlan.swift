import CoreGraphics

/// A physical display, identified by its CoreGraphics UUID.
///
/// CGDirectDisplayID is not stable: it can change when the lid closes or a display reconnects.
/// The UUID is what macOS itself uses to remember a display's arrangement.
public struct DisplayKey: Hashable, Comparable, Sendable, CustomStringConvertible {
    public let uuid: String
    public init(_ uuid: String) { self.uuid = uuid }
    public static func < (a: DisplayKey, b: DisplayKey) -> Bool { a.uuid < b.uuid }
    public var description: String { String(uuid.prefix(8)) }
}

/// A screen as AppKit reports it right now.
public struct Screen: Equatable, Sendable {
    public let key: DisplayKey
    public let displayID: UInt32
    public let frame: CGRect
    public init(key: DisplayKey, displayID: UInt32, frame: CGRect) {
        self.key = key
        self.displayID = displayID
        self.frame = frame
    }
}

/// A wallpaper window as it exists right now: its actual frame and whether its page is alive.
public struct HostedWindow: Equatable, Sendable {
    public let frame: CGRect
    public let alive: Bool
    public init(frame: CGRect, alive: Bool) {
        self.frame = frame
        self.alive = alive
    }
}

public enum WindowAction: Equatable, Sendable {
    case remove(DisplayKey)
    case move(DisplayKey, CGRect)
    case create(DisplayKey, CGRect)
    case restart(DisplayKey)
}

public enum DisplayPlan: Equatable, Sendable {
    /// Apply these actions, in order. An empty list means the windows already match the screens.
    case apply([WindowAction])
    /// AppKit reported no screens. That happens mid-transition (lid closing, display waking), so
    /// tearing everything down would be wrong. Touch nothing and let the next pass decide.
    case wait
}

/// Compares the windows that exist with the screens that exist and returns the difference.
///
/// - Parameters:
///   - windows: every wallpaper window, keyed by the display it was made for.
///   - screens: the screens AppKit reports now.
///   - hidden: displays that must show no window (turned off by the user, or everything when paused).
public func planWindows(
    windows: [DisplayKey: HostedWindow],
    screens: [Screen],
    hidden: Set<DisplayKey>
) -> DisplayPlan {
    if screens.isEmpty { return .wait }

    var wanted: [DisplayKey: CGRect] = [:]
    for screen in screens where !hidden.contains(screen.key) && wanted[screen.key] == nil {
        wanted[screen.key] = screen.frame
    }

    var removes: [WindowAction] = []
    var moves: [WindowAction] = []
    var creates: [WindowAction] = []
    var restarts: [WindowAction] = []

    for key in windows.keys.sorted() {
        let window = windows[key]!
        guard let frame = wanted[key] else {
            removes.append(.remove(key))
            continue
        }
        if window.frame != frame { moves.append(.move(key, frame)) }
        if !window.alive { restarts.append(.restart(key)) }
    }
    for key in wanted.keys.sorted() where windows[key] == nil {
        creates.append(.create(key, wanted[key]!))
    }
    return .apply(removes + moves + creates + restarts)
}
