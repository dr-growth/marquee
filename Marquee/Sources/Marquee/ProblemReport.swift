import AppKit
import OSLog
import PageHost

/// Everything needed to look into a customer's problem, as plain text they can read before sending.
enum ProblemReport {
    private static let hoursOfLog = 6.0

    /// Builds the report off the main thread, since reading the log can take a few seconds.
    static func copyToClipboard(paused: Bool, displaysOff: Int) {
        let header = header(paused: paused, displaysOff: displaysOff)
        DispatchQueue.global(qos: .userInitiated).async {
            let report = header + "\n\nLog\n" + recentLog()
            DispatchQueue.main.async {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(report, forType: .string)
                let alert = NSAlert()
                alert.messageText = "Problem report copied"
                alert.informativeText = "Paste it into your message to support. It lists your Marquee and macOS versions, your displays, and recent log lines from Marquee. Nothing has been sent."
                NSApp.activate()
                alert.runModal()
            }
        }
    }

    private static func header(paused: Bool, displaysOff: Int) -> String {
        let info = Bundle.main.infoDictionary
        #if arch(arm64)
        let chip = "Apple silicon"
        #else
        let chip = "Intel"
        #endif
        let displays = NSScreen.screens.map { screen in
            "  \(Int(screen.frame.width))x\(Int(screen.frame.height)) @\(Int(screen.backingScaleFactor))x"
        }
        let saverFolder = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Screen Savers/Marquee.saver")
        return """
        Marquee \(info?["CFBundleShortVersionString"] as? String ?? "dev") (\(info?["CFBundleVersion"] as? String ?? "?"))
        macOS \(ProcessInfo.processInfo.operatingSystemVersionString), \(chip)
        Paused: \(paused ? "yes" : "no"), displays turned off: \(displaysOff)
        Screen saver installed: \(FileManager.default.fileExists(atPath: saverFolder.path) ? "yes" : "no")
        Displays:
        \(displays.joined(separator: "\n"))
        """
    }

    /// This process's own log lines. The screensaver runs in another process, which an app cannot read.
    private static func recentLog() -> String {
        do {
            let store = try OSLogStore(scope: .currentProcessIdentifier)
            let start = store.position(date: Date().addingTimeInterval(-hoursOfLog * 3600))
            let mine = NSPredicate(format: "subsystem == %@", Log.subsystem)
            let home = NSHomeDirectory()
            let time = ISO8601DateFormatter()
            let lines = try store.getEntries(at: start, matching: mine)
                .compactMap { $0 as? OSLogEntryLog }
                .suffix(400)
                .map { "\(time.string(from: $0.date)) \($0.category): \($0.composedMessage)" }
            // The home folder's path holds the person's account name.
            return lines.joined(separator: "\n").replacingOccurrences(of: home, with: "~")
        } catch {
            return "log unavailable: \(error.localizedDescription)"
        }
    }
}
