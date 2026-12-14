import PetCommerceCore
import SwiftUI

@main
struct PetCommerceApp: App {
    @StateObject private var store = AppStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .task { await store.restore() }
        }
    }
}

/// Destinations pushed onto a tab's navigation stack.
///
/// An enum rather than string routes: an unhandled case is a compile error, which is how
/// the previous version ended up with eleven registered destinations that were unreachable
/// at runtime.
enum Route: Hashable {
    case signIn
    case signUp
    case meetPet
    case petProfile(petId: String?, type: PetType?)
    case browse(query: String?, category: ProductCategory?)
    case product(id: String)
    case cart
    case checkout
    case payment(orderId: String)
    case confirmed(orderId: String)
    case order(id: String)
    case services
    case bookService(id: String)
    case bookings
    case passports
    case passport(petId: String)
}

struct RootView: View {
    @EnvironmentObject private var store: AppStore

    var body: some View {
        switch store.session {
        case .loading:
            // A splash while the stored token resolves. Rendering the welcome screen here
            // would flash a signed-out app at every returning user.
            PcScreen { ProgressView().tint(PcColor.brand) }

        case .anonymous:
            AnonymousFlow()

        case .signedIn:
            MainTabs()
        }
    }
}

/// Welcome → sign in / sign up. Adopting a user flips `store.session`, which swaps this
/// whole tree for the tab bar, so there is no need to pop back manually.
private struct AnonymousFlow: View {
    @State private var path = NavigationPath()

    var body: some View {
        NavigationStack(path: $path) {
            WelcomeScreen(
                onGetStarted: { path.append(Route.signUp) },
                onSignIn: { path.append(Route.signIn) }
            )
            .navigationDestination(for: Route.self) { route in
                switch route {
                case .signIn:
                    SignInScreen(onSignedIn: { _ in }, onSignUp: { path.append(Route.signUp) })
                case .signUp:
                    SignUpScreen(onSignedUp: { _ in }, onSignIn: { path.append(Route.signIn) })
                default:
                    // Every other destination needs a session, and this flow only exists
                    // while there is none.
                    EmptyView()
                }
            }
        }
    }
}

private enum Tab: Hashable {
    case home, browse, cart, orders, profile
}

/// The five bottom-nav destinations (slides 32–39 all show this bar).
///
/// Each tab owns its own NavigationStack so switching tabs preserves where you were,
/// rather than resetting to the root.
private struct MainTabs: View {
    @EnvironmentObject private var store: AppStore

    @State private var tab: Tab = .home
    @State private var homePath = NavigationPath()
    @State private var browsePath = NavigationPath()
    @State private var cartPath = NavigationPath()
    @State private var ordersPath = NavigationPath()
    @State private var profilePath = NavigationPath()

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack(path: $homePath) {
                HomeScreen(
                    onProduct: { homePath.append(Route.product(id: $0)) },
                    onSearch: { homePath.append(Route.browse(query: $0, category: nil)) },
                    onBrowse: { homePath.append(Route.browse(query: nil, category: $0)) },
                    onAddPet: { homePath.append(Route.meetPet) },
                    onPassport: { homePath.append(Route.passport(petId: $0)) }
                )
                .withRoutes(path: $homePath, tab: $tab)
            }
            .tabItem { Label("Beranda", systemImage: "house.fill") }
            .tag(Tab.home)

            NavigationStack(path: $browsePath) {
                BrowseScreen(
                    initialQuery: nil,
                    initialCategory: nil,
                    onProduct: { browsePath.append(Route.product(id: $0)) }
                )
                .withRoutes(path: $browsePath, tab: $tab)
            }
            .tabItem { Label("Cari", systemImage: "magnifyingglass") }
            .tag(Tab.browse)

            NavigationStack(path: $cartPath) {
                CartScreen(
                    onCheckout: { cartPath.append(Route.checkout) },
                    onBrowse: { tab = .browse },
                    onProduct: { cartPath.append(Route.product(id: $0)) }
                )
                .withRoutes(path: $cartPath, tab: $tab)
            }
            .tabItem { Label("Keranjang", systemImage: "cart.fill") }
            // A real count, rendered only when there is something in the cart. The
            // design's literal "3" was a decoration.
            .badge(store.cartItemCount == 0 ? 0 : store.cartItemCount)
            .tag(Tab.cart)

            NavigationStack(path: $ordersPath) {
                OrdersScreen(
                    onOrder: { ordersPath.append(Route.order(id: $0)) },
                    onBrowse: { tab = .browse }
                )
                .withRoutes(path: $ordersPath, tab: $tab)
            }
            .tabItem { Label("Pesanan", systemImage: "list.bullet.rectangle") }
            .tag(Tab.orders)

