import Foundation
import ServiceManagement

// Thin wrapper around SMAppService.mainApp so the menubar UI can toggle launch-at-login.
// Modern API (macOS 13+); avoids deprecated LSSharedFileList / launchd-plist files.

enum LaunchAgentError: Error {
    case unsupported
    case underlying(Error)
}

@available(macOS 13.0, *)
enum LaunchAgent {
    static var isRegistered: Bool {
        SMAppService.mainApp.status == .enabled
    }

    static func setEnabled(_ enabled: Bool) throws {
        let service = SMAppService.mainApp
        do {
            if enabled {
                try service.register()
            } else {
                try service.unregister()
            }
        } catch {
            throw LaunchAgentError.underlying(error)
        }
    }
}
