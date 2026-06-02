import Foundation

// Mirrors the backend JSON models / PRD schema.
struct Product: Codable, Identifiable {
    let id: String
    let brand: String
    let name: String
    let description: String
    let price: Int
    let stock: Int
    let weightGrams: Int
    let category: String
    let petCategory: String
    let rating: Double
    let reviewCount: Int
}

struct Pet: Codable, Identifiable {
    let id: String
    let name: String
    let petType: String
    var breed: String?
    var ageYears: Int?
    var photoUrl: String?
}

enum OrderStatus: String, Codable {
    case waitingForPayment = "waiting_for_payment"
    case paid
    case shipped
    case completed
}

struct OrderItem: Codable {
    let productId: String
    let quantity: Int
    let priceAtPurchase: Int
}

struct Order: Codable, Identifiable {
    let id: String
    let totalAmount: Int
    let status: OrderStatus
    var courier: String?
    var trackingNumber: String?
    var items: [OrderItem]
}
