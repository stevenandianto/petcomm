import Foundation

// Thin async client over the Golang backend. Endpoints mirror the PRD spec.
// Use http://localhost:8080 from the iOS simulator (it shares the host network).
actor PetCommerceAPI {
    static let shared = PetCommerceAPI()
    private let baseURL = URL(string: "http://localhost:8080/api/v1")!
    private var token: String?

    func setToken(_ t: String?) { token = t }

    private func request<T: Decodable>(_ path: String, method: String = "GET", body: Encodable? = nil) async throws -> T {
        var req = URLRequest(url: baseURL.appendingPathComponent(path))
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let body { req.httpBody = try JSONEncoder().encode(AnyEncodable(body)) }
        let (data, resp) = try await URLSession.shared.data(for: req)
        guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw URLError(.badServerResponse)
        }
        return try JSONDecoder().decode(T.self, from: data)
    }

    struct ProductsResponse: Decodable { let products: [Product] }
    struct ProductResponse: Decodable { let product: Product }
    struct OrdersResponse: Decodable { let orders: [Order] }

    func products(petCategory: String? = nil, category: String? = nil, q: String? = nil) async throws -> [Product] {
        var items: [String] = []
        if let petCategory { items.append("petCategory=\(petCategory)") }
        if let category { items.append("category=\(category)") }
        if let q { items.append("q=\(q)") }
        let query = items.isEmpty ? "" : "?" + items.joined(separator: "&")
        let resp: ProductsResponse = try await request("products\(query)")
        return resp.products
    }

    func product(id: String) async throws -> Product {
        let resp: ProductResponse = try await request("products/\(id)")
        return resp.product
    }

    func orders() async throws -> [Order] {
        let resp: OrdersResponse = try await request("orders")
        return resp.orders
    }
}

// Helper to encode a heterogeneous Encodable body.
private struct AnyEncodable: Encodable {
    let value: Encodable
    init(_ value: Encodable) { self.value = value }
    func encode(to encoder: Encoder) throws { try value.encode(to: encoder) }
}
