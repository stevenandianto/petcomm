import Foundation
import PetCommerceCore
import SwiftUI

/// Reads the API base URL from the bundle, so the host is a build setting rather than a
/// constant in source.
enum ApiConfiguration {
    static var baseURL: URL {
        let configured = Bundle.main.object(forInfoDictionaryKey: "PCApiBaseURL") as? String
        if let configured, !configured.isEmpty, let url = URL(string: configured) {
            return url
        }
        #if DEBUG
        // The simulator shares the host's network.
        return URL(string: "http://localhost:8080/api/v1")!
        #else
        // A release build with no configured host is a configuration error. Crashing at
        // launch is louder than silently sending every request to a dead address.
        fatalError("PC_API_BASE_URL is not set for this configuration")
        #endif
    }
}

/// Who is signed in.
///
/// Three states rather than two, matching the web client: folding `loading` into
/// `anonymous` is what makes an app flash a signed-out UI on every cold start.
enum SessionState: Equatable {
    case loading
    case signedIn(User)
    case anonymous
}

/// App-wide state: the session, the cart, and the one API client.
@MainActor
final class AppStore: ObservableObject {

    @Published private(set) var session: SessionState = .loading
    @Published private(set) var cart: [CartLine] = []
    @Published private(set) var activePetId: String?

    let api: PetCommerceAPI
    private let tokenStore: TokenStoring
    private let defaults: UserDefaults
    private var cartOwner: String?

    private static let cartKey = "pc.cart"

    init(defaults: UserDefaults = .standard) {
        let store = KeychainTokenStore()
        self.tokenStore = store
        self.defaults = defaults
        self.api = PetCommerceAPI(
            baseURL: ApiConfiguration.baseURL,
            transport: URLSessionTransport(),
            tokenStore: store
        )

        let contents = Self.loadCart(from: defaults)
        self.cartOwner = contents.owner
        self.cart = CartLogic.sanitise(contents.lines)
    }

    // MARK: - Session

    var user: User? {
        if case .signedIn(let user) = session { return user }
        return nil
    }

    var pets: [Pet] { user?.pets ?? [] }

    var activePet: Pet? {
        pets.first { $0.id == activePetId } ?? pets.first
    }

    /// Resolves a stored token into a user on launch.
    ///
    /// Skipped when there is no token, so a first-run user goes straight to the welcome
    /// screen instead of waiting on a request certain to 401.
    func restore() async {
        guard await api.hasSession else {
            session = .anonymous
            reconcileCartOwner(nil)
            return
        }
        await refresh()
    }

    func refresh() async {
        do {
            adopt(try await api.me())
        } catch {
            // A 401 already cleared the token inside the client. Anything else — offline,
            // 500 — is not proof the session is gone, but there is no user to show
            // either, so the UI treats it as signed out and a retry re-resolves it.
            session = .anonymous
            reconcileCartOwner(nil)
        }
    }

    func adopt(_ user: User) {
        session = .signedIn(user)
        reconcileCartOwner(user.id)
        if activePetId == nil || !user.pets.contains(where: { $0.id == activePetId }) {
            activePetId = user.pets.first?.id
        }
    }

    func selectPet(_ id: String) { activePetId = id }

    func signOut() async {
        await api.signOut()
        session = .anonymous
        activePetId = nil
        // The cart survives sign-out as an anonymous cart; clearing it would punish
        // someone who signed out to switch accounts mid-shop.
        reconcileCartOwner(nil)
    }

    // MARK: - Cart

    var cartItemCount: Int { CartLogic.itemCount(cart) }

    func quantityInCart(_ productId: String) -> Int {
        CartLogic.quantity(of: productId, in: cart)
    }

    /// Returns how many were actually added — zero when the cart already holds all the
    /// stock there is.
    @discardableResult
    func addToCart(productId: String, quantity: Int, availableStock: Int) -> Int {
        let result = CartLogic.add(
            productId: productId,
            quantity: quantity,
            availableStock: availableStock,
            to: cart
        )
        cart = result.lines
        persistCart()
        return result.added
    }

    func setCartQuantity(productId: String, quantity: Int) {
        cart = CartLogic.setQuantity(productId: productId, quantity: quantity, in: cart)
        persistCart()
    }

    func clearCart() {
        cart = []
        persistCart()
    }

    /// Applies live stock, returning what changed so the cart screen can say so.
    func reconcileCartStock(
        stockByProduct: [String: Int],
        namesByProduct: [String: String]
    ) -> (removed: [String], clamped: [String]) {
        let result = CartLogic.reconcileStock(
            lines: cart,
            stockByProduct: stockByProduct,
            namesByProduct: namesByProduct
        )
        cart = result.lines
        persistCart()
        return (result.removed, result.clamped)
    }

    private func reconcileCartOwner(_ userId: String?) {
        let reconciled = CartLogic.reconcile(
            CartContents(owner: cartOwner, lines: cart),
            signedInAs: userId
        )
        cartOwner = reconciled.owner
        cart = reconciled.lines
        persistCart()
    }

    private func persistCart() {
        let contents = CartContents(owner: cartOwner, lines: cart)
        guard let data = try? JSONEncoder().encode(contents) else { return }
        defaults.set(data, forKey: Self.cartKey)
    }

    /// Storage is untrusted input: it survives app upgrades and may have been written by
    /// an older build. A malformed cart resets to empty rather than crashing at launch.
    private static func loadCart(from defaults: UserDefaults) -> CartContents {
        guard let data = defaults.data(forKey: cartKey),
              let contents = try? JSONDecoder().decode(CartContents.self, from: data)
        else {
            return .empty
        }
        return contents
    }
}
