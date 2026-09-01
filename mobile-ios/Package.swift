// swift-tools-version:5.9
import PackageDescription

// PetCommerceCore holds the parts of the iOS client that do not need UIKit, SwiftUI or
// any Apple-only framework: wire models, request building, response decoding, cart
// arithmetic and formatting.
//
// Splitting it out is not architecture for its own sake — it is what makes the layer
// where the real bugs lived testable. The previous client's failures were a query string
// escaped into a 404, an order that could not decode, and a token that was never read;
// none of that needs a simulator to catch. This package builds and tests on any platform
// with a Swift toolchain, including CI runners that are not macOS.
//
// The SwiftUI app lives in App/ and depends on this package.
let package = Package(
    name: "PetCommerceCore",
    // Declared so the iOS app target resolves against a matching minimum. Linux and
    // macOS builds (the `iOS core` CI job) are unaffected — this constrains Apple
    // platforms only, and the sources use nothing newer.
    platforms: [
        .iOS(.v16),
        .macOS(.v13),
    ],
    products: [
        .library(name: "PetCommerceCore", targets: ["PetCommerceCore"]),
    ],
    targets: [
        .target(name: "PetCommerceCore"),
        .testTarget(
            name: "PetCommerceCoreTests",
            dependencies: ["PetCommerceCore"]
        ),
    ]
)
