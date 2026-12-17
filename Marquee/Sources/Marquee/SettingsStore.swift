import Foundation
import MarqueeCore
import PageHost

/// The app's persistent state: the page's settings, which screens are off, and pause.
final class SettingsStore {
    private let defaults = UserDefaults.standard
    private let log = Log.logger("settings")

    var settings: SettingsJSON? {
        defaults.data(forKey: "settings").flatMap(SettingsJSON.init(data:))
    }

    func save(_ settings: SettingsJSON) {
        guard settings != self.settings else { return }
        defaults.set(settings.data, forKey: "settings")
        log.notice("settings saved (\(settings.data.count) bytes)")
        writeSaverFile(settings)
    }

    var disabled: Set<DisplayKey> {
        get { Set((defaults.stringArray(forKey: "disabledDisplays") ?? []).map(DisplayKey.init)) }
        set { defaults.set(newValue.map(\.uuid).sorted(), forKey: "disabledDisplays") }
    }

    var paused: Bool {
        get { defaults.bool(forKey: "paused") }
        set { defaults.set(newValue, forKey: "paused") }
    }

    /// Brings the screensaver's copy up to date, for settings saved before its container existed.
    func syncSaverFile() {
        if let settings { writeSaverFile(settings) }
    }

    private func writeSaverFile(_ settings: SettingsJSON) {
        let fm = FileManager.default
        guard fm.fileExists(atPath: SaverSettingsFile.containerData.path) else {
            log.notice("screensaver container not there yet; the screensaver uses defaults until it has run once")
            return
        }
        if (try? Data(contentsOf: SaverSettingsFile.url)) == settings.data { return }
        do {
            try fm.createDirectory(at: SaverSettingsFile.url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try settings.data.write(to: SaverSettingsFile.url, options: .atomic)
            log.notice("screensaver settings written to \(SaverSettingsFile.url.path, privacy: .public)")
        } catch {
            log.error("screensaver settings not written: \(error.localizedDescription, privacy: .public)")
        }
    }
}
