import Foundation

// Wire models for the Golang backend. Property names match the JSON keys in
// backend/internal/models/models.go, so no CodingKeys are needed for most of them.

public struct Product: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let brand: String
    public let name: String
    public let description: String
    public let price: Int
    public let stock: Int
    public let weightGrams: Int
    public let category: String
    public let petCategory: String
    public let rating: Double
    public let reviewCount: Int

    public init(
        id: String, brand: String = "", name: String, description: String = "",
        price: Int, stock: Int, weightGrams: Int, category: String = "",
        petCategory: String = "", rating: Double = 0, reviewCount: Int = 0
    ) {
        self.id = id
        self.brand = brand
        self.name = name
        self.description = description
        self.price = price
        self.stock = stock
        self.weightGrams = weightGrams
        self.category = category
        self.petCategory = petCategory
        self.rating = rating
        self.reviewCount = reviewCount
    }

    // Defaults for keys the API may omit on a sparse row, so one blank column cannot
    // fail the whole catalog response.
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        brand = try c.decodeIfPresent(String.self, forKey: .brand) ?? ""
        name = try c.decode(String.self, forKey: .name)
        description = try c.decodeIfPresent(String.self, forKey: .description) ?? ""
        price = try c.decode(Int.self, forKey: .price)
        stock = try c.decode(Int.self, forKey: .stock)
        weightGrams = try c.decodeIfPresent(Int.self, forKey: .weightGrams) ?? 0
        category = try c.decodeIfPresent(String.self, forKey: .category) ?? ""
        petCategory = try c.decodeIfPresent(String.self, forKey: .petCategory) ?? ""
        rating = try c.decodeIfPresent(Double.self, forKey: .rating) ?? 0
        reviewCount = try c.decodeIfPresent(Int.self, forKey: .reviewCount) ?? 0
    }
}

/// Species the backend accepts, in the order the UI offers them (slide 30).
public enum PetType: String, CaseIterable, Codable, Sendable {
    case cat, dog, rabbit, bird, fish, other

    public var label: String {
        switch self {
        case .cat: return "Kucing"
        case .dog: return "Anjing"
        case .rabbit: return "Kelinci"
        case .bird: return "Burung"
        case .fish: return "Ikan"
        case .other: return "Lainnya"
        }
    }

    public var emoji: String {
        switch self {
        case .cat: return "🐱"
        case .dog: return "🐶"
        case .rabbit: return "🐰"
        case .bird: return "🐦"
        case .fish: return "🐠"
        case .other: return "🐾"
        }
    }
}

/// Catalog filters (FR-2.1). Mirrors models.ProductCategories.
public enum ProductCategory: String, CaseIterable, Codable, Sendable {
    case food, treats, toys, health, accessories, grooming

    /// Indonesian UI labels, the same as web `CATEGORY_LABEL`.
    public var label: String {
        switch self {
        case .food: return "Makanan"
        case .treats: return "Camilan"
        case .toys: return "Mainan"
        case .health: return "Kesehatan"
        case .accessories: return "Aksesoris"
        case .grooming: return "Grooming"
        }
    }
}

public struct Pet: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let petType: String
    public let breed: String
    public let ageYears: Int
    public let photoUrl: String
    public let weightKg: Double
    public let allergies: String

    public var type: PetType? { PetType(rawValue: petType) }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        petType = try c.decode(String.self, forKey: .petType)
        breed = try c.decodeIfPresent(String.self, forKey: .breed) ?? ""
        ageYears = try c.decodeIfPresent(Int.self, forKey: .ageYears) ?? 0
        photoUrl = try c.decodeIfPresent(String.self, forKey: .photoUrl) ?? ""
        weightKg = try c.decodeIfPresent(Double.self, forKey: .weightKg) ?? 0
        allergies = try c.decodeIfPresent(String.self, forKey: .allergies) ?? ""
    }

    public init(
        id: String, name: String, petType: String,
        breed: String = "", ageYears: Int = 0, photoUrl: String = "",
        weightKg: Double = 0, allergies: String = ""
    ) {
        self.id = id
        self.name = name
        self.petType = petType
        self.breed = breed
        self.ageYears = ageYears
        self.photoUrl = photoUrl
        self.weightKg = weightKg
        self.allergies = allergies
    }
}

