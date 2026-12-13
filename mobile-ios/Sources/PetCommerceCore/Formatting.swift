import Foundation

/// Rupiah with dot thousands separators.
///
/// The locale is pinned rather than taken from the device: `NumberFormatter` defaults to
/// the user's locale, so the same price rendered as "Rp1.234.567" on one phone and
/// "Rp1 234 567" on another. Indonesian formatting is the product's formatting.
public func formatIDR(_ amount: Int) -> String {
    let formatter = NumberFormatter()
    formatter.numberStyle = .decimal
    formatter.locale = Locale(identifier: "id_ID")
    formatter.groupingSeparator = "."
    formatter.groupingSize = 3
    formatter.usesGroupingSeparator = true
    formatter.maximumFractionDigits = 0
    return "Rp" + (formatter.string(from: NSNumber(value: amount)) ?? String(amount))
}

/// Parses an RFC 3339 timestamp from the Go backend, or nil if there is nothing usable.
///
/// Go emits fractional seconds only when they are non-zero, so both forms have to be
/// accepted — a parser that handles one silently drops half the timestamps.
public func parseTimestamp(_ value: String?) -> Date? {
    guard let value, !value.isEmpty else { return nil }

    let withFraction = ISO8601DateFormatter()
    withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    if let date = withFraction.date(from: value) { return date }

    let plain = ISO8601DateFormatter()
    plain.formatOptions = [.withInternetDateTime]
    return plain.date(from: value)
}

/// Short local date for the order timeline. Nil in, nil out — a missing transition shows
/// no date rather than a fabricated one.
public func formatShortDateTime(_ value: String?) -> String? {
    guard let date = parseTimestamp(value) else { return nil }
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "id_ID")
    formatter.dateStyle = .medium
    formatter.timeStyle = .short
    return formatter.string(from: date)
}

/// Resolves a server-relative path against the API host.
///
/// Pet photos are stored as `/uploads/<uuid>.jpg` and served from the host **root**, not
/// from under `/api/v1`. Appending that to the API base URL yields `/api/v1/uploads/...`,
/// which 404s; handing it to an image view unresolved does nothing at all.
public func absoluteURL(_ path: String?, apiBaseURL: URL) -> URL? {
    guard let path, !path.isEmpty else { return nil }
    if path.hasPrefix("http://") || path.hasPrefix("https://") {
        return URL(string: path)
    }
    guard var components = URLComponents(url: apiBaseURL, resolvingAgainstBaseURL: false) else {
        return nil
    }
    // Drop the API path so the upload path resolves against the origin.
    components.path = path.hasPrefix("/") ? path : "/" + path
    components.query = nil
    return components.url
}
