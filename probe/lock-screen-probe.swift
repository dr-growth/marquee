// Marquee lock-screen probe.
// Generates a bright-red PNG with diagnostic text, sets it as primary-screen wallpaper.
// Run via: swift lock-screen-probe.swift
// Then press Cmd+Ctrl+Q. If lock screen shows the red panel with text, snapshot pipeline is viable.

import AppKit
import Foundation

guard let screen = NSScreen.main else {
    print("ERROR: no main screen")
    exit(1)
}

let size = screen.frame.size
let outDir = (NSString(string: "~/Pictures").expandingTildeInPath as NSString)
let outPath = outDir.appendingPathComponent("marquee-probe.png")
let url = URL(fileURLWithPath: outPath)

let image = NSImage(size: size)
image.lockFocus()
NSColor(calibratedRed: 0.9, green: 0.15, blue: 0.15, alpha: 1.0).set()
NSBezierPath(rect: NSRect(origin: .zero, size: size)).fill()

let title = "MARQUEE LOCK-SCREEN PROBE"
let subtitle = "If you see this on the lock screen, setDesktopImageURL → loginwindow works."
let timestamp = "Generated: \(Date())"

let titleAttrs: [NSAttributedString.Key: Any] = [
    .font: NSFont.systemFont(ofSize: 64, weight: .bold),
    .foregroundColor: NSColor.white
]
let subAttrs: [NSAttributedString.Key: Any] = [
    .font: NSFont.systemFont(ofSize: 32, weight: .regular),
    .foregroundColor: NSColor.white.withAlphaComponent(0.9)
]
let tsAttrs: [NSAttributedString.Key: Any] = [
    .font: NSFont.monospacedSystemFont(ofSize: 18, weight: .regular),
    .foregroundColor: NSColor.white.withAlphaComponent(0.7)
]

let titleStr = title as NSString
let subStr = subtitle as NSString
let tsStr = timestamp as NSString

let titleSize = titleStr.size(withAttributes: titleAttrs)
let subSize = subStr.size(withAttributes: subAttrs)
let tsSize = tsStr.size(withAttributes: tsAttrs)

let cx = size.width / 2
let cy = size.height / 2

titleStr.draw(at: NSPoint(x: cx - titleSize.width / 2, y: cy + 40), withAttributes: titleAttrs)
subStr.draw(at: NSPoint(x: cx - subSize.width / 2, y: cy - 40), withAttributes: subAttrs)
tsStr.draw(at: NSPoint(x: cx - tsSize.width / 2, y: cy - 100), withAttributes: tsAttrs)

image.unlockFocus()

guard let tiff = image.tiffRepresentation,
      let bitmap = NSBitmapImageRep(data: tiff),
      let png = bitmap.representation(using: .png, properties: [:]) else {
    print("ERROR: PNG encode failed")
    exit(1)
}

do {
    try png.write(to: url, options: .atomic)
    print("✓ Wrote PNG: \(url.path)")
} catch {
    print("ERROR writing PNG: \(error)")
    exit(1)
}

do {
    try NSWorkspace.shared.setDesktopImageURL(url, for: screen, options: [:])
    print("✓ Set wallpaper for screen: \(screen.localizedName)")
} catch {
    print("ERROR setting wallpaper: \(error)")
    exit(1)
}

print("")
print("=== Next steps ===")
print("1. Confirm desktop wallpaper changed to red panel.")
print("2. Press Cmd+Ctrl+Q to lock.")
print("3. Observe lock screen background. Red panel = WIN. Old wallpaper = FAIL.")
print("4. Report back.")
