// Loads a built Marquee.saver the way legacyScreenSaver does (NSBundle + principal class) and runs
// its lifecycle without installing it: start, render, the willstop broadcast, a second instance,
// and a start call on the retired first instance.
//
//   swift probe/saver-harness.swift build/Marquee.saver [screenshot.png]
//
// Note: it posts com.apple.screensaver.willstop system-wide, as a real screensaver ending does.
import AppKit
import ScreenSaver

let args = CommandLine.arguments
guard args.count >= 2, let bundle = Bundle(path: args[1]), bundle.load(),
      let saverClass = bundle.principalClass as? ScreenSaverView.Type
else {
    print("FAIL: could not load a ScreenSaverView principal class from \(args.dropFirst().first ?? "?")")
    exit(1)
}
let shot = args.count >= 3 ? args[2] : nil
print("loaded \(NSStringFromClass(saverClass)) from \(bundle.bundlePath)")

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let frame = NSRect(x: 200, y: 200, width: 1280, height: 360)
let window = NSWindow(contentRect: frame, styleMask: [.borderless], backing: .buffered, defer: false)
window.level = .floating
let first = saverClass.init(frame: NSRect(origin: .zero, size: frame.size), isPreview: false)!
window.contentView = first
window.orderFrontRegardless()

var failures = 0
func check(_ ok: Bool, _ what: String) {
    print("\(ok ? "PASS" : "FAIL"): \(what)")
    if !ok { failures += 1 }
}

check(first.subviews.isEmpty, "no web view before startAnimation")
first.startAnimation()
check(first.subviews.count == 1, "startAnimation adds one web view")

DispatchQueue.main.asyncAfter(deadline: .now() + 4) {
    if let shot {
        let capture = Process()
        capture.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
        capture.arguments = ["-x", "-o", "-l", "\(window.windowNumber)", shot]
        try? capture.run()
        capture.waitUntilExit()
        print("screenshot \(shot)")
    }
    DistributedNotificationCenter.default().postNotificationName(
        Notification.Name("com.apple.screensaver.willstop"), object: nil, userInfo: nil, deliverImmediately: true
    )
}

DispatchQueue.main.asyncAfter(deadline: .now() + 6) {
    check(first.subviews.isEmpty, "willstop tears the web view down")

    let second = saverClass.init(frame: NSRect(origin: .zero, size: frame.size), isPreview: false)!
    window.contentView = second
    second.startAnimation()
    check(second.subviews.count == 1, "a new instance starts normally after willstop")

    first.startAnimation()
    check(first.subviews.isEmpty, "a retired instance ignores a later startAnimation")

    second.stopAnimation()
    check(second.subviews.isEmpty, "stopAnimation (the preview path) tears the web view down")
    print(failures == 0 ? "ALL PASS" : "\(failures) FAILED")
    exit(failures == 0 ? 0 : 1)
}

app.run()
