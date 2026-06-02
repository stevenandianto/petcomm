import SwiftUI

@main
struct PetCommerceApp: App {
    var body: some Scene {
        WindowGroup {
            RootView()
        }
    }
}

// Navigation map for the mobile slides 27–39:
//   welcome (27) → signIn (28) → signUp (29) → meetPet (30) → petProfile (31)
//   → home (32) → browse (33) → product (34) → cart (35) → checkout (36)
//   → payment (37) → orderConfirmed (38) → orderTracking (39)
struct RootView: View {
    @State private var path = NavigationPath()

    var body: some View {
        NavigationStack(path: $path) {
            WelcomeScreen(
                onGetStarted: { path.append(Route.signUp) },
                onSignIn: { path.append(Route.signIn) }
            )
            .navigationDestination(for: Route.self) { route in
                switch route {
                // TODO: implement each screen from slides 28–39 following the
                // WelcomeScreen pattern, reusing PcColor / PcPrimaryButton.
                case .signIn: Text("Sign in — slide 28")
                case .signUp: Text("Sign up — slide 29")
                case .meetPet: Text("Meet your pet — slide 30")
                case .petProfile: Text("Pet profile — slide 31")
                case .home: Text("Home — slide 32")
                case .browse: Text("Browse — slide 33")
                case .product: Text("Product detail — slide 34")
                case .cart: Text("Cart — slide 35")
                case .checkout: Text("Checkout — slide 36")
                case .payment: Text("Payment — slide 37")
                case .orderConfirmed: Text("Order confirmed — slide 38")
                case .orderTracking: Text("Order tracking — slide 39")
                }
            }
        }
    }
}

enum Route: Hashable {
    case signIn, signUp, meetPet, petProfile, home, browse, product
    case cart, checkout, payment, orderConfirmed, orderTracking
}