public struct User: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let email: String
    public let name: String
    public let role: String
    public let phone: String
    public let city: String
    public let marketingOptIn: Bool
    public let pets: [Pet]

    public var firstName: String {
        name.split(separator: " ").first.map(String.init) ?? name
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        email = try c.decode(String.self, forKey: .email)
        name = try c.decode(String.self, forKey: .name)
        role = try c.decodeIfPresent(String.self, forKey: .role) ?? "customer"
        phone = try c.decodeIfPresent(String.self, forKey: .phone) ?? ""
        city = try c.decodeIfPresent(String.self, forKey: .city) ?? ""
        marketingOptIn = try c.decodeIfPresent(Bool.self, forKey: .marketingOptIn) ?? false
        // `pets` is omitempty server-side, so its absence is normal for a new account.
        pets = try c.decodeIfPresent([Pet].self, forKey: .pets) ?? []
    }
}

public struct Address: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let label: String
    public let recipientName: String
    public let phone: String
    public let addressLine: String
    public let city: String
    public let postalCode: String
    public let isDefault: Bool

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        label = try c.decodeIfPresent(String.self, forKey: .label) ?? ""
        recipientName = try c.decode(String.self, forKey: .recipientName)
        phone = try c.decodeIfPresent(String.self, forKey: .phone) ?? ""
        addressLine = try c.decodeIfPresent(String.self, forKey: .addressLine) ?? ""
        city = try c.decodeIfPresent(String.self, forKey: .city) ?? ""
        postalCode = try c.decodeIfPresent(String.self, forKey: .postalCode) ?? ""
        isDefault = try c.decodeIfPresent(Bool.self, forKey: .isDefault) ?? false
    }
}

public struct ShippingQuote: Codable, Equatable, Identifiable, Sendable {
    public let courier: String
    public let cost: Int
    public let eta: String

    public var id: String { courier }
}

/// Order lifecycle.
///
/// `unknown` is not a backend value — it is where an unrecognised one lands. Decoding a
/// status this build has never heard of must not empty the whole orders list, which is
/// exactly what a `RawRepresentable` enum without this fallback does.
public enum OrderStatus: String, Codable, Equatable, Sendable {
    case waitingForPayment = "waiting_for_payment"
    case paid
    case shipped
    case completed
    case cancelled
    case unknown

    public init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        self = OrderStatus(rawValue: raw) ?? .unknown
    }
}

public struct OrderItem: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let productId: String
    public let quantity: Int
    public let priceAtPurchase: Int
    /// Filled in on a booking's pickup orders only.
    public let productName: String

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIfPresent(String.self, forKey: .id) ?? UUID().uuidString
        productId = try c.decode(String.self, forKey: .productId)
        quantity = try c.decode(Int.self, forKey: .quantity)
        priceAtPurchase = try c.decode(Int.self, forKey: .priceAtPurchase)
        productName = try c.decodeIfPresent(String.self, forKey: .productName) ?? ""
    }
}

