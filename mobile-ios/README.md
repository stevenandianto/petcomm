# PetCommerce iOS (Swift + SwiftUI)

Implements the mobile designs from slides 27–39 against the Go backend.

## Layout

```
mobile-ios/
├── Package.swift                 SwiftPM manifest for the core library
├── Sources/PetCommerceCore/      Foundation-only: models, API client, cart, formatting
├── Tests/PetCommerceCoreTests/   Unit tests for all of the above
└── App/
    ├── project.yml               XcodeGen spec (the .xcodeproj is generated, not committed)
    ├── Info.plist                API base URL indirection + ATS exception for localhost
    └── Sources/                  SwiftUI app: theme, components, state, screens
```

The split is not architecture for its own sake. Every bug the previous client had lived
in the layer that does not need a simulator — a query string escaped into a 404, an order
that could not decode, a token that was never read. That layer is now a package with
tests, so CI verifies it on a Linux runner, and only the SwiftUI shell needs Xcode.

## Build

```bash
# core: works anywhere there is a Swift toolchain
cd mobile-ios
swift build
swift test

# the app: needs macOS + Xcode 15+
brew install xcodegen
cd App && xcodegen generate && open PetCommerce.xcodeproj
```

`App/PetCommerce.xcodeproj` is deliberately not committed: a pbxproj is a machine-written
file full of UUID cross-references, and two people adding a file at once conflict in a way
that is easy to resolve wrongly. `project.yml` is the reviewable source of truth.

## Backend URL

Read at runtime from the `PCApiBaseURL` Info.plist key, which is fed by the
`PC_API_BASE_URL` build setting in `project.yml`.

- **Debug** defaults to `http://localhost:8080/api/v1` — the simulator shares the host's
  network, so `docker compose up` is reachable as-is.
- **Release** has no default on purpose. A build that quietly points at a developer's
  laptop is worse than one that fails to start.
- **A physical device** needs your machine's LAN IP here, plus an ATS exception for it.
  The shipped exception covers loopback only, so a misconfigured production URL fails
  loudly rather than sending bearer tokens over plain HTTP.

## Auth

The backend issues the JWT as an httpOnly cookie (for browsers) *and* an `X-Auth-Token`
response header (for native clients). This app uses the header, installs no cookie jar,
and stores the token in the Keychain with `ThisDeviceOnly` so a backup restore does not
carry a live session to another device. Unchecking "keep me signed in" keeps it in memory
only, mirroring the session cookie a browser gets.

## Deliberate deviations from the design

- **No payment-method picker** (slide 37). The backend uses Midtrans Snap, so Midtrans
  hosts the payment page. Building our own picker would mean the Core API, one integration
  per method, and card data crossing our surface.
- **No promo code, free-shipping tracker, subscribe & save, wishlist, or personality
  chips.** None have a backend, a table, or a pricing rule. See `docs/TASK-BREAKDOWN.md`
  §2 (D4).
- **No product size variants** (slides 26, 34). Deferred with D3: a product row has one
  price, one stock count and one weight, so a size picker could not change what goes in
  the cart.
- **Timeline has four steps, not six.** "Packed by warehouse" and "Out for delivery" have
  no data source — no warehouse integration, no courier feed — so they would never light
  up.
