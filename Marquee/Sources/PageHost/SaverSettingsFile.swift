import Foundation

/// Where the app leaves settings for the screensaver.
///
/// The screensaver runs inside Apple's sandboxed legacyScreenSaver process, which can read only
/// its own container. The app is not sandboxed, so it writes into that container.
public enum SaverSettingsFile {
    /// The container exists once the system has run any legacy screensaver.
    public static let containerData = realHome
        .appendingPathComponent("Library/Containers/com.apple.ScreenSaver.Engine.legacyScreenSaver/Data", isDirectory: true)

    public static let url = containerData
        .appendingPathComponent("Library/Application Support/Marquee/settings.json")

    public static func read() -> SettingsJSON? {
        (try? Data(contentsOf: url)).flatMap(SettingsJSON.init(data:))
    }

    /// Inside a sandbox, NSHomeDirectory() is the container; the password database is not.
    private static var realHome: URL {
        if let entry = getpwuid(getuid()), let dir = entry.pointee.pw_dir {
            return URL(fileURLWithPath: String(cString: dir), isDirectory: true)
        }
        return FileManager.default.homeDirectoryForCurrentUser
    }
}
