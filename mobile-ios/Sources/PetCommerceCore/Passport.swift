import Foundation

// Pet Passport (PRD): health profile plus a vaccine, flea and deworming history.

public enum HealthKind: String, CaseIterable, Sendable {
    case vaccine, flea, deworm

    public var label: String {
        switch self {
        case .vaccine: return "Vaksin"
        case .flea: return "Obat kutu"
        case .deworm: return "Obat cacing"
        }
    }
}

public struct HealthRecord: Codable, Identifiable, Equatable, Sendable {
    public let id: String
    /// Kept as the wire string, like Booking.status.
    public let kind: String
    public let name: String
    /// YYYY-MM-DD on the Jakarta calendar.
    public let givenOn: String
    public let nextDueOn: String
    public let note: String

    public var kindLabel: String { HealthKind(rawValue: kind)?.label ?? kind }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        kind = try c.decode(String.self, forKey: .kind)
        name = try c.decode(String.self, forKey: .name)
        givenOn = try c.decode(String.self, forKey: .givenOn)
        nextDueOn = try c.decodeIfPresent(String.self, forKey: .nextDueOn) ?? ""
        note = try c.decodeIfPresent(String.self, forKey: .note) ?? ""
    }
}

/// The next planned dose of one kind for one of the user's pets (Home card).
public struct UpcomingDose: Decodable, Identifiable, Equatable, Sendable {
    public let petId: String
    public let petName: String
    public let kind: String
    public let name: String
    /// YYYY-MM-DD on the Jakarta calendar; may already be past.
    public let nextDueOn: String

    public var id: String { "\(petId)-\(kind)" }
    public var kindLabel: String { HealthKind(rawValue: kind)?.label ?? kind }
}

public struct UpcomingEnvelope: Decodable, Sendable {
    public let upcoming: [UpcomingDose]
}

public struct PassportEnvelope: Decodable, Sendable {
    public let pet: Pet
    public let records: [HealthRecord]
}

public struct HealthRequest: Encodable, Sendable {
    public let weightKg: Double
    public let allergies: String

    public init(weightKg: Double, allergies: String) {
        self.weightKg = weightKg
        self.allergies = allergies
    }
}

public struct HealthRecordRequest: Encodable, Sendable {
    public let kind: String
    public let name: String
    public let givenOn: String
    public let nextDueOn: String
    public let note: String

    public init(kind: String, name: String, givenOn: String, nextDueOn: String, note: String) {
        self.kind = kind
        self.name = name
        self.givenOn = givenOn
        self.nextDueOn = nextDueOn
        self.note = note
    }
}

public struct HealthRecordEnvelope: Decodable, Sendable { public let record: HealthRecord }

public enum DueState: Sendable { case overdue, soon, ok }

private func dayFormatter(_ format: String) -> DateFormatter {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "id_ID")
    formatter.calendar = Calendar(identifier: .gregorian)
    formatter.timeZone = shopTimeZone
    formatter.dateFormat = format
    return formatter
}

/// Today on the Jakarta calendar as YYYY-MM-DD, the day the backend checks dates against.
public func todayInJakarta(_ now: Date = Date()) -> String {
    dayFormatter("yyyy-MM-dd").string(from: now)
}

/// A Jakarta-calendar day as a Date at its midnight, or nil when malformed.
public func parseDay(_ day: String) -> Date? {
    guard day.count == 10 else { return nil }
    return dayFormatter("yyyy-MM-dd").date(from: day)
}

/// How close a next dose is: overdue, within 14 days, or later. Nil when none is planned.
public func dueState(_ nextDueOn: String, today: String = todayInJakarta()) -> DueState? {
    guard let due = parseDay(nextDueOn), let start = parseDay(today) else { return nil }
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = shopTimeZone
    let days = calendar.dateComponents([.day], from: start, to: due).day ?? 0
    if days < 0 { return .overdue }
    return days <= 14 ? .soon : .ok
}

/// "14 Des 2026" for a YYYY-MM-DD day.
public func formatPassportDay(_ day: String) -> String {
    parseDay(day).map { dayFormatter("d MMM yyyy").string(from: $0) } ?? day
}
