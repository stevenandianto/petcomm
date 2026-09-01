import Foundation

/// Typed failures, so screens can react to *which* thing went wrong.
///
/// The distinctions are the ones the backend actually makes: 409 on checkout means
/// someone took the stock, 502 means shipping could not be priced, 503 means this
/// deployment has no payment gateway. Collapsing those into one "request failed" is how
/// a user ends up retrying something that will never succeed.
public enum APIError: Error, Equatable, Sendable {
    case unauthorized(String)
    case forbidden(String)
    case notFound(String)
    case invalid(String)
    case emailTaken(String)
    case outOfStock(product: String?, available: Int?, message: String)
    case conflict(String)
    case rateLimited(String)
    case shippingUnavailable(String)
    case unavailable(String)
    case server(String)
    case offline
    case unreadable

    /// Text fit to show a user.
    public var userMessage: String {
        switch self {
        case .unauthorized(let m): return m.isEmpty ? "Please sign in again." : m
        case .forbidden(let m): return m.isEmpty ? "You don't have access to that." : m
        case .notFound(let m): return m.isEmpty ? "That's not available any more." : m
        case .invalid(let m): return m.isEmpty ? "That request wasn't accepted." : m
        case .emailTaken(let m): return m.isEmpty ? "That email is already registered." : m
        case .outOfStock(_, _, let m): return m
        case .conflict(let m): return m.isEmpty ? "That didn't work." : m
        case .rateLimited(let m): return m.isEmpty ? "Too many attempts. Try again shortly." : m
        case .shippingUnavailable(let m):
            return m.isEmpty ? "We couldn't get a price for that address." : m
        case .unavailable(let m): return m.isEmpty ? "That isn't available here yet." : m
        case .server(let m): return m.isEmpty ? "Something went wrong on our side." : m
        case .offline: return "Can't reach PetCommerce. Check your connection."
        case .unreadable: return "The server sent something unexpected."
        }
    }
}
