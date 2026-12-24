import Foundation

// Service bookings (PRD Flow 3): grooming, daycare and vet at the shop, paid on site.

/// Bookings are shop times, so they always show in Jakarta time whatever the phone says.
public let shopTimeZone = TimeZone(identifier: "Asia/Jakarta")!

public struct Service: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let kind: String
    public let name: String
    public let description: String
    public let price: Int
    public let durationMinutes: Int
    /// Empty means any pet type.
    public let petCategory: String
    /// The partner shop that runs it; nil from an older server.
    public let partner: Partner?

    public var kindLabel: String { serviceKindLabel(kind) }
    /// "Shop · City", or empty when there is no shop.
    public var shopLabel: String { partner?.label ?? "" }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        kind = try c.decode(String.self, forKey: .kind)
        name = try c.decode(String.self, forKey: .name)
        description = try c.decodeIfPresent(String.self, forKey: .description) ?? ""
        price = try c.decode(Int.self, forKey: .price)
        durationMinutes = try c.decodeIfPresent(Int.self, forKey: .durationMinutes) ?? 0
        petCategory = try c.decodeIfPresent(String.self, forKey: .petCategory) ?? ""
        partner = try c.decodeIfPresent(Partner.self, forKey: .partner)
    }

    /// True when this pet may be booked in.
    public func accepts(_ pet: Pet) -> Bool {
        petCategory.isEmpty || pet.petType == petCategory
    }
}

/// A partner shop that runs services; each has its own staff logins.
public struct Partner: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let city: String
    public let address: String

    public var label: String { city.isEmpty ? name : "\(name) · \(city)" }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        city = try c.decodeIfPresent(String.self, forKey: .city) ?? ""
        address = try c.decodeIfPresent(String.self, forKey: .address) ?? ""
    }
}

public func serviceKindLabel(_ kind: String) -> String {
    switch kind {
    case "grooming": return "Grooming"
    case "daycare": return "Daycare"
    case "vet": return "Klinik"
    default: return kind
    }
}

public struct Slot: Codable, Equatable, Sendable {
    public let startsAt: String
    public let available: Int
}

public struct Booking: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    public let startsAt: String
    public let price: Int
    public let note: String
    /// Kept as the wire string: an unknown future status shows as itself instead of
    /// failing to decode the whole list.
    public let status: String
    public let service: Service?
    public let pet: Pet?
    /// none, active or expired, from the pet's Pet Passport on the booking day.
    public let vaccineStatus: String
    /// Set once Midtrans settles an online payment; nil means pay at the shop.
    public let paidAt: String?
    /// Shop orders collected at this visit.
    public let pickupOrders: [Order]

    public var isPaid: Bool { !(paidAt ?? "").isEmpty }

    /// Whether a shop order can still be collected at this visit. Matches the API: not
    /// cancelled or finished, and not more than 12 hours past.
    public func canPickup(now: Date = Date()) -> Bool {
        guard status != "cancelled", status != "completed", let start = parseTimestamp(startsAt) else {
            return false
        }
        return start > now.addingTimeInterval(-12 * 3600)
    }

    /// Online payment is offered until the visit starts, like cancelling.
    public func canPay(now: Date = Date()) -> Bool { canCancel(now: now) }

    public var vaccineLabel: String? {
        switch vaccineStatus {
        case "active": return "Vaksin aktif"
        case "expired": return "Vaksin lewat"
        case "none": return "Belum ada vaksin"
        default: return nil
        }
    }

    public var statusLabel: String {
        switch status {
        case "confirmed": return "Terkonfirmasi"
        case "checked_in": return "Sudah check-in"
        case "in_progress": return "Sedang dikerjakan"
        case "ready_for_pickup": return "Siap dijemput"
        case "completed": return "Selesai"
        case "cancelled": return "Dibatalkan"
        default: return status
        }
    }

    /// The server allows cancelling only an unpaid confirmed booking that hasn't started.
    public func canCancel(now: Date = Date()) -> Bool {
        guard status == "confirmed", !isPaid, let start = parseTimestamp(startsAt) else { return false }
        return start > now
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        startsAt = try c.decode(String.self, forKey: .startsAt)
        price = try c.decodeIfPresent(Int.self, forKey: .price) ?? 0
        note = try c.decodeIfPresent(String.self, forKey: .note) ?? ""
        status = try c.decode(String.self, forKey: .status)
        service = try c.decodeIfPresent(Service.self, forKey: .service)
        pet = try c.decodeIfPresent(Pet.self, forKey: .pet)
        vaccineStatus = try c.decodeIfPresent(String.self, forKey: .vaccineStatus) ?? ""
        paidAt = try c.decodeIfPresent(String.self, forKey: .paidAt)
        pickupOrders = try c.decodeIfPresent([Order].self, forKey: .pickupOrders) ?? []
    }
}

public struct BookingRequest: Encodable, Sendable {
    public let serviceId: String
    public let petId: String
    public let startsAt: String
    public let note: String

    public init(serviceId: String, petId: String, startsAt: String, note: String) {
        self.serviceId = serviceId
        self.petId = petId
        self.startsAt = startsAt
        self.note = note
    }
}

public struct ServicesEnvelope: Decodable, Sendable { public let services: [Service] }
public struct SlotsEnvelope: Decodable, Sendable { public let slots: [Slot] }
public struct BookingsEnvelope: Decodable, Sendable { public let bookings: [Booking] }
public struct BookingEnvelope: Decodable, Sendable { public let booking: Booking }

private func shopFormatter(_ format: String) -> DateFormatter {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "id_ID")
    formatter.timeZone = shopTimeZone
    formatter.dateFormat = format
    return formatter
}

/// "10.00" — slot times in shop time.
public func formatSlotTime(_ value: String?) -> String? {
    parseTimestamp(value).map { shopFormatter("HH.mm").string(from: $0) }
}

/// "Selasa, 15 Desember" — slot dates in shop time.
public func formatSlotDate(_ value: String?) -> String? {
    parseTimestamp(value).map { shopFormatter("EEEE, d MMMM").string(from: $0) }
}

/// The next `count` days in shop time, as the `YYYY-MM-DD` the slots endpoint takes.
public func bookingDays(count: Int, from now: Date = Date()) -> [String] {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = shopTimeZone
    let start = calendar.startOfDay(for: now)
    let formatter = shopFormatter("yyyy-MM-dd")
    formatter.calendar = calendar
    return (0..<count).compactMap { offset in
        calendar.date(byAdding: .day, value: offset, to: start).map { formatter.string(from: $0) }
    }
}

/// "Sel 15" — a day chip for a `YYYY-MM-DD` value.
public func formatDayChip(_ day: String) -> String {
    guard let date = shopFormatter("yyyy-MM-dd").date(from: day) else { return day }
    return shopFormatter("EEE d").string(from: date)
}