public struct Order: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let totalAmount: Int
    public let shippingCost: Int
    public let courier: String
    public let recipientName: String
    public let phone: String
    public let addressLine: String
    public let city: String
    public let postalCode: String
    /// Set when the order is collected at this booking instead of shipped.
    public let pickupBookingId: String?
    public let trackingNumber: String
    public let status: OrderStatus
    public let items: [OrderItem]
    public let createdAt: String?
    public let paidAt: String?
    public let shippedAt: String?
    public let completedAt: String?
    public let cancelledAt: String?
    public let paymentRedirectUrl: String?

    /// Terminal orders cannot change again, which is what the tab split needs.
    public var isActive: Bool {
        switch status {
        case .waitingForPayment, .paid, .shipped, .unknown: return true
        case .completed, .cancelled: return false
        }
    }

    public var productsTotal: Int { totalAmount - shippingCost }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        totalAmount = try c.decode(Int.self, forKey: .totalAmount)
        shippingCost = try c.decodeIfPresent(Int.self, forKey: .shippingCost) ?? 0
        courier = try c.decodeIfPresent(String.self, forKey: .courier) ?? ""
        recipientName = try c.decodeIfPresent(String.self, forKey: .recipientName) ?? ""
        phone = try c.decodeIfPresent(String.self, forKey: .phone) ?? ""
        addressLine = try c.decodeIfPresent(String.self, forKey: .addressLine) ?? ""
        city = try c.decodeIfPresent(String.self, forKey: .city) ?? ""
        postalCode = try c.decodeIfPresent(String.self, forKey: .postalCode) ?? ""
        pickupBookingId = try c.decodeIfPresent(String.self, forKey: .pickupBookingId)
        trackingNumber = try c.decodeIfPresent(String.self, forKey: .trackingNumber) ?? ""
        status = try c.decode(OrderStatus.self, forKey: .status)
        // `omitempty` on the Go side means the key is absent for an order with no items.
        // This was previously non-optional, so such an order failed with keyNotFound.
        items = try c.decodeIfPresent([OrderItem].self, forKey: .items) ?? []
        createdAt = try c.decodeIfPresent(String.self, forKey: .createdAt)
        paidAt = try c.decodeIfPresent(String.self, forKey: .paidAt)
        shippedAt = try c.decodeIfPresent(String.self, forKey: .shippedAt)
        completedAt = try c.decodeIfPresent(String.self, forKey: .completedAt)
        cancelledAt = try c.decodeIfPresent(String.self, forKey: .cancelledAt)
        paymentRedirectUrl = try c.decodeIfPresent(String.self, forKey: .paymentRedirectUrl)
    }
}

// ---- request bodies ---------------------------------------------------------

public struct LoginRequest: Codable, Sendable {
    public let email: String
    public let password: String
    public let keepSignedIn: Bool

    public init(email: String, password: String, keepSignedIn: Bool) {
        self.email = email
        self.password = password
        self.keepSignedIn = keepSignedIn
    }
}

public struct RegisterRequest: Codable, Sendable {
    public let email: String
    public let name: String
    public let password: String
    public let phone: String
    public let city: String
    public let marketingOptIn: Bool

    public init(
        email: String, name: String, password: String,
        phone: String = "", city: String = "", marketingOptIn: Bool = false
    ) {
        self.email = email
        self.name = name
        self.password = password
        self.phone = phone
        self.city = city
        self.marketingOptIn = marketingOptIn
    }
}

public struct PetRequest: Codable, Sendable {
    public let name: String
    public let petType: String
    public let breed: String
    public let ageYears: Int

    public init(name: String, petType: PetType, breed: String = "", ageYears: Int = 0) {
        self.name = name
        self.petType = petType.rawValue
        self.breed = breed
        self.ageYears = ageYears
    }
}

public struct AddressRequest: Codable, Sendable {
    public let label: String
    public let recipientName: String
    public let phone: String
    public let addressLine: String
    public let city: String
    public let postalCode: String
    public let isDefault: Bool

    public init(
        label: String, recipientName: String, phone: String, addressLine: String,
        city: String, postalCode: String = "", isDefault: Bool = false
    ) {
        self.label = label
        self.recipientName = recipientName
        self.phone = phone
        self.addressLine = addressLine
        self.city = city
        self.postalCode = postalCode
        self.isDefault = isDefault
    }
}

public struct CheckoutItem: Codable, Sendable {
    public let productId: String
    public let quantity: Int

