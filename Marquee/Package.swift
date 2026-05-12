// swift-tools-version: 5.10
import PackageDescription

let package = Package(
    name: "Marquee",
    platforms: [.macOS(.v14)],
    products: [
        .executable(name: "Marquee", targets: ["Marquee"])
    ],
    targets: [
        .executableTarget(
            name: "Marquee",
            path: "Sources/Marquee",
            exclude: ["Info.plist"],
            resources: [
                .copy("Resources")
            ]
        )
    ]
)
