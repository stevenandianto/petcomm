import Foundation

/// One cart line. Ids and quantities only — never prices.
///
/// A stored price goes stale, and the user would then see a total that differs from what
/// the server charges: the backend recomputes every line from the product row at
/// checkout. Prices are always re-read from the API.
public struct CartLine: Codable, Equatable, Identifiable, Sendable {
    public let productId: String
    public let quantity: Int

    public var id: String { productId }

    public init(productId: String, quantity: Int) {
        self.productId = productId
        self.quantity = quantity
    }
}

/// The cart plus the account it belongs to.
public struct CartContents: Codable, Equatable, Sendable {
    public var owner: String?
    public var lines: [CartLine]

    public init(owner: String? = nil, lines: [CartLine] = []) {
        self.owner = owner
        self.lines = lines
    }

    public static let empty = CartContents()
}

/// Pure cart arithmetic, kept out of the view layer so it can be tested directly.
///
/// Client-side rather than a server table, matching the web client: the PRD schema has no
/// cart table, so adding one for mobile alone would put the two clients on different
/// models. The cost is that a cart does not follow the user to another device.
public enum CartLogic {

    /// A ceiling on any single line. Not a business rule — a guard against a stored
    /// quantity of two billion rendering a nonsense total and overflowing the sum.
    public static let maxQuantity = 99

    /// Storage is untrusted input: it survives app upgrades, can be edited on a
    /// jailbroken device, and may have been written by an older build. Anything
    /// nonsensical is dropped rather than trusted.
    public static func sanitise(_ lines: [CartLine]) -> [CartLine] {
        var totals: [String: Int] = [:]
        var order: [String] = []

        for line in lines {
            let id = line.productId.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !id.isEmpty, line.quantity > 0 else { continue }
            if totals[id] == nil { order.append(id) }
            totals[id, default: 0] += line.quantity
        }

        return order.map { id in
            CartLine(productId: id, quantity: min(totals[id] ?? 0, maxQuantity))
        }
    }

    public static func quantity(of productId: String, in lines: [CartLine]) -> Int {
        lines.first { $0.productId == productId }?.quantity ?? 0
    }

    public static func itemCount(_ lines: [CartLine]) -> Int {
        lines.reduce(0) { $0 + $1.quantity }
    }

    /// Adds to the existing quantity, capped at `availableStock`.
    ///
    /// Headroom is measured against what the cart already holds, so adding twice cannot
    /// exceed stock. Returns the new lines and how many were actually added — zero when
    /// the cart already holds all the stock there is.
    public static func add(
        productId: String,
        quantity: Int,
        availableStock: Int,
        to lines: [CartLine]
    ) -> (lines: [CartLine], added: Int) {
        guard quantity > 0, availableStock > 0 else { return (lines, 0) }
        let current = self.quantity(of: productId, in: lines)
        let room = max(0, availableStock - current)
        let added = min(quantity, room)
        guard added > 0 else { return (lines, 0) }
        return (setQuantity(productId: productId, quantity: current + added, in: lines), added)
    }

    public static func setQuantity(
        productId: String,
        quantity: Int,
        in lines: [CartLine]
    ) -> [CartLine] {
        var next = lines
        let index = next.firstIndex { $0.productId == productId }

        if quantity <= 0 {
            if let index { next.remove(at: index) }
        } else {
            let clamped = min(quantity, maxQuantity)
            let line = CartLine(productId: productId, quantity: clamped)
            if let index { next[index] = line } else { next.append(line) }
        }
        return sanitise(next)
    }

    /// Reconciles cart ownership with the signed-in user.
    ///
    /// Without this a cart leaks between accounts: if ownership is only tracked in
    /// memory, a session that ended without an explicit sign-out — an expired token,
    /// someone else opening the app — leaves the next user looking at the previous
    /// user's cart. Another user's cart is discarded; an anonymous one is claimed.
    public static func reconcile(_ contents: CartContents, signedInAs userId: String?) -> CartContents {
        guard let userId else {
            // Signed out: keep the items but drop the claim, so they become an anonymous
            // cart rather than one attributed to the previous account.
            return CartContents(owner: nil, lines: contents.lines)
        }
        if contents.owner == nil || contents.owner == userId {
            return CartContents(owner: userId, lines: contents.lines)
        }
        return CartContents(owner: userId, lines: [])
    }

    /// Applies live stock to a cart, returning what changed so the UI can say so.
    ///
    /// Stock can fall after an item goes in the cart. Products gone from the catalog or
    /// out of stock are removed; lines above remaining stock are clamped down to it.
    public static func reconcileStock(
        lines: [CartLine],
        stockByProduct: [String: Int],
        namesByProduct: [String: String] = [:]
    ) -> (lines: [CartLine], removed: [String], clamped: [String]) {
        var next: [CartLine] = []
        var removed: [String] = []
        var clamped: [String] = []

        for line in lines {
            let name = namesByProduct[line.productId] ?? "barang yang udah nggak dijual"
            guard let stock = stockByProduct[line.productId] else {
                removed.append(name)
                continue
            }
            if stock <= 0 {
                removed.append(name)
            } else if line.quantity > stock {
                next.append(CartLine(productId: line.productId, quantity: stock))
                clamped.append("\(name) (sisa \(stock))")
            } else {
                next.append(line)
            }
        }

        return (next, removed, clamped)
    }
}
