// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "Marquee",
    platforms: [.macOS(.v14)],
    targets: [
        .target(name: "MarqueeCore"),
        .testTarget(name: "MarqueeCoreTests", dependencies: ["MarqueeCore"]),
    ]
)
