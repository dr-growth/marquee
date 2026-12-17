// swift-tools-version: 6.0
import PackageDescription

// AppKit and WebKit delegates predate strict concurrency; those targets stay in
// Swift 5 mode. The pure planner has no such baggage and builds in Swift 6 mode.
let appKitMode: [SwiftSetting] = [.swiftLanguageMode(.v5)]

let package = Package(
    name: "Marquee",
    platforms: [.macOS(.v14)],
    products: [
        .executable(name: "Marquee", targets: ["Marquee"]),
    ],
    targets: [
        .target(name: "MarqueeCore"),
        .target(name: "PageHost", swiftSettings: appKitMode),
        .executableTarget(name: "Marquee", dependencies: ["MarqueeCore", "PageHost"], swiftSettings: appKitMode),
        .testTarget(name: "MarqueeCoreTests", dependencies: ["MarqueeCore"]),
    ]
)