            NavigationStack(path: $profilePath) {
                ProfileScreen(
                    onEditPet: { profilePath.append(Route.petProfile(petId: $0, type: nil)) },
                    onAddPet: { profilePath.append(Route.meetPet) },
                    onServices: { profilePath.append(Route.services) },
                    onBookings: { profilePath.append(Route.bookings) },
                    onPassport: { profilePath.append(Route.passports) }
                )
                .withRoutes(path: $profilePath, tab: $tab)
            }
            .tabItem { Label("Profil", systemImage: "person.fill") }
            .tag(Tab.profile)
        }
        .tint(PcColor.brand)
    }
}

private extension View {
    /// One destination table, applied to every tab's stack.
    ///
    /// Shared rather than repeated per tab so a screen cannot be reachable from one tab and
    /// missing from another — which is the shape of bug that leaves a button doing nothing.
    func withRoutes(path: Binding<NavigationPath>, tab: Binding<Tab>) -> some View {
        navigationDestination(for: Route.self) { route in
            switch route {
            case .signIn, .signUp:
                // Only reachable while signed out, and that flow is a different tree.
                EmptyView()

            case .meetPet:
                MeetYourPetScreen(
                    onPicked: { type in
                        path.wrappedValue.append(Route.petProfile(petId: nil, type: type))
                    },
                    onSkip: { path.wrappedValue = NavigationPath() }
                )

            case .petProfile(let petId, let type):
                PetProfileHost(petId: petId, initialType: type) {
                    path.wrappedValue = NavigationPath()
                }

            case .browse(let query, let category):
                BrowseScreen(
                    initialQuery: query,
                    initialCategory: category,
                    onProduct: { path.wrappedValue.append(Route.product(id: $0)) }
                )

            case .product(let id):
                ProductDetailScreen(productId: id, onViewCart: { tab.wrappedValue = .cart })

            case .cart:
                CartScreen(
                    onCheckout: { path.wrappedValue.append(Route.checkout) },
                    onBrowse: { tab.wrappedValue = .browse },
                    onProduct: { path.wrappedValue.append(Route.product(id: $0)) }
                )

            case .checkout:
                CheckoutScreen(onPlaced: { orderId in
                    path.wrappedValue.append(Route.payment(orderId: orderId))
                })

            case .payment(let orderId):
                PaymentScreen(orderId: orderId, onPaid: {
                    path.wrappedValue.append(Route.confirmed(orderId: orderId))
                })

            case .confirmed(let orderId):
                OrderConfirmedScreen(
                    orderId: orderId,
                    onTrack: { path.wrappedValue.append(Route.order(id: orderId)) },
                    onKeepShopping: {
                        path.wrappedValue = NavigationPath()
                        tab.wrappedValue = .home
                    }
                )

            case .order(let id):
                OrderDetailScreen(orderId: id)

            case .services:
                ServicesScreen(
                    onService: { path.wrappedValue.append(Route.bookService(id: $0)) },
                    onMyBookings: { path.wrappedValue.append(Route.bookings) }
                )

            case .bookService(let id):
                BookServiceScreen(
                    serviceId: id,
                    onAddPet: { path.wrappedValue.append(Route.meetPet) },
                    onBooked: {
                        // Swap the form for the list, so Back doesn't reopen a sent form.
                        path.wrappedValue.removeLast()
                        path.wrappedValue.append(Route.bookings)
                    }
                )

            case .bookings:
                BookingsScreen(onServices: { path.wrappedValue.append(Route.services) })

            case .passports:
                PassportListScreen(
                    onPet: { path.wrappedValue.append(Route.passport(petId: $0)) },
                    onAddPet: { path.wrappedValue.append(Route.meetPet) }
                )

            case .passport(let petId):
                PassportScreen(petId: petId)
            }
        }
    }
}

/// Resolves a pet id against the current session before handing it to the editor.
///
/// The pet has to come from the store rather than be carried in the route: after an edit
/// the session is refreshed, and a `Pet` captured in a navigation path would be the stale
/// copy from before the change.
private struct PetProfileHost: View {
    @EnvironmentObject private var store: AppStore

    let petId: String?
    let initialType: PetType?
    let onDone: () -> Void

    var body: some View {
        PetProfileScreen(
            existing: petId.flatMap { id in store.pets.first { $0.id == id } },
            initialType: initialType,
            onSaved: onDone,
            onDeleted: onDone
        )
    }
}
