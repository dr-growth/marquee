import Foundation

// Persists the marquee's display text + user preferences to UserDefaults.
// Single source of truth for the customized text shown across all surfaces.

final class TextConfig {
    static let shared = TextConfig()

    private let defaults = UserDefaults.standard
    private let textKey = "com.davidronen.marquee.displayText"
    private let launchAtLoginKey = "com.davidronen.marquee.launchAtLogin"

    static let textDidChangeNotification = Notification.Name("MarqueeTextDidChange")

    private(set) var text: String {
        didSet {
            defaults.set(text, forKey: textKey)
            NotificationCenter.default.post(name: TextConfig.textDidChangeNotification, object: self)
        }
    }

    var launchAtLogin: Bool {
        get { defaults.bool(forKey: launchAtLoginKey) }
        set { defaults.set(newValue, forKey: launchAtLoginKey) }
    }

    private init() {
        self.text = defaults.string(forKey: textKey) ?? "HI WORLD I'M DAVID'S MAC"
    }

    func setText(_ newText: String) {
        let trimmed = newText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, trimmed != self.text else { return }
        self.text = trimmed.uppercased()
    }
}