    public init(productId: String, quantity: Int) {
        self.productId = productId
        self.quantity = quantity
    }
}

public struct CheckoutAddress: Codable, Sendable {
    public let recipientName: String
    public let phone: String
    public let addressLine: String
    public let city: String
    public let postalCode: String

    public init(
        recipientName: String, phone: String, addressLine: String,
        city: String, postalCode: String = ""
    ) {
        self.recipientName = recipientName
        self.phone = phone
        self.addressLine = addressLine
        self.city = city
        self.postalCode = postalCode
    }

    public init(address: Address) {
        self.init(
            recipientName: address.recipientName,
            phone: address.phone,
            addressLine: address.addressLine,
            city: address.city,
            postalCode: address.postalCode
        )
    }
}

/// No `shippingCost` field, matching the server: shipping is derived from destination
/// and weight server-side and is never accepted from a client.
public struct CheckoutRequest: Codable, Sendable {
    public let items: [CheckoutItem]
    // A shipped order names a courier and an address. An order collected at a visit
    // ("Ambil sekalian grooming") names the booking instead; nil keys are left out.
    public let courier: String?
    public let address: CheckoutAddress?
    public let pickupBookingId: String?

    public init(items: [CheckoutItem], courier: String, address: CheckoutAddress) {
        self.items = items
        self.courier = courier
        self.address = address
        self.pickupBookingId = nil
    }

    public init(items: [CheckoutItem], pickupBookingId: String) {
        self.items = items
        self.courier = nil
        self.address = nil
        self.pickupBookingId = pickupBookingId
    }
}

// ---- response envelopes -----------------------------------------------------

public struct UserEnvelope: Decodable, Sendable { public let user: User }
public struct ProductsEnvelope: Decodable, Sendable { public let products: [Product] }
public struct ProductEnvelope: Decodable, Sendable { public let product: Product }
public struct PetsEnvelope: Decodable, Sendable { public let pets: [Pet] }
public struct PetEnvelope: Decodable, Sendable { public let pet: Pet }
public struct AddressesEnvelope: Decodable, Sendable { public let addresses: [Address] }
public struct AddressEnvelope: Decodable, Sendable { public let address: Address }
public struct OrdersEnvelope: Decodable, Sendable { public let orders: [Order] }
public struct OrderEnvelope: Decodable, Sendable { public let order: Order }
public struct CitiesEnvelope: Decodable, Sendable { public let cities: [String] }
public struct OkEnvelope: Decodable, Sendable { public let ok: Bool? }

/// The shipping endpoint answers 200 with an empty list and an explanation when a city
/// is not served, so `error` and `cities` are part of the *success* shape.
public struct QuotesEnvelope: Decodable, Sendable {
    public let quotes: [ShippingQuote]
    public let error: String?
    public let cities: [String]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        quotes = try c.decodeIfPresent([ShippingQuote].self, forKey: .quotes) ?? []
        error = try c.decodeIfPresent(String.self, forKey: .error)
        cities = try c.decodeIfPresent([String].self, forKey: .cities) ?? []
    }

    private enum CodingKeys: String, CodingKey { case quotes, error, cities }
}

public struct PaymentSessionEnvelope: Decodable, Sendable {
    public let redirectUrl: String
    public let token: String?
    public let reused: Bool?
}

/// Shape of every error body the API returns, so messages can be surfaced verbatim.
public struct ErrorEnvelope: Decodable, Sendable {
    public let error: String?
    public let product: String?
    public let available: Int?
    public let status: String?

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        error = try c.decodeIfPresent(String.self, forKey: .error)
        product = try c.decodeIfPresent(String.self, forKey: .product)
        available = try c.decodeIfPresent(Int.self, forKey: .available)
        status = try c.decodeIfPresent(String.self, forKey: .status)
    }

    private enum CodingKeys: String, CodingKey { case error, product, available, status }
}
