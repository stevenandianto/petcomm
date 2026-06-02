# PetCommerce iOS (Swift + SwiftUI)

Implements the mobile designs from slides 27–39. This is a scaffold: theme, Codable
models, async API client, the Welcome screen (slide 27), and a NavigationStack map
of every remaining screen.

## Open
Create a new iOS App in Xcode (SwiftUI lifecycle, min iOS 16 for NavigationStack),
then add the files under `PetCommerce/Sources/` to the target. `PetCommerceApp.swift`
is the `@main` entry.

## Backend URL
`PetCommerceAPI` uses `http://localhost:8080` (the simulator shares the host
network). For a device, point it at your machine's LAN IP and allow ATS exceptions.

## To build out
`RootView` in `PetCommerceApp.swift` routes to every screen (slides 28–39) with a
placeholder. Follow the `WelcomeScreen.swift` pattern, reusing `PcColor` and
`PcPrimaryButton`.
