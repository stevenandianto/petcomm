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
        case .unauthorized(let m): return m.isEmpty ? "Silakan masuk lagi." : m
        case .forbidden(let m): return m.isEmpty ? "Kamu nggak punya akses ke situ." : m
        case .notFound(let m): return m.isEmpty ? "Itu udah nggak tersedia." : m
        case .invalid(let m): return m.isEmpty ? "Permintaan itu ditolak." : m
        case .emailTaken(let m): return m.isEmpty ? "Email itu sudah terdaftar." : m
        case .outOfStock(_, _, let m): return m
        case .conflict(let m): return m.isEmpty ? "Itu nggak berhasil." : m
        case .rateLimited(let m): return m.isEmpty ? "Terlalu banyak percobaan. Coba lagi sebentar lagi." : m
        case .shippingUnavailable(let m):
            return m.isEmpty ? "Ongkir ke alamat itu belum bisa dihitung." : m
        case .unavailable(let m): return m.isEmpty ? "Fitur itu belum tersedia di sini." : m
        case .server(let m): return m.isEmpty ? "Ada masalah di sistem kami." : m
        case .offline: return "PetCommerce nggak bisa dihubungi. Cek koneksimu."
        case .unreadable: return "Server mengirim respons yang nggak terduga."
        }
    }
}
